import * as THREE from 'three';
import { syncRainbowFrame, getRainbowChewSpeed } from './rainbow.js';

// Jaw artwork uses a 1920x1080 reference frame, extended to 2240x1080.
// Values are offsets as a fraction of the screen height, not source pixels.
export const MOUTH = {
  width: 1.0,          // uniform scale relative to viewport cover size
  upperOpen: .32,      // move the upper jaw upward
  lowerOpen: .30,      // move the lower jaw downward
  chewLateral: .030,   // side-to-side jaw slide, fraction of screen width
  chewTilt: .060,      // lower-jaw roll while chewing, radians
  upperCounter: .22,   // how much the upper jaw counter-shifts/tilts
  runUpperFollow: .10, // same direction, one tenth of lower jaw motion
  runRattleY: .105,   // smooth vertical swing, fraction of screen height
  runRattleFollow: 16, // position follow rate; lower = more inertial lag
  runRattleX: .004,   // minor side play
  runRattleTilt: .035, // gentle alternating roll, radians
};
// Automatic chewing. No image rescaling or additional filtering.
export const CHEW = {
  enabled: true,
  cycleSeconds: 1.4,    // approximate duration of one bite, including pause
  biteDepth: 1.0,      // 1 = return to original closed-mouth artwork position
  tongueRetract: .16,  // downward travel as a fraction of viewport height
  runHoldOpen: true,   // when sprinting, keep the mouth open instead of chewing shut
  sprintThreshold: .35, // fallback for older main.js versions
  runOpenSeconds: .32, // ease from current pose to fully open
};
// Full-resolution, final-screen shading; no extra pixelation or image edits.
export const VIGNETTE = {
  enabled: true,
  strength: .68,       // maximum shadow strength when the mouth is fully closed
  innerRadius: .46,    // central clear area (normalized elliptical radius)
  outerRadius: 1.24,   // larger = softer, more gradual falloff
  tint: [0.055, 0.016, 0.022], // near-black, subtle warm mouth shadow (display RGB)
  minStrength: 0.0,    // fully open mouth can fade all the way to zero vignette
};
const clamp01 = v => Math.max(0, Math.min(1, v));
const ease = v => { v=clamp01(v); return clamp01(v*v*v*(v*(v*6-15)+10)); };
// One shared pose for jaw, tongue and vignette. Advance only on simulation updates.
const runtime={mode:'idle',phase:0,elapsed:0,upper:0,lower:0,fromUpper:0,fromLower:0,lateral:0,tilt:0,latVel:0,tiltVel:0,time:0,runJawY:0,runGait:0,runBlend:0};
function transition(mode){
  runtime.mode=mode;runtime.elapsed=0;
  runtime.fromUpper=runtime.upper;runtime.fromLower=runtime.lower;
}
function cyclePose(seconds,duration){
  const factors=[1,.92,1.08];
  let cycleTime=(seconds/duration)%3,i=0;
  while(i<2&&cycleTime>=factors[i]){cycleTime-=factors[i];i++;}
  const p=clamp01(cycleTime/factors[i]);
  const depth=clamp01(CHEW.biteDepth);
  function stroke(start,contact,release,end){
    if(p<=start||p>=end)return 0;
    if(p<contact)return ease((p-start)/(contact-start))*depth;
    if(p<=release)return depth;
    return (1-ease((p-release)/(end-release)))*depth;
  }
  return {upper:stroke(.30,.55,.64,.87),lower:stroke(.24,.55,.64,.92)};
}

function chewOrbit(seconds,duration,closure){
  const p=((seconds/Math.max(.001,duration))%3+3)%3;
  const local=p<1?p:(p<1.92?p-1:p-1.92);
  const norm=p<1?local/1:((p<1.92)?local/.92:local/1.08);
  const orbitPhase=norm*Math.PI*2;
  const engage=ease(clamp01((closure-.08)/.92));
  // Slight asymmetry keeps it from looking like a clean mechanical ellipse.
  const x=Math.sin(orbitPhase-.35)*engage*MOUTH.chewLateral + Math.sin(orbitPhase*2+.6)*engage*MOUTH.chewLateral*.16;
  const tilt=Math.sin(orbitPhase-.15)*engage*MOUTH.chewTilt + Math.sin(orbitPhase*2-.5)*engage*MOUTH.chewTilt*.12;
  return {x,tilt};
}
function spring(current,velocity,target,stiffness,damping,dt){
  const a=(target-current)*stiffness-velocity*damping;
  velocity+=a*dt;
  current+=velocity*dt;
  return [current,velocity];
}
export function setChewMotionState({dt=0,sprinting,sprintBlend=0,bobBlend=0,walkPhase=0,grounded=true,active=true}={}){
  dt=Math.max(0,Math.min(.05,Number(dt)||0));
  const r=runtime;
  r.time+=dt;
  if(!active||!CHEW.enabled){
    Object.assign(r,{mode:'idle',phase:0,elapsed:0,upper:0,lower:0,fromUpper:0,fromLower:0,lateral:0,tilt:0,latVel:0,tiltVel:0,runJawY:0,runGait:0,runBlend:0});return;
  }
  const running=CHEW.runHoldOpen&&(typeof sprinting==='boolean'?sprinting:sprintBlend>=CHEW.sprintThreshold);
  const duration=Math.max(.25,Number(CHEW.cycleSeconds)||1.4);
  r.runBlend+=((running?1:0)-r.runBlend)*(1-Math.exp(-14*dt));
  if(running){
    if(r.mode!=='run'){transition('run');}
    // Freeze chewing and open from the current pose.
    r.elapsed+=dt;
    const e=ease(r.elapsed/Math.max(.05,Number(CHEW.runOpenSeconds)||.32));
    r.upper=r.fromUpper*(1-e);r.lower=r.fromLower*(1-e);
    // A loose hanging mandible follows the gait in broad, continuous arcs.
    // One swing per gait cycle; no impact impulses or high-frequency rebounds.
    const gait=clamp01(Number(bobBlend)||0);
    const speed=clamp01(Number(sprintBlend)||0);
    const blend=1-Math.exp(-7*dt);
    r.runGait+=((grounded?gait*speed:0)-r.runGait)*blend;
    const phase=Number(walkPhase)||0;
    const amp=r.runGait*e;
    const swing=Math.sin(phase-.65);
    const targetY=MOUTH.runRattleY*amp*(.77*swing+.12);
    const follow=1-Math.exp(-Math.max(1,MOUTH.runRattleFollow)*dt);
    r.runJawY+=(targetY-r.runJawY)*follow;
    const targetX=MOUTH.runRattleX*amp*Math.sin(phase*.5-.45);
    const targetTilt=MOUTH.runRattleTilt*amp*Math.sin(phase*.5-.85);
    r.lateral+=(targetX-r.lateral)*follow;
    r.tilt+=(targetTilt-r.tilt)*follow;
    r.latVel=r.tiltVel=0;
    return;
  }
  r.runGait*=Math.exp(-7*dt);
  r.runJawY*=Math.exp(-8*dt);
  if(Math.abs(r.runJawY)<.00001)r.runJawY=0;
  if(r.mode==='run'){transition('resume');return;}
  // Scale the chewing clock, not the running, refill or bubble clock.
  // Keeping the base cycle length preserves phase when the gum changes.
  const chewSpeed=getRainbowChewSpeed(),chewDt=dt*chewSpeed;
  if(r.mode==='resume'){
    // Start a fresh closing stroke immediately.
    r.elapsed+=chewDt;
    const closeTime=.31*duration,delay=.06*duration;
    const depth=clamp01(CHEW.biteDepth);
    r.lower=r.fromLower+(depth-r.fromLower)*ease(r.elapsed/closeTime);
    r.upper=r.fromUpper+(depth-r.fromUpper)*ease((r.elapsed-delay)/(closeTime-delay));
    if(r.elapsed>=closeTime){
      r.phase=.55*duration+(r.elapsed-closeTime);r.mode='chew';
      Object.assign(r,cyclePose(r.phase,duration));
    }
  }else{
    if(r.mode==='idle'){r.mode='chew';r.phase=0;}
    r.phase=(r.phase+chewDt)%(3*duration);
    Object.assign(r,cyclePose(r.phase,duration));
  }
  const orbit=chewOrbit(r.phase,duration,Math.max(r.upper,r.lower));
  // Substep the faster spring so long frames cannot destabilize the jaw.
  const steps=chewSpeed===1?1:Math.max(1,Math.ceil(chewDt/.02));
  const h=chewDt/steps;
  for(let i=0;i<steps;i++){
    [r.lateral,r.latVel]=spring(r.lateral,r.latVel,orbit.x,160,20,h);
    [r.tilt,r.tiltVel]=spring(r.tilt,r.tiltVel,orbit.tilt,130,18,h);
  }
}
export function sampleChew(){
  const {upper,lower,lateral,tilt,runJawY,runBlend}=runtime;
  // Blend the chewing counter-motion into the same-direction sprint motion.
  const ratio=-MOUTH.upperCounter+(MOUTH.runUpperFollow+MOUTH.upperCounter)*runBlend;
  return {
    upper,lower,closure:Math.max(upper,lower),
    lowerX:lateral,
    upperX:lateral*ratio,
    lowerTilt:tilt,
    upperTilt:tilt*ratio,
    runJawY,runBlend,upperRunJawY:runJawY*MOUTH.runUpperFollow,
  };
}
export function createMouth(){
  const scene=new THREE.Scene();
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,.01,10);
  camera.position.z=2;
  const loader=new THREE.TextureLoader();
  const geometry=new THREE.PlaneGeometry(2,2);
  function jaw(url,order){
    const material=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,depthTest:false,toneMapped:false});
    const mesh=new THREE.Mesh(geometry,material);
    mesh.renderOrder=order;mesh.frustumCulled=false;mesh.visible=false;
    scene.add(mesh);
    loader.load(url,t=>{
      t.colorSpace=THREE.SRGBColorSpace;
      // Ordinary image sampling at the native output size; no pixelation pass.
      t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearFilter;t.generateMipmaps=false;
      material.map=t;material.needsUpdate=true;mesh.visible=true;
    },undefined,e=>console.error('Mouth texture failed:',url,e));
    return mesh;
  }
  const upper=jaw('./mouth_upper.webp',0),lower=jaw('./mouth_lower.webp',1);
  let extraUpper=0,extraLower=0;
  function setOpening(upperOffset=0,lowerOffset=0){
    extraUpper=Number.isFinite(upperOffset)?upperOffset:0;
    extraLower=Number.isFinite(lowerOffset)?lowerOffset:0;
  }
  const viewport=new THREE.Vector2();
  function render(renderer){
    if(!upper.visible&&!lower.visible)return;
    renderer.getDrawingBufferSize(viewport);
    const aspect=viewport.x/Math.max(1,viewport.y),sourceAspect=1920/1080;
    // Fit the original 1920x1080 artwork, then add the authored horizontal extensions.
    // Both new images represent 2240x1080 (160px added to each side).
    const sx=Math.max(1,sourceAspect/aspect)*MOUTH.width*(2240/1920);
    const sy=Math.max(1,aspect/sourceAspect)*MOUTH.width;
    upper.scale.set(sx,sy,1);lower.scale.set(sx,sy,1);
    const pose=sampleChew();
    upper.position.x=2*aspect*pose.upperX;
    lower.position.x=2*aspect*pose.lowerX;
    upper.position.y=2*(MOUTH.upperOpen+extraUpper)*(1-pose.upper)+2*pose.upperRunJawY;
    lower.position.y=-2*(MOUTH.lowerOpen+extraLower)*(1-pose.lower)+2*pose.runJawY;
    upper.rotation.z=pose.upperTilt;
    lower.rotation.z=pose.lowerTilt;
    const old=renderer.autoClear;
    try{renderer.autoClear=false;renderer.render(scene,camera);}
    finally{renderer.autoClear=old;}
  }
  const vignetteScene=new THREE.Scene();
  const vignetteMaterial=new THREE.ShaderMaterial({
    uniforms:{
      uStrength:{value:VIGNETTE.strength},
      uInner:{value:VIGNETTE.innerRadius},
      uOuter:{value:VIGNETTE.outerRadius},
      uTint:{value:new THREE.Vector3(...VIGNETTE.tint)},
    },
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}`,
    fragmentShader:`varying vec2 vUv;
      uniform float uStrength,uInner,uOuter;
      uniform vec3 uTint;
      void main(){
        vec2 p=vUv*2.0-1.0;
        float r=length(p*vec2(1.0,1.08));
        float a=smoothstep(uInner,uOuter,r)*uStrength;
        gl_FragColor=vec4(uTint,a);
      }`,
    transparent:true,depthWrite:false,depthTest:false,toneMapped:false,
  });
  const vignetteQuad=new THREE.Mesh(geometry,vignetteMaterial);
  vignetteQuad.frustumCulled=false;vignetteScene.add(vignetteQuad);
  // Called after the tongue is composited, never in overhead map mode.
  function renderVignette(renderer){
    try{
    if(!VIGNETTE.enabled||VIGNETTE.strength<=0)return;
    const u=vignetteMaterial.uniforms;
    const pose = sampleChew();
    const dynamicStrength = VIGNETTE.minStrength + (clamp01(VIGNETTE.strength) - VIGNETTE.minStrength) * clamp01(pose.closure);
    u.uStrength.value=clamp01(dynamicStrength);
    u.uInner.value=Math.max(0,VIGNETTE.innerRadius);
    u.uOuter.value=Math.max(u.uInner.value+.001,VIGNETTE.outerRadius);
    u.uTint.value.set(...VIGNETTE.tint);
    const old=renderer.autoClear;
    try{renderer.autoClear=false;renderer.render(vignetteScene,camera);}
    finally{renderer.autoClear=old;}
    }finally{syncRainbowFrame(renderer);}
  }
  return {render,setOpening,renderVignette};
}
