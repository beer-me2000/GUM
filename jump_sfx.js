import { startupAudioDestination, registerStartupAudio, resumeStartupContext } from './startup_audio.js';
// Player-only jump audio. Source: freesound_community-jump-landing-30946.mp3.
// Separate quieter scuffs and stronger impacts; no timed audio during flight.
export const JUMP_AUDIO={takeoffVolume:.28,landVolume:.68,lowpassHz:3600,compressorThreshold:-12,compressorRatio:3};
export function createJumpAudio({canvas,isActive}){
  let ctx=null,master=null,filter=null,loading=null,muted=false;
  const pools={takeoff:[],land:[]},last={takeoff:null,land:null},playing=new Set();
  async function unlock(){
    try{
      if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ctx=new AC();master=ctx.createGain();master.gain.value=muted?0:1;
        filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=JUMP_AUDIO.lowpassHz;filter.Q.value=0;
        const compressor=ctx.createDynamicsCompressor();compressor.threshold.value=JUMP_AUDIO.compressorThreshold;compressor.ratio.value=JUMP_AUDIO.compressorRatio;compressor.knee.value=8;compressor.attack.value=.003;compressor.release.value=.10;
        filter.connect(compressor).connect(master).connect(startupAudioDestination(ctx));}
      resumeStartupContext(ctx);
      if(loading)return;
      loading=Promise.all(Object.entries({takeoff:3,land:7}).map(async ([kind,count])=>{
        const buffers=await Promise.all(Array.from({length:count},async (_,i)=>{
          try{const r=await fetch('./jump_audio/'+kind+'_'+String(i+1).padStart(2,'0')+'.flac');if(!r.ok)throw Error(r.status);return await ctx.decodeAudioData(await r.arrayBuffer());}
          catch(e){console.warn('CHEW jump audio:',kind,i+1,e);return null;}
        }));pools[kind]=buffers.filter(Boolean);
      }));
      await loading;
    }catch(e){loading=null;console.warn('CHEW jump audio initialization:',e);}
  }
  function stop(){for(const src of playing){try{src.stop();}catch{}}}
  canvas.addEventListener('pointerdown',unlock);canvas.addEventListener('click',unlock);
  window.addEventListener('keydown',e=>{
    if(e.code==='Space'&&!e.repeat&&isActive())unlock();
    if(e.code==='KeyV'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){muted=!muted;if(master)master.gain.setTargetAtTime(muted?0:1,ctx.currentTime,.015);if(muted)stop();}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  function shot(kind,volume){
    if(!ctx||ctx.state!=='running'||muted||document.hidden||!isActive()||!pools[kind].length)return;
    const pool=pools[kind],choices=pool.length>1?pool.filter(b=>b!==last[kind]):pool;
    const buffer=choices[Math.floor(Math.random()*choices.length)];last[kind]=buffer;
    const src=ctx.createBufferSource(),gain=ctx.createGain();src.buffer=buffer;src.playbackRate.value=.96+Math.random()*.08;
    gain.gain.value=volume;src.connect(gain).connect(filter);playing.add(src);
    src.onended=()=>{playing.delete(src);src.disconnect();gain.disconnect();};src.start();
  }
  registerStartupAudio(unlock);
  return {takeoff:()=>shot('takeoff',JUMP_AUDIO.takeoffVolume),land:speed=>shot('land',JUMP_AUDIO.landVolume*Math.max(.5,Math.min(1.2,speed/3.3))),stop};
}
