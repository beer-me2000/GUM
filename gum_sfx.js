import { startupAudioDestination, registerStartupAudio, resumeStartupContext } from './startup_audio.js';
// CHEW — mouth sounds synced to jaw contact; impact sounds at actual world collision.
export const GUM_AUDIO={
  volume:2.0, chewVolume:.75, spitVolume:1.0, floorVolume:.80,
  biteThreshold:.84, rearmThreshold:.20,
  rateMin:.91, rateMax:1.09, floorRange:24, floorReference:3, floorRolloff:1.0,
};
const chewNames=Array.from({length:16},(_,i)=>`chew_${String(i+1).padStart(2,'0')}.wav`);
const names=['spit.wav','floor.wav',...chewNames];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),rand=(a,b)=>a+Math.random()*(b-a);
// Pure contact gate: trigger once per closing stroke, never while held open.
export function createBiteGate(onBite){
 let latched=false;
 return (pose,{active=true,chewing=true,biteDepth=1}={})=>{
  const depth=clamp(Number(biteDepth)||0,0,1),closure=Math.min(pose.upper,pose.lower);
  if(!active||depth<=.08){latched=false;return;}
  if(Math.max(pose.upper,pose.lower)<=depth*GUM_AUDIO.rearmThreshold)latched=false;
  if(closure>=depth*GUM_AUDIO.biteThreshold&&!latched){latched=true;if(chewing)onBite();}
 };
}
export function createGumAudio({camera,canvas,isActive,getOcclusion=()=>0}){
 let ctx,master,loading=false,loaded=false,muted=false,lastChew='',clock=0;
 const buffers=new Map(),playing=new Set();
 const active=()=>ctx?.state==='running'&&!muted&&!document.hidden&&isActive();
 function set(param,v,instant=false){if(instant)param.value=v;else param.setTargetAtTime(v,ctx.currentTime,.04);}
 async function load(name){try{const r=await fetch(new URL('./gum_audio/'+name.replace(/\.wav$/,'.flac'),import.meta.url));if(!r.ok)throw Error(r.status);buffers.set(name,await ctx.decodeAudioData(await r.arrayBuffer()));}catch(e){console.warn('CHEW gum audio:',name,e);}}
 async function unlock(){try{
   if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ctx=new AC();master=ctx.createGain();master.gain.value=0;const comp=ctx.createDynamicsCompressor();comp.threshold.value=-10;comp.ratio.value=3;master.connect(comp).connect(startupAudioDestination(ctx));}
   resumeStartupContext(ctx);
   if(loading||loaded)return;loading=true;
   for(let i=0;i<names.length;i+=6)await Promise.all(names.slice(i,i+6).map(load));
   loaded=true;loading=false;
 }catch(e){loading=false;console.warn('CHEW gum audio unlock:',e);}}
 canvas.addEventListener('pointerdown',unlock);canvas.addEventListener('click',unlock);
 function dispose(v){if(!playing.delete(v))return;for(const n of v.nodes)try{n.disconnect();}catch{}}
 function stop(v){try{v.src.stop();}catch{}dispose(v);}
 function clear(kind){for(const v of [...playing])if(!kind||v.kind===kind)stop(v);}
 window.addEventListener('keydown',e=>{if(e.code==='KeyV'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){muted=!muted;if(muted)clear();}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){clear();if(master)set(master.gain,0);}});
 function spatial(v,instant=false){
   const p=v.position,m=camera.matrixWorld.elements,dx=p.x-camera.position.x,dy=p.y-camera.position.y,dz=p.z-camera.position.z,d=Math.hypot(dx,dy,dz);
   const pan=clamp((dx*m[0]+dy*m[1]+dz*m[2])/Math.max(1,d),-1,1),ref=GUM_AUDIO.floorReference;
   const occ=clamp(getOcclusion(p)||0,0,1),edge=clamp((GUM_AUDIO.floorRange-d)/4,0,1);
   const gain=GUM_AUDIO.floorVolume*edge*ref/(ref+GUM_AUDIO.floorRolloff*Math.max(0,d-ref))*(1-.75*occ);
   set(v.gain.gain,gain,instant);set(v.pan.pan,pan,instant);set(v.filter.frequency,Math.max(900,10500-d*200)*(1-.65*occ),instant);
 }
 function play(name,kind,volume,position=null){if(!active()||!buffers.has(name))return false;
   const src=ctx.createBufferSource(),gain=ctx.createGain();src.buffer=buffers.get(name);src.playbackRate.value=kind==='chew'?rand(GUM_AUDIO.rateMin,GUM_AUDIO.rateMax):rand(.97,1.03);
   const v={src,gain,kind,position,nodes:[src,gain]};
   if(position){v.filter=ctx.createBiquadFilter();v.filter.type='lowpass';v.pan=ctx.createStereoPanner();v.nodes.push(v.filter,v.pan);src.connect(v.filter).connect(gain).connect(v.pan).connect(master);spatial(v,true);}
   else{gain.gain.value=volume;src.connect(gain).connect(master);}
   playing.add(v);src.onended=()=>dispose(v);src.start();return true;
 }
 function chew(){const available=chewNames.filter(n=>buffers.has(n)&&n!==lastChew);if(!available.length)return;const name=available[Math.floor(Math.random()*available.length)];if(play(name,'chew',GUM_AUDIO.chewVolume*rand(.83,1.12)))lastChew=name;}
 const gate=createBiteGate(chew);
 registerStartupAudio(unlock);
 return {
   update(dt,pose,options){gate(pose,options);if(!ctx)return;if(!active()){clear();set(master.gain,0);return;}set(master.gain,GUM_AUDIO.volume);if(!options.chewing)clear('chew');clock+=dt;if(clock>=.08){clock=0;for(const v of playing)if(v.position)spatial(v);}},
   spit(){clear('chew');play('spit.wav','spit',GUM_AUDIO.spitVolume);},
   land(position){play('floor.wav','floor',GUM_AUDIO.floorVolume,{x:position.x,y:position.y+.035,z:position.z});},
 };
}
