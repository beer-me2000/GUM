import { startupAudioDestination, registerStartupAudio, resumeStartupContext } from './startup_audio.js';
import { renderRainbowGPU } from './rainbow_gpu.js';
import { getRainbowGumLayer, clearRainbowGumLayer } from './rainbow_gum_layer.js';
// Star Rush FX. LDR bright-pass bloom on the final gameplay canvas, plus local gum/particle bloom.
export const RAINBOW={
  chance:.30, // independent 30% chance per refill
  musicVolume:.55,
  chewSpeed:2.0, // multiplier only while the rainbow gum is in the mouth
  cycleSeconds:.72,
  saturate:1.18,
  screenHueStrength:.70, // 0 = original hue, 1 = full hue rotation
  screenTintStrength:.48, // pastel colorization, including neutral gray
  screenTintSaturation:.82,
  screenTintLightness:.73,
  brightness:1.14,
  screenGamma:.86, // lift midtones, keep black anchored
  pixelSpread:2.5, // highlight expansion, in CSS pixels at 1080p
  contrast:1.0,
  bloomThreshold:.46, // luminance threshold; lower = more glow
  bloomStrength:1.18,
  bloomHeight:270, // low-resolution light buffer; original scene stays native
  bloomRadius:22, // broad blur radius in CSS pixels at 1080p
  gumBloom:.72, // outer halo only; no white veil over the gum texture
  gumScreenProtection:.94, // restore only the gum texture alpha, never its surroundings
  particleBloom:.85,
  particleRate:18,
};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const reduced=()=>typeof window!=='undefined'&&!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export function rainbowPhase(){return reduced()?0:((performance.now()/1000)/Math.max(.35,RAINBOW.cycleSeconds))%1;}
let ctx=null,buffer=null,gain=null,source=null,loadJob=null,offset=0,startedAt=0;
let muted=false,owned=false,playing=false,gameActive=false,installed=false,lastGain=null;
export function getRainbowChewSpeed(){
  return playing?clamp(Number(RAINBOW.chewSpeed)||1,1,4):1;
}
let overlay=null,fx=null,stamp=null,stampCtx=null,filteredCanvas=null,originalFilter='';
let lastFrame=0,spawnTime=0,wasParticles=false,particles=[];
let gumAnchor=null,refillAnchor=null;
const maskCache=new WeakMap();
const visible=()=>typeof document!=='undefined'&&!document.hidden;
function svgNode(name,attrs,parent){const el=document.createElementNS('http://www.w3.org/2000/svg',name);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));parent.appendChild(el);return el;}
function ensureDom(){
  if(overlay||typeof document==='undefined')return;
  overlay=document.createElement('canvas');overlay.id='chew-rainbow-particles';overlay.setAttribute('aria-hidden','true');
  overlay.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:1;mix-blend-mode:screen;display:none;';
  document.body.appendChild(overlay);fx=overlay.getContext('2d');
  stamp=document.createElement('canvas');stamp.width=stamp.height=256;stampCtx=stamp.getContext('2d');
}
function resize(){if(!overlay)return;const w=Math.max(1,innerWidth|0),h=Math.max(1,innerHeight|0);if(w!==overlay.width||h!==overlay.height){overlay.width=w;overlay.height=h;}}
function restoreScreen(){if(filteredCanvas){filteredCanvas.style.filter=originalFilter;filteredCanvas=null;originalFilter='';}}
// A luminance-preserving pastel colorization matrix, blended with a partial hue rotation.
// Neutral pixels gain chroma while black stays black and texture contrast is retained.
function screenGrade(phase){
  const h=phase*2*Math.PI,c=Math.cos(h),s=Math.sin(h);
  const hue=[
    [.213+.787*c-.213*s,.715-.715*c-.715*s,.072-.072*c+.928*s],
    [.213-.213*c+.143*s,.715+.285*c+.140*s,.072-.072*c-.283*s],
    [.213-.213*c-.787*s,.715-.715*c+.715*s,.072+.928*c+.072*s]
  ];
  const hm=clamp(Number(RAINBOW.screenHueStrength)||0,0,1),tm=clamp(Number(RAINBOW.screenTintStrength)||0,0,1);
  const sat=clamp(Number(RAINBOW.screenTintSaturation)||0,0,1),light=clamp(Number(RAINBOW.screenTintLightness)||0,.05,.95);
  const H=((phase+340/360)%1+1)%1;
  const pastel=[0,8,4].map(n=>{const k=(n+H*12)%12;return light-sat*Math.min(light,1-light)*Math.max(-1,Math.min(k-3,9-k,1));});
  const weights=[.2126,.7152,.0722],lum=pastel.reduce((a,v,i)=>a+v*weights[i],0);
  const rows=hue.map((row,i)=>row.map((v,j)=>(1-tm)*((i===j?1-hm:0)+hm*v)+tm*pastel[i]/lum*weights[j]));
  return [...rows.flatMap(row=>[...row,0,0]),0,0,0,1,0].map(v=>v.toFixed(7)).join(' ');
}
function hideCore(){}
function setScreen(on,a,renderer){
  if(!on){restoreScreen();return;}
  if(!renderer)return;
  const hue=(340+360*rainbowPhase()*2)%360;
  const H=hue/360,L=.78,S=.95;
  const rgb=[0,8,4].map(n=>{const k=(n+H*12)%12;return L-S*Math.min(L,1-L)*Math.max(-1,Math.min(k-3,9-k,1));});
  renderRainbowGPU(renderer,RAINBOW,screenGrade(rainbowPhase()),a?.kind==='gum'?getRainbowGumLayer(a):null,rgb);
}
// Refill mask is a grayscale image; downsample and extract its actual alpha silhouette once per frame.
function refillSilhouette(img){
  if(maskCache.has(img))return maskCache.get(img);
  const k=Math.min(1,384/Math.max(img.width,img.height)),w=Math.max(1,Math.round(img.width*k)),h=Math.max(1,Math.round(img.height*k));
  const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0,w,h);
  const d=g.getImageData(0,0,w,h);let x0=w,y0=h,x1=-1,y1=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=4*(y*w+x),a=Math.round(d.data[i]*d.data[i+3]/255);d.data[i]=d.data[i+1]=d.data[i+2]=255;d.data[i+3]=a;if(a>24){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}}
  if(x1<0){maskCache.set(img,null);return null;}
  g.putImageData(d,0,0);const crop=document.createElement('canvas');crop.width=x1-x0+1;crop.height=y1-y0+1;crop.getContext('2d').drawImage(c,x0,y0,crop.width,crop.height,0,0,crop.width,crop.height);
  const result={image:crop,x:x0/w,y:y0/h,w:crop.width/w,h:crop.height/h};maskCache.set(img,result);return result;
}
export function setRainbowRefillMask(img,rect,fit){
  if(!img){refillAnchor=null;return;}
  try{
    const m=refillSilhouette(img);if(!m){refillAnchor=null;return;}
    const width=fit.dw*m.w*rect.width,height=fit.dh*m.h*rect.height;
    refillAnchor={kind:'refill',visible:true,x:rect.left+(fit.dx+fit.dw*(m.x+m.w/2))*rect.width,y:rect.top+(fit.dy+fit.dh*(m.y+m.h/2))*rect.height,width,height,drawWidth:width,drawHeight:height,scaleX:1,scaleY:1,rotation:0,image:m.image,opacity:1,time:performance.now()};if(gameActive)kick();
  }catch(e){refillAnchor=null;console.warn('Rainbow refill mask unavailable:',e);}
}
export function setRainbowAnchor(next={}){clearRainbowGumLayer();gumAnchor=next.visible===false?null:{...next,time:performance.now()};if(gumAnchor&&gameActive)kick();return gumAnchor;}
function chooseAnchor(now){if(playing&&gumAnchor&&now-gumAnchor.time<200)return gumAnchor;if(gameActive&&refillAnchor&&now-refillAnchor.time<200)return refillAnchor;return null;}
function tintStamp(a,hue){
  if(!a.image||!stampCtx)return false;
  const crop=a.crop||[0,0,a.image.width,a.image.height];if(crop[2]<=0||crop[3]<=0)return false;
  const w=Math.max(1,Math.round(256*Math.min(1,crop[2]/crop[3]))),h=Math.max(1,Math.round(256*Math.min(1,crop[3]/crop[2])));
  if(stamp.width!==w||stamp.height!==h){stamp.width=w;stamp.height=h;}
  stampCtx.clearRect(0,0,w,h);stampCtx.globalCompositeOperation='source-over';
  stampCtx.drawImage(a.image,...crop,0,0,w,h);stampCtx.globalCompositeOperation='source-in';
  stampCtx.fillStyle=`hsl(${hue},95%,78%)`;stampCtx.fillRect(0,0,w,h);stampCtx.globalCompositeOperation='source-over';return true;
}
function drawGumBloom(a){
  if(!a||RAINBOW.gumBloom<=0)return;
  if(a.kind==='gum')return; // rendered in the GPU composite
  const hue=(340+360*rainbowPhase()*(playing?2:1))%360;
  if(!tintStamp(a,hue))return;
  const unit=clamp(innerHeight/1080,.45,2),opacity=clamp(a.opacity??1,0,1),strength=clamp(RAINBOW.gumBloom,0,1);
  fx.save();fx.translate(a.x,a.y);fx.scale(a.scaleX||1,a.scaleY||1);fx.rotate(a.rotation||0);
  const w=a.drawWidth||a.width,h=a.drawHeight||a.height;
  fx.globalAlpha=strength*opacity*.36;fx.filter=`blur(${18*unit}px)`;fx.drawImage(stamp,-w/2,-h/2,w,h);
  fx.globalAlpha=strength*opacity*.44;fx.filter=`blur(${6*unit}px)`;fx.drawImage(stamp,-w/2,-h/2,w,h);
  // Only the halo is allowed to remain. The overlay was cleared before this
  // pass, so removing the core cannot erase the original gum or any particles.
  fx.globalCompositeOperation='destination-out';fx.globalAlpha=1;fx.filter='none';
  fx.drawImage(stamp,-w/2,-h/2,w,h);
  fx.restore();
}
const rand=(a,b)=>a+(b-a)*Math.random();
function spawn(a,count,burst){
  const unit=clamp(innerHeight/1080,.45,2);
  for(let i=0;i<count;i++){
    const t=rand(0,Math.PI*2),r=rand(.55,1.05),vx=Math.cos(t)*rand(12,40)*unit,vy=Math.sin(t)*rand(12,38)*unit-12*unit;
    const life=rand(.38,.68),size=rand(4,10)*unit*(burst?1.25:1);
    particles.push({x:a.x+Math.cos(t)*Math.max(12,a.width*.58)*r,y:a.y+Math.sin(t)*Math.max(10,a.height*.70)*r,vx,vy,life,maxLife:life,size,rot:rand(-.25,.25),hue:rand(0,360)});
  }
  if(particles.length>70)particles.splice(0,particles.length-70);
}
function drawStar(g,s){g.beginPath();g.moveTo(0,-s);g.quadraticCurveTo(s*.14,-s*.14,s,0);g.quadraticCurveTo(s*.14,s*.14,0,s);g.quadraticCurveTo(-s*.14,s*.14,-s,0);g.quadraticCurveTo(-s*.14,-s*.14,0,-s);g.closePath();g.fill();}
function drawParticles(dt){
  for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;if(p.life<=0){particles.splice(i,1);continue;}
    p.x+=p.vx*dt;p.y+=p.vy*dt;const t=1-p.life/p.maxLife,fade=Math.min(1,t/.16,(1-t)/.35),s=p.size*(.85+.15*Math.sin(Math.PI*t));
    const hue=(p.hue+rainbowPhase()*360)%360,bloom=clamp(RAINBOW.particleBloom,0,1.5);
    fx.save();fx.translate(p.x,p.y);fx.rotate(p.rot);fx.globalAlpha=fade;
    fx.fillStyle=`hsl(${hue},90%,94%)`;fx.shadowColor=`hsla(${hue},100%,76%,${Math.min(1,bloom)})`;fx.shadowBlur=s*2.1*bloom;
    drawStar(fx,s);fx.shadowBlur=0;fx.fillStyle='rgba(255,255,255,.83)';drawStar(fx,s*.48);fx.restore();
  }
}
function clearVisuals(){hideCore();clearRainbowGumLayer();particles.length=0;spawnTime=0;wasParticles=false;if(fx&&overlay){fx.clearRect(0,0,overlay.width,overlay.height);overlay.style.display='none';}restoreScreen();}
// Called exactly once after mouth.renderVignette, in the same task as
// the frame's gum render and anchor update. No independent RAF.
export function syncRainbowFrame(renderer){
  if(!installed)return;
  const now=performance.now();
  const dt=lastFrame?clamp((now-lastFrame)/1000,0,.05):.016;lastFrame=now;
  const screen=playing&&visible(),a=gameActive&&visible()?chooseAnchor(now):null;
  if(screen||a){
    ensureDom();resize();setScreen(screen,a,renderer);
    if(fx){overlay.style.display=a||particles.length?'block':'none';fx.clearRect(0,0,overlay.width,overlay.height);drawGumBloom(a);
      if(a&&!reduced()){
        if(!wasParticles)spawn(a,6,true);
        spawnTime+=dt;const period=1/Math.max(1,RAINBOW.particleRate);
        while(spawnTime>=period){spawnTime-=period;spawn(a,1,false);}
      }else{spawnTime=0;if(!a||reduced())particles.length=0;}
      wasParticles=!!a;drawParticles(dt);
    }
  }else clearVisuals();
}
// State updates must not render FX ahead of the game's actual frame.
function kick(){}
function setVolume(force=false){
  const level=muted?0:Math.max(0,Math.min(1,Number(RAINBOW.musicVolume)||0));
  if(gain&&ctx&&(force||lastGain!==level)){
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(level,ctx.currentTime,.035);lastGain=level;
  }
}
function stopLoop(reset=false){
  if(source&&ctx){
    if(buffer)offset=(offset+Math.max(0,ctx.currentTime-startedAt))%buffer.duration;
    const old=source;source=null;
    try{old.stop();}catch{}
    try{old.disconnect();}catch{}
  }
  if(reset)offset=0;
}
function syncAudio(){
  if(!owned||!playing||!visible()){stopLoop(!owned);return;}
  if(!ctx||ctx.state!=='running'||!buffer||source)return;
  const s=ctx.createBufferSource();s.buffer=buffer;s.loop=true;s.loopStart=0;s.loopEnd=buffer.duration;
  s.connect(gain);source=s;startedAt=ctx.currentTime;
  gain.gain.cancelScheduledValues(ctx.currentTime);gain.gain.setValueAtTime(0,ctx.currentTime);setVolume(true);
  s.start(0,offset%buffer.duration);
}
function unlock(){
  if(typeof window==='undefined')return;
  try{
    if(!ctx){
      const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
      ctx=new AC();gain=ctx.createGain();gain.gain.value=0;gain.connect(startupAudioDestination(ctx));
      ctx.addEventListener?.('statechange',syncAudio);
    }
    resumeStartupContext(ctx);
    if(!loadJob&&!buffer){
      loadJob=fetch(new URL('./rainbow_audio/star_rush.flac',import.meta.url))
        .then(r=>{if(!r.ok)throw new Error('Star Rush audio: '+r.status);return r.arrayBuffer();})
        .then(bytes=>ctx.decodeAudioData(bytes)).then(b=>{buffer=b;syncAudio();})
        .catch(e=>{console.warn('CHEW rainbow music unavailable:',e);loadJob=null;});
    }
    syncAudio();
  }catch(e){console.warn('CHEW rainbow audio:',e);}
}
function install(){
  if(installed||typeof window==='undefined'||typeof document==='undefined')return;
  installed=true;
  window.addEventListener('pointerdown',unlock,{passive:true});
  window.addEventListener('keydown',e=>{
    if(e.code==='KeyV'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){muted=!muted;setVolume();}
    unlock();
  });
  document.addEventListener('visibilitychange',()=>{if(!visible())clearVisuals();else kick();syncAudio();});
  window.addEventListener('pagehide',()=>{stopLoop(true);clearVisuals();});
  window.addEventListener('pageshow',()=>{kick();syncAudio();});
}
export function updateRainbowGum(hasRainbow,active){
  install();const nextOwned=!!hasRainbow,nextPlaying=!!active&&nextOwned;
  const changed=owned!==nextOwned||playing!==nextPlaying;
  const lost=owned&&!nextOwned;
  owned=nextOwned;playing=nextPlaying;gameActive=!!active;
  if(!gameActive||lost){gumAnchor=null;refillAnchor=null;clearVisuals();}
  if(changed){if(!owned)stopLoop(true);syncAudio();}
  if(playing&&visible()&&gain)setVolume();
  if(gameActive&&(owned||refillAnchor||gumAnchor))kick();
}
install();
registerStartupAudio(unlock);
