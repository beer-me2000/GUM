// CHEW refill Foley. Original WAVs; per-clip gains compensate for level differences.
export const REFILL_AUDIO={volume:1, liftVolume:1, wrapperVolume:1, mouthVolume:1, lowerVolume:1};
const gains={"lift_1.wav": 4.0205, "lift_2.wav": 4.6145, "lift_3.wav": 5.5221, "lift_4.wav": 6.3276, "lower_1.wav": 4.3782, "lower_2.wav": 5.146, "lower_3.wav": 1.015, "lower_4.wav": 5.6325, "mouth.wav": 3.5617, "wrapper.wav": 1.7931};
const names=Object.keys(gains);
const variants=prefix=>names.filter(n=>n.startsWith(prefix+'_'));
export function createRefillAudio(canvas, config){
  let ctx,master,loading=null,muted=false,armed=false,index=0;
  const pending=[];
  const buffers=new Map(),playing=new Set(),last={};
  // Begin downloading before the first gesture; decoding waits for audio unlock.
  const files=new Map(names.map(name=>[name,fetch(new URL('./refill_audio/'+name.replace(/\.wav$/,'.flac'),import.meta.url)).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer();}).catch(e=>{console.warn('CHEW refill audio:',name,e);return null;})]));
  const events=[
    {frame:4,kind:'wrapper',names:['wrapper.wav']},
    {frame:0,kind:'lift',names:variants('lift')},
    {frame:Math.max(2,config.releaseFrame-2),kind:'mouth',names:['mouth.wav']},
    {frame:config.releaseFrame+1,kind:'lower',names:variants('lower')},
  ].sort((a,b)=>a.frame-b.frame);
  function unlock(){
    try{
      if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ctx=new AC();master=ctx.createGain();master.gain.value=REFILL_AUDIO.volume;master.connect(ctx.destination);}
      if(ctx.state!=='running')ctx.resume().catch(e=>console.warn('CHEW refill audio resume:',e));
      if(!loading)loading=Promise.all(names.map(async name=>{try{const data=await files.get(name);if(data)buffers.set(name,await ctx.decodeAudioData(data));}catch(e){console.warn('CHEW refill audio decode:',name,e);}}));
    }catch(e){console.warn('CHEW refill audio unlock:',e);}
  }
  canvas.addEventListener('pointerdown',unlock);canvas.addEventListener('click',unlock);
  // Key events also unlock audio on browsers permitting keyboard activation.
  window.addEventListener('keydown',e=>{if(!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey)unlock();},true);
  function dispose(v){if(!playing.delete(v))return;v.src.disconnect();v.gain.disconnect();}
  function clear(){for(const v of [...playing]){try{v.src.stop();}catch{}dispose(v);}}
  function cancel(){armed=false;pending.length=0;clear();}
  window.addEventListener('keydown',e=>{if(e.code==='KeyV'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){muted=!muted;if(muted)clear();}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});
  function play(e){
    if(muted||document.hidden)return true;
    if(ctx?.state!=='running')return false;
    const available=e.names.filter(n=>buffers.has(n));if(!available.length)return false;
    const fresh=available.filter(n=>n!==last[e.kind]), pool=fresh.length?fresh:available;
    const name=pool[Math.floor(Math.random()*pool.length)];
    const src=ctx.createBufferSource(),gain=ctx.createGain();src.buffer=buffers.get(name);
    gain.gain.value=gains[name]*Math.max(0,REFILL_AUDIO[e.kind+'Volume']);master.gain.value=Math.max(0,REFILL_AUDIO.volume);
    src.connect(gain).connect(master);const v={src,gain};playing.add(v);src.onended=()=>dispose(v);src.start();last[e.kind]=name;return true;
  }
  function advance(frame){
    if(!armed)return;
    while(index<events.length&&events[index].frame<=frame+1e-6)pending.push(events[index++]);
    // Retry temporarily unavailable buffers, but never play an old cue out of sync.
    for(let i=0;i<pending.length;){
      const e=pending[i];
      if(frame-e.frame>config.fps*.25||play(e))pending.splice(i,1);else i++;
    }
  }
  return {start(){cancel();unlock();index=0;armed=true;advance(0);},advance,cancel,finish(){armed=false;pending.length=0;}};
}
