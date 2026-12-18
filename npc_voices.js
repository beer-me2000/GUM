import { startupAudioDestination, registerStartupAudio, resumeStartupContext } from './startup_audio.js';
// CHEW: voice barks, keyed by the actual GLB filename prefix, never spawn index.
export const NPC_VOICE={volume:2.0,range:35,referenceDistance:3,rolloff:1.15,chance:1,delayMin:.20,delayMax:.60,maxPlaying:3};
const ids=['07','08','09','10','11','12','13','14','15','43','44','50','51'];
const manifest=Object.fromEntries(ids.map(id=>[id,Array.from({length:5},(_,i)=>`${id}_${String(i+1).padStart(2,'0')}.mp3`)]));
const rand=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function createNPCVoices({camera,canvas,isActive,getOcclusion=()=>0}){
 let ctx,master,muted=false,loading=false,loaded=false,clock=0;
 const buffers=new Map(),pending=[],playing=new Set(),last=new WeakMap();
 function active(){return ctx?.state==='running'&&!muted&&!document.hidden&&isActive();}
 async function load(name){try{const r=await fetch(new URL('./voices/'+name,import.meta.url));if(!r.ok)throw Error(r.status);buffers.set(name,await ctx.decodeAudioData(await r.arrayBuffer()));}catch(e){console.warn('CHEW NPC voice:',name,e);}}
 async function unlock(){try{
  if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ctx=new AC();master=ctx.createGain();master.gain.value=0;const comp=ctx.createDynamicsCompressor();comp.threshold.value=-10;comp.ratio.value=3;master.connect(comp).connect(startupAudioDestination(ctx));}
  resumeStartupContext(ctx);
  if(loading||loaded)return;loading=true;
  // A first clip for every model is prioritized, then the remaining variants.
  const ordered=Array.from({length:5},(_,i)=>ids.map(id=>manifest[id][i])).flat();
  for(let i=0;i<ordered.length;i+=8)await Promise.all(ordered.slice(i,i+8).map(load));
  loaded=true;loading=false;
 }catch(e){loading=false;console.warn('CHEW voice audio:',e);}}
 canvas.addEventListener('pointerdown',unlock);canvas.addEventListener('click',unlock);
 function stop(v){try{v.src.stop();}catch{}dispose(v);}
 function dispose(v){if(!playing.delete(v))return;for(const node of [v.src,v.filter,v.gain,v.pan])try{node.disconnect();}catch{}}
 function clear(){pending.length=0;for(const v of [...playing])stop(v);}
 window.addEventListener('keydown',e=>{if(e.code==='KeyV'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){muted=!muted;if(muted)clear();}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){clear();if(master)master.gain.setTargetAtTime(0,ctx.currentTime,.03);}});
 function react(n){if(!manifest[n.voiceId]||Math.random()>=NPC_VOICE.chance||muted)return;
  // Only the selected pedestrian speaks. Avoid overlapping the same pedestrian's lines.
  if(pending.some(q=>q.n===n)||[...playing].some(v=>v.n===n))return;
  pending.push({n,delay:rand(NPC_VOICE.delayMin,NPC_VOICE.delayMax),wait:0});
 }
 function spatial(v,instant=false){
  const p={x:v.n.pos.x,y:v.n.pos.y+1.55,z:v.n.pos.z};const m=camera.matrixWorld.elements;
  const dx=p.x-camera.position.x,dy=p.y-camera.position.y,dz=p.z-camera.position.z,d=Math.hypot(dx,dy,dz);
  const len=Math.hypot(m[8],m[10]);const rx=len>.01?m[10]/len:Math.cos(camera.rotation.y),rz=len>.01?-m[8]/len:-Math.sin(camera.rotation.y);
  const pan=clamp((dx*rx+dz*rz)/Math.max(1,d),-1,1);
  const occ=getOcclusion(p),ref=NPC_VOICE.referenceDistance;
  const edge=clamp((NPC_VOICE.range-d)/5,0,1);
  const gain=NPC_VOICE.volume*edge*ref/(ref+NPC_VOICE.rolloff*Math.max(0,d-ref))*(1-.78*occ);
  const cutoff=clamp(9500-d*150,3500,9500)*(1-.72*occ);
  for(const [param,val] of [[v.gain.gain,gain],[v.pan.pan,pan],[v.filter.frequency,cutoff]]){if(instant)param.value=val;else param.setTargetAtTime(val,ctx.currentTime,.075);}
 }
 function play(n){if(playing.size>=NPC_VOICE.maxPlaying)return true;
  const available=manifest[n.voiceId].filter(name=>buffers.has(name));if(!available.length)return false;
  const alternatives=available.filter(name=>name!==last.get(n)),pool=alternatives.length?alternatives:available;
  const name=pool[Math.floor(Math.random()*pool.length)];last.set(n,name);
  const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),pan=ctx.createStereoPanner();
  src.buffer=buffers.get(name);src.playbackRate.value=rand(.97,1.03);filter.type='lowpass';
  const v={n,src,filter,gain,pan};spatial(v,true);src.connect(filter).connect(gain).connect(pan).connect(master);playing.add(v);src.onended=()=>dispose(v);src.start();return true;
 }
 function update(dt){if(!ctx)return;if(!active()){clear();master.gain.setTargetAtTime(0,ctx.currentTime,.06);return;}
  master.gain.setTargetAtTime(1,ctx.currentTime,.08);
  for(let i=pending.length-1;i>=0;i--){const q=pending[i];q.delay-=dt;q.wait+=dt;if(!q.n.spitReaction||q.wait>1.8){pending.splice(i,1);continue;}if(q.delay<=0&&play(q.n))pending.splice(i,1);}
  clock+=dt;if(clock>=.08){clock=0;for(const v of playing)spatial(v);}
 }
 registerStartupAudio(unlock);
 return {react,update,clear};
}
