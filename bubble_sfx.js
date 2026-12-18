import { startupAudioDestination, registerStartupAudio, resumeStartupContext } from './startup_audio.js';
// Recorded bubblegum Foley. Change the three gains here, not in bubble.js.
export const BUBBLE_AUDIO={volume:1,blowVolume:.75,popVolume:.55};
const names=['blow','pop'];
export function createBubbleAudio(canvas){
  let ctx,master,loading=null,muted=false,air=null;
  const buffers=new Map(),pops=new Set();
  const files=new Map(names.map(name=>[name,fetch(new URL(`./bubble_audio/bubble_${name}.flac`,import.meta.url)).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer();}).catch(e=>{console.warn('CHEW bubble audio fetch:',name,e);return null;})]));
  function unlock(){
    try{
      if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ctx=new AC();master=ctx.createGain();master.gain.value=Math.max(0,BUBBLE_AUDIO.volume);master.connect(startupAudioDestination(ctx));}
      resumeStartupContext(ctx);
      if(!loading)loading=Promise.all(names.map(async name=>{try{const data=await files.get(name);if(data)buffers.set(name,await ctx.decodeAudioData(data));}catch(e){console.warn('CHEW bubble audio decode:',name,e);}}));
    }catch(e){console.warn('CHEW bubble audio unlock:',e);}
  }
  function dispose(v){v.src.disconnect();v.gain.disconnect();}
  function stopAir(immediate=false){
    if(!air)return;const v=air;air=null;const now=ctx.currentTime;
    try{v.gain.gain.cancelScheduledValues(now);v.gain.gain.setTargetAtTime(0,now,.008);v.src.stop(now+(immediate?0:.035));}catch{}
  }
  function cancel(){stopAir(true);for(const v of [...pops]){try{v.src.stop();}catch{}if(pops.delete(v))dispose(v);}}
  function allowed(){return !muted&&!document.hidden&&ctx?.state==='running';}
  function update(blowing,amount){
    if(!blowing||!allowed()){stopAir(!allowed());return;}
    if(!buffers.has('blow'))return;
    const now=ctx.currentTime;master.gain.value=Math.max(0,BUBBLE_AUDIO.volume);
    if(!air){const src=ctx.createBufferSource(),gain=ctx.createGain();src.buffer=buffers.get('blow');src.loop=true;gain.gain.value=0;src.connect(gain).connect(master);const v={src,gain};air=v;src.onended=()=>{if(air===v)air=null;dispose(v);};src.start();}
    air.gain.gain.setTargetAtTime(Math.max(0,BUBBLE_AUDIO.blowVolume)*(.65+.35*Math.max(0,Math.min(1,amount))),now,.035);
  }
  function pop(){
    stopAir();if(!allowed()||!buffers.has('pop'))return;
    master.gain.value=Math.max(0,BUBBLE_AUDIO.volume);
    const src=ctx.createBufferSource(),gain=ctx.createGain();src.buffer=buffers.get('pop');gain.gain.value=Math.max(0,BUBBLE_AUDIO.popVolume);src.connect(gain).connect(master);const v={src,gain};pops.add(v);src.onended=()=>{if(pops.delete(v))dispose(v);};src.start();
  }
  canvas.addEventListener('pointerdown',unlock);canvas.addEventListener('click',unlock);
  window.addEventListener('keydown',e=>{if(!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey)unlock();},true);
  window.addEventListener('keydown',e=>{if(e.code==='KeyV'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){muted=!muted;if(muted)cancel();}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
  registerStartupAudio(unlock);
  return {unlock,update,pop,cancel};
}
