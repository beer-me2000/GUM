import * as THREE from 'three';
import { setRainbowTongueTarget } from './rainbow_gum_layer.js';
import { CHEW, sampleChew, setChewMotionState } from './mouth.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Edit these values, save, then refresh. Positions are screen-relative.
export const TONGUE = {
  height: .50,           // fraction of screen height, from root to tip
  runDrop: .06,         // lower the tongue by 6% of viewport height in a sprint
  runRootMargin: .025,  // extra root clearance beneath the bottom of the viewport
  bottom: -.025,        // root is 2.5% of screen height below bottom edge
  gumSeatAlong: .85,    // root=0, tip=1; seat on distal tongue surface
  horizontal: 0,        // fraction of screen width from center
  color: 0xc66c78,      // fallback only: original GLB has no texture or color
  roughness: .78,
  motion: 1.0,          // overall movement amount
  walkSwing: .065,
  runSwing: .20,
  inertia: 1.0,
  stiffness: 1.0,       // higher = faster return
  damping: 1.0,         // higher = less overshoot
};
// Shared screen-space contact point for the gum and bubble overlays.
let renderedTip=null;
export function getTongueTip(aspect){
  if(!renderedTip)return null;
  return {x:renderedTip.x*aspect/renderedTip.aspect,y:renderedTip.y};
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

// Damped angular spring. A fixed maximum step avoids instability at low FPS.
// Each successive joint follows the previous joint with a slower response.
export function stepTongueSprings(states, drive, dt, settings=TONGUE){
  if(!(dt>0))return;
  const steps=Math.max(1,Math.ceil(dt*120)), h=dt/steps;
  const strength=clamp(settings.stiffness,.1,3), damping=clamp(settings.damping,.1,3);
  const hz=[3.8,3.1,2.6], limits=[.39,.51,.60], weights=[.65,.79,.93];
  for(let s=0;s<steps;s++){
    for(let i=0;i<states.length;i++){
      const p=states[i], prev=i?states[i-1]:null;
      const w=2*Math.PI*hz[i]*Math.sqrt(strength);
      const drag=2*w*.61*damping;
      for(let axis=0;axis<3;axis++){
        const input=drive[axis]*weights[i];
        const target=clamp(prev?input*.30+prev.angle[axis]*.70:input,-limits[i],limits[i]);
        p.velocity[axis]+=(w*w*(target-p.angle[axis])-drag*p.velocity[axis])*h;
        p.angle[axis]+=p.velocity[axis]*h;
        if(Math.abs(p.angle[axis])>limits[i]){
          p.angle[axis]=clamp(p.angle[axis],-limits[i],limits[i]);
          p.velocity[axis]=0;
        }
      }
    }
  }
}

export function createTongue(){
  const overlay=new THREE.Scene();
  const view=new THREE.OrthographicCamera(-1,1,1,-1,.01,30);
  view.position.set(0,0,8);
  overlay.add(new THREE.HemisphereLight(0xfff2eb,0x9c6570,2.0));
  const key=new THREE.DirectionalLight(0xffeee8,1.7);key.position.set(-2,3,5);overlay.add(key);
  const anchor=new THREE.Group(), content=new THREE.Group();
  anchor.add(content);overlay.add(anchor);anchor.visible=false;
  let joints=[], rest=[], loaded=false, modelHeight=1, aspect=1;
  let tipSkin=null, tipIndices=[];
  const tipVertex=new THREE.Vector3(),tipSum=new THREE.Vector3();
  const states=Array.from({length:3},()=>({angle:[0,0,0],velocity:[0,0,0]}));
  const prevFeet=new THREE.Vector3(), vel=new THREE.Vector3(), raw=new THREE.Vector3();
  const acc=new THREE.Vector3(), localAcc=new THREE.Vector3(), localVel=new THREE.Vector3();
  const axisY=new THREE.Vector3(0,1,0);
  const deltaRotation=new THREE.Quaternion(), euler=new THREE.Euler(0,0,0,'XYZ');
  let primed=false,prevYaw=0,prevPitch=0,turn=0,look=0,gait=0,land=0,prevGround=true;
  const drive=[0,0,0];
  function layout(a){
    aspect=Math.max(.1,a);view.left=-aspect;view.right=aspect;view.top=1;view.bottom=-1;
    view.updateProjectionMatrix();
    anchor.position.set(TONGUE.horizontal*2*aspect,-1+TONGUE.bottom*2,0);
    anchor.scale.setScalar(2*TONGUE.height/modelHeight);
  }
  function reset(){
    primed=false;vel.set(0,0,0);acc.set(0,0,0);turn=look=gait=land=0;
    for(let i=0;i<states.length;i++){
      states[i].angle.fill(0);states[i].velocity.fill(0);
      if(joints[i+1])joints[i+1].quaternion.copy(rest[i+1]);
    }
  }
  new GLTFLoader().load('./tongue.glb',g=>{
    try{
      const root=g.scene;root.updateMatrixWorld(true);
      let skin=null;
      root.traverse(o=>{if(o.isSkinnedMesh&&!skin)skin=o;});
      if(!skin||skin.skeleton.bones.length!==4)throw new Error('Expected a 4-bone tongue skin');
      joints=skin.skeleton.bones.slice();
      for(let i=1;i<joints.length;i++)if(joints[i].parent!==joints[i-1])throw new Error('Expected a single tongue bone chain');
      rest=joints.map(b=>b.quaternion.clone());
      // Identify the distal seating surface of the supplied skin in its bind pose.
      // Deduplicate UV seam vertices so they do not bias the tip position.
      tipSkin=skin;
      const pos=skin.geometry.attributes.position, candidates=[],seen=new Set();
      for(let i=0;i<pos.count;i++){
        tipVertex.fromBufferAttribute(pos,i);
        const key=[tipVertex.x,tipVertex.y,tipVertex.z].map(x=>Math.round(x*1e5)).join(',');
        if(seen.has(key))continue;seen.add(key);
        skin.getVertexPosition(i,tipVertex);skin.localToWorld(tipVertex);
        candidates.push({i,x:tipVertex.x,y:tipVertex.y,z:tipVertex.z});
      }
      const ymin=Math.min(...candidates.map(p=>p.y)),ymax=Math.max(...candidates.map(p=>p.y));
      const xmin=Math.min(...candidates.map(p=>p.x)),xmax=Math.max(...candidates.map(p=>p.x));
      const span=Math.max(.001,ymax-ymin),width=Math.max(.001,xmax-xmin);
      const targetY=ymin+span*clamp(TONGUE.gumSeatAlong,.55,.98),centerX=(xmin+xmax)*.5;
      // Choose a central, camera-facing patch near the distal end, not the very tip.
      const band=candidates.filter(p=>Math.abs(p.y-targetY)<=span*.065&&Math.abs(p.x-centerX)<=width*.25);
      if(band.length){
        const frontZ=Math.max(...band.map(p=>p.z));
        const surface=band.filter(p=>p.z>=frontZ-span*.025);
        tipIndices=surface.map(p=>p.i);
      }else{
        candidates.sort((a,b)=>Math.abs(a.y-targetY)+.25*Math.abs(a.x-centerX)-Math.abs(b.y-targetY)-.25*Math.abs(b.x-centerX));
        tipIndices=candidates.slice(0,3).map(p=>p.i);
      }
      // Match the supplied model's +Y root-to-tip direction. Anchor the actual
      // first joint, not the mesh origin or the armature origin.
      const base=joints[0].getWorldPosition(new THREE.Vector3());
      const bounds=new THREE.Box3().setFromObject(root,true);
      modelHeight=Math.max(.001,bounds.max.y-base.y);
      root.traverse(o=>{
        if(!o.isMesh)return;
        o.frustumCulled=false; // animated skin remains visible at the screen edge
        const original=Array.isArray(o.material)?o.material:[o.material];
        const materials=original.map(m=>{
          const copy=m.clone();
          // No maps or base color exist in the original tongue GLB.
          if(!copy.map&&copy.color&&copy.color.r>.99&&copy.color.g>.99&&copy.color.b>.99){
            copy.color.setHex(TONGUE.color);copy.roughness=TONGUE.roughness;
          }
          return copy;
        });
        o.material=Array.isArray(o.material)?materials:materials[0];
      });
      content.add(root);content.position.copy(base).negate();
      layout(aspect);loaded=true;reset();
      console.log('Tongue overlay ready:',joints.map(b=>b.name), 'height',modelHeight);
    }catch(error){console.error('Tongue rig could not initialize:',error);}
  },undefined,error=>console.error('tongue.glb could not load:',error));

  function update(dt,{feet,yaw,pitch,grounded,walkPhase,bobBlend,sprintBlend,sprinting,active}){
    setChewMotionState({ dt, sprinting, sprintBlend, bobBlend, walkPhase, grounded, active });
    if(!active){if(primed)reset();anchor.visible=false;renderedTip=null;return;}
    if(!loaded)return;
    anchor.visible=true;
    if(!primed||dt<=0||prevFeet.distanceToSquared(feet)>4){
      reset();prevFeet.copy(feet);prevYaw=yaw;prevPitch=pitch;prevGround=grounded;primed=true;return;
    }
    raw.subVectors(feet,prevFeet).multiplyScalar(1/Math.max(dt,.001));
    prevFeet.copy(feet);
    // Smooth collider/curb noise before deriving physical acceleration.
    raw.x=clamp(raw.x,-12,12);raw.y=clamp(raw.y,-10,10);raw.z=clamp(raw.z,-12,12);
    const oldX=vel.x,oldY=vel.y,oldZ=vel.z;
    vel.lerp(raw,1-Math.exp(-12*dt));
    raw.set((vel.x-oldX)/dt,(vel.y-oldY)/dt,(vel.z-oldZ)/dt);
    raw.x=clamp(raw.x,-35,35);raw.y=clamp(raw.y,-40,40);raw.z=clamp(raw.z,-35,35);
    acc.lerp(raw,1-Math.exp(-15*dt));
    localAcc.copy(acc).applyAxisAngle(axisY,-yaw);
    localVel.copy(vel).applyAxisAngle(axisY,-yaw);
    turn=damp(turn,clamp(angleDelta(yaw,prevYaw)/dt,-7,7),10,dt);
    look=damp(look,clamp(angleDelta(pitch,prevPitch)/dt,-6,6),10,dt);
    prevYaw=yaw;prevPitch=pitch;
    if(grounded&&!prevGround)land=clamp(-oldY*.08,.07,.38);
    prevGround=grounded;land*=Math.exp(-8*dt);
    gait=damp(gait,grounded?clamp(bobBlend,0,1):0,10,dt);
    const swing=THREE.MathUtils.lerp(TONGUE.walkSwing,TONGUE.runSwing,clamp(sprintBlend,0,1))*gait;
    const inertia=TONGUE.inertia, amount=TONGUE.motion;
    // X = forward/back bending; Z = visible lateral bend; Y = slight twist.
    // The gait component adds soft periodic motion; actual acceleration and
    // angular velocity cause the lag on starts, stops, turning and jumping.
    drive[0]=clamp(amount*(swing*Math.sin(walkPhase-.45)+inertia*(-localAcc.z*.010+localAcc.y*.007+look*.039)-land),-.55,.55);
    drive[1]=clamp(amount*(swing*.24*Math.sin(walkPhase*.5)+inertia*(turn*.024-localVel.x*.010)),-.22,.22);
    drive[2]=clamp(amount*(swing*.83*Math.sin(walkPhase*.5-.4)+inertia*(localAcc.x*.013-turn*.052)),-.55,.55);
    stepTongueSprings(states,drive,dt);
    // Never modify the root joint. All three children preserve their bind pose
    // and add a different, spring-driven local rotation on top of it.
    for(let i=0;i<states.length;i++){
      const a=states[i].angle;
      deltaRotation.setFromEuler(euler.set(a[0],a[1],a[2]));
      joints[i+1].quaternion.copy(rest[i+1]).multiply(deltaRotation);
    }
  }
  function render(renderer,a){
    setRainbowTongueTarget(renderer);
    if(!loaded||!anchor.visible){renderedTip=null;return;}
    if(Math.abs(aspect-a)>.0001)layout(a);
    // Retract into the mouth as the teeth meet, keeping the original inertia.
    // The main.js render target resolution is not changed by this overlay.
    const pose=sampleChew();
    const retract=Math.max(0,Number(CHEW.tongueRetract)||0);
    const runBlend=clamp(pose.runBlend||0,0,1);
    const baseY=-1+2*TONGUE.bottom-2*retract*pose.closure;
    const followY=2*(pose.runJawY||0)*.75;
    // Preserve the loose-jaw follow, but bury the tongue root further while running.
    // The cap prevents upward jaw swing from lifting the root into view.
    const desiredY=baseY+followY-2*Math.max(0,TONGUE.runDrop)*runBlend;
    const rootCeiling=-1+2*Math.min(0,TONGUE.bottom)-2*Math.max(0,TONGUE.runRootMargin)*runBlend;
    anchor.position.y=Math.min(desiredY,rootCeiling);
    // Use the same current joint pose and root transform as the rendered tongue.
    overlay.updateMatrixWorld(true);
    if(tipSkin&&tipIndices.length){
      tipSum.set(0,0,0);
      for(const i of tipIndices){
        tipSkin.getVertexPosition(i,tipVertex);
        tipSkin.localToWorld(tipVertex);
        tipSum.add(tipVertex);
      }
      tipSum.multiplyScalar(1/tipIndices.length);
      renderedTip={x:tipSum.x,y:tipSum.y,aspect};
    }
    const autoClear=renderer.autoClear;
    try{
      // Clear depth only: the overlay must not erase the existing color buffer.
      renderer.autoClear=false;renderer.clearDepth();renderer.render(overlay,view);
    }finally{renderer.autoClear=autoClear;}
  }
  return {update,render,reset};
}
