import * as THREE from 'three';
import { getGumHue, getGumGrade, getGumReference } from './gum_colors.js';
import { installGumHue } from './gum_hue_shader.js';
import { POP_RECTS } from './pop_frames.js';
import { getTongueTip } from './tongue.js';
import { createBubbleAudio } from './bubble_sfx.js';

// Rendered source: 1920x1080, 64 frames. Tune these values without touching main.js.
const FPS=24, POP_FRAME=27, END_FRAME=40;
const BASE_SCALE=1.0, PEAK_SCALE=2.5; // PNG-only enlargement at maximum inflation
export const BUBBLE={prepare:.34,shapeTime:.25,inflate:(POP_FRAME-1)/FPS,deflate:.65,
  burst:(END_FRAME-POP_FRAME+1)/FPS,returnTime:.52,shapeStage:5,shapeWidth:.44,shapeHeight:.34,
  minGumOpacity:.40,tipOverlap:.055,seatHeightFactor:.30,
  minRadius:262/1080*BASE_SCALE,maxRadius:664/1080*PEAK_SCALE,centerY:.10,visualFPS:FPS};
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const ramp=(x,a,b)=>smooth((x-a)/Math.max(1e-6,b-a));
// Anchor the gum on the distal tongue surface, with the lower portion overlapping it.
export function bubbleSeat(aspect,morph=1){
  const tip=getTongueTip(aspect);
  const h=.46+(BUBBLE.shapeHeight-.46)*clamp(morph);
  return tip?{x:tip.x,y:tip.y+h*BUBBLE.seatHeightFactor-BUBBLE.tipOverlap}:{x:0,y:BUBBLE.centerY};
}
// Same frame always has the same scale, including reverse playback.
function scaleForFrame(frame){
  const t=frame<POP_FRAME
    ? smooth((frame-1)/Math.max(1,POP_FRAME-2))
    : 1-smooth((frame-POP_FRAME)/Math.max(1,END_FRAME-POP_FRAME));
  return BASE_SCALE+(PEAK_SCALE-BASE_SCALE)*t;
}
export function createBubbleMotion(onPop=()=>{}){
  let phase='idle',elapsed=0,amount=0,travel=0,morph=0,from=0,returnTravel=0,returnMorph=0;
  function enter(p){phase=p;elapsed=0;}
  function cancel(){enter('idle');amount=travel=morph=from=returnTravel=returnMorph=0;}
  function start(){if(phase!=='idle')return false;enter('prepare');return true;}
  function beginReturn(){returnTravel=travel;returnMorph=morph;amount=0;enter('return');}
  function update(dt,{held=false,active=true}={}){
    if(!active){cancel();return;}
    if(phase==='idle')return;
    elapsed+=clamp(Number(dt)||0,0,.05);
    if(phase==='prepare'){
      travel=smooth(elapsed/BUBBLE.prepare);
      if(!held)beginReturn();
      else if(elapsed>=BUBBLE.prepare){travel=1;enter('shape');}
    }else if(phase==='shape'){
      morph=smooth(elapsed/BUBBLE.shapeTime);
      if(!held)beginReturn();
      else if(elapsed>=BUBBLE.shapeTime){morph=1;enter('inflate');}
    }else if(phase==='inflate'){
      amount=clamp(elapsed/BUBBLE.inflate);
      if(amount>=1){enter('burst');onPop();}
      else if(!held){from=amount;enter('deflate');}
    }else if(phase==='deflate'){
      amount=from*(1-smooth(elapsed/(BUBBLE.deflate*Math.max(.25,from))));
      if(amount<=0)beginReturn();
    }else if(phase==='burst'){
      if(elapsed>=BUBBLE.burst)beginReturn();
    }else if(phase==='return'){
      // Undo the compressed shape before moving back to the tooth seat.
      const shapeDuration=BUBBLE.returnTime*.46*returnMorph;
      const moveDuration=BUBBLE.returnTime*.54*Math.max(.15,returnTravel);
      morph=returnMorph*(1-smooth(elapsed/Math.max(.0001,shapeDuration)));
      travel=returnTravel*(1-smooth((elapsed-shapeDuration)/moveDuration));
      if(elapsed>=shapeDuration+moveDuration)cancel();
    }
  }
  function sample(){
    const active=phase!=='idle';
    const burst=phase==='burst'?clamp(elapsed/BUBBLE.burst):0;
    let frame=1,bubbleOpacity=0,gumOpacity=1,hideScale=1,hideCenter=0;
    if(phase==='inflate'||phase==='deflate'){
      frame=Math.min(POP_FRAME-1,1+Math.floor(amount*(POP_FRAME-1)+1e-6));
      bubbleOpacity=ramp(amount,0,.12);
      gumOpacity=1-(1-BUBBLE.minGumOpacity)*ramp(amount,0,.18);
    }else if(phase==='burst'){
      frame=Math.min(END_FRAME,POP_FRAME+Math.floor(elapsed*FPS+1e-6));
      bubbleOpacity=1;
      // The original compressed gum reappears on rupture, in front of the membrane.
      gumOpacity=BUBBLE.minGumOpacity+(1-BUBBLE.minGumOpacity)*ramp(elapsed,0,2/FPS);
      // Retain the actual tear frames, then tuck the last fragment behind the gum.
      hideCenter=ramp(elapsed,2/FPS,(END_FRAME-POP_FRAME)/FPS);
      hideScale=1-.94*hideCenter;
    }
    const membrane=bubbleOpacity>.001;
    return {active,phase,amount,burst,frame,membrane,bubbleOpacity,gumOpacity,travel,morph,hideScale,hideCenter,tonguePush:.45*travel};
  }
  return {start,update,sample,cancel};
}

// Same public interface as the old procedural bubble; cityTarget is intentionally unused.
export function createBubble(renderer,cityTarget){
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.01,10);
  camera.position.z=2;
  const hue={value:0},grade={value:new THREE.Vector3(1,1,0)},reference={value:0};
  const material=new THREE.MeshBasicMaterial({transparent:true,depthTest:false,depthWrite:false,toneMapped:false});
  installGumHue(material,hue,null,null,grade,reference);
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);mesh.frustumCulled=false;scene.add(mesh);
  const textures=Array(END_FRAME).fill(null),loader=new THREE.TextureLoader(),size=new THREE.Vector2();
  let loaded=false,failed=false;
  Promise.all(textures.map(async(_,i)=>{
    const name=String(i+1).padStart(4,'0');
    const t=await loader.loadAsync(new URL(`./pop_frames/${name}.webp`,import.meta.url).href);
    t.colorSpace=THREE.SRGBColorSpace;t.minFilter=t.magFilter=THREE.LinearFilter;t.generateMipmaps=false;
    textures[i]=t;
  })).then(()=>{loaded=true;}).catch(e=>{failed=true;console.error('CHEW pop frames failed to load',e);});
  const sound=createBubbleAudio(renderer.domElement);
  const motion=createBubbleMotion(sound.pop);
  function unlock(){sound.unlock();}
  function update(dt,opts){motion.update(dt,opts);const p=motion.sample();sound.update(p.phase==='inflate',p.amount);if(opts?.active===false)sound.cancel();}
  function cancel(){motion.cancel();sound.cancel();}
  function render(){
    const p=motion.sample(),texture=textures[p.frame-1];
    if(!p.membrane||p.bubbleOpacity<=0||!texture)return;
    hue.value=getGumHue();getGumGrade(undefined,grade.value);reference.value=getGumReference();
    renderer.getDrawingBufferSize(size);const aspect=size.x/Math.max(1,size.y);
    camera.left=-aspect;camera.right=aspect;camera.updateProjectionMatrix();
    const [x,y,w,h]=POP_RECTS[p.frame-1];
    const scale=scaleForFrame(p.frame)*p.hideScale;
    // Rebuild the exact original frame coordinates after lossless alpha cropping.
    // The rendered first frame's center aligns with gum.js's existing destination.
    const seat=bubbleSeat(aspect,p.morph);
    mesh.position.set(seat.x+2*(x+w/2-962)/1080*scale*(1-p.hideCenter),seat.y-2*(y+h/2-537.5)/1080*scale*(1-p.hideCenter),0);
    mesh.scale.set(w/1080*scale,h/1080*scale,1);
    if(material.map!==texture){const first=!material.map;material.map=texture;if(first)material.needsUpdate=true;}
    material.opacity=p.bubbleOpacity;
    const old=renderer.autoClear;try{renderer.autoClear=false;renderer.render(scene,camera);}finally{renderer.autoClear=old;}
  }
  return {start(){if(!loaded)return false;const ok=motion.start();if(ok)unlock();return ok;},sample:motion.sample,update,cancel,render,
    get ready(){return loaded;},get failed(){return failed;}};
}
