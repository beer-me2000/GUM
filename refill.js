import * as THREE from 'three';
import { REFILL, FRAME_RECTS } from './refill_frames.js';
import { getRefillGumHue, getRefillGumGrade, getRefillGumReference, requestNewGumColor, commitNewGumColor, cancelNewGumColor } from './gum_colors.js';
import { createRefillAudio } from './refill_sfx.js';
import { installGumHue } from './gum_hue_shader.js';
import { setRainbowRefillMask } from './rainbow.js';
export { REFILL };
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
// Screen-space fit, bottom/right anchored so the wrist always exits the viewport.
export function refillLayout(aspect){
  const baseW=Math.min(REFILL.scale*1280/720/aspect,1.22),baseH=baseW*aspect/(1280/720);
  const w=baseW*.98,h=baseH*.98;
  return {x:1-w+w*38/1280,y:1-h+h*54/720,w,h};
}
export function createRefillMotion(commit,audio=null){
  let elapsed=-1,committed=false;
  const duration=REFILL.frames/REFILL.fps;
  function finishCanceled(){ elapsed=-1; committed=false; cancelNewGumColor(); audio?.cancel(); }
  function sample(){
    const active=elapsed>=0;
    const frame=active?Math.min(REFILL.frames-1,Math.floor(elapsed*REFILL.fps+1e-6)):0;
    return {active,frame,committed:active&&committed,
      handoff:active&&committed?smooth((elapsed-REFILL.releaseFrame/REFILL.fps)/REFILL.settleSeconds):1,
      tonguePush:active?.38*Math.sin(Math.PI*clamp(elapsed/duration,0,1)):0};
  }
  return {start(){if(elapsed>=0)return false;requestNewGumColor();elapsed=0;committed=false;audio?.start();return true;},
    update(dt,active=true){
      if(!active){finishCanceled();return;}
      if(elapsed<0)return;
      elapsed+=Math.max(0,Math.min(.05,Number(dt)||0));
      if(!committed&&elapsed+1e-7>=REFILL.releaseFrame/REFILL.fps){
        if(!commit()){finishCanceled();return;}commitNewGumColor();committed=true;
      }
      audio?.advance(elapsed*REFILL.fps);
      if(elapsed>=duration){elapsed=-1;committed=false;audio?.finish();}
    },sample,cancel(){finishCanceled();}};
}
export function createRefill(renderer,commit){
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.01,10);camera.position.z=2;
  const hue={value:0},grade={value:new THREE.Vector3(1,1,0)},mask={value:null},hasMask={value:0},reference={value:0};
  const mat=new THREE.MeshBasicMaterial({transparent:true,depthTest:false,depthWrite:false,toneMapped:false});
  installGumHue(mat,hue,mask,hasMask,grade,reference);
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);quad.frustumCulled=false;scene.add(quad);
  const textures=Array(REFILL.frames).fill(null),masks=Array(REFILL.frames).fill(null),loader=new THREE.TextureLoader(),size=new THREE.Vector2();
  const motion=createRefillMotion(commit,createRefillAudio(renderer.domElement,REFILL));
  const maskImages=Array(REFILL.frames).fill(null);
  // Shader samples only .r. The supplied masks are opaque grayscale without a color profile.
  // R8 retains every 8-bit sample; reverse rows to match TextureLoader's flipY=true.
  // Keep the original HTMLImageElement for the rainbow silhouette, and fall back to RGBA on failure.
  const maskCanvas=document.createElement('canvas');
  function compactMask(original){
    let compact=null;
    try{
      const {width:w,height:h}=original.image;
      maskCanvas.width=w;maskCanvas.height=h;
      const ctx=maskCanvas.getContext('2d',{willReadFrequently:true});
      if(!ctx)throw new Error('No 2D mask context');
      ctx.drawImage(original.image,0,0);
      const rgba=ctx.getImageData(0,0,w,h).data,red=new Uint8Array(w*h);
      for(let y=0;y<h;y++){
        const dst=(h-1-y)*w,src=y*w*4;
        for(let x=0;x<w;x++)red[dst+x]=rgba[src+4*x];
      }
      compact=new THREE.DataTexture(red,w,h,THREE.RedFormat,THREE.UnsignedByteType);
      compact.colorSpace=THREE.NoColorSpace;compact.minFilter=compact.magFilter=THREE.LinearFilter;
      compact.generateMipmaps=false;compact.flipY=false;compact.unpackAlignment=1;compact.needsUpdate=true;
      renderer.initTexture?.(compact);
      return compact;
    }catch(e){
      compact?.dispose();
      console.warn('CHEW R8 mask fallback:',e);renderer.initTexture?.(original);return original;
    }finally{maskCanvas.width=maskCanvas.height=1;}
  }
  let loaded=false,failed=false,preparation=null;
  // Prefetch at low priority, but keep frame extraction/GPU upload out of the
  // world startup critical path. Store failures until prepare() consumes them.
  const videoDownload=fetch(new URL('./refill.webm',import.meta.url),{priority:'low'})
    .then(response=>{
      if(!response.ok)throw new Error(`Refill video HTTP ${response.status}`);
      return response.blob();
    }).then(blob=>{
      console.info(`[GUM] Refill video fetched: ${(performance.now()/1000).toFixed(2)} s from navigation`);
      return {blob};
    },error=>({error}));
  const yieldToBrowser=()=>new Promise(resolve=>setTimeout(resolve,0));
  // Decode the same exact 12 fps samples; the game clock still selects frames.
  function videoEvent(video,event,action,timeout=90000){
    return new Promise((resolve,reject)=>{
      let timer;
      const clean=()=>{clearTimeout(timer);video.removeEventListener(event,done);video.removeEventListener('error',fail);};
      const done=()=>{clean();resolve();};
      const fail=()=>{clean();reject(new Error(`Refill video ${event}: ${video.error?.message||'decode/load failed'}`));};
      timer=setTimeout(()=>{clean();reject(new Error(`Refill video ${event} timed out`));},timeout);
      video.addEventListener(event,done,{once:true});
      video.addEventListener('error',fail,{once:true});
      try{action();}catch(e){clean();reject(e);}
    });
  }
  async function loadVideoFrames(){
    const video=document.createElement('video');
    video.preload='auto';video.muted=true;video.playsInline=true;
    const probe=document.createElement('canvas');probe.width=probe.height=1;
    const probeCtx=probe.getContext('2d',{willReadFrequently:true});
    if(!probeCtx)throw new Error('Refill video canvas unavailable');
    let objectURL=null;
    try{
      // Fetch exactly once; seeking the local Blob cannot re-download ranges.
      const result=await videoDownload;
      if(result.error)throw result.error;
      objectURL=URL.createObjectURL(result.blob);
      await videoEvent(video,'loadeddata',()=>{video.src=objectURL;video.load();});
      if(video.videoWidth!==2560||video.videoHeight!==1440||
          Math.abs(video.duration-REFILL.frames/REFILL.fps)>.09)
        throw new Error('Unexpected refill video dimensions/duration');
      // Frame zero is transparent. Detect decoders that discard the VP9 alpha plane.
      probeCtx.clearRect(0,0,1,1);
      probeCtx.drawImage(video,0,0,1,1);
      if(probeCtx.getImageData(0,0,1,1).data[3]>8)
        throw new Error('This browser did not decode transparent WebM alpha');
      for(let i=0;i<REFILL.frames;i++){
        const rect=FRAME_RECTS[i];if(!rect)continue;
        // Seek into the center of the exact source-frame interval (not a boundary).
        await videoEvent(video,'seeked',()=>{video.currentTime=(i+.5)/REFILL.fps;});
        const [x,y,w,h]=rect,scale=video.videoWidth/1280;
        const canvas=document.createElement('canvas');
        canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
        const ctx=canvas.getContext('2d',{alpha:true});
        if(!ctx)throw new Error('Refill frame canvas unavailable');
        ctx.imageSmoothingEnabled=false;
        // Preserve original crop coordinates, including any transparent padding
        // outside the video canvas, so the existing mask UVs remain registered.
        const sx=Math.round(x*scale),sy=Math.round(y*scale);
        const sw=Math.min(canvas.width,video.videoWidth-sx),sh=Math.min(canvas.height,video.videoHeight-sy);
        if(sw>0&&sh>0)ctx.drawImage(video,sx,sy,sw,sh,0,0,sw,sh);
        if(i===10){
          probeCtx.clearRect(0,0,1,1);probeCtx.drawImage(canvas,0,0,1,1);
          if(probeCtx.getImageData(0,0,1,1).data[3]<8)throw new Error('Refill video decoded a blank hand frame');
        }
        const t=new THREE.CanvasTexture(canvas);
        t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearFilter;t.generateMipmaps=false;
        textures[i]=t;renderer.initTexture?.(t);
        // Allow input/render tasks between frame uploads.
        await yieldToBrowser();
      }
    }finally{
      video.pause();video.removeAttribute('src');video.load();if(objectURL)URL.revokeObjectURL(objectURL);
    }
  }
  async function loadMask(rect,i){
    if(!rect||i>15)return;
    const name=String(i).padStart(2,'0');
    const m=await loader.loadAsync(new URL(`./refill_masks/${name}.png`,import.meta.url).href);
    m.colorSpace=THREE.NoColorSpace;m.magFilter=THREE.LinearFilter;m.minFilter=THREE.LinearFilter;m.generateMipmaps=false;
    // Full-resolution original mask, identical normalized UVs to the 2x video crop.
    if(m.image.width!==Math.round(rect[2]*4)||m.image.height!==Math.round(rect[3]*4))
      throw new Error('Mask dimensions do not match original frame '+i);
    maskImages[i]=m.image;masks[i]=compactMask(m);
    await yieldToBrowser();
  }
  async function loadMasks(){
    // Bound full-resolution canvas readbacks/uploads rather than burst 15 at once.
    for(let i=0;i<FRAME_RECTS.length;i+=2){
      await Promise.all(FRAME_RECTS.slice(i,i+2).map((rect,j)=>loadMask(rect,i+j)));
    }
  }
  function prepare(){
    if(preparation)return preparation;
    const startedAt=performance.now();
    performance.mark('gum-refill-prepare-start');
    console.info(`[GUM] Refill background preparation started: ${(startedAt/1000).toFixed(2)} s from navigation`);
    preparation=Promise.all([
      loadVideoFrames().then(()=>console.info(`[GUM] Refill frame extraction/upload done: ${(performance.now()/1000).toFixed(2)} s from navigation`)),
      loadMasks().then(()=>console.info(`[GUM] Refill masks ready: ${(performance.now()/1000).toFixed(2)} s from navigation`))
    ]).then(()=>{
      loaded=true;performance.mark('gum-refill-ready');
      performance.measure('gum-refill-background','gum-refill-prepare-start','gum-refill-ready');
      console.info(`[GUM] Refill assets ready: ${(performance.now()/1000).toFixed(2)} s from navigation; background ${( (performance.now()-startedAt)/1000).toFixed(2)} s`);
      return true;
    }).catch(e=>{failed=true;console.error('CHEW refill video failed to load',e);return false;});
    return preparation;
  }
  function render(){
    const p=motion.sample();if(!p.active||!textures[p.frame]){setRainbowRefillMask(null);return;}
    renderer.getDrawingBufferSize(size);const fit=refillLayout(size.x/Math.max(1,size.y));
    const [x,y,w,h]=FRAME_RECTS[p.frame];
    const dx=fit.x+fit.w*x/1280,dy=fit.y+fit.h*y/720,dw=fit.w*w/1280,dh=fit.h*h/720;
    quad.position.set(2*(dx+dw/2)-1,1-2*(dy+dh/2),0);quad.scale.set(dw,dh,1);
    if(mat.map!==textures[p.frame]){const first=!mat.map;mat.map=textures[p.frame];if(first)mat.needsUpdate=true;}
    mask.value=masks[p.frame]||textures[p.frame];
    hasMask.value=masks[p.frame]?1:0;
    hue.value=getRefillGumHue(); getRefillGumGrade(grade.value); reference.value=getRefillGumReference();
    // Use the actual tracked gum mask, not a guessed hand coordinate.
    if(reference.value>4.5&&masks[p.frame]&&!p.committed){
      setRainbowRefillMask(maskImages[p.frame],renderer.domElement.getBoundingClientRect(),{dx,dy,dw,dh});
    }else setRainbowRefillMask(null);
    const old=renderer.autoClear;try{renderer.autoClear=false;renderer.render(scene,camera);}finally{renderer.autoClear=old;}
  }
  return {prepare,start:()=>loaded&&motion.start(),update:motion.update,sample:motion.sample,cancel:motion.cancel,render,
    get ready(){return loaded;},get failed(){return failed;}};
}
