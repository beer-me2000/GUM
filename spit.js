import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Capsule } from 'three/addons/math/Capsule.js';

export const SPIT = {
  prepareSeconds: .48, // jaw opens, tongue retracts, gum moves forward
  recoverySeconds: .55, // keep tongue out of the sightline during flight and landing
  tongueReturnSeconds: .38,
  gumSize: .13, // maximum dimension in city meters
  launchSpeed: 9.2,
  launchLift: .85, // upward velocity added to the camera-directed throw (m/s)
  launchDistance: .70,
  launchScreenY: .10, // NDC; match end of 2D animation
  gravity: 9.8,
  wallBounce: .18,
};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
// Pure state machine; each request can launch only once.
export function createSpitMotion(emit, onRefill=()=>{}){
  const state={mode:'chew',elapsed:0};
  function request(){if(state.mode!=='chew')return false;state.mode='prepare';state.elapsed=0;return true;}
  function refill(){if(state.mode!=='empty')return false;state.mode='chew';state.elapsed=0;onRefill();return true;}
  function update(dt){
    dt=clamp(Number(dt)||0,0,.05);
    if(state.mode==='prepare'){
      state.elapsed+=dt;
      if(state.elapsed>=Math.max(.1,SPIT.prepareSeconds)){
        if(emit()){state.mode='recover';state.elapsed=0;}
        else {state.mode='chew';state.elapsed=0;}
      }
    }else if(state.mode==='recover'){
      state.elapsed+=dt;
      if(state.elapsed>=Math.max(.05,SPIT.recoverySeconds)){state.mode='empty';state.elapsed=0;}
    }
  }
  function sample(){
    const p=state.mode==='prepare'?clamp(state.elapsed/Math.max(.1,SPIT.prepareSeconds),0,1):0;
    return {mode:state.mode, forceOpen:state.mode!=='chew', present:state.mode==='chew'||state.mode==='prepare',
      preparing:state.mode==='prepare', progress:p,
      // Existing tonguePush API now drives retraction rather than protrusion.
      tonguePush:state.mode==='prepare'?ease((p-.08)/.72):state.mode==='recover'?1-ease((state.elapsed-Math.max(0,SPIT.recoverySeconds-SPIT.tongueReturnSeconds))/Math.max(.05,SPIT.tongueReturnSeconds)):0};
  }
  return {request,refill,update,sample};
}
export function createSpit({scene,camera,getCollision,getMapBottom,onRefill,onSpit=()=>{}}){
  let template=null,halfHeight=0;
  const flying=[],landed=[];
  const probe=new Capsule(new THREE.Vector3(),new THREE.Vector3(),.05);
  const ray=new THREE.Ray(),tris=[],point=new THREE.Vector3(),normal=new THREE.Vector3();
  const delta=new THREE.Vector3(),end=new THREE.Vector3(),from=new THREE.Vector3(),to=new THREE.Vector3();
  const hitPoint=new THREE.Vector3(),hitNormal=new THREE.Vector3();
  new GLTFLoader().load('./gum.glb',g=>{
    const source=g.scene;source.updateMatrixWorld(true);
    const box=new THREE.Box3().setFromObject(source,true);
    if(box.isEmpty()){console.error('gum.glb is empty');return;}
    const size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
    const max=Math.max(size.x,size.y,size.z);
    if(!(max>0))return;
    // Preserve the uploaded node transforms and embedded material; normalize its world size.
    const pivot=new THREE.Group();pivot.add(source);source.position.sub(center);
    template=new THREE.Group();template.add(pivot);pivot.scale.setScalar(Math.max(.005,SPIT.gumSize)/max);
    template.updateMatrixWorld(true);
    const scaled=new THREE.Box3().setFromObject(template,true);
    halfHeight=Math.max(.002,-scaled.min.y);
  },undefined,e=>console.error('gum.glb load failed:',e));
  // Find nearest two-sided static triangle hit on a finite segment.
  function cast(a,b){
    const tree=getCollision();if(!tree)return false;
    delta.subVectors(b,a);const len=delta.length();if(len<1e-7)return false;
    ray.origin.copy(a);ray.direction.copy(delta).divideScalar(len);
    probe.start.copy(a);probe.end.copy(b);tris.length=0;tree.getCapsuleTriangles(probe,tris);
    let nearest=len+1e-6,found=false;
    for(const tri of tris){
      if(!ray.intersectTriangle(tri.a,tri.b,tri.c,false,point))continue;
      const d=point.distanceTo(a);if(d<1e-6||d>=nearest)continue;
      nearest=d;found=true;hitPoint.copy(point);tri.getNormal(normal);
      if(normal.dot(ray.direction)>0)normal.negate();hitNormal.copy(normal);
    }
    return found;
  }
  function launch(){
    if(!template||!getCollision())return false;
    camera.updateMatrixWorld(true);
    const origin=camera.getWorldPosition(new THREE.Vector3());
    // Align the 3D projectile with the final position of the 2D gum.
    const dir=new THREE.Vector3(0,SPIT.launchScreenY,.5).unproject(camera).sub(origin).normalize();
    const start=origin.clone().addScaledVector(dir,SPIT.launchDistance);
    if(cast(origin,start))start.copy(hitPoint).addScaledVector(hitNormal,.025);
    const root=template.clone(true);root.position.copy(start);scene.add(root);
    const velocity=dir.multiplyScalar(SPIT.launchSpeed);velocity.y+=SPIT.launchLift;
    flying.push({root,velocity,age:0,spin:new THREE.Vector3(4.5,7.5,3.1),yaw:Math.random()*Math.PI*2});
    try{onSpit();}catch(error){console.warn('Pedestrian reaction failed:',error);}
    return true;
  }
  const motion=createSpitMotion(launch,onRefill);
  function settle(o,p){
    o.root.rotation.set(0,o.yaw,0);
    o.root.position.copy(p);o.root.position.y+=halfHeight+.002;
    landed.push(o.root);
  }
  function physics(dt){
    const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps;
    for(let i=flying.length-1;i>=0;i--){
      const o=flying[i];let finished=false;
      for(let j=0;j<steps&&!finished;j++){
        o.age+=h;o.velocity.y-=SPIT.gravity*h;
        end.copy(o.root.position).addScaledVector(o.velocity,h);
        // Sweep the projectile center. Also sweep its underside for early floor contact.
        from.copy(o.root.position);to.copy(end);
        let hit=cast(from,to),floor=hit&&hitNormal.y>.55&&o.velocity.y<=0;
        if(!hit&&o.velocity.y<0){
          from.y-=halfHeight;to.y-=halfHeight;
          hit=cast(from,to);floor=hit&&hitNormal.y>.55;
        }
        if(floor){settle(o,hitPoint);finished=true;}
        else if(hit){
          o.root.position.copy(hitPoint).addScaledVector(hitNormal,.035);
          const vn=o.velocity.dot(hitNormal);if(vn<0)o.velocity.addScaledVector(hitNormal,-(1+SPIT.wallBounce)*vn);
          o.velocity.multiplyScalar(.65);
        }else o.root.position.copy(end);
        if(!finished){
          o.root.rotation.x+=o.spin.x*h;o.root.rotation.y+=o.spin.y*h;o.root.rotation.z+=o.spin.z*h;
          // Only lost projectiles (e.g. thrown off the city) are removed. Grounded gum is permanent in this session.
          if(o.root.position.y<getMapBottom()-4||o.age>20){scene.remove(o.root);finished=true;}
        }
      }
      if(finished)flying.splice(i,1);
    }
  }
  return {
    request(){return !!template&&!!getCollision()&&motion.request();},refill:motion.refill,sample:motion.sample,
    update(dt,active){if(!active)return;motion.update(dt);physics(clamp(Number(dt)||0,0,.05));},
  };
}
