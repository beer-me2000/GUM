// Startup-only master attenuation. Each audio subsystem retains its own mix and mute.
const buses=new Map(), unlockers=new Set();
let level=0, animation=null, frame=0, listening=false;
const clamp=x=>Math.max(0,Math.min(1,Number(x)||0));
function apply(bus,force=false){
  const {ctx,node}=bus;
  if(ctx.state!=='running'){bus.last=null;return;}
  if(!force&&bus.last===level)return;
  const now=ctx.currentTime;
  node.gain.setTargetAtTime(level,now,force?.10:.018);
  bus.last=level;
}
function setLevel(value){level=clamp(value);for(const bus of buses.values())apply(bus);}
// Insert an independent gain after the subsystem's existing output/compressor.
export function startupAudioDestination(ctx){
  if(buses.has(ctx))return buses.get(ctx).node;
  const node=ctx.createGain();node.gain.value=0;node.connect(ctx.destination);
  const bus={ctx,node,last:null};buses.set(ctx,bus);
  ctx.addEventListener('statechange',()=>apply(bus,true));
  apply(bus,true);return node;
}
export function resumeStartupContext(ctx){
  // Do not wait for resume(): autoplay-blocked contexts can remain suspended
  // until the next user activation. Decoding/preloading can continue meanwhile.
  if(ctx.state!=='running'&&ctx.state!=='closed'){
    try{ctx.resume().catch(()=>{});}catch{}
  }
}
function invoke(unlock){try{Promise.resolve(unlock()).catch(e=>console.warn('CHEW startup audio:',e));}catch(e){console.warn('CHEW startup audio:',e);}}
export function registerStartupAudio(unlock){
  unlockers.add(unlock);
  if(!listening){
    listening=true;
    const retry=e=>{if(e.isTrusted&&!e.repeat)for(const fn of unlockers)invoke(fn);};
    window.addEventListener('pointerdown',retry,{capture:true,passive:true});
    window.addEventListener('pointerup',retry,{capture:true,passive:true});
    window.addEventListener('keydown',retry,true);
  }
  // Preload automatically; existing input listeners still work as before.
  invoke(unlock);
}
function tick(){
  frame=0;if(!animation)return;
  const p=animation.effect?.getComputedTiming().progress;
  if(animation.playState==='finished'){setLevel(1);animation=null;return;}
  if(p!=null)setLevel(p);
  frame=requestAnimationFrame(tick);
}
export function beginStartupAudioFade(blackFade){
  if(frame)cancelAnimationFrame(frame);
  animation=blackFade;setLevel(0);tick();
}
export function finishStartupAudioFade(){
  // The intro layer was removed (possibly early via a custom title duration).
  if(frame)cancelAnimationFrame(frame);frame=0;animation=null;setLevel(1);
}
