import { startupAudioDestination, registerStartupAudio, resumeStartupContext } from './startup_audio.js';
// CHEW: bounded, world-relative street audio. Existing car engine voices are separate.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const rand=(a,b)=>a+Math.random()*(b-a);
const smooth=(d,r)=>Math.pow(Math.max(0,1-d/r),1.65);
export function createCityAudio({camera,canvas,getPedestrians,getCars,isActive,getOcclusion=()=>0}){
 let ctx,master,started=false,loading=false,muted=false,clock=0,playerDistance=0,clockTime=0,nextHonk=2;
 let walla=null,steps=[],honks=[],loops=[],activeSteps=0,activeHonks=0;
 const stepState=new WeakMap(),waitState=new WeakMap();
 // Three camera direction can be obtained from its world matrix without allocating vectors.
 function listener(){const m=camera.matrixWorld.elements;const len=Math.hypot(m[8],m[10]);
  return {x:camera.position.x,y:camera.position.y,z:camera.position.z,rx:len>.01?m[10]/len:Math.cos(camera.rotation.y),rz:len>.01?-m[8]/len:-Math.sin(camera.rotation.y)};
 }
 function spatial(p,l){const dx=p.x-l.x,dz=p.z-l.z,dy=p.y-l.y,d=Math.hypot(dx,dz,dy);return {d,pan:clamp((dx*l.rx+dz*l.rz)/Math.max(1,d),-1,1)};}
 function set(param,v,t=.12){param.setTargetAtTime(v,ctx.currentTime,t);}
 async function load(name){try{const r=await fetch('./city_audio/'+name+'.flac');if(!r.ok)throw Error(r.status);return await ctx.decodeAudioData(await r.arrayBuffer());}catch(e){console.warn('CHEW audio asset:',name,e);return null;}}
 async function unlock(){
  try{
   if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ctx=new AC();master=ctx.createGain();master.gain.value=0;const comp=ctx.createDynamicsCompressor();comp.threshold.value=-12;comp.ratio.value=3;master.connect(comp).connect(startupAudioDestination(ctx));}
   resumeStartupContext(ctx);
   if(started||loading)return;loading=true;
   const results=await Promise.all([load('walla_loop'),...Array.from({length:7},(_,i)=>load('step_'+String(i+1).padStart(2,'0'))),...Array.from({length:3},(_,i)=>load('honk_'+String(i+1).padStart(2,'0')))]);
   walla=results[0];steps=results.slice(1,8).filter(Boolean);honks=results.slice(8).filter(Boolean);
   if(walla)for(let i=0;i<3;i++){
    const src=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner(),filter=ctx.createBiquadFilter();
    src.buffer=walla;src.loop=true;src.playbackRate.value=[.97,1.015,1.045][i];gain.gain.value=0;pan.pan.value=0;filter.type='lowpass';filter.frequency.value=2800;
    src.connect(filter).connect(gain).connect(pan).connect(master);src.start(0,walla.duration*(i+.18)/3);loops.push({src,gain,pan,filter});
   }
   started=true;loading=false;
  }catch(e){loading=false;console.warn('CHEW city audio:',e);}
 }
 canvas.addEventListener('click',unlock);canvas.addEventListener('pointerdown',unlock);
 function enabled(){return started&&ctx.state==='running'&&!muted&&!document.hidden&&isActive();}
 document.addEventListener('visibilitychange',()=>{if(ctx&&document.hidden)set(master.gain,0,.03);});
 window.addEventListener('keydown',e=>{if(e.code==='KeyV'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){muted=!muted;if(ctx)set(master.gain,muted?0:1,.06);console.log('CHEW added street sounds:',muted?'off':'on');}});
 function shot(pool,gain,pan,rate,cutoff,kind){
  if(!pool.length||!enabled()||gain<.004)return;
  if(kind==='step'&&activeSteps>=12||kind==='honk'&&activeHonks>=1)return;
  const src=ctx.createBufferSource(),g=ctx.createGain(),p=ctx.createStereoPanner(),f=ctx.createBiquadFilter();
  src.buffer=pool[Math.floor(Math.random()*pool.length)];src.playbackRate.value=rate;g.gain.value=gain;p.pan.value=pan;f.type='lowpass';f.frequency.value=cutoff;
  src.connect(f).connect(g).connect(p).connect(master);if(kind==='step')activeSteps++;else activeHonks++;
  src.onended=()=>{if(kind==='step')activeSteps--;else activeHonks--;src.disconnect();f.disconnect();g.disconnect();p.disconnect();};src.start();
 }
 function playerStep(distance,grounded,sprint){
  if(!enabled()||!grounded){playerDistance=0;return;}
  if(distance<=1e-5)return;
  playerDistance+=distance;const stride=sprint?1.8:.95;
  if(playerDistance>=stride){playerDistance%=stride;shot(steps,sprint?.65:.50,rand(-.10,.10),rand(.94,1.10)*(sprint?1.08:1),3600,'step');}
 }
 function update(dt){
  if(!started)return;
  if(!enabled()){set(master.gain,0,.06);for(const v of loops)set(v.gain.gain,0,.12);clock=0;playerDistance=0;return;}
  set(master.gain,1,.12);clock+=dt;if(clock<.08)return;const delta=clock;clock=0;clockTime+=delta;
  const l=listener(),density=[0,0,0],panWeight=[0,0,0],distWeight=[0,0,0],sources=[null,null,null],near=[];
  for(const n of getPedestrians()){
   if(Math.abs(n.pos.y-(l.y-1.65))>3.2)continue;
   const p={x:n.pos.x,y:n.pos.y+1.25,z:n.pos.z},s=spatial(p,l);
   if(s.d<27){const w=smooth(s.d,27);const bin=s.pan<-.32?0:s.pan>.32?2:1;density[bin]+=w;panWeight[bin]+=w*s.pan;distWeight[bin]+=w*s.d;if(!sources[bin]||sources[bin].d>s.d)sources[bin]={p,d:s.d};}
   if(s.d<9&&(n.moveRate??0)>.16)near.push({n,d:s.d,pan:s.pan});
  }
  // Broad voices are spread left/center/right, not played once per NPC.
  const total=density.reduce((a,b)=>a+b,0),cap=total>0?Math.min(1,5/total):1;
  for(let i=0;i<loops.length;i++){
   const v=loops[i],w=density[i],d=w?distWeight[i]/w:27;
   const occ=sources[i]?getOcclusion(sources[i].p):0;const gain=Math.min(.21,.075*Math.sqrt(w))*cap**.35*(1-.78*occ);
   set(v.gain.gain,gain,.42);set(v.pan.pan,w?panWeight[i]/w:0,.30);set(v.filter.frequency,clamp(5200-d*125,1600,5200)*(1-.70*occ),.4);
  }
  near.sort((a,b)=>a.d-b.d);
  for(const {n,d,pan} of near.slice(0,5)){
   let s=stepState.get(n);if(!s||clockTime-s.last>.5){s={phase:Math.random()*.67,last:clockTime};stepState.set(n,s);}
   s.last=clockTime;s.phase+=Math.max(0,n.speed*n.moveRate)*delta;
   if(s.phase>=.67){s.phase%=.67;const occ=getOcclusion({x:n.pos.x,y:n.pos.y+.12,z:n.pos.z});shot(steps,.40*smooth(d,9)*(1-.78*occ),pan,rand(.88,1.13),clamp(4800-d*270,2000,4800)*(1-.70*occ),'step');}
  }
  // Use the actual traffic controller's braking reason, not just a narrow cone.
  // Prefer the closest blocked driver, with a global cooldown and a per-car cooldown.
  const cars=getCars(),candidates=[];
  for(const c of cars){if(c.pending||!c.p)continue;const p=c.p,source={x:p.x,y:p.y+.9,z:p.z},s=spatial(source,l);if(s.d>75)continue;
   let st=waitState.get(c);if(!st||clockTime-st.last>.7){st={wait:0,last:clockTime,cooldown:st?.cooldown??0};waitState.set(c,st);}
   st.last=clockTime;const congested=c.blockReason==='vehicle'||c.blockReason==='junction'||c.blockReason==='pedestrian';st.wait=congested&&c.speed<2.0?st.wait+delta:Math.max(0,st.wait-delta*2);
   if(st.wait>1.8&&clockTime>=st.cooldown)candidates.push({c,st,source,...s});
  }
  if(clockTime<nextHonk||activeHonks)return;
  if(candidates.length){candidates.sort((a,b)=>a.d-b.d);const x=candidates[Math.floor(Math.random()*Math.min(3,candidates.length))];const occ=getOcclusion(x.source);
   shot(honks,.88*Math.pow(Math.max(0,1-x.d/75),1.15)*(1-.78*occ),x.pan,rand(.93,1.07),clamp(6500-x.d*55,2000,6500)*(1-.70*occ),'honk');
   x.st.cooldown=clockTime+rand(28,52);nextHonk=clockTime+rand(6,13);
  }else nextHonk=clockTime+1;

 }
 registerStartupAudio(unlock);
 return {update,playerStep};
}
