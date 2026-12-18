import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Persistent 3D street lanes and boundary-only vehicle recycling. The car path never depends
// on player position. Only visible meshes and the nearest engine sounds are active.
const COUNT=200, TICK=1/20, GRID=12;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const rand=(a,b)=>a+Math.random()*(b-a);
const key=(x,z)=>`${x},${z}`;
function insert(grid,x,z,item){const k=key(Math.floor(x/GRID),Math.floor(z/GRID));let a=grid.get(k);if(!a)grid.set(k,a=[]);a.push(item);}
function nearby(grid,x,z,r){const a=[];for(let i=Math.floor((x-r)/GRID);i<=Math.floor((x+r)/GRID);i++)for(let j=Math.floor((z-r)/GRID);j<=Math.floor((z+r)/GRID);j++){const b=grid.get(key(i,j));if(b)a.push(...b);}return a;}
function routeOf(raw,index,height){
 const p=raw.points;if(!Array.isArray(p)||p.length<10||!p.every(a=>(a.length===2||a.length===3)&&a.every(Number.isFinite)))return null;
 const pts=p.map(a=>[a[0],a[1],a[2]??height]),open=raw.open===true,n=pts.length,end=open?n-1:n;
 const s=[0];for(let i=0;i<end;i++){const a=pts[i],b=pts[(i+1)%n];s.push(s[i]+Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]));}
 if(s[end]<20)return null;
 return {p:pts,s,len:s[end],end,open,index,reverse:raw.reverse,cross:new Set(raw.crossings||[])};
}
function normS(r,s){return r.open?clamp(s,0,r.len):((s%r.len)+r.len)%r.len;}
function point(r,s){s=normS(r,s);let a=0,b=r.end;while(b-a>1){const m=(a+b)>>1;if(r.s[m]<=s)a=m;else b=m;}const p=r.p[a],q=r.p[(a+1)%r.p.length],t=(s-r.s[a])/Math.max(1e-9,r.s[a+1]-r.s[a]);return {x:p[0]+(q[0]-p[0])*t,z:p[1]+(q[1]-p[1])*t,y:p[2]+(q[2]-p[2])*t,i:a};}
function pose(r,s){const p=point(r,s),a=point(r,s-1),b=point(r,s+1);p.h=Math.atan2(b.x-a.x,b.z-a.z);p.pitch=-Math.atan2(b.y-a.y,Math.hypot(b.x-a.x,b.z-a.z));return p;}
// Separating-axis test for the oriented body rectangles; margins keep bumpers apart.
function overlaps(p,a,q,b,margin=.18){
 if(Math.abs(p.y-q.y)>2.4)return false;
 const ax=Math.sin(p.h),az=Math.cos(p.h),bx=Math.sin(q.h),bz=Math.cos(q.h),dx=q.x-p.x,dz=q.z-p.z;
 const al=a.length/2+margin,aw=a.width/2+margin,bl=b.length/2+margin,bw=b.width/2+margin;
 for(const [x,z] of [[ax,az],[-az,ax],[bx,bz],[-bz,bx]])if(Math.abs(dx*x+dz*z)>al*Math.abs(ax*x+az*z)+aw*Math.abs(-az*x+ax*z)+bl*Math.abs(bx*x+bz*z)+bw*Math.abs(-bz*x+bx*z))return false;
 return true;
}
export function createTraffic({scene,camera,renderer,getPedestrians,getPlayerFeet,isOverview,getOcclusion=()=>0}){
 const group=new THREE.Group();group.name='Persistent traffic';scene.add(group);
 const cars=[],assets=[],grid=new Map(),people=new Map();const frustum=new THREE.Frustum(),vp=new THREE.Matrix4(),sphere=new THREE.Sphere(new THREE.Vector3(),3.6);const reservations=new Map(),laneLinks=new Map();let routes=[],zones=[],height=0,clock=0,audioClock=0,loaded=false;
 function weightedAsset(){let r=Math.random()*assets.reduce((s,a)=>s+a.weight,0);for(const a of assets)if((r-=a.weight)<=0)return a;return assets.at(-1);}
 let preparePromise=null;
 function prepare(){
  if(!preparePromise)preparePromise=(async()=>{
  const [rr,cc]=await Promise.all([fetch('./traffic_routes.json'),fetch('./cars/catalog.json')]);if(!rr.ok||!cc.ok)throw new Error('Missing traffic_routes.json or cars/catalog.json');
  const data=await rr.json(),catalog=await cc.json();height=data.height;zones=data.zones||[];routes=data.routes.map((r,i)=>routeOf(r,i,height)).filter(Boolean);if(!routes.length||!Number.isFinite(height))throw new Error('No traffic routes');buildLaneLinks();
  const loader=new GLTFLoader();
  for(let i=0;i<catalog.length;i+=5)await Promise.all(catalog.slice(i,i+5).map(async a=>{
   try{const g=await loader.loadAsync('./cars/'+a.file);const width=Math.min(a.width,2.1);g.scene.scale.x*=width/a.width;g.scene.traverse(o=>{if(o.isMesh){o.material.roughness=1;o.material.metalness=0;}});assets.push({...a,width,scene:g.scene});}catch(e){console.warn('Car model missing:',a.file,e);}
  }));if(!assets.length)throw new Error('No usable car models');
  })();
  return preparePromise;
 }
 async function init(){
  await prepare();
  const total=routes.reduce((a,r)=>a+r.len,0);let off=0,idx=0;
  for(let i=0;i<COUNT;i++){
   const target=(i+.5)*total/COUNT;while(idx<routes.length-1&&target>off+routes[idx].len){off+=routes[idx++].len;}
   const r=routes[idx],a=weightedAsset();let s=target-off,p=pose(r,s),found=false;
   // No overlapping initial placements, even where two circuits share a lane.
   for(let k=0;k<13;k++){s=target-off+(k?((k%2?1:-1)*Math.ceil(k/2)*2):0);p=pose(r,s);if(zoneAt(p)<0&&!nearby(grid,p.x,p.z,7).some(c=>overlaps(p,a,c.p,c.asset,.45))){found=true;break;}}
   if(!found)continue;
   const root=a.scene.clone(true),wheels=[];root.traverse(o=>{if(/^Wheel_/.test(o.name)&&o.isMesh)wheels.push(o);});
   // GLTFLoader may name a wheel parent rather than its mesh; use the named transform.
   if(!wheels.length)root.traverse(o=>{if(/^Wheel_/.test(o.name))wheels.push(o);});
   const c={id:i,r,s:normS(r,s),p,asset:a,root,wheels,speed:0,target:rand(7,12.5),roll:0,visible:false,wait:0,pending:null,blockedFor:0,blockReason:null,queueTime:0,backoff:null,rerouteCooldown:0};cars.push(c);insert(grid,p.x,p.z,c);
  }
  loaded=true;console.log('Persistent traffic:',cars.length,'cars;',routes.length,'road lanes;',Math.round(total),'m; boundary respawn only');
 }
 function rebuild(){grid.clear();for(const c of cars)if(!c.pending)insert(grid,c.p.x,c.p.z,c);people.clear();for(const n of getPedestrians()){const p=n.pos;insert(people,p.x,p.z,p);}const f=getPlayerFeet();if(f)insert(people,f.x,f.z,f);}
 function pedestrianAhead(c,look){
  const p=c.p,dx=Math.sin(p.h),dz=Math.cos(p.h);let max=c.target;
  for(const o of nearby(people,p.x,p.z,look+4)){
   if(Math.abs(o.y-p.y)>.85)continue;
   const x=o.x-p.x,z=o.z-p.z,front=x*dx+z*dz,lateral=Math.abs(-x*dz+z*dx);
   if(front>-.3&&front<look&&lateral<c.asset.width/2+.42){const gap=front-c.asset.length/2-.85;max=Math.min(max,Math.sqrt(Math.max(0,2*3.8*gap)));}
  }return max;
 }
 function zoneAt(p){for(let i=0;i<zones.length;i++){const z=zones[i];if(Math.abs(p.y-z[2])<2.0&&(p.x-z[0])**2+(p.z-z[1])**2<z[3]**2)return i;}return -1;}
 function approachZone(c){
  const inside=zoneAt(c.p);if(inside>=0)return {id:inside,d:0,inside:true};
  const look=Math.max(15,c.speed*c.speed/7+6);
  for(let d=1;d<=look;d+=1){const p=point(c.r,c.s+d),id=zoneAt(p);if(id>=0)return {id,d,inside:false};if(c.r.open&&c.s+d>=c.r.len)break;}
  return null;
 }
 function exitClear(c,z){
  // Do not enter a junction if there is no room to clear it on our route.
  let d=z.d;while(d<z.d+35&&zoneAt(point(c.r,c.s+d))===z.id)d+=1;
  if(d>=z.d+35)return true;
  const q=pose(c.r,c.s+d+4);
  return !nearby(grid,q.x,q.z,7).some(o=>o!==c&&!o.pending&&overlaps(q,c.asset,o.p,o.asset,.65));
 }
 // Cross-route alternatives at the same lane, height and heading. They allow a
 // driver to take a different turn at the next junction instead of joining a queue.
 function buildLaneLinks(){laneLinks.clear();for(const r of routes)for(let s=0;s<r.len;s+=.5){const p=pose(r,s);insert(laneLinks,p.x,p.z,{r,s,p});}}
 function tryReroute(c){
  if(c.pending||c.backoff||c.rerouteCooldown>0||c.blockReason==='pedestrian'||c.blockedFor<12||c.speed>.3)return;
  const p=c.p,original=pose(c.r,c.s+24);let best=null,score=0;
  for(const l of nearby(laneLinks,p.x,p.z,.4)){
   if(l.r===c.r||Math.abs(l.p.y-p.y)>.18||Math.hypot(l.p.x-p.x,l.p.z-p.z)>.55||Math.abs(wrap(l.p.h-p.h))>.22)continue;
   // Refine the sampled link along its own polyline. Do not jump between lanes.
   const dx=Math.sin(l.p.h),dz=Math.cos(l.p.h),s=normS(l.r,l.s+(p.x-l.p.x)*dx+(p.z-l.p.z)*dz),q=pose(l.r,s);
   if(Math.hypot(q.x-p.x,q.z-p.z)>.22||Math.abs(q.y-p.y)>.18||Math.abs(wrap(q.h-p.h))>.22)continue;
   if(l.r.open&&l.r.len-s<26)continue;
   const next=pose(l.r,s+24),difference=Math.hypot(next.x-original.x,next.z-original.z);if(difference<3.5)continue;
   if(nearby(grid,q.x,q.z,7).some(o=>o!==c&&!o.pending&&overlaps(q,c.asset,o.p,o.asset,.15)))continue;
   let clear=0;for(let d=2;d<=26;d+=2){const ahead=pose(l.r,s+d);if(nearby(grid,ahead.x,ahead.z,7).some(o=>o!==c&&!o.pending&&overlaps(ahead,c.asset,o.p,o.asset,.25)))break;clear=d;}
   if(clear>=8&&clear>score){best={r:l.r,s,p:q};score=clear;}
  }
  if(best){for(const [id,o] of reservations)if(o.c===c)reservations.delete(id);c.r=best.r;c.s=best.s;c.p=best.p;c.blockedFor=0;c.queueTime=0;c.rerouteCooldown=45;}
  else c.rerouteCooldown=4;
 }
 // Last-resort courtesy manoeuvre: if two stopped cars have conflicting headings,
 // one backs along its OWN lane (never through a building or another car).
 // Only choose a retreat when the complete swept path is clear.
 function retreatClear(c,distance){
  if(c.r.open&&c.s<distance+1)return false;
  for(let d=.5;d<=distance;d+=.5){const p=pose(c.r,c.s-d);
   if(nearby(grid,p.x,p.z,8).some(o=>o!==c&&!o.pending&&overlaps(p,c.asset,o.p,o.asset,.20)))return false;
   if(nearby(people,p.x,p.z,5).some(o=>Math.abs(o.y-p.y)<.85&&Math.hypot(o.x-p.x,o.z-p.z)<c.asset.length/2+.7))return false;
  }return true;
 }
 function chooseRetreat(){
  for(const c of cars){if(c.pending||c.backoff||c.blockReason!=='vehicle'||c.blockedFor<10||c.speed>.2)continue;
   const p=c.p,forward=pose(c.r,c.s+1.5);
   for(const o of nearby(grid,p.x,p.z,8)){
    if(o.id>=c.id||o.pending||o.backoff||o.speed>.2||o.blockedFor<7||Math.cos(wrap(o.p.h-p.h))>.35)continue;
    if(!overlaps(forward,c.asset,o.p,o.asset,.20)||!overlaps(p,c.asset,pose(o.r,o.s+1.5),o.asset,.20))continue;
    for(const y of [c,o]){if(retreatClear(y,6)){y.backoff={remaining:6,hold:0};y.blockedFor=0;break;}}
    if(c.backoff||o.backoff)break;
   }
  }
 }
 function step(dt){
  rebuild();for(const c of cars){c.rerouteCooldown=Math.max(0,(c.rerouteCooldown||0)-dt);tryReroute(c);}rebuild();chooseRetreat();
  const moving=new Map(),approaches=new Map(),requests=new Map(),owners=reservations;
  for(const c of cars){if(c.pending)continue;const z=approachZone(c);if(!z){c.queueTime=0;continue;}if(c.backoff&&!z.inside)continue;approaches.set(c,z);c.queueTime=z.inside?0:(c.queueTime||0)+dt;
   let list=requests.get(z.id);if(!list)requests.set(z.id,list=[]);list.push({c,z});
  }
  // A granted reservation remains stable until the car's tail clears the junction.
  for(const [id,o] of owners){const z=approaches.get(o.c);if(o.c.pending||!z||z.id!==id)owners.delete(id);else if(!z.inside&&(o.c.blockedFor||0)>3)owners.delete(id);}
  for(const [id,list] of requests){
   const inside=list.filter(o=>o.z.inside);if(inside.length){if(!inside.some(o=>o.c===owners.get(id)?.c))owners.set(id,inside.sort((a,b)=>a.c.id-b.c.id)[0]);continue;}
   if(owners.has(id))continue;
   list.sort((a,b)=>(a.z.d-Math.min(12,a.c.queueTime*.6))-(b.z.d-Math.min(12,b.c.queueTime*.6))||a.c.id-b.c.id);
   for(const o of list){if(exitClear(o.c,o.z)){owners.set(id,o);break;}}
  }
  for(const c of cars){
   if(c.pending)continue;
   if(c.backoff){moving.set(c,0);continue;}
   const p=c.p,look=Math.max(8,c.speed*c.speed/7+5),future=pose(c.r,c.s+Math.max(4,c.speed*.85));
   const bend=Math.abs(wrap(future.h-p.h));let goal=Math.min(c.target,12.5/(1+2.2*bend));
   if(c.r.cross.has(p.i)||c.r.cross.has(future.i))goal=Math.min(goal,5.5);
   const pedGoal=pedestrianAhead(c,look);let reason=pedGoal<goal-.1?'pedestrian':null;goal=Math.min(goal,pedGoal);
   const approach=approaches.get(c);if(approach&&!approach.inside&&owners.get(approach.id)?.c!==c){const v=Math.sqrt(Math.max(0,2*4.8*(approach.d-c.asset.length/2-1.0)));if(v<goal){goal=v;reason='junction';}}
   const dx=Math.sin(p.h),dz=Math.cos(p.h);
   for(const o of nearby(grid,p.x,p.z,look+6)){
    if(o===c||o.pending||Math.abs(o.p.y-p.y)>2.4)continue;const x=o.p.x-p.x,z=o.p.z-p.z,front=x*dx+z*dz,lat=Math.abs(-x*dz+z*dx),same=Math.cos(wrap(o.p.h-p.h))>.75;
    if(same&&front>0&&front<look+3&&lat<(c.asset.width+o.asset.width)/2+.18){const gap=front-(c.asset.length+o.asset.length)/2-1.3;const v=Math.max(0,o.speed+gap*.9);if(v<goal){goal=v;reason='vehicle';}}
    // Yield to a crossing car already in our predicted path, or to the lower ID
    // if both approach the same conflict point at similar distance.
    if(!same&&!approach&&Math.hypot(x,z)<14){
     const q=pose(o.r,o.s+Math.max(2,o.speed*.75));
     if(o.id<c.id&&front>0&&overlaps(future,c.asset,q,o.asset,.30)){goal=0;reason='vehicle';}
    }
   }
   const speed=c.speed+clamp(goal-c.speed,-5.5*dt,2.0*dt);moving.set(c,Math.max(0,speed));c.blockReason=reason;
  }
  for(const c of cars){
   if(c.pending){
    c.wait-=dt;if(c.wait>0)continue;
    const r=c.pending,p=pose(r,0),a=c.asset;
    // Wait off-map until the inbound lane has room, including pedestrians.
    if(nearby(grid,p.x,p.z,9).some(o=>o!==c&&!o.pending&&overlaps(p,a,o.p,o.asset,.65)))continue;
    if(nearby(people,p.x,p.z,4).some(o=>Math.abs(o.y-p.y)<.85&&Math.hypot(o.x-p.x,o.z-p.z)<3.1))continue;
    c.r=r;c.s=0;c.p=p;c.speed=0;c.roll=0;c.pending=null;c.backoff=null;c.blockedFor=0;c.blockReason=null;c.queueTime=0;insert(grid,p.x,p.z,c);continue;
   }
   if(c.backoff){const b=c.backoff;c.speed=0;c.blockReason='vehicle';
    if(b.remaining>0){const ds=Math.min(b.remaining,1.35*dt),p=pose(c.r,c.s-ds);
     if(!nearby(grid,p.x,p.z,8).some(o=>o!==c&&!o.pending&&overlaps(p,c.asset,o.p,o.asset,.06))&&!nearby(people,p.x,p.z,5).some(o=>Math.abs(o.y-p.y)<.85&&Math.hypot(o.x-p.x,o.z-p.z)<c.asset.length/2+.7)){
      c.s=normS(c.r,c.s-ds);c.p=p;c.roll=(c.roll-ds/Math.max(.15,c.asset.radius))%(Math.PI*2);b.remaining-=ds;b.stalled=0;
     }else {b.stalled=(b.stalled||0)+dt;if(b.stalled>3)b.remaining=0;}
    }else {b.hold+=dt;if(b.hold>=4)c.backoff=null;}
    continue;
   }
   let v=moving.get(c),ds=v*dt,s=c.s+ds,p=pose(c.r,s);
   const zone=zoneAt(p),oldZone=zoneAt(c.p),reserved=zone>=0&&zone!==oldZone&&owners.get(zone)?.c!==c;
   const blocked=reserved||nearby(grid,p.x,p.z,8).some(o=>o!==c&&!o.pending&&overlaps(p,c.asset,o.p,o.asset,.06));
   const pedestrianBlocked=nearby(people,p.x,p.z,4).some(o=>{
    if(Math.abs(o.y-p.y)>.85)return false;
    const dx=o.x-p.x,dz=o.z-p.z,fx=Math.sin(p.h),fz=Math.cos(p.h);
    return Math.abs(dx*fx+dz*fz)<c.asset.length/2+.25&&Math.abs(-dx*fz+dz*fx)<c.asset.width/2+.24;
   });
   if(blocked||pedestrianBlocked){v=0;ds=0;s=c.s;p=c.p;c.blockReason=pedestrianBlocked?'pedestrian':reserved?'junction':'vehicle';}
   c.blockedFor=v<1.4&&c.blockReason?(c.blockedFor||0)+dt:0;
   // Rebuild later; the old grid may contain a car in its previous cell, but the
   // 8m query covers all one-tick changes (maximum 0.63m).
   if(c.r.open&&s>=c.r.len&&!blocked&&!pedestrianBlocked){
    const reverse=routes.find(r=>r.index===c.r.reverse&&r.open);
    if(reverse){c.pending=reverse;c.wait=rand(.7,2.2);c.speed=0;c.s=c.r.len;c.p=p;continue;}
   }
   c.speed=v;c.s=normS(c.r,s);c.p=p;c.roll=(c.roll+ds/Math.max(.15,c.asset.radius))%(Math.PI*2);
  }
 }
 let ctx=null,buffer=null,voices=[],audioReady=false,audioFailed=false;
 async function startAudio(){
  if(audioReady||audioFailed)return;
  try{
   ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();await ctx.resume();
   if(audioReady)return;audioReady=true;
   const response=await fetch('./car_audio/Car_Engine_Loop.ogg');if(!response.ok)throw new Error('Engine audio missing');buffer=await ctx.decodeAudioData(await response.arrayBuffer());
   for(let i=0;i<5;i++){const src=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner(),filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=6500;src.buffer=buffer;src.loop=true;gain.gain.value=0;src.connect(filter).connect(gain).connect(pan).connect(ctx.destination);src.start();voices.push({src,gain,pan,filter,car:null});}
  }catch(e){audioFailed=true;console.warn('Traffic audio disabled:',e);}
 }
 renderer.domElement.addEventListener('click',()=>{startAudio();if(ctx?.state==='suspended')ctx.resume().catch(()=>{});});
 function sound(){if(!voices.length)return;const pos=camera.position,forward=new THREE.Vector3();camera.getWorldDirection(forward);const l=Math.hypot(forward.x,forward.z)||1,rx=-forward.z/l,rz=forward.x/l;
  const active=isOverview()?[]:cars.filter(c=>!c.pending).map(c=>({c,d:Math.hypot(c.p.x-pos.x,c.p.z-pos.z,c.p.y-pos.y)})).filter(x=>x.d<48).sort((a,b)=>a.d-b.d).slice(0,voices.length);
  const wanted=new Set(active.map(x=>x.c));for(const v of voices)if(v.car&&!wanted.has(v.car))v.car=null;
  for(const x of active)if(!voices.some(v=>v.car===x.c)){const v=voices.find(v=>!v.car);if(v)v.car=x.c;}
  for(const v of voices){const c=v.car;if(!c){v.gain.gain.setTargetAtTime(0,ctx.currentTime,.10);continue;}const dx=c.p.x-pos.x,dz=c.p.z-pos.z,d=Math.max(.1,Math.hypot(dx,dz,c.p.y-pos.y)),approach=-(Math.sin(c.p.h)*dx+Math.cos(c.p.h)*dz)*c.speed/d;
   const occ=getOcclusion({x:c.p.x,y:c.p.y+.9,z:c.p.z});v.filter.frequency.setTargetAtTime(6500-5500*occ,ctx.currentTime,.18);v.gain.gain.setTargetAtTime(.085*Math.pow(Math.max(0,1-d/48),2)*(1-.78*occ),ctx.currentTime,.18);v.pan.pan.setTargetAtTime(clamp((dx*rx+dz*rz)/d,-1,1),ctx.currentTime,.12);v.src.playbackRate.setTargetAtTime(clamp((.75+c.speed*.025)*343/(343-approach),.60,1.25),ctx.currentTime,.12);
  }
 }
 function update(dt){
  if(!loaded)return;clock=Math.min(.15,clock+dt);while(clock>=TICK){clock-=TICK;step(TICK);}
  const overview=isOverview();group.visible=!overview;camera.updateMatrixWorld(true);vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(vp);
  for(const c of cars){sphere.center.set(c.p.x,c.p.y+1,c.p.z);const visible=!c.pending&&!overview&&frustum.intersectsSphere(sphere);
   if(!visible){if(c.visible){group.remove(c.root);c.visible=false;}continue;}
   if(!c.visible){group.add(c.root);c.visible=true;}c.root.position.set(c.p.x,c.p.y+.015,c.p.z);c.root.rotation.order='YXZ';c.root.rotation.set(c.p.pitch,c.p.h,0);
   for(const w of c.wheels)w.rotation.x=c.roll;
  }
  audioClock+=dt;if(audioClock>.12){audioClock=0;sound();}
 }
 return {prepare,init,update,cars};
}
