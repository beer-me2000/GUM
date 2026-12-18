import { prepareCity, applyCityTextures } from './city_loader.js';
import { beginStartupAudioFade, finishStartupAudioFade } from './startup_audio.js';
import { loadUrbanProps } from './urban_props.js';
import { createMouth, CHEW, sampleChew } from './mouth.js';
import { createGumAudio } from './gum_sfx.js';
import { createTongue } from './tongue.js';
import { createGum } from './gum.js';
import { createRefill } from './refill.js';
import { createBubble } from './bubble.js';
import { createSpit } from './spit_sfx.js';
import { createCityAudio } from './city_audio.js';
import { createJumpAudio } from './jump_sfx.js';
import { createNPCVoices } from './npc_voices.js';
import { createTraffic } from './traffic.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { Octree } from 'three/addons/math/Octree.js';
import { Capsule } from 'three/addons/math/Capsule.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
function startupLog(label){
  performance.mark('gum-v7-'+label.toLowerCase().replace(/[^a-z0-9]+/g,'-'));
  console.info(`[GUM] ${label}: ${(performance.now()/1000).toFixed(2)} s from navigation`);
}
const status = document.querySelector('#status'), hint=document.querySelector('#hint'), reset=document.querySelector('#reset');
// The start menu now explains the controls; hide the legacy top-left HUD.
// Keep its elements alive for existing status updates, reset and error handling.
const legacyHudParts=[status,hint,reset,document.querySelector('#speedLabel')].filter(Boolean);
let legacyHudPanel=status?.parentElement;
while(legacyHudPanel && legacyHudPanel!==document.body && legacyHudPanel!==document.documentElement && ![status,hint,reset].filter(Boolean).every(el=>legacyHudPanel.contains(el)))legacyHudPanel=legacyHudPanel.parentElement;
const legacyHudTargets=legacyHudPanel && legacyHudPanel!==document.body && legacyHudPanel!==document.documentElement
  ? [legacyHudPanel,...legacyHudParts.filter(el=>!legacyHudPanel.contains(el))] : legacyHudParts;
const legacyHudDisplay=legacyHudTargets.map(el=>[el,el.style.getPropertyValue('display'),el.style.getPropertyPriority('display')]);
for(const el of legacyHudTargets)el.style.setProperty('display','none','important');
function showLegacyHudForError(){for(const [el,value,priority] of legacyHudDisplay){if(value)el.style.setProperty('display',value,priority);else el.style.removeProperty('display');}}
// Startup loading, controls screen and title. The world waits for START.
const TITLE_INTRO = { scale: 1.0, minBlackMs: 0, revealMs: 4000, titlePopDelayMs: 2500, titlePixelHeight: 270, titleHoldMs: 3000, titleFadeMs: 1000 }; // scale: 1.0 = fit, 0.8 = smaller, 1.2 = larger
const startupTitle = (()=>{
  const layer=document.createElement('div');layer.id='chewStartupTitle';
  Object.assign(layer.style,{position:'fixed',inset:'0',zIndex:'2147483647',pointerEvents:'auto',overflow:'hidden'});
  const black=document.createElement('div');black.id='chewStartupBlack';
  Object.assign(black.style,{position:'absolute',inset:'0',background:'#000',opacity:'1'});
  const logoSource=new Image();
  const logo=document.createElement('canvas');logo.id='chewStartupLogo';logo.setAttribute('role','img');logo.setAttribute('aria-label','GUM');
  Object.assign(logo.style,{position:'absolute',inset:'0',width:'100%',height:'100%',imageRendering:'pixelated',display:'none',opacity:'0',userSelect:'none'});
  logoSource.src='data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0iMS4wIiBlbmNvZGluZz0iVVRGLTgiPz4KPHN2ZyBpZD0iX+ugiOydtOyWtF8xIiBkYXRhLW5hbWU9IuugiOydtOyWtCAxIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxNzgwLjE1IDEwMDEuMzMiPgogIDxkZWZzPgogICAgPHN0eWxlPgogICAgICAuY2xzLTEgewogICAgICAgIGZpbGw6IHJlZDsKICAgICAgfQogICAgPC9zdHlsZT4KICA8L2RlZnM+CiAgPHBhdGggY2xhc3M9ImNscy0xIiBkPSJNNTEyLjAxLDMyNi42NGgtOTYuNGMtMTEuMDYtMTI3LjE3LTc4LjIyLTE5MC4wOS0xNDUuMzgtMTkwLjA5LTEyMC4xLDAtMTcxLjQ2LDE4NC43NC0xNzEuNDYsMzY0LjEyczUwLjU3LDM2NC4xMiwxNzQuNjIsMzY0LjEyYzk3Ljk4LDAsMTUyLjUtOTkuMDYsMTU0Ljg3LTI2Mi4zOGgtMTUwLjEzdi0xMjcuMTdoMjQwLjJ2NTAzLjM0aC02My4yMWwtMTUuMDEtMTEyLjQ1Yy00OC4yLDkzLjcxLTk2LjQsMTM1LjIxLTE2OS44OCwxMzUuMjFDMTAxLjkzLDEwMDEuMzMsMCw3NzIuNDIsMCw1MDAuNjdTMTAxLjkzLDAsMjcwLjIzLDBjMTIwLjg5LDAsMjI1Ljk4LDEwOC40MywyNDEuNzgsMzI2LjY0WiIvPgogIDxwYXRoIGNsYXNzPSJjbHMtMSIgZD0iTTcxOC4yMiwyMi43NnY1NjQuOTJjMCwxNjYsMjMuNywyNjkuMDgsMTMyLjc0LDI2OS4wOHMxMzIuNzQtOTkuMDYsMTMyLjc0LTI2NS4wNlYyMi43Nmg5OC43N3Y2MTguNDdjMCwyMzkuNjItOTYuNCwzNjAuMS0yMzEuNTEsMzYwLjFzLTIzMS41MS0xMjEuODItMjMxLjUxLTM2MC4xVjIyLjc2aDk4Ljc3WiIvPgogIDxwYXRoIGNsYXNzPSJjbHMtMSIgZD0iTTEzMzMuNzIsMjIuNzZsMTU1LjY2LDc0OC4zMmgxLjU4TDE2NDIuNjYsMjIuNzZoMTM3LjQ4djk1NS44MmgtOTQuMDNWMjQwLjk2aC0xLjU4bC0xNTYuNDUsNzM3LjYxaC04MS4zOGwtMTU2LjQ1LTczNy42MWgtMS41OHY3MzcuNjFoLTk0LjAzVjIyLjc2aDEzOS4wNloiLz4KPC9zdmc+';
  // Rasterize the original SVG at the same screen-space pixel density as the city.
  // Scale uniformly inside the canvas, keeping the supplied artwork's aspect ratio.
  function drawTitlePixels(){
    if(!logoSource.complete||!logoSource.naturalWidth)return;
    const vw=Math.max(1,innerWidth),vh=Math.max(1,innerHeight);
    const h=Math.max(1,Math.min(Math.round(TITLE_INTRO.titlePixelHeight),vh));
    const w=Math.max(1,Math.round(h*vw/vh));
    logo.width=w;logo.height=h;
    const ctx=logo.getContext('2d');
    if(!ctx)return;
    const fit=Math.min(w/logoSource.naturalWidth,h/logoSource.naturalHeight)*Math.max(.01,TITLE_INTRO.scale);
    const dw=logoSource.naturalWidth*fit,dh=logoSource.naturalHeight*fit;
    ctx.clearRect(0,0,w,h);
    ctx.drawImage(logoSource,(w-dw)/2,(h-dh)/2,dw,dh);
  }
  logoSource.addEventListener('load',drawTitlePixels);
  window.addEventListener('resize',drawTitlePixels);
  // Local coding-style monospace; reserve all three dot positions to avoid horizontal jitter.
  const loading=document.createElement('div');loading.id='chewStartupLoading';
  loading.setAttribute('role','status');loading.setAttribute('aria-label','Loading...');
  Object.assign(loading.style,{position:'absolute',left:'50%',top:'50%',transform:'translate(-50%,-50%)',color:'#fff',fontFamily:'Consolas, "Cascadia Mono", "Courier New", monospace',fontSize:'24px',fontWeight:'400',lineHeight:'1.2',whiteSpace:'pre',userSelect:'none'});
  loading.append(document.createTextNode('Loading'));
  const dots=document.createElement('span');dots.setAttribute('aria-hidden','true');
  loading.appendChild(dots);let dotCount=1;
  function drawLoading(){dots.textContent='.'.repeat(dotCount)+' '.repeat(3-dotCount);loading.dataset.dots=String(dotCount);}
  drawLoading();
  const loadingTimer=setInterval(()=>{dotCount=dotCount%3+1;drawLoading();},350);
  layer.append(black,logo,loading);document.body.appendChild(layer);
  let menuShown=false,started=false,finished=false,timer=0,popTimer=0;
  const menu=document.createElement('div');menu.id='chewStartMenu';
  Object.assign(menu.style,{position:'absolute',inset:'0',display:'none',alignItems:'center',justifyContent:'center',overflow:'auto',padding:'24px',boxSizing:'border-box',fontFamily:'Consolas, "Cascadia Mono", "Courier New", monospace',color:'#fff',background:'#000',userSelect:'none'});
  const panel=document.createElement('div');
  Object.assign(panel.style,{display:'flex',flexDirection:'column',alignItems:'center',gap:'clamp(16px,4vh,44px)',width:'min(100%,460px)',margin:'auto'});
  const menuLogo=document.createElement('img');menuLogo.src=logoSource.src;menuLogo.alt='GUM';menuLogo.draggable=false;
  Object.assign(menuLogo.style,{display:'block',width:'min(52vw,360px)',maxWidth:'100%',maxHeight:'27vh',objectFit:'contain'});
  const controls=document.createElement('div');controls.setAttribute('aria-label','Controls');
  Object.assign(controls.style,{display:'grid',gridTemplateColumns:'max-content 1fr',columnGap:'clamp(16px,5vw,48px)',rowGap:'clamp(5px,1.25vh,12px)',fontSize:'clamp(11px,1.65vh,15px)',lineHeight:'1.4',letterSpacing:'.025em'});
  for(const [key,action] of [['W A S D','MOVE'],['MOUSE','LOOK'],['SHIFT','RUN'],['SPACE','JUMP'],['LEFT CLICK','SPIT / REFILL'],['RIGHT CLICK (HOLD)','BLOW BUBBLE'],['E','MAP'],['V','MUTE / UNMUTE'],['ESC','RELEASE MOUSE']]){
    const k=document.createElement('span'),a=document.createElement('span');k.textContent=key;a.textContent=action;a.style.color='#aaa';controls.append(k,a);
  }
  const startButton=document.createElement('button');startButton.id='chewStartButton';startButton.type='button';startButton.textContent='CLICK TO START';
  Object.assign(startButton.style,{appearance:'none',background:'transparent',border:'1px solid #fff',borderRadius:'0',padding:'12px 24px',color:'#fff',font:'inherit',fontSize:'clamp(14px,2.1vh,20px)',letterSpacing:'.10em',cursor:'pointer'});
  startButton.addEventListener('mouseenter',()=>{startButton.style.background='#fff';startButton.style.color='#000';});
  startButton.addEventListener('mouseleave',()=>{startButton.style.background='transparent';startButton.style.color='#fff';});
  panel.append(menuLogo,controls,startButton);menu.appendChild(panel);layer.appendChild(menu);
  // Independent one-shot logo accent; unlocked by CLICK TO START.
  const LOGO_SFX_VOLUME = .55;
  const titleSoundData=fetch(new URL('./logo_sfx.flac',import.meta.url)).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.arrayBuffer();}).catch(e=>{console.warn('Logo sound unavailable:',e);return null;});
  let titleSoundContext=null,titleSoundBuffer=null,titleSoundGain=null,titleSoundMuted=false;
  const muteTitleSound=e=>{if(e.code==='KeyV'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){titleSoundMuted=!titleSoundMuted;if(titleSoundGain)titleSoundGain.gain.setTargetAtTime(titleSoundMuted?0:LOGO_SFX_VOLUME,titleSoundContext.currentTime,.015);}};
  window.addEventListener('keydown',muteTitleSound);
  function unlockTitleSound(){
    try{
      const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
      titleSoundContext=new AC();titleSoundContext.resume().catch(()=>{});
      titleSoundData.then(data=>data&&titleSoundContext.decodeAudioData(data)).then(buffer=>{titleSoundBuffer=buffer;}).catch(e=>console.warn('Logo sound decode:',e));
    }catch(e){console.warn('Logo sound initialization:',e);}
  }
  function playTitleSound(){
    if(!titleSoundContext||titleSoundContext.state!=='running'||!titleSoundBuffer||titleSoundMuted||document.hidden)return;
    try{
      const source=titleSoundContext.createBufferSource();source.buffer=titleSoundBuffer;
      titleSoundGain=titleSoundContext.createGain();titleSoundGain.gain.value=LOGO_SFX_VOLUME;
      source.connect(titleSoundGain);titleSoundGain.connect(titleSoundContext.destination);source.start();
    }catch(e){console.warn('Logo sound playback:',e);}
  }
  const START_BLACK_DELAY_MS = 1000;
  startButton.addEventListener('click',e=>{
    if(!menuShown||started||finished)return;
    e.stopPropagation();started=true;menu.remove();layer.style.pointerEvents='auto';
    keys.clear();
    unlockTitleSound();
    // The actual click supplies browser user activation. It never hits the spit handler.
    if(!overview&&!document.pointerLockElement){try{const p=renderer.domElement.requestPointerLock();p?.catch?.(()=>{});}catch{}}
    // After CLICK TO START, hold on a plain black screen briefly, then begin the intro.
    timer=setTimeout(beginReveal, START_BLACK_DELAY_MS);
  });
  let titleEnded=false;
  const finish=()=>{
    if(titleEnded||finished)return;
    titleEnded=true;
    if(started)finishStartupAudioFade();
    window.removeEventListener('keydown',muteTitleSound);
    if(titleSoundContext)titleSoundContext.close().catch(()=>{});
    clearTimeout(timer);clearTimeout(popTimer);clearInterval(loadingTimer);
    window.removeEventListener('resize',drawTitlePixels);
    logoSource.removeEventListener('load',drawTitlePixels);observer?.disconnect();
    const unlock=()=>{
      if(finished)return;
      keys.clear();clearPendingRefill();leftPressInPlay=false;
      finished=true;layer.remove();
      if(started)startupLog('Gameplay input ready');
    };
    // Preserve the title animation and sound timeline. Only a slow device
    // that has not finished refill preparation needs this additional gate.
    if(started&&!refill.ready&&!refill.failed){
      startupLog('Title finished; waiting for refill assets');
      logo.remove();
      // Reuse the original loading caption over the revealed world.
      loading.style.textShadow='0 1px 4px #000, 0 0 8px #000';
      layer.appendChild(loading);
      const extraDots=setInterval(()=>{dotCount=dotCount%3+1;drawLoading();},350);
      refill.prepare().finally(()=>{clearInterval(extraDots);unlock();});
    }else if(started){unlock();}
    else{finished=true;layer.remove();} // original fatal-loading escape
  };
  // Do not conceal an existing fatal loading message behind the title.
  const observer=status?new MutationObserver(()=>{
    if(/모델에 표시 가능한 메시지가 없습니다|도시 충돌 데이터 생성 실패|city\.glb를 불러오지 못했습니다/.test(status.textContent||'')){showLegacyHudForError();finish();}
  }):null;
  observer?.observe(status,{childList:true,characterData:true,subtree:true});
  function revealAfterFirstFrame(){
    if(menuShown||started||finished)return;
    menuShown=true;clearInterval(loadingTimer);loading.remove();menu.style.display='flex';startButton.focus({preventScroll:true});
    performance.mark('gum-start-menu-ready');console.info(`[GUM] CLICK TO START ready: ${(performance.now()/1000).toFixed(2)} s from navigation`);
  }
  function beginReveal(){
    const reveal=()=>{
      if(finished)return;
      const duration=TITLE_INTRO.revealMs, options={duration,easing:'ease-in-out',fill:'forwards'};
      const reveal=black.animate([{opacity:1},{opacity:0}],options);
       beginStartupAudioFade(reveal);
      // Hard cut: the scene begins to brighten first; no title fade-in.
      popTimer=setTimeout(()=>{
        if(finished)return;
        drawTitlePixels();
        logo.style.display='block';logo.style.opacity='1';
        playTitleSound();
        // Hold time starts at the title's hard-cut appearance, not the end of the scene fade.
        timer=setTimeout(()=>{
          if(finished)return;
          const fade=logo.animate([{opacity:1},{opacity:0}],{duration:TITLE_INTRO.titleFadeMs,easing:'ease-in-out',fill:'forwards'});
          fade.onfinish=finish;
        },Math.max(0,TITLE_INTRO.titleHoldMs));
      },Math.min(duration,Math.max(0,TITLE_INTRO.titlePopDelayMs)));
    };
    timer=setTimeout(reveal,Math.max(0,TITLE_INTRO.minBlackMs));
  }
  return {revealAfterFirstFrame,blocksInput:()=>!finished,waitingForStart:()=>menuShown&&!started&&!finished,canShowHints:()=>started&&finished};
})();

// Minimal, session-only contextual captions. No panel, icons or input capture.
const CONTROL_HINTS = {fontSize:24, letterSpacing:2, opacity:1, fadeIn:.4, hold:4, fadeOut:.8, gap:3, firstDelay:2, walkDistance:1, spitAfter:8, bubbleAfter:18, mapDistance:35, mapAfter:30, soundAfter:40};
const controlHints=(()=>{
  const config=CONTROL_HINTS;
  const el=document.createElement('div');el.id='chewControlHint';el.setAttribute('role','status');el.setAttribute('aria-live','polite');
  Object.assign(el.style,{position:'fixed',top:'50%',left:'50%',transform:'translate(-50%,-50%)',zIndex:'100',pointerEvents:'none',userSelect:'none',fontFamily:'Consolas, "Cascadia Mono", "Courier New", monospace',fontSize:`${config.fontSize}px`,fontWeight:'400',letterSpacing:`${config.letterSpacing}px`,lineHeight:'1.4',color:'#fff',textShadow:'0 1px 3px rgba(0,0,0,.65)',whiteSpace:'nowrap',opacity:'0',visibility:'hidden',maxWidth:'96vw'});
  document.body.appendChild(el);
  const captions={run:'SHIFT — RUN',spit:'LMB — SPIT',refill:'LMB — REFILL',bubble:'HOLD RMB — BLOW BUBBLE',map:'E — MAP',sound:'V — TOGGLE SOUND'};
  const used=new Set(),shown=new Set();
  let clock=0,distance=0,refilled=false,refillWasActive=false,current=null,age=0,nextAt=config.firstDelay,exit=null;
  function hide(){el.style.opacity='0';el.style.visibility='hidden';el.textContent='';el.style.zIndex='100';}
  function complete(){if(current)shown.add(current);current=null;exit=null;hide();nextAt=clock+config.gap;}
  // Fade from the actual displayed opacity, even during the entrance animation.
  function fadeCurrent(){
    if(!current||exit)return;
    const from=Number(el.style.opacity)||0;
    if(from<=0||config.fadeOut<=0){complete();return;}
    exit={from,elapsed:0};
  }
  function advanceFade(dt){
    if(!exit)return false;
    exit.elapsed+=dt;
    if(exit.elapsed>=config.fadeOut){complete();return false;}
    el.style.opacity=String(exit.from*Math.max(0,1-exit.elapsed/config.fadeOut));return true;
  }
  function mark(id){used.add(id);if(current===id)fadeCurrent();}
  function suspend(allowMapFade=false){
    if(allowMapFade&&current==='map'&&exit){el.style.zIndex='1001';return;}
    if(current){current=null;nextAt=Math.max(nextAt,clock+1);}exit=null;hide();
  }
  function movement(meters,sprinting,eligible){if(sprinting&&meters>1e-5)mark('run');if(eligible)distance+=Math.max(0,meters);}
  function update(dt,{active,chewing,refilling,empty,mapOpen=false}){
    if(refillWasActive&&!refilling&&chewing)refilled=true;
    refillWasActive=refilling;
    if(!active||document.hidden){
      if(!document.hidden&&mapOpen&&current==='map'&&exit){advanceFade(dt);return;}
      suspend();return;
    }
    clock+=dt;
    if(current==='refill'&&!empty)fadeCurrent();
    if(exit&&advanceFade(dt))return;
    // Prioritize the refill caption, without abruptly cutting off the outgoing caption.
    if(empty&&used.has('spit')&&!used.has('refill')&&!shown.has('refill')&&current!=='refill'){
      if(current){fadeCurrent();if(exit)return;}
      current='refill';age=0;el.textContent=captions.refill;el.style.opacity='0';el.style.visibility='visible';return;
    }
    if(current){
      age+=dt;
      const end=config.fadeIn+config.hold+config.fadeOut;
      if(age>=end){complete();return;}
      const alpha=Math.min(1,age/Math.max(.001,config.fadeIn), (end-age)/Math.max(.001,config.fadeOut));
      el.style.opacity=String(config.opacity*Math.max(0,alpha));return;
    }
    if(clock<nextAt)return;
    const candidates=[['run',distance>=config.walkDistance],['spit',clock>=config.spitAfter&&chewing],['bubble',chewing&&(refilled||clock>=config.bubbleAfter)],['map',distance>=config.mapDistance||clock>=config.mapAfter],['sound',clock>=config.soundAfter]];
    const choice=candidates.find(([id,eligible])=>eligible&&!used.has(id)&&!shown.has(id));
    if(!choice)return;
    current=choice[0];age=0;el.textContent=captions[current];el.style.opacity='0';el.style.visibility='visible';
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();});
  return {mark,movement,update,suspend};
})();

const scene=new THREE.Scene(); scene.background=new THREE.Color(0x9da9b2);
// Gentle distance haze. Exponential-squared fog leaves nearby objects clear.
// Distances are in the same world units as WALK_SPEED (assumed meters).
const FOG_COLOR = 0xb8cdd9;
const FOG_DENSITY = 0.0035;
scene.fog = new THREE.FogExp2(FOG_COLOR, FOG_DENSITY);
// The sky panorama remains unaffected by scene fog.

// Visual style: low-resolution rendering only; no color quantization.
const PIXEL_HEIGHT = 270;
// PS1-style presentation: throttle rendering, not controls or simulation.
const TARGET_FPS = 30;
const FRAME_INTERVAL = 1000 / TARGET_FPS;
let nextRenderAt = null;
let lastRenderOverview = null;
const renderer=new THREE.WebGLRenderer({antialias:false});
const tongue=createTongue();
const gum=createGum();
const mouth=createMouth();
renderer.setPixelRatio(1);
renderer.outputColorSpace=THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);
// Render the city at a low resolution. The second pass preserves display-space
// colors, and nearest-neighbor sampling keeps the city pixels sharp.
// The final canvas is native viewport resolution for the mouth artwork.
const cityTarget=new THREE.WebGLRenderTarget(1,1,{
  minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,
  depthBuffer:true,stencilBuffer:false,generateMipmaps:false,
  type:THREE.HalfFloatType
});
// Native-resolution transparent tongue pass, in front of the jaw artwork.
const tongueTarget=new THREE.WebGLRenderTarget(1,1,{
  minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,
  depthBuffer:true,stencilBuffer:false,generateMipmaps:false,
  type:THREE.HalfFloatType
});
const postScene=new THREE.Scene();
const postCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
const postMaterial=new THREE.ShaderMaterial({
  uniforms:{tCity:{value:cityTarget.texture}},
  vertexShader:`varying vec2 vUv;
    void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}`,
  fragmentShader:`uniform sampler2D tCity;
    varying vec2 vUv;
    vec3 toSRGB(vec3 c){
      c=clamp(c,0.0,1.0);
      return mix(12.92*c,1.055*pow(c,vec3(1.0/2.4))-0.055,step(vec3(0.0031308),c));
    }
    void main(){
      vec3 color=toSRGB(texture2D(tCity,vUv).rgb);
      gl_FragColor=vec4(color,1.0);
    }`,
  depthTest:false,depthWrite:false,toneMapped:false
});
const postQuad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),postMaterial);
postQuad.frustumCulled=false;postScene.add(postQuad);
const tonguePostScene=new THREE.Scene();
const tonguePostMaterial=new THREE.ShaderMaterial({
  uniforms:{tTongue:{value:tongueTarget.texture}},
  vertexShader:postMaterial.vertexShader,
  fragmentShader:`uniform sampler2D tTongue;
    varying vec2 vUv;
    vec3 toSRGB(vec3 c){
      c=clamp(c,0.0,1.0);
      return mix(12.92*c,1.055*pow(c,vec3(1.0/2.4))-0.055,step(vec3(0.0031308),c));
    }
    void main(){
      vec4 c=texture2D(tTongue,vUv);
      if(c.a<=0.0001)discard;
      gl_FragColor=vec4(toSRGB(c.rgb/max(c.a,0.0001)),c.a);
    }`,
  transparent:true,depthTest:false,depthWrite:false,toneMapped:false
});
const tonguePostQuad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),tonguePostMaterial);
tonguePostQuad.frustumCulled=false;tonguePostScene.add(tonguePostQuad);
const tongueClearColor=new THREE.Color();
function resizeOutput(){
  renderer.setSize(Math.max(1,innerWidth),Math.max(1,innerHeight),false);
}

function resizePixelView(){
  const h=Math.max(1,Math.min(PIXEL_HEIGHT,innerHeight));
  const w=Math.max(1,Math.round(h*innerWidth/Math.max(1,innerHeight)));
  resizeOutput();
  cityTarget.setSize(w,h);
  tongueTarget.setSize(Math.max(1,innerWidth),Math.max(1,innerHeight));
}
resizePixelView();
// Smooth texture sampling at a distance, while keeping the final screen pixels sharp.
function balanceCityTextures(root){
  const seen=new Set();
  const anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  root.traverse(obj=>{
    if(!obj.isMesh)return;
    const materials=Array.isArray(obj.material)?obj.material:[obj.material];
    for(const material of materials){
      if(!material)continue;
      for(const texture of Object.values(material)){
        if(!texture?.isTexture || seen.has(texture))continue;
        seen.add(texture);
        texture.magFilter=THREE.LinearFilter;
        if(!texture.isCompressedTexture){
          texture.minFilter=THREE.LinearMipmapLinearFilter;
          texture.generateMipmaps=true;
        }else{
          texture.minFilter=texture.mipmaps.length>1?THREE.LinearMipmapLinearFilter:THREE.LinearFilter;
        }
        texture.anisotropy=anisotropy;
        texture.needsUpdate=true;
      }
    }
  });
  console.log('Balanced texture filtering:',seen.size,'city textures; anisotropy:',anisotropy);
}
// Sky is background only, not an environment light: preserve city lighting.
// Optional real panorama: sky.jpg (equirectangular) or sky.hdr (Radiance HDR).
const SKY_ROTATION=0;
const SKY_HDR_EXPOSURE=1;
function showSky(texture){
  const previous=scene.background;
  texture.mapping=THREE.EquirectangularReflectionMapping;
  texture.magFilter=THREE.LinearFilter;
  texture.minFilter=THREE.LinearFilter;
  texture.generateMipmaps=false;
  texture.needsUpdate=true;
  scene.background=texture;
  scene.backgroundRotation.y=SKY_ROTATION;
  if(previous?.isTexture && previous!==texture)previous.dispose();
}
function hdrToDisplayTexture(hdr){
  const {data,width,height}=hdr.image;
  const stride=data.length/(width*height);
  const samples=[];
  for(let y=0;y<height/2;y+=4)for(let x=0;x<width;x+=4){
    const i=(y*width+x)*stride;
    const l=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
    if(Number.isFinite(l)&&l>0)samples.push(l);
  }
  samples.sort((a,b)=>a-b);
  const white=samples[Math.floor(samples.length*.90)]||1;
  const exposure=1.6*SKY_HDR_EXPOSURE/Math.max(white,1e-6);
  const pixels=new Uint8Array(width*height*4);
  const srgb=v=>v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055;
  for(let j=0;j<width*height;j++){
    const i=j*stride,k=j*4;
    const r=Math.max(0,data[i])*exposure,g=Math.max(0,data[i+1])*exposure,b=Math.max(0,data[i+2])*exposure;
    const l=.2126*r+.7152*g+.0722*b;
    const scale=1/(1+l);
    pixels[k]=Math.round(255*srgb(Math.min(1,r*scale)));
    pixels[k+1]=Math.round(255*srgb(Math.min(1,g*scale)));
    pixels[k+2]=Math.round(255*srgb(Math.min(1,b*scale)));
    pixels[k+3]=255;
  }
  const tex=new THREE.DataTexture(pixels,width,height,THREE.RGBAFormat);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.flipY=hdr.flipY;
  hdr.dispose();
  return tex;
}
async function loadSky(){
  const path='./sky.hdr';
  try{
    const texture=hdrToDisplayTexture(await new RGBELoader().setDataType(THREE.FloatType).loadAsync(path));
    showSky(texture);
    console.log('Real sky panorama:',path);
    startupLog('Sky ready');
  }catch(e){console.warn('HDR sky unavailable; keeping procedural sky:',e);}
}
const skyReady=loadSky();
const camera=new THREE.PerspectiveCamera(75,innerWidth/innerHeight,.05,10000); camera.rotation.order='YXZ';
scene.add(new THREE.HemisphereLight(0xffffff,0x9b9b9b,2.2));
const sun=new THREE.DirectionalLight(0xffffff,1.5); sun.position.set(20,50,30); scene.add(sun);
const ray=new THREE.Raycaster(), keys=new Set(), move=new THREE.Vector3(), center=new THREE.Vector3(), size=new THREE.Vector3();
const WALK_SPEED=2.5, STEP_LENGTH=0.95, BOB_HEIGHT=0.055, SWAY_ANGLE=0.006;
// Sprint and jump: world units are assumed to be meters, as before.
const SPRINT_SPEED=WALK_SPEED*3, SPRINT_STEP_LENGTH=1.8;
const WALK_FOV=75, SPRINT_FOV=86, FOV_RESPONSE=9;
const GRAVITY=9.8, JUMP_HEIGHT=0.55;
const JUMP_PREP=.16, JUMP_RECOVER=.30;
// Times sampled from the supplied Mixamo jump clip.
const CLIP_TAKEOFF=.73, CLIP_LAND=1.27;
const RUN_EYE_DROP=.045;
// Keep view ahead of the animated neck, not at a fixed offset from the hips.
const NECK_CLEARANCE=.16;
const HEAD_CLEARANCE=.09;
const VIEW_RESPONSE=18;
let jumpStage='idle', jumpTime=0, jumpClipTime=0, jumpCameraDip=0;
let jumpOffset=0, jumpVelocity=0, airborne=false;
let sprintBlend=0;
const upAxis=new THREE.Vector3(0,1,0);
let baseEyeY=0, walkPhase=0, bobBlend=0, walkRoll=0;
let city, ready=false, yaw=0,pitch=0,unit=1, eye=1.65, last=performance.now();
// Actual Mixamo animation clips, with horizontal root motion removed offline.
const playerBody = new THREE.Group();
playerBody.visible=false;scene.add(playerBody);
const bodyOffset=new THREE.Vector3();
const neckPoint=new THREE.Vector3(), headPoint=new THREE.Vector3();
let neckBone=null, headBone=null, neckCapMesh=null;
const capPoint=new THREE.Vector3();
// The Mixamo GLB has a separate, 78-vertex planar neck-cap primitive.
// Keep it intact to seal the torso, but move it below the view when looking down.
function neckCapClearance(eyeY, viewPitch){
  if(!neckCapMesh || viewPitch>=0)return 0;
  const slope=Math.tan(THREE.MathUtils.degToRad(camera.fov*.5))*1.06;
  const sin=Math.sin(viewPitch),cos=Math.cos(viewPitch);
  const divisor=-sin+slope*cos;
  if(divisor<=0)return 0;
  let back=0;
  const position=neckCapMesh.geometry.attributes.position;
  for(let i=0;i<position.count;i++){
    // getVertexPosition includes current bone deformation for a SkinnedMesh.
    neckCapMesh.getVertexPosition(i,capPoint);
    neckCapMesh.localToWorld(capPoint);
    playerBody.worldToLocal(capPoint);
    const dy=capPoint.y-eyeY;
    // For q=capPoint.z-back, impose viewY <= -slope*viewDepth.
    // This keeps the neck cap below the bottom of the camera frustum.
    back=Math.max(back,capPoint.z+dy*(cos+slope*sin)/divisor+.025);
  }
  return back;
}
let bodyBack=.20, bodySide=0, bodyEye=1.65;
function readBodyPoint(bone,out){
  bone.getWorldPosition(out);
  playerBody.worldToLocal(out);
  return out;
}
let characterReady=false, characterMixer=null, activeAction=null, activeName='';
const characterActions=new Map();
const jumpFlight=2*Math.sqrt(2*GRAVITY*JUMP_HEIGHT)/GRAVITY;
new GLTFLoader().load('./character.glb',g=>{
  playerBody.add(g.scene);balanceCityTextures(g.scene);
  g.scene.traverse(o=>{
    if(o.isSkinnedMesh){
      o.frustumCulled=false;
      const pos=o.geometry.attributes.position;
      if(pos?.count===78){
        let lo=Infinity,hi=-Infinity;
        for(let i=0;i<pos.count;i++){lo=Math.min(lo,pos.getY(i));hi=Math.max(hi,pos.getY(i));}
        if(hi-lo<.0001)neckCapMesh=o;
      }
    }
    if(o.isBone){
      const name=o.name.toLowerCase().replace(/[^a-z0-9]/g,'');
      if(name.endsWith('neck'))neckBone=o;
      if(name.endsWith('head'))headBone=o;
    }
  });
  characterMixer=new THREE.AnimationMixer(g.scene);
  for(const clip of g.animations){
    const action=characterMixer.clipAction(clip);
    if(clip.name==='Jump'){
      action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;
      action.setEffectiveTimeScale(1);
    }
    characterActions.set(clip.name,action);
  }
  characterReady=true;updatePlayerBody();
  console.log('Mixamo animations:',g.animations.map(c=>[c.name,c.duration]));
},undefined,e=>console.error('character.glb could not load',e));
function updatePlayerBody(forward=0,side=0,dt=0){
  playerBody.visible=ready&&characterReady&&!overview;
  if(!characterReady||!ready||overview)return;
  const groundY=baseEyeY-eye+jumpOffset;
  // Character always faces the horizontal camera heading, never camera pitch.
  playerBody.position.set(camera.position.x,groundY,camera.position.z);
  playerBody.rotation.y=yaw+Math.PI;playerBody.scale.setScalar(unit);
  const moving=forward!==0||side!==0;
  const sprinting=moving&&(keys.has('ShiftLeft')||keys.has('ShiftRight'));
  const desired=jumpStage!=='idle'?'Jump':moving?(sprinting?'Running':'Walking'):'Idle';
  const next=characterActions.get(desired);
  if(next&&activeName!==desired){
    const prev=activeAction;
    next.reset().setEffectiveWeight(1);
    next.setEffectiveTimeScale(1);
    next.play();
    if(desired==='Jump')next.paused=true;
    if(prev&&prev!==next){prev.crossFadeTo(next,desired==='Jump'?.065:.14,false);}
    activeAction=next;activeName=desired;
  }
  if(activeAction&&(desired==='Walking'||desired==='Running')){
    // Actual Mixamo gait length differs from game speed; moderate playback adjustment.
    const rate=desired==='Running'?1.18:1.15;
    activeAction.setEffectiveTimeScale(forward<0?-rate:rate);
    if(activeAction.time===0&&forward<0)activeAction.time=activeAction.getClip().duration;
  }
  if(desired==='Jump'&&activeAction)activeAction.time=Math.min(jumpClipTime,activeAction.getClip().duration-.001);
  characterMixer.update(dt);
  // Sample AFTER the animation mixer (including crossfades), in character units.
  // A forward-leaning jump can otherwise move the neck ahead of a fixed camera.
  playerBody.updateMatrixWorld(true);
  const nominalEye=(camera.position.y-groundY)/unit;
  let targetEye=nominalEye;
  let requiredBack=THREE.MathUtils.lerp(.20,.19,sprintBlend);
  let targetSide=0;
  if(neckBone&&headBone){
    readBodyPoint(neckBone,neckPoint);
    readBodyPoint(headBone,headPoint);
    if(jumpStage!=='idle'){
      // Follow the compressed pose only partly to keep the city view stable.
      targetEye=THREE.MathUtils.clamp(headPoint.y+.13,nominalEye-.28,nominalEye+.06);
    }
    targetEye=Math.max(targetEye,headPoint.y+.075,neckPoint.y+.15);
    if(dt>0)bodyEye=THREE.MathUtils.damp(bodyEye,targetEye,VIEW_RESPONSE,dt);
    else bodyEye=targetEye;
    bodyEye=Math.max(bodyEye,headPoint.y+.075,neckPoint.y+.15);
    camera.position.y=groundY+bodyEye*unit;
    // More clearance when looking down from a high eye position, so that the
    // cut neck/back stays behind the view rather than under the camera.
    const verticalGap=Math.max(0,bodyEye-neckPoint.y-.19);
    requiredBack=Math.max(requiredBack,
      neckPoint.z+NECK_CLEARANCE+verticalGap*.70,
      headPoint.z+HEAD_CLEARANCE+verticalGap*.55);
    targetSide=headPoint.x;
  }else{
    bodyEye=nominalEye;
  }
  // Extra clearance only if the actual animated cap would enter the view.
  // Keep the existing camera position, animation, and normal running alignment.
  requiredBack=Math.max(requiredBack,neckCapClearance(bodyEye,pitch));
  // Back away immediately when a pose needs room; ease back on recovery.
  bodyBack=dt>0?Math.max(requiredBack,THREE.MathUtils.damp(bodyBack,requiredBack,VIEW_RESPONSE,dt)):requiredBack;
  bodySide=dt>0?THREE.MathUtils.damp(bodySide,targetSide,VIEW_RESPONSE,dt):targetSide;
  // Local model +Z faces the view direction; shift the model BACK, not the world camera.
  bodyOffset.set(bodySide*unit,0,bodyBack*unit).applyAxisAngle(upAxis,yaw);
  playerBody.position.add(bodyOffset);
  playerBody.updateMatrixWorld(true);
}

// Collision is independent of the visual, animated character and neck alignment.
// Build a static spatial index of city triangles, not a bounding box per building.
const COLLISION_RADIUS=.28, COLLISION_HEIGHT=1.78, STEP_UP=.35;
const FLOOR_NORMAL=.60, PHYSICS_DT=1/120, CONTACT_SKIN=.0005;
// Small terrain drops are ordinary locomotion, not deliberate jumps.
const STEP_DROP=STEP_UP, STEP_DROP_TOLERANCE=.02;
let lastSupportedFootY=null;
let cityCollision=null, npcPropCollision=null, mapBottomY=0, grounded=false;
const collider=new Capsule(new THREE.Vector3(),new THREE.Vector3(),COLLISION_RADIUS);
const feet=new THREE.Vector3(), displacement=new THREE.Vector3();
const oldStart=new THREE.Vector3(), oldEnd=new THREE.Vector3();
const stepStart=new THREE.Vector3(),stepEnd=new THREE.Vector3();
const pA=new THREE.Vector3(),pB=new THREE.Vector3(),bestA=new THREE.Vector3(),bestB=new THREE.Vector3();
const edgeA=new THREE.Vector3(),edgeB=new THREE.Vector3(),edgeR=new THREE.Vector3();
const planeNormal=new THREE.Vector3(),contactNormal=new THREE.Vector3();
const triangleList=[];
// A short forward footprint probe handles the rounded capsule's tendency to
// get stuck against a curb before its center can reach the top.
const curbProbe=new Capsule(new THREE.Vector3(),new THREE.Vector3(),.025);
const curbTriangles=[],curbRay=new THREE.Ray(),curbNormal=new THREE.Vector3();
const curbPoint=new THREE.Vector3();
let curbSupport=null;
function curbTopAt(x,z,bottom,top){
  if(!cityCollision || top<=bottom)return null;
  curbProbe.radius=.025*unit;
  curbProbe.start.set(x,bottom,z);curbProbe.end.set(x,top,z);
  curbTriangles.length=0;cityCollision.getCapsuleTriangles(curbProbe,curbTriangles);
  curbRay.origin.set(x,top,z);curbRay.direction.set(0,-1,0);
  let best=null;
  for(const tri of curbTriangles){
    tri.getNormal(curbNormal);
    if(Math.abs(curbNormal.y)<FLOOR_NORMAL)continue;
    if(!curbRay.intersectTriangle(tri.a,tri.b,tri.c,false,curbPoint))continue;
    if(curbPoint.y>=bottom-1e-6 && curbPoint.y<=top+1e-6 && (best===null||curbPoint.y>best))best=curbPoint.y;
  }
  return best;
}
function syncFeet(){feet.copy(collider.start);feet.y-=collider.radius;}
function placeCollider(point){
  collider.radius=COLLISION_RADIUS*unit;
  collider.start.copy(point);collider.start.y+=collider.radius+.005*unit;
  collider.end.copy(point);collider.end.y+=COLLISION_HEIGHT*unit-collider.radius+.005*unit;
  syncFeet();
}
// Closest points on two finite segments (including parallel/degenerate edges).
function closestSegments(a,b,c,d){
  edgeA.subVectors(b,a);edgeB.subVectors(d,c);edgeR.subVectors(a,c);
  const aa=edgeA.lengthSq(),ee=edgeB.lengthSq(),ff=edgeB.dot(edgeR),eps=1e-12;
  let s=0,t=0;
  if(aa<=eps&&ee<=eps){pA.copy(a);pB.copy(c);return;}
  if(aa<=eps)t=THREE.MathUtils.clamp(ff/ee,0,1);
  else{
    const cc=edgeA.dot(edgeR);
    if(ee<=eps)s=THREE.MathUtils.clamp(-cc/aa,0,1);
    else{
      const bb=edgeA.dot(edgeB),den=aa*ee-bb*bb;
      if(den>eps)s=THREE.MathUtils.clamp((bb*ff-cc*ee)/den,0,1);
      t=(bb*s+ff)/ee;
      if(t<0){t=0;s=THREE.MathUtils.clamp(-cc/aa,0,1);}
      else if(t>1){t=1;s=THREE.MathUtils.clamp((bb-cc)/aa,0,1);}
    }
  }
  pA.copy(a).addScaledVector(edgeA,s);pB.copy(c).addScaledVector(edgeB,t);
}
// Exact segment-to-triangle distance: two endpoints, three edges and a possible
// face intersection. Two-sided collision also handles thin, one-sided decks.
function capsuleTriangleDepth(tri,shape=collider){
  tri.getNormal(planeNormal);
  if(planeNormal.lengthSq()<.5)return 0;
  let best=Infinity;
  function consider(){const d=pA.distanceToSquared(pB);if(d<best){best=d;bestA.copy(pA);bestB.copy(pB);}}
  const d0=planeNormal.dot(pA.subVectors(shape.start,tri.a));
  const d1=planeNormal.dot(pA.subVectors(shape.end,tri.a));
  if(d0*d1<=0&&Math.abs(d0-d1)>1e-12){
    pA.copy(shape.start).lerp(shape.end,d0/(d0-d1));
    if(tri.containsPoint(pA)){pB.copy(pA);consider();}
  }
  pA.copy(shape.start);tri.closestPointToPoint(pA,pB);consider();
  pA.copy(shape.end);tri.closestPointToPoint(pA,pB);consider();
  closestSegments(shape.start,shape.end,tri.a,tri.b);consider();
  closestSegments(shape.start,shape.end,tri.b,tri.c);consider();
  closestSegments(shape.start,shape.end,tri.c,tri.a);consider();
  if(best>=shape.radius*shape.radius)return 0;
  const distance=Math.sqrt(best);
  if(distance>1e-8)contactNormal.subVectors(bestA,bestB).multiplyScalar(1/distance);
  else contactNormal.copy(planeNormal).multiplyScalar(d0+d1<0?-1:1);
  return shape.radius-distance;
}
function resolveCity(){
  let floor=false,ceiling=false,wall=false;
  if(!cityCollision)return {floor,ceiling,wall};
  // Repeat after each pass to account for corners and newly encountered faces.
  for(let pass=0;pass<4;pass++){
    triangleList.length=0;cityCollision.getCapsuleTriangles(collider,triangleList);
    let changed=false;
    for(const tri of triangleList){
      const depth=capsuleTriangleDepth(tri);
      if(!(depth>1e-7))continue;
      const ny=contactNormal.y;
      if(ny>=FLOOR_NORMAL)floor=true;
      else if(ny<-.45)ceiling=true;
      else wall=true;
      collider.translate(displacement.copy(contactNormal).multiplyScalar(depth+CONTACT_SKIN*unit));
      changed=true;
    }
    if(!changed)break;
  }
  return {floor,ceiling,wall};
}
function moveCollider(x,y,z){
  collider.translate(displacement.set(x,y,z));
  return resolveCity();
}
function moveHorizontal(dx,dz){
  if(!dx&&!dz)return;
  oldStart.copy(collider.start);oldEnd.copy(collider.end);
  const hit=moveCollider(dx,0,dz);
  const requested=Math.hypot(dx,dz);
  const ux=dx/requested,uz=dz/requested;
  const progress=(collider.start.x-oldStart.x)*ux+(collider.start.z-oldStart.z)*uz;
  if(!grounded||progress>=requested*.93)return;
  // Preserve ordinary sliding if the step attempt fails.
  stepStart.copy(collider.start);stepEnd.copy(collider.end);
  const oldFoot=oldStart.y-collider.radius;
  const probeDistance=collider.radius+.045*unit;
  const ox=ux*probeDistance,oz=uz*probeDistance;
  // Only climb onto a real, nearby walkable surface no higher than STEP_UP.
  const top=curbTopAt(oldStart.x+dx+ox,oldStart.z+dz+oz,
    oldFoot+.025*unit,oldFoot+STEP_UP*unit);
  if(top!==null){
    collider.start.copy(oldStart);collider.end.copy(oldEnd);
    const lift=top-oldFoot+.012*unit;
    const lifted=moveCollider(0,lift,0);
    const clearLift=!lifted.ceiling && collider.start.y>=oldStart.y+lift-.003*unit &&
      Math.hypot(collider.start.x-oldStart.x,collider.start.z-oldStart.z)<.008*unit;
    if(clearLift){
      const raised=moveCollider(dx,0,dz);
      const newProgress=(collider.start.x-oldStart.x)*ux+(collider.start.z-oldStart.z)*uz;
      const newFoot=collider.start.y-collider.radius;
      if(!raised.ceiling && newProgress>=requested*.85 && newProgress>progress+.0001*unit &&
         newFoot>=top-.004*unit && newFoot<=oldFoot+(STEP_UP+.02)*unit){
        // Retain support just at the curb lip until the capsule moves onto it.
        // Never teleport forward: the normal walking/sprinting displacement is used.
        curbSupport={height:top,ox,oz};
        return;
      }
    }
    collider.start.copy(stepStart);collider.end.copy(stepEnd);
  }
  // Keep the previous sweep-based step logic as a fallback for irregular stairs.
  if(!hit.wall||progress>=requested*.75)return;
  collider.start.copy(oldStart);collider.end.copy(oldEnd);
  const lift=STEP_UP*unit;
  const lifted=moveCollider(0,lift,0);
  if(!lifted.ceiling&&collider.start.y>=oldStart.y+lift-.015*unit){
    moveCollider(dx,0,dz);
    let support=false;
    for(let i=0;i<7;i++){
      if(moveCollider(0,-(lift+.035*unit)/7,0).floor){support=true;break;}
    }
    const newProgress=(collider.start.x-oldStart.x)*ux+(collider.start.z-oldStart.z)*uz;
    const rise=collider.start.y-oldStart.y;
    if(support&&newProgress>progress+.001*unit&&rise>=-.04*unit&&rise<=lift+.015*unit){curbSupport=null;return;}
  }
  collider.start.copy(stepStart);collider.end.copy(stepEnd);
}
// A curb can support the front of the capsule even before its center crosses
// the edge. Release the assistance as soon as normal ground contact resumes,
// the player leaves the curb, or the player jumps.
function settleVertical(dy,direction,speed){
  if(!curbSupport||!grounded||dy>0){curbSupport=null;return moveCollider(0,dy,0);}
  const {height,ox,oz}=curbSupport;
  const centerTop=curbTopAt(collider.start.x,collider.start.z,height-.018*unit,height+.018*unit);
  const frontTop=curbTopAt(collider.start.x+ox,collider.start.z+oz,height-.018*unit,height+.018*unit);
  const movingAway=speed>0 && direction.x*ox+direction.z*oz<-.001*unit;
  if(centerTop!==null||frontTop===null||movingAway){curbSupport=null;return moveCollider(0,dy,0);}
  const foot=collider.start.y-collider.radius;
  if(Math.abs(foot-height)>.04*unit){curbSupport=null;return moveCollider(0,dy,0);}
  // Do not force the capsule into a surface or bypass collision resolution.
  const sink=Math.max(dy,height+.012*unit-foot);
  const result=moveCollider(0,Math.min(0,sink),0);
  return {floor:true,ceiling:result.ceiling,wall:result.wall};
}
function startFall(){
  curbSupport=null;
  jumpStage='air';jumpTime=0;jumpClipTime=CLIP_TAKEOFF;
  jumpCameraDip=0;airborne=true;
}
function advancePhysics(dt, direction, speed){
  if(dt<=0)return;
  const steps=Math.max(1,Math.ceil(dt/PHYSICS_DT)),h=dt/steps;
  for(let i=0;i<steps;i++){
    if(jumpStage==='prepare'){
      jumpTime+=h;
      const t=Math.min(1,jumpTime/JUMP_PREP);
      jumpClipTime=CLIP_TAKEOFF*t;
      jumpCameraDip=-.12*Math.sin(Math.PI*t)*unit;
      if(t>=1&&grounded){
        startFall();jumpVelocity=Math.sqrt(2*GRAVITY*JUMP_HEIGHT)*unit;grounded=false;
        jumpSfx.takeoff();
      }
    }else if(jumpStage==='land'){
      jumpTime+=h;
      const t=Math.min(1,jumpTime/JUMP_RECOVER);
      jumpCameraDip=-.085*Math.sin(Math.PI*t)*unit;
      const end=characterActions.get('Jump')?.getClip().duration??2.1667;
      jumpClipTime=THREE.MathUtils.lerp(CLIP_LAND,end,t);
      if(t>=1){jumpStage='idle';jumpTime=0;jumpCameraDip=0;airborne=false;}
    }
    moveHorizontal(direction.x*speed*h*unit,direction.z*speed*h*unit);
    const wasGrounded=grounded;
    jumpVelocity=Math.max(-30*unit,jumpVelocity-GRAVITY*h*unit);
    const dy=wasGrounded?Math.min(jumpVelocity*h,-.025*unit):jumpVelocity*h;
    const hit=settleVertical(dy,direction,speed);
    grounded=dy<=0&&hit.floor;
    if(hit.ceiling&&jumpVelocity>0)jumpVelocity=0;
    const footY=collider.start.y-collider.radius;
    if(grounded){
      lastSupportedFootY=footY;
      const impactSpeed=Math.max(0,-jumpVelocity/unit);
      jumpVelocity=0;
      if(jumpStage==='air'){jumpStage='land';jumpTime=0;jumpClipTime=CLIP_LAND;airborne=false;jumpSfx.land(impactSpeed);}
    }else{
      // Space-triggered jumps already enter the air state at takeoff. A brief
      // loss of floor contact while stepping up/down a curb must not select Jump.
      // Gravity and collision continue normally, even while locomotion plays.
      const drop=lastSupportedFootY===null?Infinity:lastSupportedFootY-footY;
      const bigDrop=drop>(STEP_DROP+STEP_DROP_TOLERANCE)*unit;
      if(jumpStage==='prepare'||(jumpStage!=='air'&&bigDrop))startFall();
      if(jumpStage==='air'){
        jumpTime+=h;
        jumpClipTime=THREE.MathUtils.lerp(CLIP_TAKEOFF,CLIP_LAND,Math.min(.98,jumpTime/jumpFlight));
      }
    }
  }
  syncFeet();
  // The actual collider height includes gravity, terrain and jump height. The
  // old animation-only jumpOffset must remain zero to avoid double movement.
  jumpOffset=0;baseEyeY=feet.y+eye;
  camera.position.x=feet.x;camera.position.z=feet.z;
  if(feet.y<mapBottomY-20*unit)resetSpawn();
}

// Paste the console's FIXED_SPAWN line here to publish a shared default.
// Coordinates are feet position in world units; yaw/pitch are radians.
const FIXED_SPAWN = {x:-16,y:-1.1247,z:-250,yaw:-2.0944,pitch:0.05};
const SPAWN_STORAGE_KEY='chew.spawn.v1:'+location.pathname.replace(/index\.html$/i,'');
let spawn=null,defaultSpawn=null;
// Spawn editor overview is independent of the walking camera and physics.
let overview=false, mapHeight=1, mapFocus=new THREE.Vector3(), mapDrag=null;
const mapCamera=new THREE.OrthographicCamera(-1,1,1,-1,.05,10000);
mapCamera.up.set(0,0,-1);
const mapMouse=new THREE.Vector2();
const mapRay=new THREE.Raycaster();
// The playable city is only the central square of the much larger scenery GLB.
// Match the supplied overhead reference, retaining the pedestrian/road network.
const PLAY_MAP={minX:-503,maxX:175,minZ:-522,maxZ:156};
const PLAY_MAP_SIZE=PLAY_MAP.maxZ-PLAY_MAP.minZ;

// CHEW: supplied circular SVG map, layered over the live first-person view.
// Both user exports contained both artworks. Only viewBoxes / isolation changed.
// Registration: artwork x=3050.28+2*(worldX+503), y=725.96+2*(worldZ+522).
const PLAY_OVERLAY_MAP_ART="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjMwNTAuMjggNzI1Ljk2IDEzNTYgMTM1NiI+PGRlZnM+CiAgICA8c3R5bGU+CiAgICAgIC5jbHMtMSwgLmNscy0yLCAuY2xzLTMsIC5jbHMtNCB7CiAgICAgICAgZmlsbC1ydWxlOiBldmVub2RkOwogICAgICB9CgogICAgICAuY2xzLTEsIC5jbHMtNSB7CiAgICAgICAgZmlsbDogIzI4MjgyODsKICAgICAgfQoKICAgICAgLmNscy0yIHsKICAgICAgICBmaWxsOiAjNjg2ODY4OwogICAgICB9CgogICAgICAuY2xzLTYgewogICAgICAgIGZpbGw6ICNmZmY7CiAgICAgIH0KCiAgICAgIC5jbHMtMyB7CiAgICAgICAgZmlsbDogI2EwYTBhMDsKICAgICAgfQoKICAgICAgLmNscy00IHsKICAgICAgICBmaWxsOiAjNDE0MTQxOwogICAgICB9CgogICAgICAuY2xzLTcgewogICAgICAgIGZpbGw6ICMwZjBmMGY7CiAgICAgICAgc3Ryb2tlOiAjZmZmOwogICAgICAgIHN0cm9rZS1taXRlcmxpbWl0OiAxMDsKICAgICAgICBzdHJva2Utd2lkdGg6IDE1cHg7CiAgICAgIH0KICAgIDwvc3R5bGU+CiAgPC9kZWZzPgogIDxnPgogICAgPHJlY3QgY2xhc3M9ImNscy01IiB4PSIzNDI0Ljk4IiB5PSI4MDkuODgiIHdpZHRoPSI0MTEuMzgiIGhlaWdodD0iMTU2LjY4IiByeD0iNC44NyIgcnk9IjQuODciLz4KICAgIDxyZWN0IGNsYXNzPSJjbHMtNSIgeD0iMzA1OS41NiIgeT0iNzQxLjk2IiB3aWR0aD0iMTk5LjEyIiBoZWlnaHQ9IjIxOS41OSIgcng9IjQuNTciIHJ5PSI0LjU3Ii8+CiAgICA8cmVjdCBjbGFzcz0iY2xzLTUiIHg9IjQwMDEuNjUiIHk9Ijc3MC4zOCIgd2lkdGg9IjM5OS4zNiIgaGVpZ2h0PSIyNDUuMzMiIHJ4PSI0LjMzIiByeT0iNC4zMyIvPgogICAgPHBhdGggY2xhc3M9ImNscy0xIiBkPSJNMzY2OS43OSwxNTg0LjJsLjAyLTEyMi40OWMwLTIuNiwyLjExLTQuNzEsNC43MS00LjcxbDkzLjExLjA0YzIuNTgsMCw0LjY4LDIuMDgsNC43MSw0LjY2bC4xLDkuODNjLjAyLDQuMzQsMS4zMSw4LjMzLDMuODQsMTEuODZsMTAuOCwxNS4xNGMxLjExLDEuNTYsMS43MSwzLjQzLDEuNzEsNS4zNHY0OC4wOWMwLDEuOTEtLjYsMy43OC0xLjcxLDUuMzRsLTEwLjg2LDE1LjJjLTIuNDksMy40OC0zLjc1LDcuNDEtMy43NSwxMS42OXYuMjFjLS4wNCwyLjU3LTIuMTQsNC42NC00LjcyLDQuNjRsLTkzLjI1LS4xMmMtMi42LDAtNC43LTIuMTEtNC43LTQuNzFaIi8+CiAgICA8cGF0aCBjbGFzcz0iY2xzLTEiIGQ9Ik0zNTg1Ljk1LDE0NjIuODN2LTg4LjM1YzAtMy4wMSwyLjQ0LTUuNDYsNS40Ni01LjQ2bDEyNy41MS0uMDJjMi45OSwwLDUuNDMsMi40MSw1LjQ2LDUuNDFsLjA5LDkuNDdjMCwuOTktLjI0LDEuNzYtLjgxLDIuNTZsLTExLjY4LDE2LjM3Yy0yLjUzLDMuNTQtMy44MSw3LjU1LTMuODEsMTEuOWwtLjA0LDljLS4wMSwzLTIuNDUsNS40My01LjQ1LDUuNDNsLTQ3Ljc5LjA2Yy03LjA3LDAtMTIsNC45My0xMiwxMmwtLjE0LDIxLjU3Yy0uMDIsMy0yLjQ1LDUuNDItNS40NSw1LjQybC00NS44OC4wOWMtMy4wMiwwLTUuNDctMi40NC01LjQ3LTUuNDZaIi8+CiAgICA8cGF0aCBjbGFzcz0iY2xzLTUiIGQ9Ik00MzQyLjg0LDExNDUuNzJoLTQzMi4yMmMtMy4wNSwwLTUuNTItMi40Ny01LjUyLTUuNTJ2LTQxNC4yNGgtMjB2NDkxLjY4aDIwdi00Ni40YzAtMy4wNSwyLjQ3LTUuNTIsNS41Mi01LjUyaDE5NC4xNmMzLjA1LDAsNS41MiwyLjQ3LDUuNTIsNS41MnY5MTAuNzJoMjB2LTkxMC43MmMwLTMuMDUsMi40Ny01LjUyLDUuNTItNS41MmgyMDcuMDJ2LTIwWiIvPgogICAgPHJlY3QgY2xhc3M9ImNscy01IiB4PSIzMTg2Ljg4IiB5PSIxMjg2LjQiIHdpZHRoPSIxNjAuMSIgaGVpZ2h0PSIxMzcuMDgiIHJ4PSI0LjQ0IiByeT0iNC40NCIvPgogICAgPGcgaWQ9IkJ1aWxkaW5ncyI+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDAxIiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwMDEiIGNsYXNzPSJjbHMtNCIgZD0iTTMzMDEuMTQsODA5Ljg4Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NjEuOTZjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDEwNC4zNmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTE5LjUyYzAtMi4yLDEuMS0zLjMsMy4zLTMuM2gzLjJjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0zNS44NGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTExNC4xNloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wMDIiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDAwMiIgY2xhc3M9ImNscy00IiBkPSJNNDExNC4zMiw5NDkuODljMS44MS4yMywzLjYzLjIzLDUuNDQsMGwxLjM5LS4xOGMxLjc5LS4yMywzLjUyLS43LDUuMTgtMS40bDEuMjUtLjUzYzEuNjYtLjcsMy4yMS0xLjYsNC42NS0yLjdsMS4xMy0uODZjMS40NC0xLjEsMi43MS0yLjM3LDMuODEtMy44MWwuODItMS4wOGMxLjEtMS40NCwxLjkyLTMuMDIsMi40Ny00Ljc1bDEuMjctNC4wMmMuNjYtMi4xLDIuMDktMy4xNSw0LjI5LTMuMTVoOC40Yy42NSwwLC45OC4zMy45OC45OHYuNDljMCwuNjUuMzMuOTguOTguOThoMjUuNjJjLjIxLDAsLjMyLjExLjMyLjMydi4xNmMwLC4yMS4xMS4zMi4zMi4zMmguNjZjLjQ0LDAsLjY2LjIyLjY2LjY2djcuNDhjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDE2LjI0YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNy40OGMwLS40NC4yMi0uNjYuNjYtLjY2aC4zM2MuNDQsMCwuNjYtLjIyLjY2LS42NnYtMzMuNTZjMC0yLjIsMS4xLTMuMywzLjMtMy4zaDQuOGMyLjIsMCwzLjMsMS4xLDMuMywzLjN2MzAuMTJjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDExLjI0Yy42NSwwLC45OC0uMzMuOTgtLjk4di0uNDljMC0uNjUuMzMtLjk4Ljk4LS45OGgxMC4yNWMuOTUsMCwxLjQ4LjQ3LDEuNTksMS40MWwuMDkuN2MuMTIuOTQuMzYsMS44NC43NCwyLjcxbDEuMDUsMi40NGMuNzEsMS42NiwxLjYyLDMuMjIsMi43Miw0LjY2bC44MiwxLjA4YzEuMSwxLjQ0LDIuMzcsMi43MSwzLjgsMy44MmwxLjA5Ljg0YzEuNDQsMS4xMSwzLDIuMDEsNC42NywyLjcybDEuMjYuNTNjMS42Ny43LDMuNDEsMS4xNyw1LjIxLDEuNDFsMS4zOS4xOGMxLjguMjMsMy42MS4yMyw1LjQxLDBsMS4zNS0uMThjMS44LS4yMywzLjU0LS43LDUuMjEtMS40MWwxLjI2LS41M2MxLjY3LS43LDMuMjMtMS42MSw0LjY3LTIuNzJsMS4wOS0uODRjMS40My0xLjExLDIuNy0yLjM4LDMuOC0zLjgybC44Mi0xLjA4YzEuMS0xLjQ0LDIuMDEtMi45OSwyLjcyLTQuNjZsLjU0LTEuMjVjLjcxLTEuNjYsMS4xOC0zLjM5LDEuNDEtNS4xOWwuMTctMS4zOGMuMjItMS44MS4yMi0zLjYzLDAtNS40NGwtLjE3LTEuMzhjLS4yMi0xLjgtLjY5LTMuNTMtMS40MS01LjE5bC0uNTQtMS4yNWMtLjcxLTEuNjYtMS42Mi0zLjIyLTIuNzEtNC42NmwtLjg0LTEuMTFjLTEuMDktMS40NC0yLjM2LTIuNzItMy44LTMuODFsLTEuMDgtLjgyYy0xLjQ0LTEuMS0zLjAyLTEuOTItNC43NS0yLjQ2bC00LjA2LTEuMjhjLTIuMS0uNjYtMy4xNS0yLjA5LTMuMTUtNC4yOXYtNy4zMmMwLTIuMiwxLjA1LTMuNjMsMy4xNS00LjI5bDQuMDYtMS4yOGMxLjczLS41NCwzLjMxLTEuMzYsNC43NS0yLjQ2bDEuMDgtLjgyYzEuNDQtMS4xLDIuNzEtMi4zNywzLjgxLTMuODFsLjgyLTEuMDhjMS4xLTEuNDQsMi0yLjk5LDIuNzEtNC42NmwuNTQtMS4yN2MuNzEtMS42NywxLjE4LTMuNDIsMS40MS01LjIybC4xNy0xLjM5Yy4yMi0xLjguMjItMy42MSwwLTUuNDFsLS4xNy0xLjM1Yy0uMjItMS44LS42OS0zLjU0LTEuNDEtNS4yMWwtLjU0LTEuMjhjLS43MS0xLjY3LTEuNjItMy4yMi0yLjcxLTQuNjZsLS44Mi0xLjA4Yy0xLjEtMS40NC0yLjM3LTIuNzEtMy44LTMuODJsLTEuMDktLjg0Yy0xLjQ0LTEuMTEtMy0yLjAxLTQuNjctMi43MmwtMS4yNi0uNTNjLTEuNjctLjctMy40MS0xLjE3LTUuMjEtMS40MWwtMS4zNS0uMThjLTEuOC0uMjMtMy42MS0uMjQtNS40MSwwbC0xLjM5LjE4Yy0xLjguMjMtMy41NC43LTUuMjEsMS40MWwtMS4yNi41M2MtMS42Ny43LTMuMjMsMS42MS00LjY3LDIuNzJsLTEuMDkuODRjLTEuNDMsMS4xMS0yLjcsMi4zOC0zLjgsMy44MmwtLjgyLDEuMDhjLTEuMSwxLjQ0LTIuMDEsMi45OS0yLjcyLDQuNjZsLTEuMDUsMi40NGMtLjM3Ljg3LS42MiwxLjc3LS43NCwyLjcxbC0uMDkuN2MtLjEyLjk0LS42NSwxLjQxLTEuNTksMS40MWgtMTAuMjVjLS42NSwwLS45OC0uMzMtLjk4LS45OHYtLjQ5YzAtLjY1LS4zMy0uOTgtLjk4LS45OGgtMTYuMTJjLTIuMiwwLTMuMy0xLjEtMy4zLTMuM3YtNGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTMyLjU2Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NGMwLDIuMi0xLjEsMy4zLTMuMywzLjNoLTE2LjEyYy0uNjUsMC0uOTguMzMtLjk4Ljk4di40OWMwLC42NS0uMzMuOTgtLjk4Ljk4aC04LjRjLTIuMiwwLTMuNjMtMS4wNS00LjI5LTMuMTVsLTEuMjctNC4wMmMtLjU1LTEuNzMtMS4zNy0zLjMxLTIuNDctNC43NWwtLjgyLTEuMDhjLTEuMS0xLjQ0LTIuMzctMi43MS0zLjgxLTMuODFsLTEuMTMtLjg2Yy0xLjQzLTEuMS0yLjk4LTItNC42NS0yLjdsLTEuMjUtLjUzYy0xLjY2LS43LTMuMzktMS4xNy01LjE4LTEuNGwtMS4zOS0uMThjLTEuODEtLjIzLTMuNjMtLjIzLTUuNDQsMGwtMS4zOS4xOGMtMS43OS4yMy0zLjUyLjctNS4xOCwxLjRsLTEuMjUuNTNjLTEuNjYuNy0zLjIxLDEuNjEtNC42NCwyLjcxbC0xLjA5Ljg0Yy0xLjQ0LDEuMTEtMi43MSwyLjM4LTMuODIsMy44MmwtLjgzLDEuMDhjLTEuMTEsMS40NC0yLjAxLDMtMi43Miw0LjY3bC0uNTMsMS4yNmMtLjcsMS42Ny0xLjE3LDMuNDEtMS40MSw1LjIxbC0uMTgsMS4zNWMtLjIzLDEuOC0uMjQsMy42MSwwLDUuNDFsLjE4LDEuMzljLjIzLDEuOC43LDMuNTQsMS40MSw1LjIxbC41MywxLjI2Yy43LDEuNjcsMS42LDMuMjIsMi43LDQuNjZsLjgyLDEuMDhjMS4xLDEuNDQsMi4zNywyLjcxLDMuODEsMy44bDEuMS44M2MxLjQ1LDEuMSwzLjA0LDEuOTIsNC43OCwyLjQ3bDQuMDEsMS4yNmMyLjEuNjYsMy4xNSwyLjA5LDMuMTUsNC4yOXY3LjMyYzAsMi4yLTEuMDUsMy42My0zLjE1LDQuMjlsLTQuMDIsMS4yN2MtMS43My41NS0zLjMxLDEuMzctNC43NSwyLjQ3bC0xLjA4LjgyYy0xLjQ0LDEuMS0yLjcxLDIuMzctMy44MSwzLjgxbC0uODYsMS4xM2MtMS4xLDEuNDMtMiwyLjk4LTIuNyw0LjY1bC0uNTMsMS4yNWMtLjcsMS42Ni0xLjE3LDMuMzktMS40LDUuMThsLS4xOCwxLjM5Yy0uMjMsMS44MS0uMjMsMy42MywwLDUuNDRsLjE4LDEuMzljLjIzLDEuNzkuNywzLjUyLDEuNCw1LjE4bC41MywxLjI1Yy43LDEuNjYsMS42MSwzLjIxLDIuNzEsNC42NGwuODQsMS4wOWMxLjExLDEuNDQsMi4zOCwyLjcxLDMuODIsMy44MmwxLjA5Ljg0YzEuNDMsMS4xLDIuOTgsMi4wMSw0LjY0LDIuNzFsMS4yNS41M2MxLjY2LjcsMy4zOSwxLjE3LDUuMTgsMS40bDEuMzkuMThaTTQyMzUuODQsOTE3LjZjLjIxLDAsLjMyLS4xMS4zMi0uMzJ2LTUxLjZjMC0uMjEtLjExLS4zMi0uMzItLjMyaC0uMTZjLS4yMSwwLS4zMi0uMTEtLjMyLS4zMnYtMS42MmMwLS44Ni40My0xLjMsMS4zLTEuM2g5LjkzYy45NSwwLDEuNDguNDcsMS41OSwxLjQxbC4wOS43Yy4xMi45NC4zNiwxLjg0LjczLDIuNzFsMS4wNiwyLjQ4Yy43MSwxLjY3LDEuNjIsMy4yMiwyLjcxLDQuNjZsLjgyLDEuMDhjMS4xLDEuNDQsMi4zNywyLjcxLDMuODEsMy44MWwxLjA4LjgyYzEuNDQsMS4xLDMuMDIsMS45Miw0Ljc1LDIuNDZsNC4wNiwxLjI4YzIuMS42NiwzLjE1LDIuMDksMy4xNSw0LjI5djcuMzJjMCwyLjItMS4wNSwzLjYzLTMuMTUsNC4yOWwtNC4wNiwxLjI4Yy0xLjczLjU0LTMuMzEsMS4zNi00Ljc1LDIuNDZsLTEuMDguODJjLTEuNDQsMS4xLTIuNzEsMi4zNy0zLjgsMy44MWwtLjg0LDEuMTFjLTEuMDksMS40NC0yLDMtMi43MSw0LjY2bC0xLjA1LDIuNDRjLS4zNy44Ny0uNjIsMS43Ny0uNzQsMi43MWwtLjA5LjdjLS4xMi45NC0uNjUsMS40MS0xLjU5LDEuNDFoLTkuOTNjLS44NiwwLTEuMy0uNDMtMS4zLTEuM3YtMS42MmMwLS4yMS4xMS0uMzIuMzItLjMyaC4xNlpNNDIxNy44OSw4NjYuMTljMS4zLTEuMDksMS45NS0uNzgsMS45NS45MXYxOS40NGMwLDIuMi0xLjEsMy4zLTMuMywzLjNoLTQuOGMtMi4yLDAtMy4zLTEuMS0zLjMtMy4zdi0xNS4yOWMwLTEuNzQuODctMi42MSwyLjYxLTIuNjFoMS4zN2MxLjcsMCwzLjE5LS41NCw0LjUtMS42M2wuOTgtLjgyWk00MTgyLjMyLDkxNS4xYzAsMi4yLTEuMSwzLjMtMy4zLDMuM2gtNC44NGMtMi4yLDAtMy4zLTEuMS0zLjMtMy4zdi0xOC42OGMwLTIuMiwxLjEtMy4zLDMuMy0zLjNoNC44NGMyLjIsMCwzLjMsMS4xLDMuMywzLjN2MTguNjhaTTQxNzAuODgsODY3LjEyYzAtMS43LjY2LTIuMDEsMS45Ny0uOTJsLjk4LjgyYzEuMzEsMS4wOSwyLjgyLDEuNjMsNC41MiwxLjYzaDEuMzZjMS43NCwwLDIuNjEuODcsMi42MSwyLjYxdjE1LjI5YzAsMi4yLTEuMSwzLjMtMy4zLDMuM2gtNC44NGMtMi4yLDAtMy4zLTEuMS0zLjMtMy4zdi0xOS40MlpNNDE1NS40LDg2NS4wM2MwLC4yMi0uMTEuMzQtLjM0LjM0aC0uMTdjLS4yMiwwLS4zNC4xMS0uMzQuMzR2NTEuNTdjMCwuMjIuMTEuMzQuMzQuMzRoLjE3Yy4yMiwwLC4zNC4xMS4zNC4zNHYxLjYxYzAsLjg2LS40MywxLjMtMS4zLDEuM2gtOC4wOGMtMi4yLDAtMy42My0xLjA1LTQuMjktMy4xNWwtMS4yNi00LjAxYy0uNTUtMS43NC0xLjM3LTMuMzMtMi40Ny00Ljc4bC0uODItMS4wOWMtMS4xLTEuNDUtMi4zNy0yLjczLTMuODItMy44MmwtMS4wOS0uODJjLTEuNDUtMS4xLTMuMDQtMS45Mi00Ljc4LTIuNDdsLTQuMDEtMS4yNmMtMi4xLS42Ni0zLjE1LTIuMDktMy4xNS00LjI5di03LjMyYzAtMi4yLDEuMDUtMy42MywzLjE1LTQuMjlsNC4wMS0xLjI2YzEuNzQtLjU1LDMuMzMtMS4zNyw0Ljc4LTIuNDdsMS4xLS44M2MxLjQ0LTEuMDksMi43Mi0yLjM2LDMuODEtMy44bC44Mi0xLjA4YzEuMS0xLjQ0LDEuOTItMy4wMiwyLjQ2LTQuNzVsMS4yOC00LjA2Yy42Ni0yLjEsMi4wOS0zLjE1LDQuMjktMy4xNWg4LjA4Yy44NiwwLDEuMy40MywxLjMsMS4zdjEuNjFaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDAzIiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwMDMiIGNsYXNzPSJjbHMtNCIgZD0iTTMzNzIuOTIsOTYzLjk0YzAsMS43NS44NywyLjYyLDIuNjIsMi42MmgyOS45NmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTcxLjc2YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtMjkuOTZjLTEuNzUsMC0yLjYyLjg3LTIuNjIsMi42MnYxLjMxYzAsMS43NS0uODcsMi42Mi0yLjYyLDIuNjJoLTIwLjg3Yy0xLjc1LDAtMi42Mi0uODctMi42Mi0yLjYydi0xLjMxYzAtMS43NS0uODctMi42Mi0yLjYyLTIuNjJoLTQzLjA0Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NzEuNzZjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDQzLjA0YzEuNzUsMCwyLjYyLS44NywyLjYyLTIuNjJ2LTEuMzFjMC0xLjc1Ljg3LTIuNjIsMi42Mi0yLjYyaDIwLjg3YzEuNzUsMCwyLjYyLjg3LDIuNjIsMi42MnYxLjMxWiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzAwNCIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDA0IiBjbGFzcz0iY2xzLTQiIGQ9Ik0zNzc0LjMsMTAwOC45NmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTMxLjcyYzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNTguNjhjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YzMS43MmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoNTguNjhaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDA1IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwMDUiIGNsYXNzPSJjbHMtNCIgZD0iTTMxNTYuNTEsMTA2Ny43MmMuNjUsMCwuOTgtLjMzLjk4LS45OHYtMi45NGMwLTEuNzQuODctMi42MSwyLjYxLTIuNjFoMTMuNjljMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi03NWMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTExMC45MmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjc1YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g3Mi40NWMxLjc0LDAsMi42MS44NywyLjYxLDIuNjF2Mi45NGMwLC42NS4zMy45OC45OC45OGguNDljLjY1LDAsLjk4LS4zMy45OC0uOTh2LTEuNDVjMC0xLjA4LjU0LTEuNjIsMS42Mi0xLjYyaDExLjQ1YzEuMDgsMCwxLjYyLjU0LDEuNjIsMS42MnYxLjQ1YzAsLjY1LjMzLjk4Ljk4Ljk4aC40OVoiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wMDYiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDAwNiIgY2xhc3M9ImNscy00IiBkPSJNMzc4Ny40Miw5ODkuNGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjU4LjY4YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gxM2MyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTU4LjY4YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtMTNaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDA3IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwMDciIGNsYXNzPSJjbHMtNCIgZD0iTTM1MTAuMDIsOTcwLjY0Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2MTAzLjU2YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gxMTAuODhjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0xMDMuNTZjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC0xMTAuODhaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDA4IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwMDgiIGNsYXNzPSJjbHMtNCIgZD0iTTMyNTUuMzgsMTA4NC4wNGMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTEwNy42NGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTYxLjk2Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2MTA3LjY0YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g2MS45NloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wMDkiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDAwOSIgY2xhc3M9ImNscy00IiBkPSJNMzQ5MC4zOCwxMDgwLjhjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi05Ny44NGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTkxLjMyYy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2OTcuODRjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDkxLjMyWiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzAxMCIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDEwIiBjbGFzcz0iY2xzLTQiIGQ9Ik0zNjk5LjI2LDEwODAuOGMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTk3Ljg0YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtMzIuNmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjk3Ljg0YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gzMi42WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzAxMSIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDExIiBjbGFzcz0iY2xzLTQiIGQ9Ik0zODEwLjI0LDEwNzcuNWMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMTkuNTJjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi05Ny44NGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTE5LjUyYy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2OTcuODRaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDEyIiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwMTIiIGNsYXNzPSJjbHMtNCIgZD0iTTMzMDEuMTQsOTc2LjM2Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NzEuNzJjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDEzLjY1YzEuNzQsMCwyLjYxLjg3LDIuNjEsMi42MXYxLjNjMCwxLjc0LS44NywyLjYxLTIuNjEsMi42MWgtMTMuNjVjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YxM2MwLDIuMiwxLjEsMy4zLDMuMywzLjNoNTguNjhjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0xMy42OWMwLTEuNzQuODctMi42MSwyLjYxLTIuNjFoMS4zYzEuNzQsMCwyLjYxLjg3LDIuNjEsMi42MXYxMy42OWMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMTNjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi01OC42OGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTEzLjY4Yy0xLjc1LDAtMi42Mi0uODctMi42Mi0yLjYydi0xLjMxYzAtMS43NS44Ny0yLjYyLDIuNjItMi42MmgxMy42OGMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTI2YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNTguNjhjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YyNi42OGMwLDEuNzUtLjg3LDIuNjItMi42MiwyLjYyaC0xLjMxYy0xLjc1LDAtMi42Mi0uODctMi42Mi0yLjYydi0yNi42OGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTEyLjk2WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzAxMyIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDEzIiBjbGFzcz0iY2xzLTQiIGQ9Ik0zNzEyLjMyLDEwNzcuNWMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMTNjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi01OC42OGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTEzYy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NTguNjhaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDE0IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwMTQiIGNsYXNzPSJjbHMtNCIgZD0iTTM4MDAuNDIsMTA4MC44YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMTNjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC01OC42OGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjEzYzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g1OC42OFoiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wMTUiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDAxNSIgY2xhc3M9ImNscy00IiBkPSJNNDI1NC4xMiwxMTM1LjQyYzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g3OC4yNGMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTYwYzAtMS4xMi0uMTgtMi4yMi0uNTQtMy4yOGwtLjI3LS44Yy0uMzYtMS4wNi0uODgtMi4wNC0xLjU3LTIuOTNsLTIuNDUtMy4xOGMtLjcxLS45Mi0xLjUyLTEuNzMtMi40NC0yLjQ0bC0uNjktLjUzYy0uOTItLjcxLTEuOTYtMS4wNi0zLjEyLTEuMDZoLTEyNC4zMWMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjEzLjhjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDQ3LjI0YzIuMiwwLDMuMywxLjEsMy4zLDMuM3Y1MC41MloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wMTYiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDAxNiIgY2xhc3M9ImNscy00IiBkPSJNMzI1NS4zOCwxMTEwLjE2YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMTNjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC02MS45NmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjEzYzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g2MS45NloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wMTciIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDAxNyIgY2xhc3M9ImNscy00IiBkPSJNMzA1My41OCwxMDY3LjcyYy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NjguNDhjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDc0LjUyYzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNjguNDhjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC03NC41MloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wMTgiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDAxOCIgY2xhc3M9ImNscy00IiBkPSJNNDQwMSwxMDI1LjM0YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNjUuMmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjMuMTVjMCwxLjQzLjY5LDIuMzQsMi4wOCwyLjcybDEuMDQuMjhjMS4zOC4zOCwyLjcuOTIsMy45NCwxLjY0bDguMDIsNC42MmMxLjkxLDEuMSwzLjY0LDIuNDMsNS4xOSwzLjk4bDQuMDksNC4wOWMxLjU2LDEuNTYsMy40MywyLjMzLDUuNjMsMi4zM2g1Ljg3YzIuMiwwLDMuMzEsMS4xLDMuMzMsMy4zbC43NSw4NS40NWMuMDEsMS43NC44OSwyLjYxLDIuNjMsMi42MWgxLjNjMS43NCwwLDIuNjEuODcsMi42MSwyLjYxdjcyLjQ1YzAsMi4xOC0xLjA5LDMuMjYtMy4yNiwzLjI2aC0xLjYzYy0yLjE4LDAtMy4yNiwxLjA5LTMuMjYsMy4yNnYxMy44NGMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMjYuODhjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0yMDkuNloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wMTkiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDAxOSIgY2xhc3M9ImNscy00IiBkPSJNMzE4My42LDEwOTMuODZjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC0xM2MtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjU4LjY4YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gxM2MyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTU4LjY4WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzAyMCIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDIwIiBjbGFzcz0iY2xzLTQiIGQ9Ik0zOTYxLjE0LDExMzkuNTJjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0xMi45NmMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTExLjMyYy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2MTIuOTZjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDExLjMyWiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzAyMSIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDIxIiBjbGFzcz0iY2xzLTQiIGQ9Ik0zMjU4LjY4LDExMTkuOThjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC0xNi4yNGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjU4LjY4YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gxNi4yNGMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTU4LjY4WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzAyMiIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDIyIiBjbGFzcz0iY2xzLTQiIGQ9Ik0zMjY4LjUsMTExOS45NmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjUwLjUyYzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g0NS42YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMTcuODhjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC0zLjE2Yy0yLjIsMC0zLjMtMS4xLTMuMy0zLjN2LTI2LjA0YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtMzUuODRaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDIzIiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwMjMiIGNsYXNzPSJjbHMtNCIgZD0iTTMzOTkuMTcsMTE0OS4zMmMxLjUxLDAsMi4yNy43NiwyLjI3LDIuMjd2MzAuMzVjMCwyLjItMS4xLDMuMy0zLjMsMy4zaC0zOC4yNGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjYuNDRjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDI5LjI4YzIuMiwwLDMuMywxLjEsMy4zLDMuM3YxOS41MmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMjYuMDRjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0xOS41MmMwLTIuMiwxLjEtMy4zLDMuMy0zLjNoMjkuMzJjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi03MS43MmMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTk3Ljg0Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NTIuMTJjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDMyLjU2YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMjMuNzljMC0xLjUxLjc2LTIuMjcsMi4yNy0yLjI3aDEuMTRaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDI0IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwMjQiIGNsYXNzPSJjbHMtNCIgZD0iTTM1MDMuNSwxMTE5Ljk2Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2ODQuNzZjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDkxLjMyYzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtODQuNzZjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC05MS4zMloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wMjUiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDAyNSIgY2xhc3M9ImNscy00IiBkPSJNMzc4Ny40LDExMjMuMjZjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC03MS43MmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjg0Ljc2YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g3MS43MmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTg0Ljc2WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzAyNiIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDI2IiBjbGFzcz0iY2xzLTQiIGQ9Ik0zNjk1Ljk4LDEyMTEuMzJjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi04NC43NmMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTg0LjhjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3Y4NC43NmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoODQuOFpNMzY2My4zNCwxMTUyLjZjMi4yLDAsMy4zLDEuMSwzLjMsMy4zdjE5LjQ4YzAsMi4yLTEuMSwzLjMtMy4zLDMuM2gtMTkuNTJjLTIuMiwwLTMuMy0xLjEtMy4zLTMuM3YtMTkuNDhjMC0yLjIsMS4xLTMuMywzLjMtMy4zaDE5LjUyWiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzAyNyIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDI3IiBjbGFzcz0iY2xzLTQiIGQ9Ik0zMjI1Ljk4LDExODEuOTZjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0xM2MwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTU4LjY4Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2MTNjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDU4LjY4WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzAyOCIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDI4IiBjbGFzcz0iY2xzLTQiIGQ9Ik0zMTI4LjEsMTIxNC42YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNTcuODhjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC02NS4yNGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjU3Ljg4YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g2NS4yNFoiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wMjkiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDAyOSIgY2xhc3M9ImNscy00IiBkPSJNMzM1OS45LDEyMDQuOGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjMuMmMwLDIuMi0xLjEsMy4zLTMuMywzLjNoLTE2LjI4Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2MzIuNTZjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDQ1LjY0YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNDIuMzZjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC0yMi43NloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wMzAiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDAzMCIgY2xhc3M9ImNscy00IiBkPSJNMzI2OC40NCwxMjE3LjljMC0yLjItMS4xLTMuMy0zLjMtMy4zaC00NS42Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2MzIuNTZjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDIyLjc2YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMy4yYzAtMi4yLDEuMS0zLjMsMy4zLTMuM2gxNi4yNGMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTIyLjc2WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzAzMSIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDMxIiBjbGFzcz0iY2xzLTQiIGQ9Ik0zMjc1LDEyNDAuNjZjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDE2LjI0YzIuMiwwLDMuMywxLjEsMy4zLDMuM3YzLjJjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDIyLjc2YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMzIuNTZjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC00NS42Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2MjIuNzZaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDMyIiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwMzIiIGNsYXNzPSJjbHMtNCIgZD0iTTMxNjQuMDYsMTIyMS4xMmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjI2LjA0YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g0Mi4zNmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTMyLjU2YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtMjMuNDljLTEuNzQsMC0yLjYxLjg3LTIuNjEsMi42MXYxLjNjMCwxLjc0LS44NywyLjYxLTIuNjEsMi42MWgtMTMuNjVaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDMzIiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwMzMiIGNsYXNzPSJjbHMtNCIgZD0iTTMwNTMuOTEsMTI3MC4wOGMxLjYxLDAsMi40Mi44MSwyLjQyLDIuNDJ2MjYuOTJjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDc1YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMjYuMDRjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC0yNi4wNGMtMi4yLDAtMy4zLTEuMS0zLjMtMy4zdi0zOS4wOGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTQ4LjRjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YzOS45NmMwLDEuNjEuODEsMi40MiwyLjQyLDIuNDJoMS4yMVoiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wMzQiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDAzNCIgY2xhc3M9ImNscy00IiBkPSJNMzczMS45MiwxMzM4LjU4YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gyNi4wNGMyLjIsMCwzLjMsMS4xLDMuMywzLjN2MTkuNTJjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDE2LjI0YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMTEwLjkyYzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtMTMwLjQ4Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NDIuMzZjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDkuNzJjMi4yLDAsMy4zLDEuMSwzLjMsMy4zdjM1Ljg0YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gyNi4wNGMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTE2LjI0YzAtMi4yLDEuMS0zLjMsMy4zLTMuM2gyNi4wNGMyLjIsMCwzLjMsMS4xLDMuMywzLjN2MTYuMjRaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDM1IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwMzUiIGNsYXNzPSJjbHMtNCIgZD0iTTM4NzUuNSwxMzQ4LjRjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0yOS45NmMwLTEuNzUtLjg3LTIuNjItMi42Mi0yLjYyaC0xLjMxYy0xLjc1LDAtMi42Mi0uODctMi42Mi0yLjYydi0yMC44N2MwLTEuNzUuODctMi42MiwyLjYyLTIuNjJoMS4zMWMxLjc1LDAsMi42Mi0uODcsMi42Mi0yLjYydi0zMGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTQ1LjY0Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2MzAuMDFjMCwxLjc0Ljg3LDIuNjEsMi42MSwyLjYxaDEuM2MxLjc0LDAsMi42MS44NywyLjYxLDIuNjF2MjAuOWMwLDEuNzQtLjg3LDIuNjEtMi42MSwyLjYxaC0xLjNjLTEuNzQsMC0yLjYxLjg3LTIuNjEsMi42MXYyOS45N2MwLDIuMiwxLjEsMy4zLDMuMywzLjNoNDUuNjRaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDM2IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwMzYiIGNsYXNzPSJjbHMtNCIgZD0iTTM1NjYuMTIsMTMzNS4zNmMxLjc0LDAsMi42MS44NywyLjYxLDIuNjF2MS4zYzAsMS43NC44NywyLjYxLDIuNjEsMi42MWg2NS44OWMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTEzYzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtOS43MmMtMi4yLDAtMy4zLTEuMS0zLjMtMy4zdi0yOS4yOGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTgxLjUyYy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NDIuMzZjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDI2LjczWiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzAzNyIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDM3IiBjbGFzcz0iY2xzLTQiIGQ9Ik0zOTE3Ljk2LDEzNTguMThjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDk3Ljg0YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNzguMjhjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC05Ny44NGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjc4LjI4WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzAzOCIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDM4IiBjbGFzcz0iY2xzLTQiIGQ9Ik00MTY5LjQ4LDEzNzEuMjJjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDQ1LjRjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi05Ny44NGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTQ1LjRjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3Y5Ny44NFoiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wMzkiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDAzOSIgY2xhc3M9ImNscy00IiBkPSJNNDMxNi4xMiwxMjkyLjk4YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNTUuNGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjc4LjI0YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g1NS40YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNzguMjRaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDQwIiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNDAiIGNsYXNzPSJjbHMtNCIgZD0iTTM1MDAuMTQsMTQyMy40OGMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTgxLjUyYzAtMi4yLDEuMS0zLjMsMy4zLTMuM2gxOS41MmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTQyLjM2YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNTguNjhjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3Y0Mi4zNmMwLDIuMi0xLjEsMy4zLTMuMywzLjNoLTE5LjUyYy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2ODEuNTJjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDU4LjY4WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzA0MSIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDQxIiBjbGFzcz0iY2xzLTQiIGQ9Ik0zMzI3LjI2LDEyODYuNGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjEzMC40OGMwLDIuMiwxLjEsMy4zLDMuMywzLjNoNjEuOTJjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi05Mi4wMWMwLTEuNzQtLjg3LTIuNjEtMi42MS0yLjYxaC0xLjNjLTEuNzQsMC0yLjYxLS44Ny0yLjYxLTIuNjF2LTMzLjI1YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNTUuNFoiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wNDIiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA0MiIgY2xhc3M9ImNscy00IiBkPSJNMzA1Ni4zMiwxNDYyLjYyYzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gxOS41MmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTExMC45MmMwLTIuMiwxLjEtMy4zLDMuMy0zLjNoNjUuMmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTMyLjU2YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtOTEuMzJjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YxNTAuMDhaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDQzIiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNDMiIGNsYXNzPSJjbHMtNCIgZD0iTTMxNTAuOTQsMTQwMC42NGMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTM5LjEyYzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNDUuNjRjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YzOS4xMmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoNDUuNjRaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDQ0IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNDQiIGNsYXNzPSJjbHMtNCIgZD0iTTM1MTAsMTQyMC4xOGMwLDIuMiwxLjEsMy4zLDMuMywzLjNoNDIuMzJjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi03NWMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTQyLjMyYy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NzVaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDQ1IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNDUiIGNsYXNzPSJjbHMtNCIgZD0iTTQwMTkuMSwxNDU5LjM2YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtODQuNzZjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC05Ny44NGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjg0Ljc2YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g5Ny44NFoiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wNDYiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA0NiIgY2xhc3M9ImNscy00IiBkPSJNMzczNC4zNiwxNDI2LjdjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDguMDhjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0xMi45NmMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTguMDhjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YxMi45NloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wNDciIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA0NyIgY2xhc3M9ImNscy00IiBkPSJNMzgzMy43NCwxNTE0Ljg4YzEuNzUsMCwyLjYyLS44NywyLjYyLTIuNjJ2LTEuMzFjMC0xLjc1Ljg3LTIuNjIsMi42Mi0yLjYyaDIwLjJjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0yNi4wNGMwLTIuMiwxLjEtMy4zLDMuMy0zLjNoOS43MmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTgxLjUyYzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtMTIwLjcyYy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2MzUuODRjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDQyLjM2YzIuMiwwLDMuMywxLjEsMy4zLDMuM3YzOS4wOGMwLDIuMi42NCw0LjIsMS45Miw1Ljk5bDEyLjQ5LDE3LjUxYzEuMjgsMS43OSwxLjkyLDMuNzksMS45Miw1Ljk5djkuNzJjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDEzLjY4WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzA0OCIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDQ4IiBjbGFzcz0iY2xzLTQiIGQ9Ik00MzY3LjUyLDEzNzcuNzRjMCwyLjItMS4xLDMuMy0zLjMsMy4zaC0xMi4xNmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjE5LjUyYzAsMi4yLTEuMSwzLjMtMy4zLDMuM2gtMzUuODRjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YxMTcuNDRjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDc1YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMTE3LjQ0YzAtMi4yLDEuMS0zLjMsMy4zLTMuM2g2LjQ4YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtOTIuMTJjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC0yNi44OGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjY2WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzA0OSIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDQ5IiBjbGFzcz0iY2xzLTQiIGQ9Ik00MjExLjY4LDE0NTYuMDZjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDI5LjMyYzIuMiwwLDMuMywxLjEsMy4zLDMuM3Y0NS42NGMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMTkuNTJjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi05Ny44NGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTU1LjQ0Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NDUuNloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wNTAiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA1MCIgY2xhc3M9ImNscy00IiBkPSJNMzU1OC45MiwxNDMzLjNjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC0yNi4wNGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjg0LjhjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDI2LjA0YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtODQuOFoiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wNTEiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA1MSIgY2xhc3M9ImNscy00IiBkPSJNMzQyOS4yLDE1MDMuNTljMCwxLjUzLjc2LDIuMjksMi4yOSwyLjI5aDEuMTRjMS41MywwLDIuMjkuNzYsMi4yOSwyLjI5djI2LjI1YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gzNS44NGMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTkuNzJjMC0yLjIsMS4xLTMuMywzLjMtMy4zaDI5LjI4YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtODQuOGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTcxLjcyYy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NTcuMjVjMCwxLjUzLS43NiwyLjI5LTIuMjksMi4yOWgtMS4xNGMtMS41MywwLTIuMjkuNzYtMi4yOSwyLjI5djguNDZaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDUyIiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNTIiIGNsYXNzPSJjbHMtNCIgZD0iTTQwMjIuNCwxNDcwLjgyYzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNTUuNDRjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YzOS4xMmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoNTUuNDRjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0zOS4xMloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wNTMiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA1MyIgY2xhc3M9ImNscy00IiBkPSJNMzkxNy45NiwxNTE2LjQ2YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gyMi43NmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTM5LjA4YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtMjIuNzZjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YzOS4wOFoiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wNTQiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA1NCIgY2xhc3M9ImNscy00IiBkPSJNMzE4Ni44OCwxNTQ3LjQ2YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gzNS44YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtODguMDRjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC0zNS44Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2ODguMDRaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDU1IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNTUiIGNsYXNzPSJjbHMtNCIgZD0iTTMzMDAuMjYsMTU1MC43NmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTg4LjA0YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNTcuODhjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3Y4OC4wNGMwLDIuMiwxLjEsMy4zLDMuMywzLjNoNTcuODhaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDU2IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNTYiIGNsYXNzPSJjbHMtNCIgZD0iTTMzOTguOTgsMTU3MC4zNmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTE0YzAtLjQ0LjIyLS42Ni42Ni0uNjZoLjMzYy40NCwwLC42Ni0uMjIuNjYtLjY2di00NC4yM2MwLTEuMDkuNTQtMS42MywxLjYzLTEuNjNoLjgyYzEuMDksMCwxLjYzLS41NCwxLjYzLTEuNjN2LTkuNzhjMC0xLjA5LS41NC0xLjYzLTEuNjMtMS42M2gtLjgyYy0xLjA5LDAtMS42My0uNTQtMS42My0xLjYzdi0zMy40M2MwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTg4LjA4Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2OTEuMzJjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDU3LjA4YzIuMiwwLDMuMywxLjEsMy4zLDMuM3YxMS4zNmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMjIuNzZaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDU3IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNTciIGNsYXNzPSJjbHMtNCIgZD0iTTM2NDMuOCwxNDk4LjU4YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNzEuNzJjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YxOS41MmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoNi40NGMyLjIsMCwzLjMsMS4xLDMuMywzLjN2MTYuMjRjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDU4LjY4YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNDIuMzZaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDU4IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNTgiIGNsYXNzPSJjbHMtNCIgZD0iTTMwNTAuMjgsMTU2Ny4wNmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoOTcuMzZjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi04NC44YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtOTcuMzZjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3Y4NC44WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzA1OSIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDU5IiBjbGFzcz0iY2xzLTQiIGQ9Ik00MzY3LjUsMTU2M2MyLjIsMCwzLjMsMS4xLDMuMywzLjN2MjEuMTZjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDE0LjZjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0yMS4xNmMwLTIuMiwxLjEtMy4zLDMuMy0zLjNoMi40YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMTkuNTJjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC00NS42NGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjE5LjUyYzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gxNS40NFoiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wNjAiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA2MCIgY2xhc3M9ImNscy00IiBkPSJNNDAxOS4xLDE1ODQuMmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTUxLjMyYzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtOTcuODRjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3Y2Ni44NGMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMzkuMDhjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi04LjkyYzAtMi4yLDEuMS0zLjMsMy4zLTMuM2g1Mi4xNloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wNjEiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA2MSIgY2xhc3M9ImNscy00IiBkPSJNMzg3OC44LDE1NDQuMjZjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC01NS40NGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjQ4Ljg4YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g1NS40NGMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTQ4Ljg4WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzA2MiIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDYyIiBjbGFzcz0iY2xzLTQiIGQ9Ik0zNDg2LjU5LDE1NDcuNTNjLS4xOC0yLjE5LTEuMzctMy4yOS0zLjU3LTMuMjloLTQ0LjhjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YzOS4wOGMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMTA0LjM2YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMjkuMjhjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC01Mi4xNmMtMi4yLDAtMy4zOS0xLjEtMy41Ny0zLjI5bC0uMjYtMy4yMloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wNjMiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA2MyIgY2xhc3M9ImNscy00IiBkPSJNNDI3MC40MiwxNjE2LjA0YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtODQuOGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTU1LjQ0Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2ODQuOGMwLDIuMiwxLjEsMy4zLDMuMywzLjNoNTUuNDRaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDY0IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNjQiIGNsYXNzPSJjbHMtNCIgZD0iTTM2MzMuOTgsMTU4OS45MmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTI5LjI4YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNTIuMTZjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YyOS4yOGMwLDIuMiwxLjEsMy4zLDMuMywzLjNoNTIuMTZaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDY1IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNjUiIGNsYXNzPSJjbHMtNCIgZD0iTTMzMzcsMTU4OC4yNmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMTkuNTJjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0yNi4wNGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTE5LjUyYy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2MjYuMDRaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDY2IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNjYiIGNsYXNzPSJjbHMtNCIgZD0iTTMyMjIuNzYsMTYzMi4zNGMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMzkuMDhjMi4yLDAsMy4zLDEuMSwzLjMsMy4zdjEyLjE2YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gxOS41MmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTM4LjI4YzAtMi4yLDEuMS0zLjMsMy4zLTMuM2g5LjcyYzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMjYuMDRjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC0zOS4wOGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjYuNDRjMCwyLjItMS4xLDMuMy0zLjMsMy4zaC02LjQ0Yy0yLjIsMC0zLjMzLTEuMS0zLjM4LTMuM2wtLjY0LTI2LjA0Yy0uMDUtMi4yLTEuMTgtMy4zLTMuMzgtMy4zaC01Ny44OGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjQ1LjY0YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gyOS4yOGMyLjIsMCwzLjMsMS4xLDMuMywzLjN2MTkuNTJaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDY3IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNjciIGNsYXNzPSJjbHMtNCIgZD0iTTMzNzYuMTYsMTU5OS43YzAsMi4yLTEuMSwzLjMtMy4zLDMuM2gtMzIuNTZjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3Y0OC44OGMwLDIuMi43OCw0LjA4LDIuMzMsNS42M2wxLjg1LDEuODVjMS41NiwxLjU2LDIuMzMsMy40MywyLjMzLDUuNjN2MjkuMjhjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDQ4Ljg4YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNjAuNjNjMC0uODcuNDQtMS4zMSwxLjMxLTEuMzFoLjY2Yy44NywwLDEuMzEtLjQ0LDEuMzEtMS4zMXYtNTQuMTVjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC0xOS41MmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjE5LjUyWiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzA2OCIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDY4IiBjbGFzcz0iY2xzLTQiIGQ9Ik0zOTMxLDE2NjguMjJjMCwyLjIuODYsMy45OSwyLjU4LDUuMzZsMTIuNzIsMTAuMTZjLjY4LjU1LDEuNDYuODIsMi4zNC44MmguNjZjLjg3LDAsMS42NC4yOSwyLjI5Ljg4bDExLjA2LDkuOTljMS42MywxLjQ3LDMuNTUsMi4yMSw1Ljc1LDIuMjFoMTYuNjRjMi4yLDAsNC4xMi0uNzQsNS43NS0yLjIxbDExLjA2LTkuOTljLjY1LS41OSwxLjQxLS44OCwyLjI5LS44OGguNjZjLjg3LDAsMS42NS0uMjcsMi4zNC0uODJsMTIuNzItMTAuMTZjMS43Mi0xLjM3LDIuNTgtMy4xNiwyLjU4LTUuMzZ2LTMyLjU2YzAtMi4yLS44Ni0zLjk5LTIuNTgtNS4zNmwtMTIuNzItMTAuMTZjLS42OC0uNTUtMS40Ni0uODItMi4zNC0uODJoLS42NmMtLjg3LDAtMS42NC0uMjktMi4yOS0uODhsLTExLjA2LTkuOTljLTEuNjMtMS40Ny0zLjU1LTIuMjEtNS43NS0yLjIxaC0xNi42NGMtMi4yLDAtNC4xMi43NC01Ljc1LDIuMjFsLTExLjA2LDkuOTljLS42NS41OS0xLjQxLjg4LTIuMjkuODhoLS42NmMtLjg3LDAtMS42NS4yNy0yLjM0LjgybC0xMi43MiwxMC4xNmMtMS43MiwxLjM3LTIuNTgsMy4xNi0yLjU4LDUuMzZ2MzIuNTZaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDY5IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNjkiIGNsYXNzPSJjbHMtNCIgZD0iTTM4MDAuNDQsMTY5NC4zNGMwLDIuMiwxLjEsMy4zLDMuMywzLjNoNzEuNzZjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi04NC44YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNzEuNzZjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3Y4NC44WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzA3MCIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDcwIiBjbGFzcz0iY2xzLTQiIGQ9Ik0zNzEyLjMyLDE2OTQuMzRjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDc1YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNzVjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC03NWMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjc1WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzA3MSIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDcxIiBjbGFzcz0iY2xzLTQiIGQ9Ik0zNTQ5LjE4LDE2ODEuMzJjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YxMi45NmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMTcuMzdjMS40NSwwLDIuMTcuNzIsMi4xNywyLjE3djEuMDljMCwxLjQ1LjcyLDIuMTcsMi4xNywyLjE4bDguNzEuMDRjMS40NiwwLDIuMi0uNzIsMi4yLTIuMTl2LTEuMWMwLTEuNDYuNzMtMi4yLDIuMi0yLjJoNDkuOThjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi03MS43MmMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTg4LjA4Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NDUuNjRjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDM2LjUzYzEuNzQsMCwyLjYxLjg3LDIuNjEsMi42MXYxLjNjMCwxLjc0LS44NywyLjYxLTIuNjEsMi42MWgtMzMuMjVaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDcyIiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNzIiIGNsYXNzPSJjbHMtNCIgZD0iTTM2NzMuMjIsMTYyMi41NmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjcxLjcyYzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gyNi4wNGMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTcxLjcyYzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtMjYuMDRaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDczIiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNzMiIGNsYXNzPSJjbHMtNCIgZD0iTTM0MDguOCwxNjk3LjU4YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g4NC44YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNzEuNzJjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC04NC44Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NzEuNzJaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDc0IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNzQiIGNsYXNzPSJjbHMtNCIgZD0iTTMwNTkuNTYsMTU3NS41OWMwLC44Ni0uNDMsMS4zLTEuMywxLjNoLS42NWMtLjg2LDAtMS4zLjQzLTEuMywxLjN2MTc4LjE2YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g3MS43MmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTExOC4wOWMwLTEuNzQtLjg3LTIuNjEtMi42MS0yLjYxaC0xLjNjLTEuNzQsMC0yLjYxLS44Ny0yLjYxLTIuNjF2LTcuMTdjMC0yLjIsMS4xLTMuMywzLjMtMy4zaDMuMmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTYuNDRjMC0yLjIsMS4xLTMuMywzLjMtMy4zaDMuODljMS43NCwwLDIuNjEtLjg3LDIuNjEtMi42MXYtMS4zYzAtMS43NC0uODctMi42MS0yLjYxLTIuNjFoLTMuODljLTIuMiwwLTMuMy0xLjEtMy4zLTMuM3YtMTQuOTljMC0uODctLjQ0LTEuMzEtMS4zMS0xLjMxaC0uNjZjLS44NywwLTEuMzEtLjQ0LTEuMzEtMS4zMXYtMi42YzAtMS43NC0uODctMi42MS0yLjYxLTIuNjFoLTU4LjA4Yy0uODcsMC0xLjMxLS40NC0xLjMxLTEuMzF2LS42NmMwLS44Ny0uNDQtMS4zMS0xLjMxLTEuMzFoLTEwLjQ2Yy0uODcsMC0xLjMxLjQ0LTEuMzEsMS4zMXYuNjdaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDc1IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNzUiIGNsYXNzPSJjbHMtNCIgZD0iTTMyNDIuMzYsMTY3OC4xYzAtMi4yLDEuMS0zLjMsMy4zLTMuM2gxMi45NmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTI2LjA0YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNjguNDRjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3Y1Mi4xMmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoNDguODhjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0xOS40OFoiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wNzYiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA3NiIgY2xhc3M9ImNscy00IiBkPSJNNDM5Ny43LDE3NTMuMTJjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi00NS42NGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTMuMmMtMi4yLDAtMy4zLTEuMS0zLjMtMy4zdi05Ny44NGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTU4LjY4Yy0yLjIsMC0zLjMtMS4xLTMuMy0zLjN2LTE5LjQ4YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtMTNjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3Y3MS43MmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMTNjMi4yLDAsMy4zLDEuMSwzLjMsMy4zdjQ1LjZjMCwyLjItMS4xLDMuMy0zLjMsMy4zaC0xM2MtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjQ1LjY0YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g4OC4wOFoiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wNzciIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA3NyIgY2xhc3M9ImNscy00IiBkPSJNNDI4MC4xOCwxNzAwLjg4YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNDUuNmMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTEwNy40Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NDUuNmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMTA3LjRaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDc4IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNzgiIGNsYXNzPSJjbHMtNCIgZD0iTTMzMDcuNTgsMTcwMC44OGMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTIxLjk2YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtMTIuOTZjLTIuMiwwLTMuMy0xLjEtMy4zLTMuM3YtNGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTYuNDhjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YxM2MwLDIuMi0xLjEsMy4zLTMuMywzLjNoLTIyLjc2Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2MTIuOTZjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDU1LjRaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDc5IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwNzkiIGNsYXNzPSJjbHMtNCIgZD0iTTM1NjguNzIsMTczMS40YzAsMS40MS0uNzEsMi4xMi0yLjEyLDIuMTJoLTMwLjQ2Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NDUuNjRjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDU4LjY4YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMjIuNzZjMC0yLjIsMS4xLTMuMywzLjMtMy4zaDI2YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMTYuMjhjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC00My40OWMtMS40MiwwLTIuMTMtLjcxLTIuMTMtMi4xM3YtMS4wN2MwLTEuNDItLjcxLTIuMTMtMi4xMy0yLjEzbC04LjgzLjAyYy0xLjQxLDAtMi4xMi43MS0yLjEyLDIuMTJ2MS4wNloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wODAiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA4MCIgY2xhc3M9ImNscy00IiBkPSJNMzc3MS4xLDE3MzYuOGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjk3Ljg0YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gzMi42YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNDguODhjMC0yLjIsMS4xLTMuMywzLjMtMy4zaDY1LjJjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi00Mi4zNmMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTEwNC40WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzA4MSIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDgxIiBjbGFzcz0iY2xzLTQiIGQ9Ik0zNTAwLjIsMTczNi44MmMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTExNC4xNmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjMyLjU2YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gxNi4yNGMyLjIsMCwzLjMsMS4xLDMuMywzLjN2NTguNjhjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDkxLjMyYzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtOTcuODRaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDgyIiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwODIiIGNsYXNzPSJjbHMtNCIgZD0iTTMyOTQuNTYsMTgzNC42NmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoNzEuNzZjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi05Ny44NGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTcxLjc2Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2OTcuODRaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDgzIiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwODMiIGNsYXNzPSJjbHMtNCIgZD0iTTM3MjguNjQsMTc0NS4xNWMwLTEuMjItLjQzLTIuMjYtMS4zLTMuMTNsLS42NS0uNjVjLS44Ni0uODYtMS45MS0xLjMtMy4xMy0xLjNoLTgxLjIyYy0xLjIyLDAtMi4yNi40My0zLjEzLDEuM2wtLjY1LjY1Yy0uODYuODYtMS4zLDEuOTEtMS4zLDMuMTN2ODEuMjJjMCwxLjIyLjQzLDIuMjYsMS4zLDMuMTNsLjY1LjY1Yy44Ni44NiwxLjkxLDEuMywzLjEzLDEuM2g4MS4yMmMxLjIyLDAsMi4yNi0uNDMsMy4xMy0xLjNsLjY1LS42NWMuODYtLjg2LDEuMy0xLjkxLDEuMy0zLjEzdi04MS4yMloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wODQiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA4NCIgY2xhc3M9ImNscy00IiBkPSJNNDI2My44NiwxODMxLjQ0YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtODQuNzZjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC00Mi4zNmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjg0Ljc2YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g0Mi4zNloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wODUiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA4NSIgY2xhc3M9ImNscy00IiBkPSJNMzE4Ni44OCwxODM0LjY2YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g5NC41NmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTU4LjY4YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtMTYuMjRjLTIuMiwwLTMuMy0xLjEtMy4zLTMuM3YtMzIuNTZjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC03MS43MmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjk3Ljg0WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzA4NiIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDg2IiBjbGFzcz0iY2xzLTQiIGQ9Ik00MDE5LjEsMTg1Ny41NmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTExNC4xNmMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTI2LjA0Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2My4yNGMwLDIuMi0xLjEsMy4zLTMuMywzLjNoLTMyLjU2Yy0yLjIsMC0zLjMtMS4xLTMuMy0zLjN2LTMuMjRjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC0yNi4wNGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjExNC4xNmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMjYuMDRjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0zLjJjMC0yLjIsMS4xLTMuMywzLjMtMy4zaDMyLjU2YzIuMiwwLDMuMywxLjEsMy4zLDMuM3YzLjJjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDI2LjA0WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzA4NyIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDg3IiBjbGFzcz0iY2xzLTQiIGQ9Ik0zMTUwLjk0LDE4NjQuMDhjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi04NC44YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtOTEuMzJjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3Y4NC44YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g5MS4zMloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wODgiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA4OCIgY2xhc3M9ImNscy00IiBkPSJNNDMwOS42MiwxNzY2LjE2Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2OTcuODRjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDc4LjI4YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtOTcuODRjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC03OC4yOFoiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wODkiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA4OSIgY2xhc3M9ImNscy00IiBkPSJNMzU5OC4xMiwxODYzLjQ3YzAtMS43NS0uODctMi42Mi0yLjYyLTIuNjJoLTEuMzFjLTEuNzUsMC0yLjYyLS44Ny0yLjYyLTIuNjJ2LTMzLjk1YzAtMS43NS44Ny0yLjYyLDIuNjItMi42MmgxLjMxYzEuNzUsMCwyLjYyLS44NywyLjYyLTIuNjJ2LTIwLjE2YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNTguNjhjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YyMC4xN2MwLDEuNzQuODcsMi42MSwyLjYxLDIuNjFoMS4zYzEuNzQsMCwyLjYxLjg3LDIuNjEsMi42MXYzMy45OGMwLDEuNzQtLjg3LDIuNjEtMi42MSwyLjYxaC0xLjNjLTEuNzQsMC0yLjYxLjg3LTIuNjEsMi42MXYyMC4xN2MwLDIuMiwxLjEsMy4zLDMuMywzLjNoNTguNjhjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0yMC4xNloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wOTAiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA5MCIgY2xhc3M9ImNscy00IiBkPSJNMzc3Ny42LDE5MzcuMzJjMCwxLjIzLjQ0LDIuMjgsMS4zMSwzLjE0bC42Ni42NWMuODcuODYsMS45MywxLjMsMy4xNiwxLjNoMzAuNzRjMi4yLDAsMy4zLDEuMSwzLjMsMy4zdjguNjVjMCwyLjIsMS4xLDMuMywzLjMsMy4zMWw2LjQ4LjAzYzIuMiwwLDMuMy0xLjA5LDMuMy0zLjI5di04LjcxYzAtMi4yLDEuMS0zLjMsMy4zLTMuM2gzMC43NGMxLjIzLDAsMi4yOC0uNDMsMy4xNi0xLjNsLjY2LS42NWMuODctLjg2LDEuMzEtMS45MSwxLjMxLTMuMTR2LTgxLjE5YzAtMS4yMy0uNDQtMi4yOC0xLjMxLTMuMTRsLS42Ni0uNjVjLS44Ny0uODYtMS45My0xLjMtMy4xNi0xLjNoLTgxLjE1Yy0xLjIzLDAtMi4yOC40My0zLjE2LDEuM2wtLjY2LjY1Yy0uODcuODYtMS4zMSwxLjkxLTEuMzEsMy4xNHY4MS4xOVoiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wOTEiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA5MSIgY2xhc3M9ImNscy00IiBkPSJNNDE4My4xMiwxOTQ1LjY2YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g3Ny40NGMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTk3Ljg0YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNDIuMzZjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3Y0NS42YzAsMi4yLTEuMSwzLjMtMy4zLDMuM2gtMjguNDhjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3Y0NS42NFoiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wOTIiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA5MiIgY2xhc3M9ImNscy00IiBkPSJNMzI4OC4wMiwxOTUyLjJjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi03NWMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTkxLjMyYy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NzVjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDkxLjMyWiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzA5MyIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDkzIiBjbGFzcz0iY2xzLTQiIGQ9Ik0zMzk1LjcsMTk1Mi4yYzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNzVjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC05MS4zMmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjc1YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g5MS4zMloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wOTQiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA5NCIgY2xhc3M9ImNscy00IiBkPSJNMzUwNS45MiwxOTE4LjYxYzAtMS41My0uNzYtMi4yOS0yLjI5LTIuMjloLTEuMTRjLTEuNTMsMC0yLjI5LS43Ni0yLjI5LTIuMjl2LTQwLjEzYzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtODQuOGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjc1YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g4NC44YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMTcuMjVjMC0xLjUzLjc2LTIuMjksMi4yOS0yLjI5aDEuMTRjMS41MywwLDIuMjktLjc2LDIuMjktMi4yOXYtOC40NloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wOTUiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA5NSIgY2xhc3M9ImNscy00IiBkPSJNMzY5OS4yOCwxODczLjljMC0yLjItMS4xLTMuMy0zLjMtMy4zaC02MS45NmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjM1Ljg0YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g2Mi42NWMxLjc0LDAsMi42MS44NywyLjYxLDIuNjF2MS4zYzAsMS43NC0uODcsMi42MS0yLjYxLDIuNjFoLTYyLjY1Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2MjkuMzJjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDk3Ljg0YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNDguODhjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC0yOS4yOGMtMi4yLDAtMy4zLTEuMS0zLjMtMy4zdi0yMi44WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzA5NiIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMDk2IiBjbGFzcz0iY2xzLTQiIGQ9Ik00MDY0Ljc4LDE5NDguOTZjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi00NS42NGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTE0MC4yOGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjQ1LjY0YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gxNDAuMjhaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMDk3IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAwOTciIGNsYXNzPSJjbHMtNCIgZD0iTTMxNTQuMjQsMTk3Ni4xNmMwLS4yMS0uMTEtLjMyLS4zMi0uMzJoLS4xNmMtLjIxLDAtLjMyLS4xMS0uMzEtLjMybC42OC0yMC4wMmMuMDctMi4yLDEuMjEtMy4zLDMuNDEtMy4zaDI2LjA0YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNDIuMzZjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC0yNi4wNGMtMi4yLDAtMy4zLTEuMS0zLjMtMy4zdi0yNi4wNGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTk3LjM2Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2MjYuOTJjMCwxLjYxLjgxLDIuNDIsMi40MiwyLjQyaDEuMjFjMS42MSwwLDIuNDIuODEsMi40MiwyLjQydjQzLjI0YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g0NS42YzIuMiwwLDMuMywxLjEsMy4zLDMuM3YzNS44NGMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMzkuMTJjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0xNS4xOFoiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wOTgiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA5OCIgY2xhc3M9ImNscy00IiBkPSJNMzUzMC41OCwxOTI5LjM2YzEuNTEsMCwyLjI2Ljc1LDIuMjYsMi4yNnYxNy4yOGMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMzAuMzNjMS41LDAsMi4yNS43NSwyLjI1LDIuMjV2MS4xM2MwLDEuNS43NSwyLjI1LDIuMjUsMi4yNWg4LjU3YzEuNSwwLDIuMjUtLjc1LDIuMjUtMi4yNnYtMS4xM2MwLTEuNS43NS0yLjI1LDIuMjUtMi4yNWgxMC43N2MyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTQ4Ljg4YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNTguNjhjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YxNC4wNGMwLDEuNTEtLjc1LDIuMjYtMi4yNiwyLjI2aC0xLjEzYy0xLjUxLDAtMi4yNi43NS0yLjI2LDIuMjZ2OC41MWMwLDEuNTEuNzYsMi4yNiwyLjI3LDIuMjZoMS4xM1oiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18wOTkiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDA5OSIgY2xhc3M9ImNscy00IiBkPSJNNDQwMSwxODg2Ljk4YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtODguMDhjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3Y5Ny44NGMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMzkuMTJjMi4yLDAsMy4zLDEuMSwzLjMsMy4zdjE5LjQ4YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gzMi41NmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTE5LjQ4YzAtMi4yLDEuMS0zLjMsMy4zLTMuM2gzLjJjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi05Ny44NFoiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18xMDAiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDEwMCIgY2xhc3M9ImNscy00IiBkPSJNNDI5Ni41NiwxOTkxLjQyYzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtODQuOGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjQyLjM2YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g4NC44YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNDIuMzZaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMTAxIiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAxMDEiIGNsYXNzPSJjbHMtNCIgZD0iTTM3NzEuMDgsMjAwNS4zYzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtMjkuMzJjLTIuMiwwLTMuMy0xLjEtMy4zLTMuM3YtMzIuNmMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTI2LjY4Yy0xLjc1LDAtMi42Mi44Ny0yLjYyLDIuNjJ2MS4zMWMwLDEuNzUtLjg3LDIuNjItMi42MiwyLjYyaC02NS45MmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjguODhjMCwyLjItMS4xLDMuMy0zLjMsMy4zaC05LjY4Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2MzMuNGMwLDIuMiwxLjEsMy4zLDMuMywzLjNoODEuNTJjMi4yLDAsMy4zLDEuMSwzLjMsMy4zdjUwLjUyYzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g2MS45MmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTczLjM2WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzEwMiIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMTAyIiBjbGFzcz0iY2xzLTQiIGQ9Ik0zOTY2LjkyLDE5OTEuNDJjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC04NC44Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2ODcuMjRjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDU4LjY4YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNTcuMDhjMC0yLjIsMS4xLTMuMywzLjMtMy4zaDE5LjUyYzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMjMuNTZaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMTAzIiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAxMDMiIGNsYXNzPSJjbHMtNCIgZD0iTTM0MzQuOTQsMTk4NC44NGMtMi4yLDAtMi41OS44NC0xLjE4LDIuNTNsNi43Miw4LjAyYzEuNDEsMS42OSwyLjEyLDMuNjMsMi4xMiw1LjgzdjU2LjJjMCwyLjItMS4xLDMuMy0zLjMsMy4zaC00LjM2Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2OC45MmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoNzAuMTJjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi04LjkyYzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNC4zNmMtMi4yLDAtMy4zLTEuMS0zLjMtMy4zdi01Ni4yYzAtMi4yLjcxLTQuMTQsMi4xMi01LjgzbDYuNzItOC4wMmMxLjQxLTEuNjksMS4wMi0yLjUzLTEuMTgtMi41M2gtNzAuMTJaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMTA0IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAxMDQiIGNsYXNzPSJjbHMtNCIgZD0iTTM2MDQuNTgsMjA4MS45NmMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTkwLjUyYzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtMjAuNDljLTEuNTMsMC0yLjI5LS43Ni0yLjI5LTIuMjl2LTEuMTRjMC0xLjUzLS43Ni0yLjI5LTIuMjktMi4yOWgtOC41Yy0xLjUzLDAtMi4yOS43Ni0yLjI5LDIuMjl2MS4xNGMwLDEuNTMtLjc2LDIuMjktMi4yOSwyLjI5aC00Ni42MWMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjkwLjUyYzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g4NC43NloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18xMDUiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDEwNSIgY2xhc3M9ImNscy00IiBkPSJNMzg2NS43LDIwODEuOTZjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi04Ny4yNGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTMyLjU2Yy0yLjIsMC0zLjMtMS4xLTMuMy0zLjN2LTIuNGMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTYuNDhjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YyLjRjMCwyLjItMS4xLDMuMy0zLjMsMy4zaC0zMi41NmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjg3LjI0YzAsMi4yLDEuMSwzLjMsMy4zLDMuM2g4NC44WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzEwNiIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMTA2IiBjbGFzcz0iY2xzLTQiIGQ9Ik0zNDIxLjgyLDIwMzMuOGMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTQyLjM2YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNTguNjhjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YyMi43NmMwLDIuMi0xLjEsMy4zLTMuMywzLjNoLTMyLjU2Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NjEuMTZjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDk3Ljg0YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMTguNzJjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC0zNS44NGMtMi4yLDAtMy4zLTEuMS0zLjMtMy4zdi0xNi4yNGMwLTIuMiwxLjEtMy4zLDMuMy0zLjNoMzUuODRaIi8+CiAgICAgIDxwYXRoIGlkPSJCdWlsZGluZ3NfMTA3IiBkYXRhLW5hbWU9IkJ1aWxkaW5ncyAxMDciIGNsYXNzPSJjbHMtNCIgZD0iTTMxOTAuMTIsMjA3OC42NmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoMTE3LjQ0YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtNjcuNjhjMC0yLjIsMS4xLTMuMywzLjMtMy4zaDI2LjA0YzIuMiwwLDMuMy0xLjEsMy4zLTMuM3YtMTYuMjRjMC0yLjItMS4xLTMuMy0zLjMtMy4zaC05MS4zMmMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjI5LjMyYzAsMi4yLTEuMSwzLjMtMy4zLDMuM2gtNTIuMTZjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3Y1NC42WiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzEwOCIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMTA4IiBjbGFzcz0iY2xzLTQiIGQ9Ik00MDY0Ljg0LDIwNDYuOWMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTE5LjUyYy0yLjIsMC0zLjMtMS4xLTMuMy0zLjN2LTQ4Ljg4YzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtNTguNjhjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3Y0OC44OGMwLDIuMi0xLjEsMy4zLTMuMywzLjNoLTYuNDhjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YzMS43NmMwLDIuMiwxLjEsMy4zLDMuMywzLjNoOTcuODhjMi4yLDAsMy4zLTEuMSwzLjMtMy4zdi0zMS43NloiLz4KICAgICAgPHBhdGggaWQ9IkJ1aWxkaW5nc18xMDkiIGRhdGEtbmFtZT0iQnVpbGRpbmdzIDEwOSIgY2xhc3M9ImNscy00IiBkPSJNMzEzMC40MSwyMDgxLjk2Yy42NiwwLC45OS0uMzMuOTktLjk5di0uNWMwLS42Ni4zMy0uOTkuOTktLjk5aDQ3LjkxYzIuMiwwLDMuMjgtMS4xLDMuMjUtMy4zbC0uODYtNTcuODhjLS4wMy0yLjItMS4xNS0zLjMtMy4zNS0zLjNoLTEyLjg0Yy0yLjIsMC0zLjMtMS4xLTMuMy0zLjN2LTYuNDRjMC0yLjItMS4xLTMuMzEtMy4zLTMuMzRsLTY0LjQtLjcyYy0yLjItLjAzLTMuMywxLjA2LTMuMywzLjI2djEzYzAsMi4yLDEuMSwzLjMsMy4zLDMuM2gzMy4yOWMxLjc0LDAsMi42MS44NywyLjYxLDIuNjF2MS4zYzAsMS43NC0uODcsMi42MS0yLjYxLDIuNjFoLTc1LjIxYy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2NDguMDhjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDc2LjgzWiIvPgogICAgICA8cGF0aCBpZD0iQnVpbGRpbmdzXzExMCIgZGF0YS1uYW1lPSJCdWlsZGluZ3MgMTEwIiBjbGFzcz0iY2xzLTQiIGQ9Ik00MzY1LjA4LDIwNDYuMDJjMCwyLjItMS4xLDMuMy0zLjMsMy4zaC0xNTQuOTZjLTIuMiwwLTMuMywxLjEtMy4zLDMuM3YxMC4wOWMwLDEuOTUtLjk4LDIuOTMtMi45MywyLjkzaC0xLjQ2Yy0xLjk1LDAtMi45My0uOTgtMi45My0yLjkzdi0xOS4wOWMwLTIuMi0xLjEtMy4zLTMuMy0zLjNoLTIxLjE2Yy0yLjIsMC0zLjMsMS4xLTMuMywzLjN2MzUuMDRjMCwyLjIsMS4xLDMuMywzLjMsMy4zaDE5Mi4zNWMuNjYsMCwuOTktLjMzLjk5LS45OXYtLjVjMC0uNjYuMzMtLjk5Ljk5LS45OWgyNS4xMWMyLjIsMCwzLjMtMS4xLDMuMy0zLjN2LTUyLjEyYzAtMi4yLTEuMS0zLjMtMy4zLTMuM2gtMjIuOGMtMi4yLDAtMy4zLDEuMS0zLjMsMy4zdjIxLjk2WiIvPgogICAgPC9nPgogICAgPHBhdGggaWQ9IlJvYWRzXzAwMSIgZGF0YS1uYW1lPSJSb2FkcyAwMDEiIGNsYXNzPSJjbHMtMyIgZD0iTTMxNTMuNjQsMTA2OS4wOGMwLTIuNjctMS4zMy00LTQtNGgtMy44OGMtMi42NywwLTQsMS4zMy00LDR2MTI2LjZjMCwxLjE1LjI4LDIuMjQuODMsMy4yNWwuNjYsMS4yYy4zOS43MS44OCwxLjM2LDEuNDUsMS45M2wuNTUuNTVjLjUuNSwxLjA4Ljg2LDEuNzQsMS4wOGwuNS4xN2MuNjYuMjMsMS4zNS4zNCwyLjA1LjM0aDE4OC44NGMuNzEsMCwxLjQtLjExLDIuMDgtLjM0bC41MS0uMTdjLjY3LS4yMywxLjI2LS41OSwxLjc2LTEuMWwyLjE1LTIuMmMuNDQtLjQ1Ljc0LS45Ny45Mi0xLjU3bC4xMy0uNDVjLjE3LS42LjI2LTEuMjEuMjYtMS44NHYtNzguMzNjMC0xLjA4LjE2LTIuMTMuNDgtMy4xN2wuMzktMS4yNmMuMjItLjcxLjU5LTEuMzMsMS4xMi0xLjg1bC4zOS0uMzljLjUzLS41MywxLjE0LS45LDEuODUtMS4xMmwxLjI2LS4zOWMxLjAzLS4zMiwyLjA5LS40OCwzLjE3LS40OGgxMDcuODljMS4wOSwwLDIuMTUuMTYsMy4xOS40OGwuNzguMjRjMS4wNC4zMiwxLjkuOSwyLjU5LDEuNzRsLjU1LjY3Yy43MS44NiwxLjA2LDEuODUsMS4wNywyLjk2bC40Niw5Ny45N2MuMDEsMi42Ny0xLjMxLDQuMDQtMy45OCw0LjExbC0xMy41NC4zOC00LjIzLjgzYy0xLjg4LjM3LTMuNzEuOTItNS40NywxLjY2bC03Ljk3LDMuMzJjLTEuNzUuNzMtMy40MiwxLjYyLTQuOTksMi42OGwtMS4xOC44Yy0xLjU3LDEuMDYtMy4wMywyLjI2LTQuMzgsMy42bC02LjE1LDYuMTNjLTEuMzUsMS4zNS0yLjU1LDIuODEtMy42LDQuNGwtMi4zNywzLjU3LTMuMiw2LjQ0LTEuNzMsNS42Yy0uNzcsMi40OS0yLjQ1LDMuNzMtNS4wNiwzLjczaC0yMzguMThjLTIuNjcsMC00LDEuMzMtNCw0djU5NC42YzAsMi42NywxLjMzLDQsNCw0aDMzMi44MmMxLjQzLDAsMi44LjI4LDQuMTIuODRsMS4wMS40M2MxLjMuNTYsMi4yMywxLjQ5LDIuNzgsMi43OWwuNDEuOThjLjU1LDEuMzEuODIsMi42Ny44Miw0LjA4djc4LjA0YzAsMS4xLS4xNiwyLjE4LS40OCwzLjIzbC0uMjQuNzljLS4zMiwxLjA1LS45MSwxLjkyLTEuNzcsMi42bC0uNjcuNTRjLS44Ny42OS0xLjg3LDEuMDQtMi45OCwxLjA0bC0zMzguNTEuNDhjLS44NywwLTEuMzEuNDQtMS4zMSwxLjMxdi42NmMwLC44Ny0uNDQsMS4zMS0xLjMxLDEuMzFoLTIuNmMtMS43NCwwLTIuNjEuODctMi42MSwyLjYxdjYuNjJjMCwxLjc0Ljg3LDIuNjEsMi42MSwyLjYxaDEuM2MxLjc0LDAsMi42MS44NywyLjYxLDIuNjF2MjIuMjJjMCwuODYuNDMsMS4zLDEuMywxLjNoLjY1Yy44NiwwLDEuMy40MywxLjMsMS4zdjcuNzRjMCwyLjY3LDEuMzMsNCw0LDRoNjkuMTZjMi42NywwLDQtMS4zMyw0LTR2LTIwLjE2YzAtMi42Ny0xLjMzLTQtNC00aC0yNS41NWMtMi4wNiwwLTMuMDktMS4wMy0zLjA5LTMuMDl2LTEuNTRjMC0yLjA2LDEuMDMtMy4wOSwzLjA5LTMuMDloNDA3LjM5YzIuNjcsMCw0LTEuMzMsNC00di0xMDEuMTFjMC0xLjQyLjI4LTIuNzguODQtNC4wOWwuNDItLjk4Yy41Ni0xLjMsMS40OS0yLjI0LDIuOC0yLjhsLjk4LS40MmMxLjMtLjU2LDIuNjctLjg0LDQuMDktLjg0aDEwMC40MWMxLjQzLDAsMi44LjI4LDQuMTIuODRsMSwuNDNjMS4zMS41NiwyLjI0LDEuNDksMi44LDIuNzlsLjQyLjk4Yy41NiwxLjMxLjg0LDIuNjcuODQsNC4wOXYxMDEuMTFjMCwyLjY3LDEuMzMsNCw0LDRoNTQxLjk5Yy42MiwwLDEuMjItLjA5LDEuODEtLjI2bC40NC0uMTNjLjU5LS4xNywxLjExLS40OCwxLjU1LS45bDIuMjQtMi4xN2MuNTEtLjQ5Ljg4LTEuMDgsMS4xLTEuNzVsLjE3LS41MWMuMjMtLjY3LjM0LTEuMzcuMzQtMi4wOHYtMjUwLjgzYzAtLjcxLS4xMS0xLjQtLjM0LTIuMDhsLS4xNy0uNTFjLS4yMi0uNjctLjU5LTEuMjYtMS4xLTEuNzVsLTIuMjQtMi4xN2MtLjQ0LS40My0uOTYtLjczLTEuNTUtLjlsLS40NC0uMTNjLS41OS0uMTctMS4xOS0uMjYtMS44MS0uMjZoLTkxLjIyYy0uNjIsMC0xLjIyLjA5LTEuODEuMjZsLS40NC4xM2MtLjU5LjE3LTEuMTEuNDgtMS41NS45bC0yLjI0LDIuMTdjLS41MS40OS0uODgsMS4wOC0xLjEsMS43NWwtLjE3LjUxYy0uMjMuNjctLjM0LDEuMzctLjM0LDIuMDh2MTQwLjcyYzAsLjczLS4wNywxLjQ1LS4yMiwyLjE3bC0uMTEuNTRjLS4xNS43MS0uNDUsMS4zNi0uOSwxLjkzbC0uNzYuOTdjLS42NC44MS0xLjQ1LDEuMzgtMi40NCwxLjdsLS45Ni4zMWMtMS4wOC4zNS0yLjE5LjUzLTMuMzMuNTNoLTEyMS40N2MtLjY3LDAtMS4zNC0uMDYtMi0uMTdsLS41LS4wOWMtLjY2LS4xMi0xLjI2LS4zOS0xLjc4LS44MWwtMS4zNC0xLjA4Yy0uODQtLjY4LTEuNDItMS41My0xLjc0LTIuNTZsLS4yNC0uNzdjLS4zMi0xLjAzLS40OC0yLjA4LS40OC0zLjE2di0zMTYuODRjMC0xLjA3LjE2LTIuMTEuNDgtMy4xM2wuMzgtMS4yMmMuMjItLjcyLjYtMS4zNCwxLjEzLTEuODdsLjQxLS40MWMuNTItLjUyLDEuMTItLjkzLDEuNzktMS4yMmwuNTEtLjIyYy42OC0uMjksMS4zOC0uNDQsMi4xMi0uNDVsMy41My0uMDVjMi4wNi0uMDMsMy44MS0uNzgsNS4yNy0yLjIzbDEuNzMtMS43M2MxLjc0LTEuNzQsMy44NC0yLjYsNi4zLTIuNTlsMTA4LjU0LjVjMS4xMSwwLDIuMS4zNiwyLjk2LDEuMDdsLjY4LjU2Yy44My42OCwxLjQxLDEuNTQsMS43MywyLjU3bC4yNC43N2MuMzIsMS4wMy40OCwyLjA4LjQ4LDMuMTZ2OTQuNjVjMCwuNjMuMDksMS4yNC4yNiwxLjg0bC4xMy40NWMuMTcuNi40OCwxLjEzLjkyLDEuNTdsMi4xNSwyLjJjLjUuNTEsMS4wOS44NywxLjc2LDEuMWwuNTEuMTdjLjY3LjIzLDEuMzcuMzQsMi4wOC4zNGg5MC45M2MuNywwLDEuMzgtLjExLDIuMDUtLjM0bC41LS4xN2MuNjYtLjIyLDEuMjQtLjU5LDEuNzMtMS4wOWwyLjE2LTIuMjFjLjQ0LS40NS43NS0uOTcuOTQtMS41OGwuMTQtLjQ1Yy4xOC0uNi4yOC0xLjIyLjI4LTEuODVsLjA4LTIyNi41YzAtMS4xMS4yNi0yLjE1Ljc4LTMuMTJsLjQtLjc0Yy41Mi0uOTcsMS4yNy0xLjcxLDIuMjQtMi4yMmwuNzMtLjM4Yy45Ny0uNTEsMi4wMS0uNzcsMy4xMS0uNzdsMjcuMjUtLjExYy43MSwwLDEuNDEtLjEyLDIuMDgtLjM0bC41MS0uMTdjLjY3LS4yMywxLjI2LS41OSwxLjc2LTEuMWwyLjE1LTIuMmMuNDQtLjQ1Ljc0LS45Ny45Mi0xLjU3bC4xMy0uNDVjLjE3LS42LjI2LTEuMjEuMjYtMS44NHYtMTkuNzhjMC0yLjY3LTEuMzMtNC00LTRoLTMuODRjLTIuNjcsMC00LjAxLDEuMzMtNC4wMiw0bC0uMDUsOC4yYzAsMS4xMS0uMjcsMi4xNi0uNzksMy4xNWwtLjQuNzZjLS41MS45Ny0xLjI2LDEuNzEtMi4yMywyLjIybC0uNzMuMzhjLS45Ny41MS0yLjAxLjc3LTMuMTEuNzdsLTY2LjMuMTFjLTEuNDMsMC0yLjgxLS4yNy00LjE0LS44bC0xLS40Yy0xLjMzLS41NC0yLjI2LTEuNDctMi44LTIuOGwtLjQtMWMtLjU0LTEuMzMtLjgxLTIuNzEtLjgxLTQuMTR2LTEyOS4yYzAtMi42NywxLjMzLTQuMDEsNC00LjAzbDY5LjQ4LS40NGMxLjktLjAxLDMuNzktLjIsNS42Ni0uNTdsMS40LS4yOGMxLjg3LS4zNywzLjY4LS45Miw1LjQ0LTEuNjVsNy45Ny0zLjMyYzEuNzYtLjczLDMuNDMtMS42Myw1LjAyLTIuNjlsMS4xOS0uNzljMS41OS0xLjA2LDMuMDUtMi4yNiw0LjQtMy42MWw2LjExLTYuMTFjMS4zNS0xLjM1LDIuNTUtMi44MSwzLjYxLTQuNGwuNzktMS4xOWMxLjA2LTEuNTgsMS45Ni0zLjI2LDIuNjktNS4wMmwyLjg3LTYuOWMxLjAzLTIuNDYsMS43MS01LjAxLDIuMDYtNy42NmwxLjM1LTEwLjI4di0xMDMuNTZsLTEuMzUtMTAuMjhjLS4zNS0yLjY1LTEuMDMtNS4yLTIuMDYtNy42NmwtMi44Ny02LjljLS43My0xLjc2LTEuNjMtMy40My0yLjY5LTUuMDJsLS43OS0xLjE5Yy0xLjA2LTEuNTktMi4yNi0zLjA1LTMuNjEtNC40bC01LjI5LTUuMjljLTEuODktMS44OS0zLjk4LTMuNDktNi4yOS00LjgzbC01LjQ5LTMuMTdjLTIuMzEtMS4zMy00Ljc1LTIuMzUtNy4zMy0zLjA1bC02LjA5LTEuNjZjLTIuNTctLjctNS4xOS0xLjA1LTcuODYtMS4wNmwtMjAwLjM3LS40M2MtLjg3LDAtMS4zMS40My0xLjMxLDEuMzF2LjY2YzAsLjg3LS40NCwxLjMxLTEuMzEsMS4zMWgtMTExLjQ1Yy0xLjQ0LDAtMi44Mi0uMjctNC4xNS0uODJsLTEtLjQxYy0xLjMzLS41NS0yLjI3LTEuNDktMi44Mi0yLjgybC0uNDEtMWMtLjU1LTEuMzMtLjgyLTIuNzEtLjgyLTQuMTV2LTI1My43N2MwLTEuNDQuMjctMi44Mi44Mi00LjE1bC40Mi0xYy41NS0xLjMyLDEuNDktMi4yNiwyLjgxLTIuNzlsMS0uNGMxLjMzLS41NCwyLjcxLS44MSw0LjE0LS44MWgzOTEuNTNjMi42NywwLDQtMS4zMyw0LTR2LTEwLjM2YzAtMi42Ny0xLjMzLTQtNC00aC00MTEuMjhjLS43MSwwLTEuNC4xMS0yLjA4LjM0bC0uNTEuMTdjLS42Ny4yMy0xLjI2LjU5LTEuNzYsMS4xbC0yLjE1LDIuMmMtLjQ0LjQ1LS43NC45Ny0uOTIsMS41N2wtLjEzLjQ1Yy0uMTcuNi0uMjYsMS4yMS0uMjYsMS44NHYzMzIuMzhjMCwxLjQzLS4yNywyLjgxLS44MSw0LjE0bC0uNCwxYy0uNTQsMS4zMy0xLjQ3LDIuMjYtMi44LDIuOGwtMSwuNGMtMS4zMy41NC0yLjcxLjgxLTQuMTQuODFsLTMwNS43My0uNDRjLTEuMTMsMC0yLjEzLS4zNi0zLTEuMDhsLS43LS41OGMtLjg0LS42OS0xLjQyLTEuNTYtMS43NC0yLjZsLS4yNC0uNzhjLS4zMi0xLjA0LS40OC0yLjEtLjQ4LTMuMTl2LTEwOC4xYzAtMi42Ny0xLjMzLTQtNC00aC0xMC40Yy0yLjY3LDAtNCwxLjMzLTQsNHYxMDcuNjJjMCwxLjQyLS4yNywyLjgtLjgsNC4xMmwtLjU4LDEuNDJjLS40MiwxLjAzLTEuMTIsMS44MS0yLjEsMi4zNGwtLjc0LjM5Yy0uOTguNTMtMi4wMy43OS0zLjE1Ljc5bC0zMzMuNTktLjM3Yy0xLjEzLDAtMi4xNC0uMzYtMy4wMi0xLjA3bC0uNzEtLjU4Yy0uODUtLjY4LTEuNDMtMS41NS0xLjc1LTIuNTlsLS4yNC0uNzhjLS4zMi0xLjA0LS40OC0yLjEtLjQ4LTMuMTl2LTI4Ni45YzAtMS40My4yNy0yLjgxLjgxLTQuMTRsLjQtMWMuNTQtMS4zMywxLjQ3LTIuMjYsMi44LTIuOGwxLS40YzEuMzMtLjU0LDIuNzEtLjgxLDQuMTQtLjgxaDMyOS4zN2MxLjA3LDAsMi4xMS4xNiwzLjEzLjQ4bDEuMjMuMzhjLjcxLjIyLDEuMzQuNiwxLjg3LDEuMTNsLjQyLjQzYy41MS41MS45MSwxLjEsMS4yLDEuNzZsLjIyLjVjLjI5LjY2LjQ0LDEuMzUuNDYsMi4wN2wuMDQsMS44OWMuMDMsMS4zMi43MSwxLjk4LDIuMDMsMS45OGgxNC4wNGMxLjYyLDAsMi40OS0uODEsMi42LTIuNDNsLjE3LTIuNDZjLjA2LS43OS4zLTEuNTIuNzItMi4xOWwuMzItLjVjLjQzLS42Ny45OS0xLjE5LDEuNjktMS41NWwxLjEzLS41OWMuOTctLjUxLDItLjc2LDMuMDktLjc3bDMxLjA3LS4xYzIuNjcsMCw0LTEuMzUsNC00LjAxdi0xMC40YzAtMi42Ny0xLjMzLTQtNC00aC00MTQuNjVjLS42MywwLTEuMjQuMDktMS44NS4yOGwtLjQ1LjE0Yy0uNi4xOS0xLjEzLjUtMS41OC45M2wtMi4yNCwyLjE3Yy0uNS40OS0uODcsMS4wNi0xLjA5LDEuNzNsLS4xNy41Yy0uMjIuNjYtLjM0LDEuMzQtLjM0LDIuMDV2MzI1LjkzYzAsLjcxLjExLDEuNC4zNCwyLjA4bC4xNy41MWMuMjIuNjcuNTksMS4yNiwxLjEsMS43NWwyLjIzLDIuMTZjLjQ1LjQ0Ljk3Ljc0LDEuNTguOTJsLjQ1LjEzYy42LjE3LDEuMjEuMjYsMS44NC4yNmg0MS45YzEuNDMsMCwyLjgxLjI3LDQuMTQuODFsMSwuNGMxLjMzLjU0LDIuMjYsMS40NywyLjgsMi44bC40LDFjLjU0LDEuMzMuODEsMi43MS44MSw0LjE0djI5Ljk1YzAsMi40Ni44Nyw0LjU2LDIuNjEsNi4zbDEuMywxLjNjMS43NCwxLjc0LDIuNiwzLjg0LDIuNiw2LjNsLS4wNywyMi4zOGMwLDEuMTItLjI3LDIuMTgtLjc5LDMuMThsLS4zOS43NGMtLjUzLjk5LTEuMzEsMS43LTIuMzUsMi4xMmwtMS40MS41N2MtMS4zMi41My0yLjY5LjgtNC4xMi44aC0xNjIuMzljLTEuNDMsMC0yLjgxLS4yNy00LjE0LS44MWwtMS0uNGMtMS4zMy0uNTQtMi4yNi0xLjQ3LTIuOC0yLjhsLS40LTFjLS41NC0xLjMzLS44MS0yLjcxLS44MS00LjE0di0xMTQuMTNaTTM5OTUuOTIsMTA4OS45Yy0uOTgtLjUzLTEuNjktMS4zLTIuMTEtMi4zM2wtLjU5LTEuNDNjLS41NS0xLjMyLS44Mi0yLjY5LS44MS00LjEybC4xMS0yMy44MWMwLTEuMTEuMjctMi4xNi43OS0zLjE1bC40LS43NmMuNTEtLjk3LDEuMjYtMS43MiwyLjIzLTIuMjNsLjczLS4zOGMuOTctLjUxLDIuMDEtLjc3LDMuMTEtLjc3bDExMy4yNy0uMTJjLjg3LDAsMS4zMS40NCwxLjMxLDEuMzF2LjY2YzAsLjg3LjQ0LDEuMzEsMS4zMSwxLjMxaDE5Ny4yNWw0LjYzLjYxYzIuMDYuMjcsNC4wNS44LDUuOTYsMS41OWwxLjQ2LjZjMS45My43OSwzLjcyLDEuODMsNS4zNywzLjFsMS4yNS45NmMxLjY1LDEuMjcsMy4xMiwyLjc0LDQuMzksNC4zOWwuOTYsMS4yNWMxLjI4LDEuNjYsMi4yNSwzLjQ4LDIuOTMsNS40NmwxLjQ0LDQuMjVjLjg2LDIuNTMsMS4yOSw1LjEyLDEuMyw3Ljc5bC4yMywxMDMuNjQtLjYxLDQuNjNjLS4yNywyLjA2LS44LDQuMDUtMS41OSw1Ljk2bC0uNiwxLjQ2Yy0uNzksMS45My0xLjgzLDMuNzItMy4xLDUuMzdsLS45NiwxLjI1Yy0xLjI3LDEuNjUtMi43NCwzLjEyLTQuMzksNC4zOWwtMS4yNS45NmMtMS42NSwxLjI3LTMuNDQsMi4zMS01LjM3LDMuMWwtMS40Ni42Yy0xLjkyLjc5LTMuOTEsMS4zMi01Ljk2LDEuNTlsLTQuNjMuNjFoLTY1LjJjLTIuNjcsMC00LTEuMzMtNC00di0xMTQuNjhjMC0uNzEtLjExLTEuNC0uMzQtMi4wOGwtLjE3LS41MWMtLjIyLS42Ny0uNTktMS4yNi0xLjEtMS43NWwtMi4xOS0yLjEyYy0uNDUtLjQ0LS45OC0uNzUtMS41OC0uOTNsLS40NS0uMTRjLS42LS4xOC0xLjIyLS4yOC0xLjg1LS4yOGwtMjM2LjI1LS4wOGMtMS4xMSwwLTIuMTYtLjI2LTMuMTQtLjc5bC0uNzQtLjRaTTQyMDMuNywxMzk4Ljc2Yy41Mi0uNTQsMS4xNC0uOTEsMS44Ni0xLjE0bDEuMjUtLjM4YzEuMDMtLjMyLDIuMDktLjQ4LDMuMTctLjQ4aDY1LjQ1YzEuMDksMCwyLjE1LjE2LDMuMTkuNDhsLjc4LjI0YzEuMDQuMzIsMS45LjksMi41OSwxLjc0bC41Ni42N2MuNzEuODYsMS4wNiwxLjg1LDEuMDYsMi45NmwuNDcsMjE0Ljk0YzAsMS4wOC0uMTYsMi4xMy0uNDgsMy4xNmwtLjI0Ljc3Yy0uMzIsMS4wMy0uODksMS44OS0xLjcyLDIuNThsLS42Ny41NmMtLjg1LjcxLTEuODIsMS4wNi0yLjkzLDEuMDdsLTY4LjA2LjVjLTEuMDksMC0yLjE1LS4xNS0zLjE5LS40N2wtLjc4LS4yNGMtMS4wNC0uMzItMS45MS0uOS0yLjYtMS43NGwtLjU1LS42N2MtLjcxLS44Ni0xLjA2LTEuODUtMS4wNi0yLjk2bC0uNTEtMjE0Ljk1YzAtMS4wNy4xNi0yLjEyLjQ5LTMuMTRsLjQtMS4yMmMuMjMtLjcxLjYxLTEuMzQsMS4xMy0xLjg3bC4zOS0uNFpNNDIwMi40NSwxODg1LjkzYy41OS0uMTcsMS4xMS0uNDgsMS41NS0uOWwyLjI0LTIuMTdjLjUxLS40OS44OC0xLjA4LDEuMS0xLjc1bC4xNy0uNTFjLjIyLS42Ny4zNC0xLjM3LjM0LTIuMDhsLjQ3LTE0Mi44YzAtMS4xMS4zNi0yLjA4LDEuMDctMi45M2wuNTUtLjY2Yy43LS44NCwxLjU3LTEuNDEsMi42LTEuNzNsLjc4LS4yNGMxLjA0LS4zMiwyLjEtLjQ4LDMuMTktLjQ3bDU0LjczLjQxYzEuMTYsMCwyLjE5LjM4LDMuMDksMS4xMWwuNzcuNjJjLjg0LjY4LDEuNDIsMS41MywxLjc0LDIuNTZsLjI0Ljc3Yy4zMiwxLjAzLjQ4LDIuMDguNDgsMy4xNnYyMTEuODRjMCwxLjQzLS4yNywyLjgxLS44MSw0LjE0bC0uNCwxYy0uNTQsMS4zMy0xLjQ3LDIuMjYtMi44LDIuOGwtMSwuNGMtMS4zMy41NC0yLjcxLjgxLTQuMTQuODFoLTgyLjY5Yy0yLjY3LDAtNC0xLjMzLTQtNHYtNjVjMC0yLjY3LDEuMzMtNCw0LTRoMTQuNDdjLjYyLDAsMS4yMi0uMDksMS44MS0uMjZsLjQ0LS4xM1pNNDIzMS43NywxMzc3LjUxYzAsMS4xMi0uMjYsMi4xNy0uNzcsMy4xN2wtLjQuNzhjLS41Ljk3LTEuMjQsMS43MS0yLjIxLDIuMjFsLS43My4zOGMtLjk3LjUxLTIsLjc2LTMuMS43NmwtMjcuMy4xMWMtLjcxLDAtMS40MS4xMi0yLjA4LjM0bC0uNTEuMTdjLS42Ny4yMy0xLjI2LjU5LTEuNzYsMS4xbC0yLjE1LDIuMmMtLjQ0LjQ1LS43NC45Ny0uOTIsMS41N2wtLjEzLjQ1Yy0uMTcuNi0uMjYsMS4yMS0uMjYsMS44NHYxMTQuMjFjMCwxLjA4LS4xNiwyLjEzLS40OCwzLjE3bC0uMzgsMS4yM2MtLjIyLjcyLS42LDEuMzUtMS4xNCwxLjg5bC0uNC40Yy0uNTQuNTQtMS4xNy45Mi0xLjg5LDEuMTRsLTEuMjEuMzhjLTEuMDIuMzItMi4wNi40OC0zLjEzLjQ4aC0xMjEuMDJjLTEuMDcsMC0yLjEyLS4xNi0zLjE0LS40OWwtMS4yMi0uNGMtLjcxLS4yMy0xLjM0LS42MS0xLjg3LTEuMTNsLS40LS4zOWMtLjU0LS41Mi0uOTEtMS4xNC0xLjE0LTEuODZsLS4zOC0xLjI1Yy0uMzItMS4wMy0uNDgtMi4wOS0uNDgtMy4xN3YtMjUxLjE1YzAtLjcxLS4xMS0xLjQtLjM0LTIuMDhsLS4xNy0uNTFjLS4yMy0uNjctLjU5LTEuMjYtMS4xLTEuNzZsLTIuMi0yLjE1Yy0uNDUtLjQ0LS45Ny0uNzQtMS41Ny0uOTJsLS40NS0uMTNjLS42LS4xNy0xLjIxLS4yNi0xLjg0LS4yNmgtNDIuMzljLTEuMDksMC0yLjE1LS4xNi0zLjE5LS40OGwtLjc4LS4yNGMtMS4wNC0uMzItMS45LS45LTIuNTktMS43NWwtLjk2LTEuMThjLS44OS0xLjA5LS42My0xLjYzLjc4LTEuNjNoMjMzLjUzYzIuNjcsMCw0LDEuMzMsNCw0bC0uMTEsMTMwLjk1Wk0zOTkzLjY0LDExMTMuNTdjLjU1LTEuMzMsMS40OS0yLjI2LDIuODEtMi44bDEtLjRjMS4zMy0uNTQsMi43MS0uODEsNC4xNC0uOGwyMTguMTYuNTFjLjc2LDAsMS40Ni4yMSwyLjEuNjJsLjQ4LjMxYy42NC40MSwxLjE0Ljk1LDEuNSwxLjYybC42MywxLjE3Yy41Mi45Ny43OCwyLC43OSwzLjFsLjA3LDguODhjLjAyLDIuNDcuOSw0LjU4LDIuNjQsNi4zM2wxLjMxLDEuMzFjMS43NCwxLjc1LDIuNjEsMy44NiwyLjYxLDYuMzN2NzMuOTFjMCwyLjY3LTEuMzMsNC00LDRoLTIzMS40OGMtMi42NywwLTQtMS4zMy00LTR2LTk0LjkyYzAtMS40NC4yNy0yLjgyLjgyLTQuMTVsLjQyLTFaTTM5MTAuMDIsMTk1Ny4yM2MtLjg0LS42OS0xLjQyLTEuNTYtMS43NC0yLjU5bC0uMjQtLjc4Yy0uMzItMS4wNC0uNDgtMi4xLS40OC0zLjE5di01NS4yYzAtMS40Mi4yNy0yLjguOC00LjEybC41OC0xLjQzYy40Mi0xLjAzLDEuMTItMS44LDIuMS0yLjMybC43NC0uMzljLjk4LS41MSwyLjAzLS43NywzLjE0LS43N2wyNTAuOTYtLjEyYzIuNjcsMCw0LDEuMzMsNCw0djY1YzAsMi42Ny0xLjMzLDQtNCwzLjk5bC0yNTIuMjMtLjQ3Yy0xLjExLDAtMi4xLS4zNi0yLjk2LTEuMDZsLS42Ny0uNTZaTTM5MTAuMDIsMTcwNS45MWMtLjg0LS42OS0xLjQyLTEuNTYtMS43NC0yLjU5bC0uMjQtLjc4Yy0uMzItMS4wNC0uNDgtMi4xLS40OC0zLjE5bC4xMi00MjUuNzRjMC0xLjExLjI2LTIuMTYuNzctMy4xNGwuMzktLjc0Yy41MS0uOTgsMS4yOC0xLjY5LDIuMzEtMi4xMWwxLjQzLS41OWMxLjMyLS41NSwyLjctLjgyLDQuMTItLjgybDEwOC43LjEyYzEuMTEsMCwyLjE2LjI3LDMuMTQuNzlsLjc0LjM5Yy45OC41MywxLjY5LDEuMywyLjExLDIuMzNsLjU5LDEuNDNjLjU1LDEuMzIuODIsMi42OS44Miw0LjEybC0uMTIsNDI1LjI2YzAsMS4xMS0uMjYsMi4xNi0uNzksMy4xNGwtLjQuNzRjLS41My45OC0xLjMsMS42OS0yLjMzLDIuMTFsLTEuNDMuNTljLTEuMzIuNTUtMi42OS44MS00LjEyLjgxbC0xMDkuOTYtLjVjLTEuMTEsMC0yLjEtLjM2LTIuOTYtMS4wN2wtLjY3LS41NVpNMzkxMC4wMSwxODY1LjgyYy0uODMtLjY4LTEuNDEtMS41NC0xLjczLTIuNTdsLS4yNC0uNzdjLS4zMi0xLjAzLS40OC0yLjA4LS40OC0zLjE2di0xMjMuNzZjMC0xLjQzLjI3LTIuODEuODEtNC4xNGwuNC0xYy41NC0xLjMzLDEuNDctMi4yNiwyLjgtMi44bDEtLjRjMS4zMy0uNTQsMi43MS0uODEsNC4xNC0uODFoMTA2Ljg5YzEuNDMsMCwyLjgxLjI3LDQuMTQuODFsMSwuNGMxLjMzLjU0LDIuMjcsMS40NywyLjgxLDIuNzlsLjQyLDFjLjU1LDEuMzMuODIsMi43MS44Miw0LjE1djEyMy4yNGMwLDEuNDQtLjI3LDIuODItLjgyLDQuMTVsLS40MiwxYy0uNTUsMS4zMy0xLjQ5LDIuMjYtMi44MSwyLjhsLTEsLjRjLTEuMzMuNTQtMi43MS44LTQuMTQuOGwtMTA5Ljk1LS41Yy0xLjExLDAtMi4xLS4zNi0yLjk2LTEuMDdsLS42OC0uNTZaTTM4MTguMTYsMTM1Ni40MWMtLjU0LS41NC0uOTItMS4xNy0xLjE0LTEuODlsLS4zOC0xLjIxYy0uMzItMS4wMi0uNDgtMi4wNi0uNDgtMy4xM3YtMTAzLjYxYzAtMi42NywxLjMzLTQsNC00aDE1MS45NGMxLjQxLDAsMS42Ni41NC43NywxLjYzbC0uOTgsMS4yYy0uNjguODMtMS41NCwxLjQxLTIuNTcsMS43M2wtLjc3LjI0Yy0xLjAzLjMyLTIuMDguNDgtMy4xNi40OGgtNjguNThjLS42MiwwLTEuMjIuMDktMS44MS4yNmwtLjQ0LjEzYy0uNTkuMTctMS4xMS40OC0xLjU1LjlsLTIuMjQsMi4xN2MtLjUxLjQ5LS44OCwxLjA4LTEuMSwxLjc1bC0uMTcuNTFjLS4yMy42Ny0uMzQsMS4zNy0uMzQsMi4wOHY5NC41MmMwLDEuMDctLjE2LDIuMTEtLjQ4LDMuMTNsLS4zOCwxLjIyYy0uMjIuNzItLjYsMS4zNC0xLjEyLDEuODhsLS4zOS40Yy0uNTMuNTQtMS4xNS45MS0xLjg2LDEuMTRsLTEuMjUuMzhjLTEuMDMuMzItMi4wOS40OC0zLjE3LjQ4aC01NS42NmMtMS4wOCwwLTIuMTMtLjE2LTMuMTctLjQ4bC0xLjIzLS4zOGMtLjcyLS4yMi0xLjM1LS42LTEuODktMS4xNGwtLjQtLjRaTTM4MTcuNCwxMTEzLjU3Yy41NS0xLjMyLDEuNDktMi4yNiwyLjgxLTIuNzlsMS0uNGMxLjMzLS41NCwyLjcxLS44MSw0LjE0LS44MWgxNDAuMDZjMS4wNywwLDIuMTEuMTYsMy4xMy40OGwxLjIyLjM4Yy43Mi4yMiwxLjM0LjYsMS44OCwxLjEybC40LjM5Yy41NC41My45MSwxLjE1LDEuMTQsMS44NmwuMzgsMS4yNWMuMzIsMS4wMy40OCwyLjA5LjQ4LDMuMTd2OTUuNDNjMCwyLjY3LTEuMzMsNC00LDRoLTE0OS44OGMtMi42NywwLTQtMS4zMy00LTR2LTk0LjkyYzAtMS40NC4yNy0yLjgyLjgyLTQuMTVsLjQyLTFaTTM2NjcuODMsMTYxNi4yN2MxLjMyLS41NSwyLjY5LS44Miw0LjExLS44MmgyOS45MmMyLjQ2LDAsNC41Ni0uODcsNi4zLTIuNjFsMS4zLTEuM2MxLjc0LTEuNzQsMy44NC0yLjYxLDYuMy0yLjYxaDczLjU2YzIuNjcsMCw0LTEuMzMsNC00di0yMC45OWMwLTIuNjcuNzgtNS4wOCwyLjMzLTcuMjVsMTEuNjctMTYuMzNjMS41NS0yLjE3LDIuMzMtNC41OSwyLjM1LTcuMjVsLjA4LTExLjM0Yy4wMS0xLjQ1LjQxLTIuNzcsMS4yMS0zLjk4bC44OC0xLjM0Yy42LS45MiwxLjQzLTEuNTQsMi40OC0xLjg2bC43OS0uMjRjMS4wNS0uMzIsMi4xMi0uNDgsMy4yMi0uNDdsNjQuODEuNWMxLjEsMCwyLjA4LjM3LDIuOTIsMS4wN2wuNzIuNmMuNzkuNjYsMS4zNCwxLjQ3LDEuNjYsMi40NWwuMjQuNzNjLjMyLjk3LjQ4LDEuOTguNDgsM2wtLjQ3LDE1OS43NGMwLDEuMTEtLjM2LDIuMS0xLjA2LDIuOTZsLS41NS42N2MtLjY5Ljg0LTEuNTYsMS40Mi0yLjYsMS43NGwtLjc4LjI0Yy0xLjA0LjMyLTIuMS40OC0zLjE5LjQ4bC0yMTEuNi0uNTFjLTEuMTEsMC0yLjExLS4zNS0yLjk4LTEuMDVsLS42Ny0uNTRjLS44Ni0uNjktMS40NS0xLjU1LTEuNzctMi42bC0uMjQtLjc5Yy0uMzItMS4wNS0uNDgtMi4xMy0uNDgtMy4yM3YtNzQuNzRjMC0xLjQzLjI4LTIuOC44NC00LjEybC40Mi0uOTljLjU2LTEuMzEsMS41LTIuMjQsMi44MS0yLjc5bC45OS0uNDFaTTM3NjMuMTcsMTk1Ny4yNmMtLjg2LS42OS0xLjQ1LTEuNTUtMS43Ny0yLjZsLS4yNC0uNzljLS4zMi0xLjA1LS40OC0yLjEzLS40OC0zLjIzdi0yMTUuNTljMC0xLjA4LjE2LTIuMTMuNDgtMy4xN2wuMzktMS4yNmMuMjItLjcxLjU5LTEuMzMsMS4xMi0xLjg1bC4zOS0uMzljLjUzLS41MywxLjE0LS45LDEuODUtMS4xMmwxLjI2LS4zOWMxLjAzLS4zMiwyLjA5LS40NywzLjE3LS40N2wxMTMuNzkuNTFjMS4xLDAsMi4wOC4zNiwyLjkzLDEuMDdsLjY3LjU2Yy44My42OSwxLjQsMS41NSwxLjcyLDIuNThsLjI0Ljc3Yy4zMiwxLjAzLjQ4LDIuMDguNDgsMy4xNmwtLjQ3LDIxOC4yM2MwLDEuMTEtLjM2LDIuMDgtMS4wNywyLjkzbC0uNTUuNjZjLS43Ljg0LTEuNTcsMS40MS0yLjYsMS43M2wtLjc4LjI0Yy0xLjA0LjMyLTIuMS40OC0zLjE5LjQ3bC0xMTMuNjgtLjQ3Yy0xLjExLDAtMi4xMS0uMzUtMi45OC0xLjA1bC0uNjctLjU0Wk0zNzk3LjgsMTM2OS40MWMwLC43LjExLDEuMzguMzQsMi4wNWwuMTcuNWMuMjIuNjYuNTksMS4yNCwxLjA5LDEuNzNsMi4yMSwyLjE2Yy40NS40NC45Ny43NSwxLjU4Ljk0bC40NS4xNGMuNi4xOCwxLjIyLjI4LDEuODUuMjhsNzYuMzQuMDhjMS4xLDAsMi4xNC4yNiwzLjEyLjc4bC43My4zOWMuOTcuNTIsMS43MiwxLjI3LDIuMjQsMi4yNGwuMzkuNzNjLjUyLjk3Ljc4LDIuMDEuNzgsMy4xMmwuMDgsMTIxLjc1YzAsMS40Mi0uMjcsMi44LS44LDQuMTJsLS41OCwxLjQyYy0uNDIsMS4wMy0xLjEyLDEuODEtMi4xLDIuMzRsLS43NC4zOWMtLjk4LjUzLTIuMDMuNzktMy4xNC43OWwtMzEuNjkuMWMtMi40NywwLTQuNTcuODgtNi4zMiwyLjYybC0xLjMxLDEuM2MtMS43NSwxLjc0LTMuODYsMi42MS02LjMyLDIuNjFoLTE3LjgzYy0xLjEsMC0yLjE3LS4xNi0zLjIyLS40OGwtLjc5LS4yNGMtMS4wNS0uMzItMS44Ny0uOTQtMi40OC0xLjg2bC0uODgtMS4zNGMtLjc5LTEuMjEtMS4yLTIuNTMtMS4yMS0zLjk4bC0uMDgtMTEuMzRjLS4wMi0yLjY3LS44LTUuMDktMi4zNS03LjI2bC0xMS42OC0xNi4zN2MtMS41NS0yLjE3LTIuMzItNC41OS0yLjMyLTcuMjZ2LTMwLjc1YzAtMi42Ny0xLjMzLTQtNC00aC01Mi4xNmMtMS40MiwwLTIuNzgtLjI3LTQuMDgtLjgybC0uOTgtLjQxYy0xLjMxLS41NS0yLjI0LTEuNDgtMi43OS0yLjc4bC0uNDMtMS4wMWMtLjU2LTEuMzItLjg0LTIuNjktLjg0LTQuMTJ2LTEzLjczYzAtMi42Ny43Ny01LjA5LDIuMzItNy4yNmwxMS42OC0xNi4zN2MxLjU1LTIuMTcsMi4zMi00LjU5LDIuMzItNy4yNnYtMzAuMzdjMC0yLjY3LTEuMzMtNC00LTRoLTcxLjcxYy0xLjQyLDAtMi43OC0uMjctNC4wOS0uODJsLTEuNC0uNThjLTEuMDMtLjQzLTEuODItMS4xNC0yLjM1LTIuMTJsLS40LS43NGMtLjU0LS45OC0uODEtMi4wMy0uODEtMy4xNWwtLjA2LTE1LjEyYy0uMDEtMi42Ny0uNzktNS4wOS0yLjM0LTcuMjZsLTExLjY3LTE2LjMzYy0xLjU1LTIuMTctMi4zMy00LjU5LTIuMzMtNy4yNXYtMzAuNzVjMC0yLjY3LTEuMzMtNC00LTRoLTE0MC4yNmMtMS40MywwLTIuOC0uMjctNC4xMi0uODJsLS45OS0uNDFjLTEuMzItLjU1LTIuMjUtMS40OC0yLjgtMi44bC0uNDEtLjk5Yy0uNTUtMS4zMi0uODItMi42OS0uODItNC4xMnYtNS4xOGMwLTIuNjcsMS4zMy00LDQtNGgzMDBjMi42NywwLDQsMS4zMyw0LDR2MTIyLjg1Wk0zNjY1LjM2LDE1OTQuOWMtLjkzLS42MS0xLjU1LTEuNDQtMS44Ny0yLjVsLS4yNC0uOGMtLjMyLTEuMDYtLjQ4LTIuMTQtLjQ4LTMuMjV2LTEzMC42N2MwLTEuMS4xNi0yLjE4LjQ4LTMuMjNsLjI0LS43OWMuMzItMS4wNS45MS0xLjkyLDEuNzctMi42bDEuMDgtLjg2Yy41Ny0uNDUsMS4yMS0uNzUsMS45My0uODlsLjU0LS4xYy43MS0uMTQsMS40NC0uMjEsMi4xNi0uMjFoMTAxLjg1YzEuMSwwLDIuMTcuMTYsMy4yMi40OGwuNzkuMjRjMS4wNS4zMiwxLjg4Ljk0LDIuNDgsMS44NWwuODgsMS4zMmMuNzksMS4yLDEuMTksMi41MSwxLjIsMy45NWwuMDgsMTQuNjNjLjAxLDIuNjcuOCw1LjA5LDIuMzUsNy4yNmwxMS42OCwxNi4zN2MxLjU1LDIuMTcsMi4zMiw0LjU5LDIuMzIsNy4yNnY1MS4xYzAsMi42Ny0uNzgsNS4wOC0yLjMzLDcuMjVsLTExLjc0LDE2LjQzYy0xLjUsMi4xLTIuMjYsNC40NS0yLjI2LDcuMDR2NC4xN2MwLDEuMS0uMTYsMi4xOC0uNDgsMy4yM2wtLjI0Ljc5Yy0uMzIsMS4wNS0uOTEsMS45Mi0xLjc3LDIuNmwtMS4wOS44N2MtLjU2LjQ1LTEuMTkuNzQtMS45Ljg4bC0uNTMuMWMtLjcuMTQtMS40MS4yMS0yLjEzLjIxbC0xMDIuNjctLjA4Yy0xLjQ1LDAtMi43Ny0uNC0zLjk4LTEuMTlsLTEuMzMtLjg3Wk0zNDkxLjAyLDExMTMuNTdjLjU0LTEuMzMsMS40Ny0yLjI2LDIuOC0yLjhsMS0uNGMxLjMzLS41NCwyLjcxLS44MSw0LjE0LS44MWwyOTEuNDMuMDhjMS4xMiwwLDIuMTguMjYsMy4xOC43OWwuNzQuNGMuOTkuNTMsMS43LDEuMzEsMi4xMiwyLjM1bC41NywxLjQxYy41MywxLjMyLjgsMi42OS44LDQuMTJ2OTQuOTRjMCwyLjY3LTEuMzMsNC00LDRoLTMwMGMtMi42NywwLTQtMS4zMy00LTR2LTk0LjkzYzAtMS40My4yNy0yLjgxLjgxLTQuMTRsLjQtMVpNMzczMy41OSwxNzI2LjQxYzEuMTEsMCwyLjE5LjE2LDMuMjUuNDhsLjc5LjI0YzEuMDYuMzIsMS44OS45NSwyLjUsMS44N2wuODcsMS4zM2MuNzksMS4yMSwxLjE5LDIuNTMsMS4xOSwzLjk4bC4xMiwxMDIuMDhjMCwxLjExLS4xNiwyLjE5LS40OCwzLjI1bC0uMjQuNzljLS4zMiwxLjA2LS45NSwxLjg5LTEuODcsMi41bC0xLjMzLjg3Yy0xLjIxLjc5LTIuNTMsMS4xOS0zLjk4LDEuMTlsLTEwMi4xNi4xMmMtMS4wOCwwLTIuMTQtLjE2LTMuMTctLjQ3bC0xLjI1LS4zOWMtLjcxLS4yMi0xLjMzLS41OS0xLjg2LTEuMTJsLS4zOS0uNGMtLjUzLS41My0uOS0xLjE0LTEuMTEtMS44NWwtLjM5LTEuMjhjLS4zMi0xLjA0LS40OC0yLjExLS40OC0zLjJ2LTYyLjM3YzAtMi42Ny0xLjMzLTQtNC00aC0xMC4zNmMtMi42NywwLTQsMS4zMy00LDR2MTc2LjU5YzAsMS4xMS0uMTYsMi4xOS0uNDgsMy4yNWwtLjI0Ljc5Yy0uMzIsMS4wNi0uOTUsMS44OS0xLjg3LDIuNWwtMS4zMi44N2MtMS4yLjc5LTIuNTIsMS4xOS0zLjk2LDEuMTloLTY0LjI1Yy0xLjExLDAtMi4xNS0uMjYtMy4xMi0uNzlsLS43My0uNGMtLjk3LS41My0xLjczLTEuMjktMi4yNi0yLjI2bC0uNC0uNzNjLS41My0uOTctLjgtMi4wMS0uOC0zLjEybC0uMTItMjE2Ljg3YzAtMS4wOS4xNy0yLjE2LjUtMy4ybC4yNS0uNzhjLjMzLTEuMDQuOTItMS45LDEuNzctMi41OWwuNjYtLjU0Yy44Ni0uNjksMS44NC0xLjA0LDIuOTUtMS4wNWwyMDEuNzgtLjUxWk0zNjQ5LjY5LDE0NzIuMjVjLS41NSwxLjMyLTEuNDgsMi4yNS0yLjgsMi44bC0uOTkuNDFjLTEuMzIuNTUtMi42OS44Mi00LjEyLjgyaC01NS4xOWMtMS4wOSwwLTIuMTYtLjE2LTMuMi0uNDhsLTEuMy0uNGMtLjctLjIxLTEuMy0uNTgtMS44Mi0xLjA5bC0uMzktLjM5Yy0uNTEtLjUyLS44OC0xLjEyLTEuMDktMS44MmwtLjQtMS4zYy0uMzItMS4wNC0uNDgtMi4xMS0uNDgtMy4ydi05OC4wN2MwLTEuMDkuMTYtMi4xNi40OC0zLjJsLjQtMS4zYy4yMS0uNy41OC0xLjMsMS4wOS0xLjgybC4zOS0uMzljLjUyLS41MSwxLjEyLS44OCwxLjgyLTEuMDlsMS4zLS40YzEuMDQtLjMyLDIuMTEtLjQ4LDMuMi0uNDhoMTM3LjI2YzEuMSwwLDIuMTcuMTYsMy4yMi40OGwuNzkuMjRjMS4wNS4zMiwxLjg4Ljk0LDIuNDgsMS44NWwuODgsMS4zMmMuNzksMS4yLDEuMTksMi41MSwxLjIsMy45NWwuMDksMTUuMDJjLjAyLDIuNjctLjc1LDUuMDktMi4zLDcuMjZsLTExLjY4LDE2LjM3Yy0xLjU1LDIuMTctMi4zMiw0LjU5LTIuMzIsNy4yNnYxMy44MmMwLDEuMDktLjE2LDIuMTYtLjQ4LDMuMmwtLjQsMS4zYy0uMjEuNy0uNTgsMS4zLTEuMDksMS44MmwtLjM5LjM5Yy0uNTIuNTEtMS4xMi44OC0xLjgyLDEuMDlsLTEuMy40Yy0xLjA0LjMyLTIuMTEuNDgtMy4yLjQ4aC01Mi42MWMtMi42NywwLTQsMS4zMy00LDR2MjYuMDJjMCwxLjQzLS4yNywyLjgtLjgyLDQuMTJsLS40MS45OVpNMzQzMC40LDE1OTQuOWMtLjkyLS42MS0xLjU0LTEuNDUtMS44Ny0yLjUxbC0uMjQtLjc5Yy0uMzItMS4wNi0uNDgtMi4xNC0uNDgtMy4yNXYtMTUxLjE2YzAtMi42Ny40Mi01LjI3LDEuMjYtNy44bC43My0yLjJjLjg0LTIuNTMsMS4yNi01LjEzLDEuMjYtNy44di0xMzYuMWMwLTIuNjcsMS4zMy00LDQtNGgxNTkuMTRjMi40NiwwLDQuNTYtLjg3LDYuMy0yLjYxbDEuMy0xLjNjMS43NC0xLjc0LDMuODQtMi42MSw2LjMtMi42MWgxNC41NWMxLjExLDAsMi4xOS4xNiwzLjI1LjQ4bC43OS4yNGMxLjA2LjMyLDEuODkuOTQsMi41MSwxLjg3bC44NywxLjMxYy43OSwxLjIsMS4xOSwyLjUxLDEuMiwzLjk1bC4wNiwxNC42M2MuMDEsMi42Ny43OSw1LjA5LDIuMzQsNy4yNmwxMS42NywxNi4zM2MxLjU1LDIuMTcsMi4zMyw0LjU5LDIuMzMsNy4yNXYxNC4yNWMwLDEuMDktLjE2LDIuMTYtLjQ4LDMuMmwtLjQsMS4zYy0uMjEuNy0uNTgsMS4zLTEuMDksMS44MmwtLjM5LjM5Yy0uNTIuNTEtMS4xMi44OC0xLjgyLDEuMDlsLTEuMy40Yy0xLjA0LjMyLTIuMTEuNDgtMy4yLjQ4aC02OC44OWMtMi42NywwLTQsMS4zMy00LDR2MTMxLjE2YzAsMi42NywxLjMzLDQsNCw0aDcyLjE3YzEuMDksMCwyLjE2LjE2LDMuMi40OGwxLjMuNGMuNy4yMSwxLjMuNTgsMS44MiwxLjA5bC4zOS4zOWMuNTEuNTIuODgsMS4xMiwxLjA5LDEuODJsLjQsMS4zYy4zMiwxLjA0LjQ4LDIuMTEuNDgsMy4ydjQ3LjJjMCwyLjQ3LS44Nyw0LjU3LTIuNjEsNi4zMmwtMS4zLDEuMzFjLTEuNzQsMS43NS0yLjYxLDMuODYtMi42MSw2LjMydjMwLjM3YzAsMS4xLS4xNiwyLjE4LS40OCwzLjIzbC0uMjQuNzljLS4zMiwxLjA1LS45MSwxLjkyLTEuNzcsMi42bC0xLjA5Ljg3Yy0uNTYuNDUtMS4xOS43NC0xLjkuODhsLS41My4xYy0uNy4xNC0xLjQxLjIxLTIuMTMuMjFoLTU1LjcyYy0xLjQzLDAtMi44LS4yNy00LjEyLS44MmwtLjk5LS40MWMtMS4zMi0uNTUtMi4yNS0xLjQ4LTIuOC0yLjhsLS40MS0uOTljLS41NS0xLjMyLS44Mi0yLjY5LS44Mi00LjEydi01NS4zOGMwLTIuNjctMS4zMy00LTQtNGgtNzUuNjhjLTIuNjcsMC00LDEuMzMtNCw0djEwLjM2YzAsMi42NywxLjMzLDQsNCw0aDUyLjE0YzEuNDMsMCwyLjguMjgsNC4xMi44NGwuOTkuNDJjMS4zMS41NiwyLjI0LDEuNSwyLjc5LDIuODFsLjQxLjk5Yy41NSwxLjMyLjgyLDIuNjkuODIsNC4xMXYzMi4zMWMwLDEuMDktLjE2LDIuMTYtLjQ4LDMuMmwtLjQsMS4zYy0uMjEuNy0uNTgsMS4zLTEuMDksMS44MmwtLjM5LjM5Yy0uNTIuNTEtMS4xMi44OC0xLjgyLDEuMDlsLTEuMy40Yy0xLjA0LjMyLTIuMTEuNDgtMy4yLjQ3bC0xMDguNjgtLjA4Yy0xLjQ0LDAtMi43NS0uNC0zLjk1LTEuMTlsLTEuMzEtLjg3Wk0zNTI4LjIxLDE3MDUuOTVjLS44Ni0uNjktMS40NS0xLjU3LTEuNzgtMi42MmwtLjI1LS43OWMtLjMzLTEuMDUtLjUtMi4xMy0uNS0zLjIzdi03NS4yMWMwLTEuMDkuMTYtMi4xNi40OS0zLjJsLjQxLTEuM2MuMjItLjY5LjU5LTEuMywxLjEtMS44MWwuMzktLjM5Yy41MS0uNTEsMS4xMi0uODgsMS44Mi0xLjA5bDEuMy0uNGMxLjA0LS4zMiwyLjExLS40OCwzLjItLjQ4aDEwMS4zN2MxLjA4LDAsMi4xMy4xNiwzLjE2LjQ4bDEuMjYuMzljLjcuMjIsMS4zMi41OCwxLjg0LDEuMWwuNC4zOWMuNTMuNTEuOSwxLjEyLDEuMTEsMS44M2wuMzksMS4yOWMuMzIsMS4wNC40OCwyLjExLjQ4LDMuMnY3NS4yM2MwLDEuMDktLjE2LDIuMTYtLjQ4LDMuMmwtLjM5LDEuMjhjLS4yMi43MS0uNTksMS4zMy0xLjExLDEuODVsLS4zOS40Yy0uNTMuNTMtMS4xNS45LTEuODYsMS4xMmwtMS4yNi4zOWMtMS4wMy4zMi0yLjA5LjQ3LTMuMTcuNDdsLTEwMy45NS0uNWMtMS4xMSwwLTIuMDktLjM2LTIuOTUtMS4wNWwtLjY1LS41MlpNMzE4Mi4zMiwxODQyLjk0Yy0uOTMtLjYxLTEuNTUtMS40NC0xLjg3LTIuNWwtLjI0LS44Yy0uMzItMS4wNi0uNDgtMi4xNC0uNDgtMy4yNXYtMTAxLjMyYzAtMS4wOS4xNi0yLjE1LjQ4LTMuMmwuMjQtLjc4Yy4zMi0xLjA0LjkxLTEuOSwxLjc2LTIuNThsLjY4LS41NWMuODctLjY5LDEuODctMS4wNCwyLjk4LTEuMDRsMzEyLjgtLjUyYzEuMDgsMCwyLjE1LjE1LDMuMTkuNDZsLjc4LjIzYzEuMDQuMzEsMS45Ljg5LDIuNTcsMS43NGwuNTYuNzFjLjcuODgsMS4wNSwxLjg5LDEuMDUsMy4wMmwuNSwxMDMuODRjMCwxLjEtLjE1LDIuMTgtLjQ3LDMuMjNsLS4yNC43OWMtLjMyLDEuMDUtLjkxLDEuOTItMS43NywyLjYxbC0uNjcuNTRjLS44Ny42OS0xLjg3LDEuMDQtMi45OCwxLjA0bC0zMTMuNTUuNGMtMS40NSwwLTIuNzctLjM5LTMuOTgtMS4xOWwtMS4zMy0uODhaTTMzMzkuOTQsMTcwNi43MWMtLjk3LS41My0xLjcyLTEuMjctMi4yNC0yLjI1bC0uMzktLjczYy0uNTItLjk3LS43OC0yLjAxLS43OS0zLjEybC0uMS0zMS42OGMwLTIuNDYtLjg4LTQuNTYtMi42Mi02LjNsLTEuMy0xLjMxYy0xLjc0LTEuNzQtMi42MS0zLjg0LTIuNjEtNi4zdi05My4xNmMwLTIuNjctMS4zMy00LTQtNGgtNjkuMTJjLTIuNjcsMC00LDEuMzMtNCw0djMuODhjMCwyLjY3LDEuMzMsNCw0LDRoNTIuNTZjMS4xLDAsMi4xOC4xNiwzLjIzLjQ4bC43OS4yNGMxLjA1LjMyLDEuOTIuOTEsMi42LDEuNzdsLjU0LjY3Yy43Ljg3LDEuMDUsMS44NywxLjA1LDIuOThsLjQ3LDEyMi45NmMwLDEuNDMtLjI3LDIuOC0uODIsNC4xMWwtLjQxLjk5Yy0uNTUsMS4zMi0xLjQ4LDIuMjUtMi43OSwyLjgxbC0uOTkuNDJjLTEuMzIuNTYtMi42OS44NC00LjEyLjg0aC0xMjAuNDNjLTEuMDksMC0yLjE2LS4xNi0zLjItLjQ4bC0xLjI4LS4zOWMtLjcxLS4yMi0xLjMzLS41OS0xLjg2LTEuMTFsLS4zOS0uMzljLS41My0uNTMtLjktMS4xNS0xLjExLTEuODZsLS4zOS0xLjI4Yy0uMzItMS4wNC0uNDgtMi4xMS0uNDgtMy4ydi0yNDEuNjdjMC0xLjA5LjE2LTIuMTYuNDgtMy4ybC4zOS0xLjI5Yy4yMS0uNy41OC0xLjMxLDEuMTEtMS44M2wuNC0uMzljLjUzLS41MSwxLjE0LS44OCwxLjg1LTEuMDlsMS4yOS0uMzljMS4wNC0uMzIsMi4xMS0uNDgsMy4yLS40OGgyMTIuMzFjMS4wOSwwLDIuMTYuMTYsMy4yLjQ4bDEuMy40Yy43LjIxLDEuMy41OCwxLjgyLDEuMDlsLjM5LjM5Yy41MS41Mi44OCwxLjEyLDEuMDksMS44MmwuNCwxLjNjLjMyLDEuMDQuNDgsMi4xMS40OCwzLjJ2MTUzLjc3YzAsMi42NywxLjMzLDQsNCw0aDg0Ljc4YzEuNDMsMCwyLjguMjcsNC4xMi44MmwuOTkuNDFjMS4zMi41NSwyLjI1LDEuNDgsMi44LDIuOGwuNDEuOTljLjU1LDEuMzIuODIsMi42OS44Miw0LjEybC0uMTEsNzUuNTZjMCwxLjQ0LS4zOSwyLjc2LTEuMTgsMy45N2wtLjg2LDEuMzNjLS42LjkzLTEuNDMsMS41Ni0yLjQ5LDEuODhsLS43OS4yNGMtMS4wNi4zMi0yLjE0LjQ4LTMuMjUuNDhsLTE1NC43OC0uMTJjLTEuMTIsMC0yLjE3LS4yNy0zLjE1LS44bC0uNzYtLjQxWk0zNDcwLjY4LDEyNTYuMjNjLS4zMiwxLjA2LS45NCwxLjg5LTEuODcsMi41MWwtMS4zMS44N2MtMS4yLjc5LTIuNTEsMS4xOS0zLjk1LDEuMmwtMjcuMTMuMDdjLTIuMDUsMC0yLjU1LS44Ny0xLjUxLTIuNjRsLjc4LTEuMzJjMS4wNC0xLjc2LDIuMjgtMy4zNywzLjczLTQuODFsMS4xNC0xLjE0YzEuNDctMS40NywzLjEtMi43Miw0LjkxLTMuNzZsMS40LS44MWMxLjgxLTEuMDQsMy43Mi0xLjgzLDUuNzMtMi4zN2wxLjUxLS40MWMyLjAxLS41NCw0LjA2LS44Myw2LjE1LS44N2w3LjE2LS4xM2MyLjY3LS4wNSw0LDEuMjYsNCwzLjkzdjUuNjRjMCwxLjExLS4xNiwyLjE5LS40OCwzLjI1bC0uMjQuNzlaTTMxNzkuNzMsMTI4Ny45NWMwLTEuMDkuMTUtMi4xNi40Ny0zLjJsLjM5LTEuMjljLjIxLS43LjU4LTEuMzEsMS4xMS0xLjgzbC40LS4zOWMuNTMtLjUxLDEuMTQtLjg4LDEuODUtMS4wOWwxLjI5LS4zOWMxLjA0LS4zMiwyLjExLS40OCwzLjItLjQ4aDIxMy43NGMyLjY3LDAsNCwxLjMzLDQsNHYxMzguNjVjMCwxLjA5LS4xNiwyLjE2LS40OSwzLjJsLS40MSwxLjNjLS4yMi42OS0uNTksMS4zLTEuMSwxLjgxbC0uMzkuMzljLS41MS41MS0xLjEyLjg4LTEuODIsMS4wOWwtMS4zLjRjLTEuMDQuMzItMi4xMS40OC0zLjIuNDhoLTIwOS4wMWMtMS4xLDAtMi4xOC0uMTYtMy4yMy0uNDhsLS43OS0uMjRjLTEuMDUtLjMyLTEuOTItLjkxLTIuNi0xLjc3bC0uNTQtLjY3Yy0uNy0uODctMS4wNS0xLjg3LTEuMDUtMi45OGwtLjUxLTEzNi41MVoiLz4KICAgIDxnIGlkPSJCcmlkZ2VfZGVjayIgZGF0YS1uYW1lPSJCcmlkZ2UgZGVjayI+CiAgICAgIDxwYXRoIGlkPSJCcmlkZ2VfZGVja18wMDEiIGRhdGEtbmFtZT0iQnJpZGdlIGRlY2sgMDAxIiBjbGFzcz0iY2xzLTIiIGQ9Ik0zNDMxLjksMTI3MS4zMmMuMDItMS43My4zLTMuNDIuODUtNS4wN2wxLjY1LTQuOTJjLjEtLjMsMC0uNDUtLjMzLS40NWgtLjI0Yy0uMzIsMC0uNC0uMTMtLjIzLS40MWwyLjMzLTMuOTZjLjg4LTEuNDksMS45My0yLjg1LDMuMTYtNC4wOGwxLjgzLTEuODNjMS4yMy0xLjIzLDIuNTktMi4yNyw0LjA5LTMuMTNsMi4zMS0xLjMzYzEuNS0uODYsMy4wOS0xLjUyLDQuNzYtMS45N2wyLjUzLS42OGMxLjY3LS40NSwzLjM4LS42OSw1LjExLS43MmwxMS40NC0uMmMuMTYsMCwuMjQuMDguMjQuMjR2LjEyYzAsLjE2LjA4LjI0LjI0LjI0aDE3LjkyYy4xNiwwLC4yNC0uMDguMjQtLjI0di0uMTJjMC0uMTYuMDgtLjI0LjI0LS4yNGgzMDcuNTJjLjE2LDAsLjI0LjA4LjI0LjI0di4xMmMwLC4xNi4wOC4yNC4yNC4yNGgxNy44OGMuMTYsMCwuMjQtLjA4LjI0LS4yNHYtLjEyYzAtLjE2LjA4LS4yNC4yNC0uMjRoMTU3LjVjLjIxLDAsLjI0LjA4LjExLjI0bC0uMS4xMmMtLjEzLjE2LS4wOS4yNC4xMS4yNGgxOC40Yy4yMSwwLC4yNC0uMDguMTEtLjI0bC0uMS0uMTJjLS4xMy0uMTYtLjA5LS4yNC4xMS0uMjRoMjM5LjA4Yy4xNiwwLC4yNC4wOC4yNC4yNHYuMTJjMCwuMTYuMDguMjQuMjQuMjRoMTEuMzZjLjE2LDAsLjI0LS4wOC4yNC0uMjR2LS4xMmMwLS4xNi4wOC0uMjQuMjQtLjI0bDczLjUtLjQ3YzEuNzMtLjAxLDMuNDUtLjE4LDUuMTUtLjUybDEuOS0uMzdjMS43LS4zMywzLjM1LS44Myw0Ljk1LTEuNWw4LjQ1LTMuNTJjMS42LS42NywzLjEyLTEuNDgsNC41Ni0yLjQ0bDEuNjItMS4wOGMxLjQ0LS45NiwyLjc3LTIuMDYsNC0zLjI4bDYuNDgtNi40OGMxLjIzLTEuMjMsMi4zMi0yLjU2LDMuMjgtNGwxLjA4LTEuNjJjLjk2LTEuNDQsMS43OC0yLjk2LDIuNDQtNC41NmwzLjUxLTguNDNjLjY3LTEuNiwxLjExLTMuMjYsMS4zNC00Ljk4bDEuNTMtMTEuNjd2LTEwMy41NmwtMS41My0xMS42N2MtLjIyLTEuNzItLjY3LTMuMzgtMS4zNC00Ljk4bC0zLjUxLTguNDNjLS42Ny0xLjYtMS40OC0zLjEyLTIuNDQtNC41NmwtMS4wOC0xLjYyYy0uOTYtMS40NC0yLjA2LTIuNzctMy4yOC00bC02LjQ3LTYuNDdjLTEuMjMtMS4yMy0yLjU5LTIuMjctNC4wOS0zLjE0bC03LjkyLTQuNTZjLTEuNS0uODctMy4wOS0xLjUzLTQuNzYtMS45OGwtOC43OS0yLjM5Yy0xLjY3LS40NS0zLjM3LS42OC01LjExLS42OWwtODAuMzItLjE3Yy0xLjczLDAtMi42Ljg2LTIuNiwyLjU5djE5LjQ2YzAsMS43My44NywyLjYsMi42LDIuNmg3NS44bDUuMTQuNjhjMS43Mi4yMywzLjM4LjY3LDQuOTgsMS4zM2wyLjQyLDFjMS42LjY2LDMuMDksMS41Miw0LjQ2LDIuNThsMi4wOSwxLjZjMS4zNywxLjA2LDIuNTksMi4yNywzLjY1LDMuNjVsMS42MiwyLjFjMS4wNiwxLjM3LDEuODYsMi44OCwyLjQyLDQuNTJsMi4wNyw2LjA5Yy41NiwxLjY0Ljg0LDMuMzMuODQsNS4wNmwuMjQsMTA1LjA0LS42OCw1LjE0Yy0uMjMsMS43Mi0uNjcsMy4zOC0xLjMzLDQuOThsLTEsMi40MmMtLjY2LDEuNi0xLjUyLDMuMDktMi41OCw0LjQ2bC0xLjYsMi4wOWMtMS4wNiwxLjM3LTIuMjcsMi41OS0zLjY1LDMuNjVsLTIuMDksMS42Yy0xLjM3LDEuMDYtMi44NiwxLjkyLTQuNDYsMi41OGwtMi40MiwxYy0xLjYuNjYtMy4yNiwxLjEtNC45OCwxLjMzbC01LjE0LjY4aC02OC45OGMtLjE1LDAtLjIyLS4wNy0uMjItLjIydi0uMTFjMC0uMTUtLjA3LS4yMy0uMjItLjIzaC0xMS4zOWMtLjE1LDAtLjIyLjA4LS4yMi4yM3YuMTFjMCwuMTUtLjA3LjIyLS4yMi4yMmgtMjM5LjA5Yy0uMTEsMC0uMTctLjA2LS4xNy0uMTd2LS4wOGMwLS4xMS0uMDYtLjE3LS4xNy0uMTdoLTE4LjAzYy0uMTEsMC0uMTYuMDYtLjE2LjE3di4wOGMwLC4xMS0uMDUuMTYtLjE2LjE2aC0xNTcuNTljLS4wOSwwLS4xMy0uMDQtLjEzLS4xM3YtLjA3YzAtLjA5LS4wNC0uMTMtLjEzLS4xM2gtMTguMTFjLS4wOC4wMS0uMTIuMDUtLjEyLjEzdi4wNmMwLC4wOC0uMDQuMTItLjEyLjEyaC0zMDcuODJzLS4wNi0uMDItLjA2LS4wNnYtLjAzcy0uMDItLjA2LS4wNi0uMDZoLTE4LjNzLS4wNS4wMy0uMDUuMDZ2LjAycy0uMDEuMDUtLjA0LjA1bC0xNy40OS40OS00LjUuODhjLTEuNy4zMy0zLjM1LjgzLTQuOTUsMS41bC04LjQ1LDMuNTJjLTEuNi42Ny0zLjEyLDEuNDgtNC41NiwyLjQ1bC0xLjU5LDEuMDdjLTEuNDQuOTctMi43NywyLjA2LTQsMy4yOWwtNi41MSw2LjQ5Yy0xLjIzLDEuMjItMi4zMiwyLjU2LTMuMjgsNGwtMi41MSwzLjc5LTMuMiw2LjQ0LTIuODEsOS4xMmMtLjA0LjE0LS4xNC4yMS0uMjkuMjFoLS4xMWMtLjE1LDAtLjI0LjA3LS4yNy4yMmwtLjg1LDQuMTgtLjQ0LDcuMjR2Ni41MmMwLC4xNi4wOC4yNC4yNC4yNGguMTJjLjE2LDAsLjI0LjA4LjI0LjI0djE0LjA4YzAsMS43My44NywyLjYsMi42LDIuNmgxOS42OGMxLjczLDAsMi42LS44NywyLjYtMi42di0xNC4wMWMwLS4yMS4xLS4zMS4zMS0uMzFoLjE2Yy4yMSwwLC4zMS0uMS4zMS0uMzFsLjA4LTcuNjVaIi8+CiAgICA8L2c+CiAgICA8cG9seWxpbmUgY2xhc3M9ImNscy02IiBwb2ludHM9IjQxODkuNDQgMTc5Ny4xOCA0MTg5LjQ0IDE4MDcuODUgNDA1MS4xNiAxODA3Ljg1IDQwNTEuMTYgMTc5Ny4xOCIvPgogIDwvZz4KPC9zdmc+";
const PLAY_OVERLAY_BG_ART="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyOTM2LjU2IDI5MzYuNTYiPjxkZWZzPgogICAgPHN0eWxlPgogICAgICAuY2xzLTEsIC5jbHMtMiwgLmNscy0zLCAuY2xzLTQgewogICAgICAgIGZpbGwtcnVsZTogZXZlbm9kZDsKICAgICAgfQoKICAgICAgLmNscy0xLCAuY2xzLTUgewogICAgICAgIGZpbGw6ICMyODI4Mjg7CiAgICAgIH0KCiAgICAgIC5jbHMtMiB7CiAgICAgICAgZmlsbDogIzY4Njg2ODsKICAgICAgfQoKICAgICAgLmNscy02IHsKICAgICAgICBmaWxsOiAjZmZmOwogICAgICB9CgogICAgICAuY2xzLTMgewogICAgICAgIGZpbGw6ICNhMGEwYTA7CiAgICAgIH0KCiAgICAgIC5jbHMtNCB7CiAgICAgICAgZmlsbDogIzQxNDE0MTsKICAgICAgfQoKICAgICAgLmNscy03IHsKICAgICAgICBmaWxsOiAjMGYwZjBmOwogICAgICAgIHN0cm9rZTogI2ZmZjsKICAgICAgICBzdHJva2UtbWl0ZXJsaW1pdDogMTA7CiAgICAgICAgc3Ryb2tlLXdpZHRoOiAxNXB4OwogICAgICB9CiAgICA8L3N0eWxlPgogIDwvZGVmcz4KICA8Y2lyY2xlIGNsYXNzPSJjbHMtNyIgY3g9IjE0NjguMjgiIGN5PSIxNDY4LjI4IiByPSIxNDYwLjc4Ii8+CiAgPC9zdmc+";
const PLAY_OVERLAY_MAX_SPAN=PLAY_MAP_SIZE*Math.SQRT2/0.96;
const PLAY_OVERLAY_MIN_SPAN=8;
const PLAY_OVERLAY_START_SPAN=440;
const PLAY_OVERLAY_ARROW_MAX_PX=62;
// The background circle has an inner stroke radius of 1453.28 / 2936.56.
// Leave a small extra inset for antialiasing; preserve the original map coordinates.
const PLAY_OVERLAY_CLIP_RADIUS=.49;
const PLAY_OVERLAY_ARROW_PX=30;
const PLAY_OVERLAY_PULSE_PX=PLAY_OVERLAY_ARROW_PX*1.5;
let playMapOverlayOpen=false, playOverlayWasLocked=false;
let playOverlaySpan=PLAY_OVERLAY_MAX_SPAN;
let playOverlayFocusX=(PLAY_MAP.minX+PLAY_MAP.maxX)/2;
let playOverlayFocusZ=(PLAY_MAP.minZ+PLAY_MAP.maxZ)/2;
let playOverlayDrag=null;
let playOverlayFollow=true;
const playOverlayStyle=document.createElement('style');
playOverlayStyle.textContent=`
@keyframes chew-map-signal {0%{transform:scale(.42);opacity:.62} 65%{opacity:.42} 100%{transform:scale(1);opacity:0}}
#chew-live-map .chew-map-signal{animation:chew-map-signal 1.45s ease-out infinite;transform-origin:center}
#chew-live-map{visibility:hidden;opacity:0;pointer-events:none;transition:opacity 170ms ease-in,visibility 0s linear 170ms}
#chew-live-map.is-open{visibility:visible;opacity:1;pointer-events:auto;transition:opacity 240ms ease-out,visibility 0s}
#chew-live-map .chew-map-circle{transform:scale(.92);transform-origin:center;transition:transform 170ms cubic-bezier(.4,0,1,1)}
#chew-live-map.is-open .chew-map-circle{transform:scale(1);transition:transform 300ms cubic-bezier(.16,1,.3,1)}
@media(prefers-reduced-motion:reduce){
 #chew-live-map,#chew-live-map.is-open,#chew-live-map .chew-map-circle,#chew-live-map.is-open .chew-map-circle{transition:none}
 #chew-live-map .chew-map-signal{animation:none;transform:scale(1);opacity:.32}
}
`;
document.head.appendChild(playOverlayStyle);
const playOverlay=document.createElement('div');
playOverlay.id='chew-live-map';
playOverlay.style.cssText='display:flex;position:fixed;inset:0;z-index:1000;align-items:center;justify-content:center;background:rgba(0,0,0,.48);touch-action:none;user-select:none;';
const playOverlayCircle=document.createElement('div');
playOverlayCircle.className='chew-map-circle';
playOverlayCircle.style.cssText='position:relative;width:88vmin;height:88vmin;border-radius:50%;overflow:hidden;cursor:grab;touch-action:none;';
const playOverlayBg=document.createElement('img');
playOverlayBg.src=PLAY_OVERLAY_BG_ART;playOverlayBg.alt='';playOverlayBg.draggable=false;
playOverlayBg.style.cssText='position:absolute;inset:0;width:100%;height:100%;opacity:.82;pointer-events:none;';
// Full-size, unscaled clipping layer: the background/border stays outside it.
const playOverlayMask=document.createElement('div');
const playOverlayInset=(.5-PLAY_OVERLAY_CLIP_RADIUS)*100;
playOverlayMask.style.cssText=`position:absolute;inset:${playOverlayInset}%;border-radius:50%;overflow:hidden;clip-path:circle(50% at 50% 50%);pointer-events:none;`;
// Restore the original full-size coordinate plane inside the smaller clip.
const playOverlayPlane=document.createElement('div');
playOverlayPlane.style.cssText=`position:absolute;inset:${-playOverlayInset/(2*PLAY_OVERLAY_CLIP_RADIUS)}%;pointer-events:none;`;
const playOverlayArt=document.createElement('img');
playOverlayArt.src=PLAY_OVERLAY_MAP_ART;playOverlayArt.alt='';playOverlayArt.draggable=false;
playOverlayArt.style.cssText='position:absolute;display:block;max-width:none;max-height:none;opacity:1;filter:brightness(1.22);pointer-events:none;';
const playOverlayMarker=document.createElement('div');
playOverlayMarker.style.cssText=`position:absolute;width:${PLAY_OVERLAY_PULSE_PX}px;height:${PLAY_OVERLAY_PULSE_PX}px;transform:translate(-50%,-50%);pointer-events:none;opacity:1;`;
// The filled arrow's centroid is (12,14.183333) in the original 24-unit path.
// Center that point on the signal origin; use sublinear zoom scaling in CSS pixels.
playOverlayMarker.innerHTML=`<div class="chew-map-signal" style="position:absolute;inset:0;border-radius:50%;background:#ff9ab9"></div><svg viewBox="-12 -12 24 24" width="${PLAY_OVERLAY_ARROW_PX}" height="${PLAY_OVERLAY_ARROW_PX}" style="position:absolute;display:block;left:50%;top:50%;width:${PLAY_OVERLAY_ARROW_PX}px;height:${PLAY_OVERLAY_ARROW_PX}px;max-width:none;max-height:none;overflow:visible;transform-origin:center;opacity:1"><path d="M12 0 L22 24 L12 18.55 L2 24 Z" transform="translate(-12 -14.1833333333)" fill="#ff9ab9" stroke="#ffffff" stroke-width="1.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
const playOverlayArrow=playOverlayMarker.querySelector('svg');
const playOverlayArtRotation=document.createElement('div');
playOverlayArtRotation.style.cssText='position:absolute;inset:0;transform-origin:50% 50%;pointer-events:none;';
playOverlayArtRotation.appendChild(playOverlayArt);
playOverlayPlane.append(playOverlayArtRotation,playOverlayMarker);playOverlayMask.appendChild(playOverlayPlane);playOverlayCircle.append(playOverlayBg,playOverlayMask);playOverlay.appendChild(playOverlayCircle);document.body.appendChild(playOverlay);
function clampPlayOverlayFocus(){
  // At fit, the whole square is inside the circle. On zoom, permit panning
  // all the way to the corners, but never lose the city outside the frame.
  // Permit exact player centering at the initial local zoom, including map edges.
  // Gradually return to the original full-map center when zooming all the way out.
  const t=THREE.MathUtils.clamp((playOverlaySpan-PLAY_OVERLAY_START_SPAN)/(PLAY_OVERLAY_MAX_SPAN-PLAY_OVERLAY_START_SPAN),0,1);
  const h=PLAY_MAP_SIZE/2*t;
  playOverlayFocusX=THREE.MathUtils.clamp(playOverlayFocusX,PLAY_MAP.minX+h,PLAY_MAP.maxX-h);
  playOverlayFocusZ=THREE.MathUtils.clamp(playOverlayFocusZ,PLAY_MAP.minZ+h,PLAY_MAP.maxZ-h);
}
function updatePlayOverlayMarker(){
  if(!playMapOverlayOpen)return;
  const dx=feet.x-playOverlayFocusX,dz=feet.z-playOverlayFocusZ;
  const c=Math.cos(yaw),sn=Math.sin(yaw);
  const u=.5+(dx*c-dz*sn)/playOverlaySpan;
  const v=.5+(dx*sn+dz*c)/playOverlaySpan;
  const inCircle=(u-.5)**2+(v-.5)**2<=PLAY_OVERLAY_CLIP_RADIUS**2;
  const inMap=feet.x>=PLAY_MAP.minX&&feet.x<=PLAY_MAP.maxX&&feet.z>=PLAY_MAP.minZ&&feet.z<=PLAY_MAP.maxZ;
  playOverlayMarker.style.display=spawn&&inCircle&&inMap?'block':'none';
  playOverlayMarker.style.left=`${u*100}%`;playOverlayMarker.style.top=`${v*100}%`;
  const arrowPx=Math.min(PLAY_OVERLAY_ARROW_MAX_PX,PLAY_OVERLAY_ARROW_PX*Math.pow(PLAY_OVERLAY_MAX_SPAN/playOverlaySpan,.32));
  const pulsePx=arrowPx*1.5;
  playOverlayMarker.style.width=playOverlayMarker.style.height=`${pulsePx}px`;
  playOverlayArrow.style.width=playOverlayArrow.style.height=`${arrowPx}px`;
  playOverlayArrow.style.transform='translate(-50%,-50%)';
}
function layoutPlayOverlay(){
  if(!playMapOverlayOpen)return;
  if(playOverlayFollow){playOverlayFocusX=feet.x;playOverlayFocusZ=feet.z;}
  else clampPlayOverlayFocus();
  playOverlayArtRotation.style.transform=`rotate(${yaw}rad)`;
  const scale=100/playOverlaySpan;
  playOverlayArt.style.width=playOverlayArt.style.height=`${PLAY_MAP_SIZE*scale}%`;
  playOverlayArt.style.left=`${50+(PLAY_MAP.minX-playOverlayFocusX)*scale}%`;
  playOverlayArt.style.top=`${50+(PLAY_MAP.minZ-playOverlayFocusZ)*scale}%`;
  updatePlayOverlayMarker();
}
function openPlayMapOverlay(){
  clearPendingRefill();
  if(!ready||!spawn||routeEditing||overview||playMapOverlayOpen)return;
  playOverlayWasLocked=document.pointerLockElement===renderer.domElement;
  playMapOverlayOpen=true;keys.delete('MouseRight');playOverlayDrag=null;playOverlayFollow=true;
  controlHints.mark('map');controlHints.suspend(true);
  playOverlaySpan=PLAY_OVERLAY_START_SPAN;
  playOverlayFocusX=feet.x;playOverlayFocusZ=feet.z;
  playOverlay.classList.add('is-open');
  // Keep the first-person mouse lock; Tab temporarily releases it for map panning.
  updatePlayOverlayInputStatus();
  layoutPlayOverlay();
}
function closePlayMapOverlay(restoreLock=true){
  if(!playMapOverlayOpen)return;
  playMapOverlayOpen=false;keys.delete('MouseRight');
  const id=playOverlayDrag?.id;playOverlayDrag=null;
  if(id!==undefined&&playOverlayCircle.hasPointerCapture(id))playOverlayCircle.releasePointerCapture(id);
  playOverlay.classList.remove('is-open');playOverlayCircle.style.cursor='grab';playOverlay.style.cursor='';
  if(restoreLock&&playOverlayWasLocked&&!document.pointerLockElement){
    try{const result=renderer.domElement.requestPointerLock();result?.catch?.(()=>{status.textContent='화면 클릭: 다시 걷기';});}
    catch{status.textContent='화면 클릭: 다시 걷기';}
  }
  playOverlayWasLocked=false;
  if(document.pointerLockElement===renderer.domElement)status.textContent='WASD 이동 · Shift 달리기 · Space 점프 · ESC 해제 · 좌클릭: 뱉기/리필 · 우클릭 유지: 풍선껌';
  else status.textContent='WASD 이동 · 마우스 시점: 이동 키 또는 화면 클릭 · R: 시작 위치로 돌아가기';
}
function updatePlayOverlayInputStatus(){
  if(!playMapOverlayOpen)return;
  const locked=document.pointerLockElement===renderer.domElement;
  playOverlayCircle.style.cursor=locked?'none':'grab';
  playOverlay.style.cursor=locked?'none':'';
  status.textContent=locked?'지도 · WASD 이동 · 마우스 방향 · 휠 확대 · Tab 지도 드래그 · M 닫기':'지도 · WASD 이동 · 드래그 · 휠 확대 · Tab / 원 밖 클릭: 시점 조작 · M 닫기';
}
function requestPlayOverlayLook(){
  if(!playMapOverlayOpen||document.pointerLockElement===renderer.domElement)return;
  try{const p=renderer.domElement.requestPointerLock();p?.catch?.(()=>updatePlayOverlayInputStatus());}
  catch{updatePlayOverlayInputStatus();}
}
function togglePlayOverlayLook(){
  if(document.pointerLockElement===renderer.domElement)document.exitPointerLock();
  else requestPlayOverlayLook();
}
function playOverlayScreenToWorld(dx,dz){
  const c=Math.cos(yaw),sn=Math.sin(yaw);
  return {x:dx*c+dz*sn,z:-dx*sn+dz*c};
}
playOverlay.addEventListener('click',e=>{if(e.target===playOverlay)requestPlayOverlayLook();});
playOverlay.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('wheel',e=>{
  if(!playMapOverlayOpen)return;e.preventDefault();e.stopPropagation();
  const r=playOverlayCircle.getBoundingClientRect();
  const locked=document.pointerLockElement===renderer.domElement;
  const fx=locked?0:(e.clientX-r.left)/r.width-.5,fz=locked?0:(e.clientY-r.top)/r.height-.5;
  if(fx*fx+fz*fz>.25)return;
  const old=playOverlaySpan;
  const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?r.height:1);
  playOverlaySpan=THREE.MathUtils.clamp(old*Math.exp(delta*.001),PLAY_OVERLAY_MIN_SPAN,PLAY_OVERLAY_MAX_SPAN);
  if(!playOverlayFollow){
    const d=playOverlayScreenToWorld(fx*(old-playOverlaySpan),fz*(old-playOverlaySpan));
    playOverlayFocusX+=d.x;playOverlayFocusZ+=d.z;
  }
  layoutPlayOverlay();
},{passive:false,capture:true});
playOverlayCircle.addEventListener('pointerdown',e=>{
  if(!playMapOverlayOpen||document.pointerLockElement===renderer.domElement||![0,1,2].includes(e.button)||playOverlayDrag)return;
  e.preventDefault();playOverlayDrag={id:e.pointerId,x:e.clientX,y:e.clientY};
  playOverlayCircle.setPointerCapture(e.pointerId);playOverlayCircle.style.cursor='grabbing';
});
playOverlayCircle.addEventListener('pointermove',e=>{
  if(!playMapOverlayOpen||playOverlayDrag?.id!==e.pointerId)return;
  const s=playOverlaySpan/Math.max(1,playOverlayCircle.getBoundingClientRect().width);
  const d=playOverlayScreenToWorld((e.clientX-playOverlayDrag.x)*s,(e.clientY-playOverlayDrag.y)*s);
  if(Math.abs(d.x)+Math.abs(d.z)>0)playOverlayFollow=false;
  playOverlayFocusX-=d.x;playOverlayFocusZ-=d.z;
  playOverlayDrag.x=e.clientX;playOverlayDrag.y=e.clientY;layoutPlayOverlay();
});
for(const evt of ['pointerup','pointercancel','lostpointercapture'])playOverlayCircle.addEventListener(evt,e=>{
  if(playOverlayDrag?.id!==e.pointerId)return;
  playOverlayDrag=null;playOverlayCircle.style.cursor='grab';
});
window.addEventListener('resize',layoutPlayOverlay);
// End CHEW live map overlay.

const mapFrame=document.createElement('div');
mapFrame.id='chew-play-map-frame';
mapFrame.style.cssText='display:none;position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);box-sizing:border-box;overflow:hidden;pointer-events:none;z-index:1;box-shadow:0 0 0 200vmax #101010;outline:1px solid #000;';
const mapPlayer=document.createElement('div');
mapPlayer.style.cssText='position:absolute;width:30px;height:30px;transform:translate(-50%,-50%);pointer-events:none;';
mapPlayer.innerHTML='<svg viewBox="0 0 30 30" width="30" height="30" style="display:block;overflow:visible"><path d="M15 3 L24 25 L15 20 L6 25 Z" fill="#ff9ab9" stroke="#181818" stroke-width="3.4" stroke-linejoin="round"/><path d="M15 3 L24 25 L15 20 L6 25 Z" fill="#ff9ab9" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/></svg>';
mapFrame.appendChild(mapPlayer);document.body.appendChild(mapFrame);
function playMapPixels(){return Math.max(1,Math.min(innerWidth,innerHeight)-16);}
function updateMapPlayer(){
  if(!overview||routeEditing)return;
  // Overhead camera has north (-Z) up. Walking camera forward is
  // (-sin(yaw), 0, -cos(yaw)); CSS clockwise rotation therefore uses -yaw.
  const u=.5+(feet.x-mapFocus.x)/mapHeight,v=.5+(feet.z-mapFocus.z)/mapHeight;
  const inside=spawn&&u>=0&&u<=1&&v>=0&&v<=1;
  mapPlayer.style.display=inside?'block':'none';
  if(!inside)return;
  mapPlayer.style.left=`${u*100}%`;mapPlayer.style.top=`${v*100}%`;
  mapPlayer.style.transform=`translate(-50%,-50%) rotate(${-yaw}rad)`;
}
function playMapContainsClick(e){
  if(routeEditing)return true;
  const r=mapFrame.getBoundingClientRect();
  return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;
}
function fitMapCamera(){
  const aspect=innerWidth/Math.max(1,innerHeight);
  let half=mapHeight*.5;
  if(overview&&!routeEditing){
    const px=playMapPixels();
    mapHeight=THREE.MathUtils.clamp(mapHeight,8,PLAY_MAP_SIZE);
    const h=mapHeight*.5;
    mapFocus.x=THREE.MathUtils.clamp(mapFocus.x,PLAY_MAP.minX+h,PLAY_MAP.maxX-h);
    mapFocus.z=THREE.MathUtils.clamp(mapFocus.z,PLAY_MAP.minZ+h,PLAY_MAP.maxZ-h);
    mapFrame.style.display='block';mapFrame.style.width=mapFrame.style.height=`${px}px`;
    // The WebGL camera still covers the canvas; the centered square clips the
    // unused sides. Scaling the camera by canvasHeight/px keeps the map square.
    half=h*innerHeight/px;
  }else mapFrame.style.display='none';
  mapCamera.left=-half*aspect;mapCamera.right=half*aspect;
  mapCamera.top=half;mapCamera.bottom=-half;
  mapCamera.position.set(mapFocus.x,center.y+size.y*.5+Math.max(10,size.y*.1),mapFocus.z);
  mapCamera.far=Math.max(10000,size.y*3+100);
  mapCamera.lookAt(mapFocus.x,center.y,mapFocus.z);
  mapCamera.updateProjectionMatrix();mapCamera.updateMatrixWorld(true);
  updateMapPlayer();
}
function openOverview(forEditor=false){
  if(!ready)return;
  jumpSfx.stop();
  clearPendingRefill();refill.cancel();bubble.cancel();
  overview=true;mapDrag=null;keys.clear();playerBody.visible=false;
  if(document.pointerLockElement)document.exitPointerLock();
  if(forEditor){
    mapFocus.copy(center);
    mapHeight=Math.max(size.z,size.x/Math.max(.01,innerWidth/Math.max(1,innerHeight)),1)*1.12;
  }else{
    mapFocus.set((PLAY_MAP.minX+PLAY_MAP.maxX)*.5,center.y,(PLAY_MAP.minZ+PLAY_MAP.maxZ)*.5);
    mapHeight=PLAY_MAP_SIZE;
  }
  fitMapCamera();
  renderer.domElement.style.cursor='crosshair';
  status.textContent='현재 위치와 방향 · 지도에서 시작 위치를 선택할 수 있습니다.';
  hint.textContent='E / Esc / Enter: 닫기 · 휠: 확대/축소 · 우클릭 드래그: 이동 · 좌클릭: 스폰 선택';
}
function leaveOverview(resetPosition=true){
  if(!spawn)return;
  overview=false;mapDrag=null;mapFrame.style.display='none';renderer.domElement.style.cursor='';
  if(resetPosition)resetSpawn();
  else{
    keys.clear();
    status.textContent='WASD 바로 이동 · 마우스 시점: 이동 키 또는 화면 클릭';
    hint.textContent='P: 시작 위치 저장 · E: 지도 · N: 보행 경로 · R: 복귀 · Shift+P: 기본 위치';
  }
}
function mapClick(e){
  if(!playMapContainsClick(e))return false;
  const rect=renderer.domElement.getBoundingClientRect();
  mapMouse.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);
  mapRay.setFromCamera(mapMouse,mapCamera);
  const hit=mapRay.intersectObject(city,true)[0];
  if(!hit?.face){status.textContent='도로 표면을 찾지 못했어요. 다른 곳을 클릭하세요.';return false;}
  worldNormal.copy(hit.face.normal).applyNormalMatrix(normalMatrix.getNormalMatrix(hit.object.matrixWorld));
  if(worldNormal.y<FLOOR_NORMAL){status.textContent='평평한 도로나 인도를 선택하세요.';return false;}
  // A map selection is the current session spawn. P saves the final position and heading.
  spawn={point:hit.point.clone(),yaw:0,pitch:0};
  leaveOverview();
  return true;
}

function decodeSpawn(value,box){
  if(!value || ![value.x,value.y,value.z,value.yaw??0,value.pitch??0].every(Number.isFinite))return null;
  const point=new THREE.Vector3(value.x,value.y,value.z);
  if(box && !box.clone().expandByScalar(1).containsPoint(point))return null;
  return {point,yaw:value.yaw??0,pitch:THREE.MathUtils.clamp(value.pitch??0,-1.53,1.53)};
}
function readSavedSpawn(box){
  try{return decodeSpawn(JSON.parse(localStorage.getItem(SPAWN_STORAGE_KEY)),box);}
  catch(error){console.warn('Saved spawn unavailable:',error);return null;}
}
function saveCurrentSpawn(){
  if(!ready||overview)return;
  if(!grounded||jumpStage!=='idle'){
    hint.textContent='지면에 착지한 후 P를 눌러 시작 위치를 저장하세요.';return;
  }
  const saved={x:feet.x,y:feet.y,z:feet.z,yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),pitch};
  spawn=decodeSpawn(saved);
  let persisted=false;
  try{localStorage.setItem(SPAWN_STORAGE_KEY,JSON.stringify(saved));persisted=true;}
  catch(error){console.warn('Spawn storage unavailable:',error);}
  console.log('const FIXED_SPAWN = '+JSON.stringify(saved)+';');
  hint.textContent='현재 스폰 지정 완료 · R: 복귀 · F12 Console: 좌표 복사 · 새로고침: 고정 스폰';
}
function clearSavedSpawn(){
  if(!ready||!defaultSpawn)return;
  let cleared=true;
  try{localStorage.removeItem(SPAWN_STORAGE_KEY);}catch(error){cleared=false;console.warn(error);}
  spawn=defaultSpawn;resetSpawn();
  hint.textContent=cleared?'기본 시작 위치로 복원 · P: 새 위치 저장':'현재 세션에서 기본 위치로 복원 (저장소 접근 실패)';
}
const normalMatrix=new THREE.Matrix3(), worldNormal=new THREE.Vector3();
const down=new THREE.Vector3(0,-1,0);
const origin=new THREE.Vector3();
function groundAt(x,z,top){
  ray.set(origin.set(x,top,z),down); ray.far=Infinity;
  const hits=ray.intersectObject(city,true);
  // Consider only the top visible surface; skip vertical or steep faces.
  const h=hits[0];
  if(!h || !h.face)return null;
  worldNormal.copy(h.face.normal).applyNormalMatrix(normalMatrix.getNormalMatrix(h.object.matrixWorld));
  if(worldNormal.y<.65)return null;
  return h.point.clone();
}
function chooseSpawn(box){
  if(FIXED_SPAWN){const fixed=decodeSpawn(FIXED_SPAWN,box);if(fixed)return fixed;}
  const candidates=[];
  const top=box.max.y+Math.max(2,size.y*.05);
  // Deterministic grid around the map center, plus wider samples.
  const offsets=[0,-.08,.08,-.18,.18,-.34,.34];
  for(const u of offsets)for(const v of offsets){
    const p=groundAt(center.x+u*size.x,center.z+v*size.z,top);
    if(p)candidates.push(p);
  }
  if(!candidates.length)return null;
  // Prefer lower, exposed surfaces (roads/courtyards rather than roofs).
  const heights=candidates.map(p=>p.y).sort((a,b)=>a-b);
  const cutoff=heights[Math.floor((heights.length-1)*.30)]+Math.max(.4,size.y*.015);
  const low=candidates.filter(p=>p.y<=cutoff);
  const dir=new THREE.Vector3();
  let best=null;
  for(const p of low){
    let heading=0, longest=-1, nearest=Infinity;
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      dir.set(-Math.sin(a),0,-Math.cos(a));
      ray.set(origin.copy(p).addScaledVector(new THREE.Vector3(0,1,0),eye),dir);
      ray.far=25;
      const hit=ray.intersectObject(city,true)[0];
      const d=hit?hit.distance:25;
      nearest=Math.min(nearest,d);
      if(d>longest){longest=d;heading=a;}
    }
    const distance=Math.hypot((p.x-center.x)/Math.max(size.x,1),(p.z-center.z)/Math.max(size.z,1));
    const score=Math.min(nearest,5)*3+longest*.15-distance*12;
    if(!best||score>best.score)best={point:p.clone(),yaw:heading,score};
  }
  ray.far=Infinity;
  return best;
}
const loader=new GLTFLoader(); const draco=new DRACOLoader(); draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/'); loader.setDRACOLoader(draco); loader.setMeshoptDecoder(MeshoptDecoder);
// Persistent citywide pedestrians, restricted to verified pedestrian paths.
const NPC_COUNT=1300, NPC_RADIUS=.23, NPC_TICK=1/20;
// One bystander reacts only to a successful gum launch, not the G key itself.
const SPIT_REACTION={range:35,lookSeconds:3,turnSpeed:3.5,faceTolerance:.12,blendSeconds:.24};
// All pedestrians remain on their citywide routes. Only visible bodies need rendering.
const NPC_NEAR=60, NPC_MID=120, NPC_FAR=250;
const NPC_AVOID_RANGE=NPC_NEAR+5, NPC_GRID_SIZE=3;
const NPC_GAP=.50,NPC_LANE=.34,NPC_PASS=.55,NPC_LOOK=2.6,NPC_SIDE_SPEED=.48;
const NPC_TURN_SPEED=1.75,NPC_PASS_HOLD=1.1,NPC_LANE_HOLD=.85; // radians/s, seconds
const npcApproach=(a,b,step)=>a+THREE.MathUtils.clamp(b-a,-step,step);
let npcTickIndex=0;
// Bounded local detours are only planned for persistent obstructions.
const NPC_DETOUR={after:1.35,retry:1.1,grid:.36,range:5.4,maxNodes:120,plansPerTick:2};
let npcDetourBudget=0;
// Walkable surface raster from the supplied city.glb (sidewalks + marked crossings,
// with building obstacles removed). It restricts lateral avoidance, not route editing.
const NPC_MASK_W=1321,NPC_MASK_H=1361,NPC_MASK_X=-488.0,NPC_MASK_Z=-545.0,NPC_MASK_RES=0.5;
const npcWalkMask=atob(
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4PH/AAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwOP/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgMf/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAI//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAB7/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADz+'+
'AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//8PAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/P///x8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABj8BwAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADw//8fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAA+P///z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABD4DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8//8/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA8P///38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACDwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD///9/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4P////8AAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEDgPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAD/////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP////8BAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAIDAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AID/////AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP////8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACB'+
'/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/////AwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP////8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAC/wEAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/////BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAP7///8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAE/gMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/////HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAPz///8fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAI/AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/////fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPz///8/AAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQ+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAD+//////////////////////////////////////////////////////////////////////9/AAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAg+B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAD8////////////////////////////////////////////////////////////////////////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABA'+
'/D8AAMABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4////////////////'+
'////////////////////////////////////////////////////////AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA+H8AAOADAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADw////////////////////////////////////'+
'////////////////////////////////////AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8f8AAPAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg////////////////////////////////////////////////////////'+
'////////////////BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4v8BAPAPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA////////////////////////////////////////////////////////////////////////DwAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAxP8DAOAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAACA////////////////////////////////////////////////////////////////////////HwAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAiP8HAMA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAA////////////////////////////////////////////////////////////////////////PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'APwPAMB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/v//////////////'+
'////////////////////////////////////////////////////////fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAfAID/AAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/P8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOA/AAD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+P8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMB/AAD+AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8P8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AAD8BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAA4P8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAD/AQD4DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAwP8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAD+AwDwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8DAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8BwDgPwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4DwDAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwHwCA/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgPwAA/wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAPg/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAADAfwAA/gMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAPB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AACA/wAA/AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wEA+A8AAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gMA8B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AcA4D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+A8AwH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAD+DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAA8B8AgP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAD8HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAA4D8AAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4PwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwH8AAP4DAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8AAPwHAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg/wAAwP//////////////////////////////////////////////'+
'/////////wEAAPD/////BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8BAPgPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA/wEA4P///////////////////////////////////////////////////////w8AAPj/////'+
'DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8DAPA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAACA/wMA4P///////////////////////////////////////////////////////z8AAPj/////HwAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAP8HAOD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA/wcAwP///////////////////////////////////////////////////////38AAPD/////PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAP4PAMD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/g8AwP//////'+
'//////////////////////////////////////////////////8BAPD/////fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwfAID/AwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/B8AgP//////////////////////////'+
'//////////////////////////////8DAOD//////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPg/AAD/BwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+D8AAP//////////////////////////////////////////////'+
'//////////8HAMD//////wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPB/AAD+DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8H8AAP7///////////////////////////////////////////////////////8PAID/////'+
'/wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AAD8HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAA4P8AAPz///////////////////8fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAMD/AQD4PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAwP8BAPj///////////////////8fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAID/AwDwfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8DAPD/////'+
'//////////////8/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/BwDg/wAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8HAOD///////////////////9/AAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+DwDA/wEAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4PAMD/////////////////////AAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8HwCA/wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwfAID/////////////////////AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4PwAA/wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAPg/AAD/////////////////////AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAADwfwAA/g8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAPB/AAD+////////////////////BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAADg/wAA/B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AAD8////'+
'////////////////DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA/wEA+D8AAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/AQD4////////////////////HwAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wMA8H8AAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/AwDw////////////////////PwAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wcA4P8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8BwDg//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/g8AwP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAA/B8AgP8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA+D8AAP8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8H8AAP4PAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4P8AAPwfAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP8BAPg/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8DAPB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8HAOD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAP4PAMD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwfAID/AwAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPg/AAD/BwAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPB/AAD+DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AAD8HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/AQD4PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAID/AwDwfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/BwDg/wAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+DwDA/wEAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8HwCA/wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4PwAA/wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwfwAA/g8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAADg/wAA/B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA/wEA+D8A'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wMA8H8AAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wcA4P8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/g8AwP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/B8AgP8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAA+D8AAP8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8H8AAP4P'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4P8AAPwfAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP8BAPg/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8DAPB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8HAOD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAP4PAMD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwfAID/'+
'AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPg/AAD/BwAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPB/AAD+DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AAD8HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/AQD4PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAID/AwDwfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/BwDg'+
'/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+DwDA/wEAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8HwCA/wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4PwAA/wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwfwAA/g8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAADg/wAA/B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA/wEA'+
'+D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wMA8H8AAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wcA4P8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/g8AwP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/B8AgP8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAA+D8AAP8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8H8A'+
'AP4PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4P8AAPwfAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP8BAPg/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8DAPB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8HAOD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAP4PAMD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwf'+
'AID/AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPg/AAD/BwAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPB/AAD+DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AAD8HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/AQD4PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAID/AwDwfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/'+
'BwDg/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+DwDA/wEAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8HwCA/wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4PwAA/wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwfwAA/g8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAADg/wAA/B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA'+
'/wEA+D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wMA8H8AAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wcA4P8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/g8AwP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/B8AgP8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAA+D8AAP8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'8H8AAP4PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4P8AAPwfAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP8BAPg/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8DAPB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8HAOD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAP4PAMD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'APwfAID/AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPg/AAD/BwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPB/AAD+DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AAD8HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/AQD4PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAID/AwDwfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAD/BwDg/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+DwDA/wEAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8HwCA/wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4PwAA/wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwfwAA/g8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAADg/wAA/B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AADA/wEA+D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wMA8H8AAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wcA4P8AAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/g8AwP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/B8AgP8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAA+D8AAP8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAA8H8AAP4PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4P8AAPwfAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP8BAPg/AAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8DAPB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8HAOD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAP4PAMD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAPwfAID/AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPg/AAD/BwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPB/AAD+DwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AAD8HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/AQD4PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAID/AwDwfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAD/BwDg/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+DwDA/wEAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8HwCA/wMAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4PwAA/wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwfwAA/g8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAADg/wAA/B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAADA/wEA+D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wMA8H8AAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wcA4P8AAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/g8AwP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/B8AgP8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAA+D8AAP8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA8H8AAP4PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4P8AAPwfAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP8BAPg/AAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8DAPB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8HAOD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4PAMD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAPwfAID/AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPg/AAD/BwAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPB/AAD+DwAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AAD8HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/AQD4PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AwDwfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAD/BwDg/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+DwDA/wEA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8HwCA/wMAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4PwAA/wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwfwAA/g8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg/wAA/B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAADA/wEA+D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wMA8H8A'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wcA4P8AAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/g8AwP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/B8AgP8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+D8AAP8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAA8H8AAP4PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4P8AAPwf'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP8BAPg/AAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8DAPB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8HAOD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4PAMD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAPwfAID/AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPg/AAD/'+
'BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPB/AAD+DwAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AAD8HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/AQD4PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AwDwfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAD/BwDg/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+DwDA'+
'/wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8HwCA/wMAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4PwAA/wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwfwAA/g8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg/wAA/B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAADA/wEA+D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgPwAA/v8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wMA'+
'8H8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAfwAA/P8fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wcA4P8AAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAACA/wAA+P8/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/g8AwP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'/wEA8D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/B8AgP8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gMA4D8AAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+D8AAP8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AcAwH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAA8H8AAP4PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+A8AgP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4P8A'+
'APwfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8B8AAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP8BAPg/AAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAA4D8AAP4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8DAPB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'wH8AAPwHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8HAOD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8AAPgPAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4PAMD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8BAPAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAPwfAID/AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4DAOA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPg/'+
'AAD/BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwHAMB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPB/AAD+DwAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAPgPAID/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AAD8HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'APAfAAD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/AQD4PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOA/AAD+AwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AwDwfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMB/AAD8BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAD/BwDg/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AAD4DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+'+
'DwDA/wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/AQDwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8HwCA/wMAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAD+AwDgPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4PwAA/wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAD8BwDAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwfwAA/g8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4DwCA/wAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg/wAA/A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwHwAA/wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAADA/wEA+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgPwAA/gMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA'+
'/wMA8B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAfwAA/AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wcA4D8AAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAACA/wAA+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/g8AwH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAA/wEA8B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/B8AgP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gMA4D8AAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+D8AAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AcAwH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAA8H8AAP4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+A8AgP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'4P8AAPwHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8B8AAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP8BAPgPAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAA4D8AAP4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8DAPAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAwH8AAPwHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8HAOA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8AAPgPAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4PAMB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8BAPAfAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAPwfAID/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4DAOA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'APg/AAD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwHAMB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPB/AAD+AwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAPgPAID/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AAD8BwAAAAAAAAAAAAAAAAD4/w8AAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAPAfAAD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/AQD4DwAAAAAAAAAAAAAAAID///8DAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOA/AAD+AwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AwDwHwAAAAAAAAAAAAAAAOD///8/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMB/AAD8BwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAD/BwDgPwAIAP7/////////////////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AAD4DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAD+DwDAfwDwAPj/////////////////BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/AQDwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8HwCA/wDgAeD/////'+
'////////////HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAD+AwDgPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4PwAA/wHAB8D/////////////////fwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAD8BwDAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwfwAA/gOA/4///////////////////wEAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4DwCA/wAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg/wAA/AcA/x///////////////////wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwHwAA/wEAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAADA/wEA+A8A/j/+/////////////////w8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgPwAA/gMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AACA/wMA8B8A/H8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAfwAA/AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wcA4D8AAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAACA/wAA+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/g8AwH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA/wEA8B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/B8AgP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gMA4D8AAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+D8AAP////////////////////////8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AcAwH8AAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAA8H8AAP7///////////////////////8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+A8AgP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAA4P8AAPz//////////////////z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8B8AAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP8BAPD/////////'+
'/////////z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAA4D8AAP4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8DAOD//////////////////38AAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA4H8AAPwHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8HAID///////////////////8BAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP8AAPgPAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4PAAD+//////////////////8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8BAPAfAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAPwfAAD4//////////////////8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8DAOA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAPg/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4HAMB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPB/AAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwPAID/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAPAfAAD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOA/AAD+AwAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMB/AAD8BwAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAD/BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AAD4DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAD+DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/AQDwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8HwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AwDgPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAD8BwDAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4DwCA/wAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwHwAA/wEAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAADA/wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgPwAA/gMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAACA/wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAfwAA/AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wcAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wAA+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/g8AAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAA/wEA8B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gMA4D8A'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AcAwH8AAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAA8H8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+A8AgP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA4P8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8B8AAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP8BAID/////'+
'/////////////z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4D8AAP4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8DAID///////////////////8AAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAwH8AAPwHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8HAID///////////////////8BAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8AAPgP'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4PAID///////////////////8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8BAPAfAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwfAAD///////////////////8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4DAOA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAPg/AAD///////////////////8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwHAMB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPB/AAD+////'+
'////////////////////DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgPAID/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AAD8////////////////////////'+
'HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAPAfAAD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/AQD4////////////////////////PwAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOA/AAD+'+
'AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AwDw////////////////////////PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMB/AAD8BwAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/BwDg////////////////////////fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AAD4DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAD+DwDA/wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8fwAAwP8DAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/AQDwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8HwCA/wMA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4/wAAgP8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AwDgPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4PwAA/wcAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADw/wEAAP8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAD8BwDAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwfwAA/g8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAMAAP4fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4DwCA'+
'/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg/wAA/B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAcAAPx/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwHwAA/wEAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA/wEA+D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB4AAPz/'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgPwAA/gMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAACA/wMA8H8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwDwP//AQAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAfwAA/AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wcA4P8A'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgHgP//AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wAA+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/g8AwP8BAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAPAP//BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAA/wEA8B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/B8AgP8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAfAP7/DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gMA'+
'4D8AAAAAAH8AAOABAPAHAAAAAOAAAADAAAAAAAAAAAAAAAAAAAAA+D8AAP8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPh/AAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAMA/APz/HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AcAwH8AAAAAAP4AAMADAIAP'+
'AAAAAMABAACAAQAAAAAAAAAAAAAAAAAA8H8AAP4PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIB/APj/'+
'PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+A8AgP8AAAAAAPwBAIAHAAAeAAAAAIADAAAAAwAAAAAA'+
'AAAAAAAAAAAA4P8AAPwfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/APD/fwAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8B8AAP8BAAAAAPgDAAAPAAA8AAAAAAAHAAAABgAAAAAAAAAAAAAAAAAAwP8BAPg/'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AeD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4D8AAP4DAAAAAPAHAAAeAAB4AAAAAAAOAAAADAAAAAAAAAAAAAAAAAAAgP8DAPB/AAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAID/BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8A8D//wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAwH8AAPwHAAAAAOAPAAA8AADwAAAAAAAcAAAAGAAAAAAAAAAAAAAAAAAAAP8HAOD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/DwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4B4D//wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8A'+
'APgPAAAAAMAfAAB4AADgAQAAAAA4AAAAMAAAAAAAAAAAAAAAAAAAAP4PAMD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+HwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAADwDwD//wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8BAPAfAAAAAIA/AADwAADA'+
'AwAAAABwAB4AYAAAAAAAAAAAAAAAAAAAAPwfAID/AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgHwD+'+
'/w8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4DAOA/AAAAAAB/AADgAQCABwAAAADgADwAwAAAAAAA'+
'AAAAAAAAAADg//8/AAD/////////////////////////////////fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAPwD8/x8AAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4HAMD/AAAAAAD/AQDgBwCAHwAAAADgA/wAwAEAAAAAAAAAAAAAAADA//9/AAD+'+
'/////////////////////////////////wH/DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAfwD4/z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//8PAID//////////////////////////////wMAAAAAAAAAAAAAAACA////AAD8////////////////////'+
'/////////////////////z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wDw/38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAA/v8fAAD//////////////////////////////wcAAAAAAAAAAAAAAAAA////AQD4////////////////////////////////////////'+
'/38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gHg//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/P8/'+
'AAD+/////////////////////////////w8AAAAAAAAAAAAAAAAA/v//AwDw//////////////////////////////////////////8gAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAA/APA//8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+P9/AAD8////////////////'+
'/////////////x8AAAAAAAAAAAAAAAAA/P//BwDg//////////////////////////////////////////9BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AeA'+
'//8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8P//AAD4/////////////////////////////z8AAAAA'+
'AAAAAAAAAAAA+P//BwCA//////////////////////////////////////////+DAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8A8A//8HAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4P//AADg/////////////////////////////38AAAAAAAAAAAAAAAAA8P//DwAA'+
'//////////////////////////////////////////8HBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4B8A/v8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP//AACA//////////////////////////////8BAAAAAAAAAAAAAAAA8P//DwAA/P//////////////////'+
'//////////////////////8PDgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwD8A/A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAgP//AAAA/v//////////////////////////////////////////////////DwAA8P//////////////////////////////////////'+
'//8fPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgH8A+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//'+
'AAAA+P//////////////////////////////////////////////////DwAAwP////////////////////////////////////////8/eAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAP8A8B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP9/8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4B'+
'4D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPD/4AMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwDwH8AAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/wQcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgHgP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAD/gw8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAPAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAD8Bx8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAfAP4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwDz4AAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAMA/APwHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgH/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIB/'+
'APgPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAP/gBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/APAfAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAf/ADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AeA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAA/uAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+A8B/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAA8OEPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/B4D/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4MMfAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAD/DwD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwIc/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+'+
'HwD+AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgA9/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8PwD8BwAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4fwD4DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAD78AQAAAAAAAAAAAAAAAAAAAAAAAAAAAADw/wDwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAHz4AwAAAAAAAAAAAAAAAAAAAAAAAAAAAADg/wHgPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPjwBwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAADA/wPAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPDhDwAAAAAAAAAAAAAAAAAAAAAAAAAAAACA'+
'/weA/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8P///////////////////////////38AAAD8////'+
'////////////////////AAAA/P///////////////////////////////////wcAAODDHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/w8A/wEAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4P////////////////////////////8DAAD8////////////////////////'+
'AwAA/P///////////////////////////////////x8AAMCHPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8B8A/gMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP////////////////////////////8PAAD8//8BAAAAAAAAAAAAAAAA8P//DwAA/P//////////////'+
'/////////////////////38AAIAPfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwD8A/AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAgP////////////////////////////8fAAD8//8BAAAAAAAAAAAAAAAAwP//PwAA/P//////////////////////////////////'+
'//8BAMAf/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgH8A+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AP////////////////////////////9/AAD8//8DAAAAAAAAAAAAAAAAgP//fwAA+P////////////////////////////////////8DAMA/+AEAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAP8A8B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP7/////////////////'+
'////////////AAD4//8HAAAAAAAAAAAAAAAAAP///wEA+P////////////////////////////////////8PAIB/8AMAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AP4B4D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPz/////////////////////////////AQDw//8P'+
'AAAAAAAAAAAAAAAAAP7//wMA8P////////////////////////////////////8fAAD/4AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwDwH8AAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPj/////////////////////////////AwDg//8fAAAAAAAAAAAAAAAAAPz/'+
'/wcA4P////////////////////////////////////8/AAD+wQ8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgHgP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgAAAAAA/gMAAAAAAAAAAAD8BwDA//8/AAAAAAAAAAAAAAAAAAAA/A8AwP//////////////'+
'//////////////////////9/AAD8gx8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAPAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAOAAAAAAA+AMAAAAAAAAAAADwDwCA//9/AAAAAAAAAAAAAAAAAAAA8B8AgP//////////////////////////////////'+
'////AAD4Bz8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAfAP4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAcAAAAAAA8AcAAAAAAAAAAADgHwAA////AAAAAAAAAAAAAAAAAAAA4D8AAP8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/AQDwD34AAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAMA/APwHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AAAAAAA4A8A'+
'AAAAAAAAAADAPwAA/v//AQAAAAAAAAAAAAAAAAAAwH8AAP4PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AwDgH/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AIB/APgPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAEAAAAAwB8AAAAAAAAAAACAfwAA/P//'+
'AwAAAAAAAAAAAAAAAID/h/8AAPwfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/BwDAP/gBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/APAfAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAMAAAAAgD8AAAAAAAAAAAAA/wAA+P//BwAAAAAAAAAAAAAAAAD/'+
'D/8BAPg/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+DwCAf/ADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AeA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcAAAAAAH8AAAAAAAAAAAAA/gEA8P//DwAAAAAAAAAAAAAAAAD+H/4DAPB/AAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAD8HwAA/+AHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8A8B/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AAAAAAP4AAAAAAAAAAAAA/AMA4P//HwAAAAAAAAAAAAAAAAD8P/wHAOD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAD4PwAA/sEPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4B4D/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAABwAAAAAAPwBAAAAAAAAAAAA+AcAwP//PwAAAAAAAAAAAAAAAAD4f/gPAMD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwfwAA/IMfAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAADwDwD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgAAAAAAPgD'+
'AAAAAAAAAAAA8A8AgP//fwAAAAAAAAAAAAAAAADw//AfAID/AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg/wAA+Ac/AAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AADgHwD+AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHAAAAAAAPAHAAAAAAAAAAAA4B8AAP//'+
'/wAAAAAAAAAAAAAAAADg/+E/AAD/BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA/wEA8A9+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAPwD8BwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwD8AAP7/DwAAAAAAAAAAAAAAAAAA'+
'8MN/AAD+DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wMA4B/8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAfwD4HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgH8AAPz/HwAAAAAAAAAAAAAAAAAA4If/AAD8HwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAA/w8AwD/4AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wDw/38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8AAPj/PwAAAAAAAAAAAAAAAAAAwA//AQD4PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAA/j8AgH/wAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gHg//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4BAPD/fwAAAAAAAAAAAAAAAAAAgB/+AwDwfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/P8AAP/gBwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAA/APA//8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAPwDAOD//wAAAAAAAAAAAAAAAAAAAD/8BwDg/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+P8BAP7BDwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAA+AeA//8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgHAMD/'+
'/wEAAAAAAAAAAAAAAAAAAP78DwDA/wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8P8HAPyDHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8A8A/wMEAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAPAID//wMAAAAAAAAAAAAAAAAA'+
'APz5HwCA/wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4P8fAPgHPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4B8A/gMAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAfAAD//wcAAAAAAAAAAAAAAAAAAPjhPwAA/wcAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAwP9/APAPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwD8A/AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMA/AAD+/w8AAAAAAAAAAAAAAAAAAPDDfwAAHgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAADgAOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgH8A+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIB/AAD8/x8AAAAAAAAAAAAAAAAAAAAA8AAAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAcAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAP8A8B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAD/AAD4/z8AAAAAAAAAAAAAAAAAAAAAwAEAOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4ABAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAP4B4D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AQDw'+
'/38AAAAAAAAAAAAAAAAAAAAAgAMAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwDwH8AAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AwDg//8AAAAAAAAAAAAAAAAA'+
'AAAAAAcA4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgHgP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4BwDA//8BAAAAAAAAAAAAAAAAAAAAAA4AwAEAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAGAAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgPAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwDwCA//8DAAAAAAAAAAAAAAAAAAAAABwAgAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAMAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/P8fAP4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgHwAA//8HAAAAAAAAAAAAAAAAAAAAADgAAAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYAAwAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAA+P8/APwHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAADAPwAA/v8PAAAAAAAAAAAAAAAAAAAAAHAAAA4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwABgAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAA8P9/APgPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAfwAA'+
'/P8fAAAAAAAAAAAAAAAAAAAAAOAAABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4P//APAfAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wAA+P8/AAAAAAAAAAAAAAAA'+
'AAAAAMABADgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP//AeA/AAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gEA8P9/AAAAAAAAAAAAAAAAAAAAAIADAHAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+A8B/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AMA4P//AAAAAAAAAAAAAAAAAAAAAAAHAOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAwABgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4B4D/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AcAwP//AQAAAAAAAAAAAAAAAAAAAAAOAMABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgADAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAADwDwD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAA8A8AgP//AwAAAAAAAAAAAAAAAAAAAAAcAIADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAGAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAADgHwD+AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4B8A'+
'AP//BwAAAAAAAAAAAAAAAAAAAAA4AAAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGAAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAPwD8BwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwD8AAP7/DwAAAAAAAAAAAAAA'+
'AAAAAABwAAAOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAfwD4DwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgH8AAPz/HwAAAAAAAAAAAAAAAAAAAADgAAAcAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAIABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wDwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8AAPj/PwAAAAAAAAAAAAAAAAAAAADAAQA4AAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAADgAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gHgfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4BAPD/fwAAAAAAAAAAAAAAAAAAAACAAwBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGAAMAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAA/APA//8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAPwDAOD//wAAAAAAAAAAAAAAAAAAAAAABwDgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAYAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA+AeA//8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgH'+
'AMD//wEAAAAAAAAAAAAAAAAAAAAADgDAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8A8A//8HAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAPAID//wMAAAAAAAAAAAAA'+
'AAAAAAAAHACAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwABgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4B8A/v8PAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAfAAD//wcAAAAAAAAAAAAAAAAAAAAAOAAABwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwD8A/A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMA/AAD+/w8AAAAAAAAAAAAAAAAAAAAAcAAADgAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAADAAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgH8A+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIB/AAD8/x8AAAAAAAAAAAAAAAAAAAAA4AAAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAcAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8A8B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAD/AAD4/z8AAAAAAAAAAAAAAAAAAAAAwAEAOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4ABAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAgP8B4D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+'+
'AQDw/38AAAAAAAAAAAAAAAAAAAAAgAMAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8DwH8AAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AwDg//8AAAAAAAAAAAAA'+
'AAAAAAAAAAcA4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4HgP8AAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8BwDA//8BAAAAAAAAAAAAAAAAAAAAAA4AwAEAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGAAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwPAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/DwCA//8DAAAAAAAAAAAAAAAAAAAAABwAgAMAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAMAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgfAP4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+HwAA//8HAAAAAAAAAAAAAAAAAAAAADgAAAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYAAwAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAPA/APwHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAD8PwAA/v8PAAAAAAAAAAAAAAAAAAAAAHAAAA4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwABgAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAOB/APgPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4'+
'fwAA/P8fAAAAAAAAAAAAAAAAAAAAAOAAABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/APAfAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADw/wAA+P8/AAAAAAAAAAAA'+
'AAAAAAAAAMABADgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AeA/AAAAAAAAAAAAAAAAAAAAAAAA'+
'AAD+A8B/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg/wEA8P9/AAAAAAAAAAAAAAAAAAAAAIADAHAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/A8B/AAAAAAAfAABwAAAA/v//////fwD8B4D/AAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA/wMA4P//AAAAAAAAAAAAAAAAAAAAAAAHAOAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAwABgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8B4D/AAAAAAA+AADgAAAA/P///////wD4DwD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wcAwP//AQAAAAAAAAAAAAAAAAAAAAAOAMABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgADAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwDwD/AQAAAAB4AADAAQAA+P///////wHwHwD+AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAA/w8AgP//AwAAAAAAAAAAAAAAAAAAAAAcAIADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAGAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAADgHwD+AwAAAADwAACAAwAA8P///////wPgPwD8BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'/h8AAP//BwAAAAAAAAAAAAAAAAAAAAA4AAAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGAAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAPwD8BwAA'+
'AADgAQAABwAA4P///////wfAfwD4DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4D8AAP7/DwAAAAAAAAAA'+
'AAAAAAAAAABwAAAOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAfwD4DwAAAADAAwAADgAAwP//////'+
'/w+A/wDwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgH8AAPz/HwAAAAAAAAAAAAAAAAAAAADgAAAcAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wDwHwAAAACABwAAHAAAgP///////x8A/wHgfwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8AAPj/PwAAAAAAAAAAAAAAAAAAAADAAQA4AAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAADgAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gHgPwAAAAAADwAAOAAAAP///////z8A/gPA//8BAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4BAPD/fwAAAAAAAAAAAAAAAAAAAACAAwBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGAAMA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/APAfwAAAAAAHgAAcAAAAP7//////38A/AeA//8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAPwDAOD//wAAAAAAAAAAAAAAAAAAAAAABwDgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAYAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAA+AeA/wEAAAAAfgAA8AEAAP7///////8B/A8A//8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'APgHAMD//wEAAAAAAAAAAAAAAAAAAAAADgDAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8A8A////'+
'/////////////////////////x8A/v8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAPAID//wMAAAAAAAAA'+
'AAAAAAAAAAAAHACAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwABgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4B8A/v//////////////////////'+
'/////z8A/A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAfAAD//wcAAAAAAAAAAAAAAAAAAAAAOAAABwAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwD8A/P///////////////////////////38A+A8AAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMA/AAD+/w8AAAAAAAAAAAAAAAAAAAAAcAAADgAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAADAAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgH8A8P////////////////////////////8A8B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIB/AAD8/x8AAAAAAAAAAAAAAAAAAAAA4AAAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAcAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8A4P////////////////////////////8A4D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAD/AAD4/z8AAAAAAAAAAAAAAAAAAAAAwAEAOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4ABAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAP4BgP////////////////////////////8BwH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAD+AQDw/38AAAAAAAAAAAAAAAAAAAAAgAMAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwDAP//'+
'//////////////////////////8BgP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AwDg//8AAAAAAAAA'+
'AAAAAAAAAAAAAAcA4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgHAPz/////////////////////'+
'//////8BAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4BwDA//8BAAAAAAAAAAAAAAAAAAAAAA4AwAEA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGAAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAPAPD///////////////////////////8BAP4DAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwDwCA//8DAAAAAAAAAAAAAAAAAAAAABwAgAMAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAMAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwHAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgHwAA//8HAAAAAAAAAAAAAAAAAAAAADgAAAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYAAw'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAADAPwAA/v8PAAAAAAAAAAAAAAAAAAAAAHAAAA4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwABgAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAIB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AACAfwAA/P8fAAAAAAAAAAAAAAAAAAAAAOAAABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/AAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAOA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wAA+P8/AAAAAAAA'+
'AAAAAAAAAAAAAMABADgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AQAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAMB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gEA8P9/AAAAAAAAAAAAAAAAAAAAAIADAHAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AMA4P//AAAAAAAAAAAAAAAAAAAAAAAHAOAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAwABgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/AQAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AcAwP//AQAAAAAAAAAAAAAAAAAAAAAOAMABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgA'+
'DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAA8A8AgP//AwAAAAAAAAAAAAAAAAAAAAAcAIADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAGAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAADgPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+/w8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAA4B8AAP//BwAAAAAAAAAAAAAAAAAAAAA4AAAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGAAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA/wAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+/x8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwD8AAP7/DwAAAAAA'+
'AAAAAAAAAAAAAABwAAAOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wcAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAD+/z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgH8AAPz/HwAAAAAAAAAAAAAAAAAAAADgAAAc'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/x8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+fwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8AAPj/PwAAAAAAAAAAAAAAAAAAAADAAQA4AAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAADgAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/v//////////////////////////////////fwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4BAPD/fwAAAAAAAAAAAAAAAAAAAACAAwBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAG'+
'AAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/P///////////////////////////////////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAPwDAOD//wAAAAAAAAAAAAAAAAAAAAAABwDgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAYAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAA+P///////////////////////////////////wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAPgHAMD//wEAAAAAAAAAAAAAAAAAAAAADgDAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8P//'+
'/////////////////////////////////wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAPAID//wMAAAAA'+
'AAAAAAAAAAAAAAAAHACAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwABgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4P//////////////////////'+
'/////////////wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAfAAD//wcAAAAAAAAAAAAAAAAAAAAAOAAA'+
'BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP///////////////////////////////////w8AAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMA/AAD+/w8AAAAAAAAAAAAAAAAAAAAAcAAADgAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAADAAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP///////////////////////////////////x8AAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIB/AAD8/x8AAAAAAAAAAAAAAAAAAAAA4AAAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA'+
'AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP///////////////////////////////////z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAD/AAD4/z8AAAAAAAAAAAAAAAAAAAAAwAEAOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4ABAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAP7//////////////////////////////////38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAD/AQDw/38AAAAAAAAAAAAAAAAAAAAAgAMAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPz/'+
'/////wEAAIAPAAAA+AAAfAAAPgAAAPADAPgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP//AwDg//8AAAAA'+
'AAAAAAAAAAAAAAAAAAcA4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPj//////wEAAAAOAAAAAAAA'+
'cAAAAAAAAMADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//BwDA//8BAAAAAAAAAAAAAAAAAAAAAA4A'+
'wAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGAAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPj//////wMAAAAcAAAAAAAA4AAAAAAAAIAHAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP7/DwCA//8DAAAAAAAAAAAAAAAAAAAAABwAgAMAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAMAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD//////wcAAAA4AAAAAAAAwAEAAAAAAAAPAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPz/HwAA//8HAAAAAAAAAAAAAAAAAAAAADgAAAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'YAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID//////w8AAABwAAAAAAAAgAMAAAAAAAAeAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAPj/PwAA/v8PAAAAAAAAAAAAAAAAAADw/3EAAI7/DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwABgAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAD8/////x8AAADgAAAAAAAAAAcAAAAAAAA8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAPD/fwAA/P8fAAAAAAAAAAAAAAAAAADg//cAALz/HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADw'+
'/////z8AAADAAQAAAAAAAA4AAAAAAAB4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD//wAA+P8/AAAA'+
'AAAAAAAAAAAAAADA//8BAPj/PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAOAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//8PAHwAAACAAwAAAAAA'+
'ABwAAAAAAADwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD//wEA8P9/AAAAAAAAAAAAAAAAAACA//8D'+
'APD/fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wcA//8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8P8PAPAAAAAABwAAAAAAADgAAAAAAADgAQAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID//wMA4P//AAAAAAAAAAAAAAAAAAAA//8HAOD//wAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAD+/w8A/v8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAfAOABAAAADgAAAAAAAHAAAAAAAADAAwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wcAwP8/AAAAAAAAAAAAAAAAAAAA/v8PAMD//wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8'+
'/x8A/P8fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAD+/w8AgP8/AAAAAAAAAAAAAAAAAAAA+P8fAID//wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4/z8A+P8/AAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAD8/x8AAP9/AAAAAAAAAAAAAAAAAAAA4P8/AAD//wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADw/38A8P9/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4/z8AAP7/AAAA'+
'AAAAAAAAAAAAAAAAwP9/AAD+/w8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg//8A4P//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADw/38AAPz/AQAAAAAAAAAAAAAAAAAAgP//'+
'AAD8/x8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA//8BwP//AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg//8AAPj/AwAAAAAAAAAAAAAAAAAAAP//AQD4/z8AAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAACA//8DgP//AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA//8BAPD/BwAAAAAAAAAAAAAAAAAAAP7/AwDw/38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'//8HAP//BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAACA//8DAOD/DwAAAAAAAAAAAAAAAAAAB/z/BwDg////////AwAAAAAAAAAAAAAAAAAAAAAAAAAA/v8PAP7/DwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA//8HAMD/HwAAAAAAAAAAAAAAAAAADvj/DwDA/////////wAAAAAAAAAAAAAAAAAAAAAAAAAA/P8fAPz/HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/v8PAID/PwAA'+
'AAAAAAAAAAAAAAAAHPD/HwCA/////////w8AAAAAAAAAAAAAAAAAAAAAAAAA+P8/APj/PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/P8fAAD/fwAAAAAAAAAAAAAAAAAAOOD/'+
'PwAA/////////38AAAAAAAAAAAAAAAAAAAAAAAAA8P9/APD/fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+P8/AAD+/wAAAAAAAAAAAAAAAAAAcMD/fwAA/v////////8BAAAA'+
'AAAAAAAAAAAAAAAAAAAA4P//AOD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAA'+
'AIABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8P9/AAD8/wEAAAAAAAAAAAAAAAAA4ID//wAA/P////////8PAAAAAAAAAAAAAAAAAAAAAAAA'+
'wP//AcD//wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAAAAAHAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAA4P//AAD4/wMAAAAAAAAAAAAAAAAAwAH//wEA+P////////8/AAAAAAAAAAAAAAAAAAAAAAAAgP//A4D//wMAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABwAAAAAAAeAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAwP//AQDw/wcAAAAAAAAAAAAAAAAAgAP+/wMA8P//////////AQAAAAAAAAAAAAAAAAAAAAAAAP//BwD//wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgAAAAAAA8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP//AwDg/x8A'+
'AAAAAPj//////////wf8/wcA4P//////////BwAAAAAAAAAAAAAAAAAAAAAAAP7/DwD+/w8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgAQAAAAD4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//BwDA//8BAAAAAPj//////////x/8'+
'/w8AwP//////////HwAAAAAAAAAAAAAAAAAAAAAAAPz/HwD8/x8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAADgAwAAAADwAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP7/DwCA//8DAAAAAPj//////////////x8AgP//////////fwAA'+
'AAAAAAAAAAAAAAAAAAAAAPj/PwD4/z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADADwAA'+
'AADwBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPz/HwAA//8HAAAAAPj//////////////z8AAP///////////wEAAAAAAAAAAAAAAAAAAAAA'+
'APD/fwDw/38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAPwAAAADwDwAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAPj/PwAA/v8PAAAAAPD//////////////38AAP7//////////wMAAAAAAAAAAAAAAAAAAAAAAOD//wDg//8AAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgAAAAAAAAAAcAAAAAAAA8AAAAAAAA4P//////////fwAAAADg//////////////////////8/AAAAAAAAAAAA'+
'AAAAAAAAAPD/fwAA/P8fAAAAAPD///////////////8AAPz//////////w8AAAAAAAAAAAAAAAAAAAAAAMD//wHA//8BAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAMADAAAAAADAAQAAAAAAAA4AAAAAAAB4AAAAAAAAwP///////////wAAAADA////////////////////////DwAAAAAAAAAAAAAAAAAAAOD//wAA+P8/'+
'AAAAAPD///////////////8AAPD//////////z8AAAAAAAAAAAAAAAAAAAAAAID//wOA//8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAHAAAAAACAAwAA'+
'AAAAABwAAAAAAADwAAAAAAAAgP///////////wEAAACA/////////////////////////wAAAAAAAAAAAAAAAAAAAMD//wEA8P9/AAAAAOD/////////////'+
'//8BAOD//////////38AAAAAAAAAAAAAAAAAAAAAAAD//wcA//8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAPAAAAAAAABwAAAPAAAHwAAB4AAADgAQAA'+
'AAAAAP///////////wMAAAAA/////////////////////////wMAAAAAAAAAAAAAAAAAAID//wMA4P//AAAAAOD///////////////8BAID///////////8B'+
'AAAAAAAAAAAAAAAAAAAAAAD+/w8A/v8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAfAAAAAAAADgAAAOD//////z8AAADAAwAAAAAAAP7//////////wcA'+
'AAAA/v///////////////////////x8AAAAAAAAAAAAAAAAAAAD//wcAwP//AQAAAMD///////////////8BAAD+//////////8DAAAAAAAAAAAAAAAAAAAA'+
'AAD8/x8A/P8fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAAAAAAAHAAAAMD//////38AAACABwAAAAAAAPz//////////4///////P//////////////'+
'/////////38AAAAAAAAAAAAAAAAAAAD+/w8AgP//AwAAAID///////////////8AAADw//////////8HAAAAAAAAAAAAAAAAAAAAAAD4/z8A+P8/AAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAB+AAAAAAAAOAAAAID///////8AAAAADwAAAAAAAPj//////////wP/////gf////////////////////////8BAAAAAAAA'+
'AAAAAAAAAAD8/x8AAP//BwAAAID//z8AAAAAAAAAAAAAAAAAAAAAAADA//8fAAAAAAAAAAAAAAAAAAAAAADw/38A8P9/AAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAD8AAAAAAAAcAAAAAD///////8BAAAAHgAAAAAAAPD//w8A/P///wf+////A////////////////////////wcAAAAAAAAAAAAAAAAAAAAA4D8AAP4H'+
'AAAAAAAA/z8AAAAAAAAAAAAAAAAAAAAAAAAA//8/AAAAAAAAAAAAAAAAAAAAAADg//8A4P//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AQAAAAAA4AAA'+
'AAD+//////8DAAAAPAAAAAAAAOD//w8A8P///w/8////B/7//////////////////////wcAAAAAAAAAAAAAAAAAAAAAgH8AAPwHAAAAAAAA/B8AAAAAAAAA'+
'AAAAAAAAAAAAAAAA+P9/AAAAAAAAAAAAAAAAAAAAAADA//8BwP//AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwAwAAAAAAwAEAAAD8//////8HAAAAeAAA'+
'AAAAAMD//x8A4P///x/4////D/z//////////////////////w8AAAAAAAAAAAAAAAAAAAAAAP8AAPgPAAAAAAAA+B8AAAAAAAAAAAAAAAAAAAAAAAAA4P//'+
'AAAAAAAAAAAAAAAAAAAAAACA//8DgP//AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgBwAAAAAAgAMAAAD4//////8PAAAA8AAAAAAAAID//z8AwP///z/w'+
'////H/j//////////////////////x8AAAAAAAAAAAAAAAAAAAAAAP4BAPAfAAAAAAAA8D8AAAAAAAAAAAAAAAAAAAAAAAAAwP//AQAAAAAAAAAAAAAAAAAA'+
'AAAA//8HAP//BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADADwAAAAAAAAcAAADw//////8fAAAA4AEAAAAAAAD//38AgP//////////////////////////'+
'/////////z8AAAAAAAAAAAAAAAAAAAAAAPwDAOA/AAAAAAAA4D8AAAAAAAAAAAAAAAAAAAAAAAAAAP//BwAAAAAAAAAAAAAAAAAAAAAA/v8PAP7/DwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAACAPwDwAwAAAB8AAADw//////9/AAAA4AcA8AMAAAD///8BgP//////HwAA/////////////////////////38AAAAAAAAA'+
'AAAAAAAAAAAAAPgHAMB/AAAAAAAAwH8AAAAAAAAAAAAAAAAAAAAAAAAAAP7/DwAAAAAAAAAAAAAAAAAAAAAA/P8fAPz/HwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA////////////////////////////////////////////////////PwAA/v////////////////////////8AAAAAAAAAAAAAAAAAAAAAAPAPAID/'+
'AAAAAAAAgP8AAAAAAAAAAAAAAAAAAAAAAAAAAPz/HwAAAAAAAAAAAAAAAAAAAAAA+P8/APj/PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/v//////////'+
'////////////////////////////////////////fwAA/P////////////////////////8BAAAAAAAAAAAAAAAAAAAAAOAfAAD/AQAAAAAAAP8BAAAAAAAA'+
'AAAAAAAAAAAAAAAAAPj/PwAAAAAAAAAAAAAAAAAAAAAA8P9/APD/fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/P//////////////////////////////'+
'////////////////////fwAA8P////////////////////////8DAAAAAAAAAAAAAAAAAAAAAMA/AAD+AwAAAAAAAP4DAAAAAAAAAAAAAAAAAAAAAAAAAPD/'+
'fwAAAAAAAAAAAAAAAAAAAAAA4P//AOD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+P//////////////////////////////////////////////////'+
'fwAAwP////////////////////////8HAAAAAAAAAAAAAAAAAAAAAIB/AAD8BwAAAAAAAPwHAAAAAAAAAAAAAAAAAAAAAAAAAOD//wAAAAAAAAAAAAAAAAAA'+
'AAAAwP//AcD//wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8P//////////////////////////////////////////////////fwAAgP//////////////'+
'//////////8PAAAAAAAAAAAAAAAAAAAAAAD/AAD4DwAAAAAAAPgPAAAAAAAAAAAAAAAAAAAAAAAAAMD//wEAAAAAAAAAAAAAAAAAAAAAgP//A4D//wMAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAA4P//////////////////////////////////////////////////PwAAAPj///////////////////////8fAAAAAAAA'+
'AAAAAAAAAAAAAAD+AQDwHwAAAAAAAPAfAAAAAAAAAAAAAAAAAAAAAAAAAID//wMAAAAAAAAAAAAAAAAAAAAAAP//BwD//wcAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAwD8AAIB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAPwAAAOAfAAAAAAAAAAAAAAAAAAAAAAA/AAAAAAAAAAAAAAAAAAAAAAD8AwDg'+
'PwAAAAAAAOA/AAAAAAAAAAAAAAAAAAAAAAAAAAD//wcAAAAAAAAAAAAAAAAAAAAAAP7/DwD+/w8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgH8AAAD/AAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAfwAAAMA/AAAAAAAAAAAAAAAAAAAAAAB+AAAAAAAAAAAAAAAAAAAAAAD4BwDAfwAAAAAAAMB/AAAAAAAA'+
'AAAAAAAAAAAAAAAAAAD+/w8AAAAAAAAAAAAAAAAAAAAAAPz/HwD8/x8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8AAAD+AQAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAA/wAAAIB/AAAAAAAAAAAAAAAAAAAAAAD8AAAAAAAAAAAAAAAAAAAAAADwDwCA/wAAAAAAAID/AAAAAAAAAAAAAAAAAAAAAAAAAAD8'+
'/x8AAAAAAAAAAAAAAAAAAAAAAPj/PwD4/z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4BAAD8AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'/gEAAAD/AAAAAAAAAAAAAAAAAAAAAAD4AQAAAAAAAAAAAAAAAAAAAADgHwAA/wEAAAAAAAD/AQAAAAAAAAAAAAAAAAAAAAAAAAD4/z8AAAAAAAAAAAAAAAAA'+
'AAAAAPD/fwDw/38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwDAAD4BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AMAAAD+AQAAAAAAAAAA'+
'AAAAAAAAAADwAwAAAAAAAAAAAAAAAAAAAADAPwAA/gMAAAAAAAD+AwAAAAAAAAAAAAAAAAAAAAAAAADw/38AAAAAAAAAAAAAAAAAAAAAAOD//wDg//8AAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgHAADwDwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AcAAAD8AwAAAAAAAAAAAAAAAAAAAADgBwAAAAAA'+
'AAAAAAAAAAAAAACAfwAA/AcAAAAAAAD8BwAA/P////////////////8fAADg//8AAAAAAAAAAAAAAAAAAAAAAMD//wHA//8BAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAPAPAADgHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8A8AAAD4BwAAAAAAAAAAAAAAAAAAAADADwAAAAAAAAAAAAAAAAAAAAAA/wAA'+
'+A8AAAAAAAD4DwAA/v//////////////////AADA//8BAAAAAAAAAAAAAAAAAAAAAID//wOA//8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAfAADAPwAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4B8AAADwDwAAAAAAAAAAAAAAAAAAAACAHwAAAAAAAAAAAAAAAAAAAAAA/gEA8B8AAAAAAADwHwAA/v//'+
'////////////////BwCA//8DAAAAAAAAAAAAAAAAAAAAAAD//wcA//8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMA/AACAfwAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAwD8AAADgHwAAAAAAAAAAAAAAAAAAAAAAPwAAAAAAAAAAAAAAAAAAAAAA/AMA4D8AAAAAAADgPwAA/P//////////////////DwAA'+
'//8HAAAAAAAAAAAAAAAAAAAAAAAA+A8A/v8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIB/AAAA/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'gH8AAADAPwAAAAAAAAAAAAAAAAAAAAAAfgAAAAAAAAAAAAAAAAAAAAAA+AcAwH8AAAAAAADAfwAA/P//////////////////PwAA/v8PAAAAAAAAAAAAAAAA'+
'AAAAAAAA4B8A/P8fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/AAAA/gEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8AAACAfwAAAAAAAAAA'+
'AAAAAAAAAAAA/AAAAAAAAAAAAAAAAAAAAAAA8A8AgP8AAAAAAACA/wAA+P//////////////////fwAA/P8fAAAAAAAAAAAAAAAAAAAAAAAAwD8A+P8/AAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AQAA/AMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4BAAAA/wAAAAAAAAAAAAAAAAAAAAAA+AEAAAAA'+
'AAAAAAAAAAAAAAAA4B8AAP8BAAAAAAAA/wEA+P///////////////////wAA+P8/AAAAAAAAAAAAAAAAAAAAAAAAgH8A8P9/AAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAD8AwAA+AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwDAAAA/gEAAAAAAAAAAAAAAOD//w8A8AMAAAAAAAAAAAAAAAAAAAAAwD8A'+
'AP4DAAAAAAAA/gMA8P///////////////////wEA8P9/AAAAAAAAAAAAAAAAAAAAAAAAAP8A4P//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4BwAA8A8A'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgHAAAA/AMAAAAAAAAAAAAAAOD//z8A4AcAAAAAAAAAAAAAAAAAAAAAgH8AAPwHAAAAAAAA/AcA4P//'+
'/////////////////wMA4P//AAAAAAAAAAAAAAAAAAAAAAAAAP4BwP//AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwDwAA4B8AAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAPAPAAAA+AcAAAAAAAAAAAAAAOD///8AwA8AAAAAAAAAAAAAAAAAAAAAAP8AAPgPAAAAAAAA+A8AwP8AAOD/AQAAAAD+HwAA/AcA'+
'wP//AQAAAAAAAAAAAAAAAAAAAAAAAPwDgP//AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPz/HwAAwD8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AOAfAAAA8A8AAAAAAAAAAAAAAOD///8DgB8AAAAAAAAAAAAAAAAAAAAAAP4BAPAfAAAAAAAA8B8AgP8AAAAAAAAAAAAAAAAA8A8AgP//AwAAAAAAAAAAAAAA'+
'AAAAAAAAAPgHAP//BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPj/PwAAgH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMA/AAAA4B8AAAAAAAAA'+
'AAAAAPD///8HAD8AAAAAAAAAAAAAAAAAAAAAAPwDAOA/AAAAAAAA4D8AAP8BAAAAAAAAAAAAAAAA4B8AAP//BwAAAAAAAAAAAAAAAAAAAAAAAPAPAP7/DwAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAPD/fwAAAP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIB/AAAAwD8AAAAAAAAAAAAAAPD///8fAH4AAAAA'+
'AAAAAAAAAAAAAAAAAPgHAMB/AAAAAAAAwH8AAP4DAAAAAAAAAAAAAAAAwD8AAP7/DwAAAAAAAAAAAAAAAAAAAAAAAOAfAPz/HwAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAOD//wAAAP7///////////////////////////////////////////////////////////////////////8/APwAAAAAAAAAAAAAAAAAAAAAAPAP'+
'AID/AAAAAAAAgP8AAPwHAAAAAAAAAAAAAAAAgH8AAPz/HwAAAAAAAAAAAAAAAAAAAAAAAMA/APj/PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD//wEAgP//'+
'//////////////////////////////////////////////////////////////////8PAIB/APgBAAAAAAAAAAAAAAAAAAAAAOAfAAD/AQAAAAAAAP8BAPgP'+
'AAAAAAAAAAAAAAAAAP8AAPj/PwAAAAAAAAAAAAAAAAAAAAAAAIB/APD/fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID//wMAwP//////////////////////'+
'//////////////////////////////////////////////8PAAD/APADAAAAAAAAAAAAAAAAAAAAAMA/AAD+AwAAAAAAAP4DAPAfAAAAAAAAAAAAAAAAAP4B'+
'APD/fwAAAAAAAAAAAAAAAAAAAAAAAAD/AOD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wcAgP//////////////////////////////////////////'+
'//////////////////////////8PAAD+AeAHAAAAAAAAAAAAAAAAAAAAAIB/AAD8BwAAAAAAAPwHAOA/AAAAAAAAAAAAAAAAAPwDAOD//wAAAAAAAAAAAAAA'+
'AAAAAAAAAAD+AcD//wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+/w8AgP//////////////////////////////////////////////////////////////'+
'//////8PAAD8A8APAAAAAAAAAAAAAAAAAAAAAAD/AAD4DwAAAAAAAPgPAMB/AAAAAAAAAAAAAAAAAPgHAMD//wEAAAAAAAAAAAAAAAAAAAAAAAD8A4D//wMA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4B8AAP////////////////////////////////////////////////////////////////////8PAAD4B4AfAAAA'+
'AAAAAAAAAAAAAAAAAAD+AQDwHwAAAAAAAPAfAID/AAAAAAAAAAAAAAAAAPAPAID//wMAAAAAAAAAAAAAAAAAAAAAAAD4BwD//wcAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAwD8AAP7//////////////////////wAA4P8B8P+A////////////HwAAAAAAwA+ADwAAAAAAAAAAAADgDwA/AAAAAAAAAAAAAAAAAAAAAAD8'+
'AwDgPwAAAAAAAOA/AAD/AQAAAAAAAAAAAAAAAOAfAAD//wcAAAAAAAAAAAAAAAAAAAAAAADwDwD+/w8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP//////'+
'/////////////////////wAAAAAAAAAA/v//////////HwAAAAAAAA8ADgAAAAAAAAAAAACAHwB+AAAAAAAAAAAAAAAAAAAAAAD4BwDAfwAAAAAAAMB/AAD+'+
'AwAAAAAAAAAAAAAAAMA/AAD+/w8AAAAAAAAAAAAAAAAAAAAAAADgHwD8/x8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//////////////////////////'+
'/wEAAAAAAAAA/D8AAAAAAMA/AAAAAAAAAAAAHAAAAAAAAAAAAAAAPwD8AAAAAAAAAAAAAAAAAAAAAADwDwCA/wEAAAAAAMD/AAD8BwAAAAAAAAAAAAAAAIB/'+
'AAD8/x8AAAAAAAAAAAAAAAAAAAAAAADAPwD4/z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP7//////////////////////////wMAAAAAAAAA+H8AAAAA'+
'AIB/AAAAAAAAAAAAOAAAAAAAAAAAAAAAfgD4AQAAAAAAAAAAAAAAAAAAAADgHwAA/38AAAAAAP7/AQD4DwAAAAAAAAAAAAAAAAD/AAD4/z8AAAAAAAAAAAAA'+
'AAAAAAAAAACAfwDwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPz//////////////////////////wcAAAAAAAAA8P8AAAAAAAD/AAAAAAAAAAAAcAAA'+
'AAAAAAAAAAAA/ADwAwAAAAAAAAAAAAAAAAAAAADAPwAA/v8AAAAAAPz/AwDwHwAAAAAAAAAAAAAAAAD+AQDw/38AAAAAAAAAAAAAAAAAAAAAAAAA/wDgHwAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPj//////////////////////////w8AAAAAAAAA4P8BAAAAAAD+AQAAAAAAAAAA4AAAAAAAAAAAAAAA+AHgBwAA'+
'AAAAAAAAAAAAAAAAAACAfwAA/P8BAAAAAPj/BwDgPwAAAAAAAAAAAAAAAAD8AwDg//8AAAAAAAAAAAAAAAAAAAAAAAAA/wHAPwAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAPD//////////////////////////x8AAAAAAAAAwP8DAAAAAAD8AwAAAAAAAAAAwAEAAAAAAAAAAAAA8APADwAAAAAAAAAAAAAAAAAAAAAA'+
'/wAA+P8DAAAAAPD/DwDAfwAAAAAAAAAAAAAAAAD4BwDA//8BAAAAAAAAAAAAAAAAAAAAAAAA/gOAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/////'+
'/////////////////////z8AAAAAAAAAgP8HAAAAAAD4BwAAAAAAAAAAgAMAAAAAAAAAAAAA4AeAHwAAAAAAAAAAAAAAAAAAAAAA/gEA8P8HAAAAAOD/HwCA'+
'/wAAAAAAAAAAAAAAAADwDwCA//8DAAAAAAAAAAAAAAAAAAAAAAAA/AcA//AHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMA/AAD+////////////////////'+
'/38AAAAAAAAAAP8PAAAAAADwDwAAAAAAAAAAAAcAAAAAAAAAAAAAwA8APwAAAAAAAAAAAAAAAAAAAAAA/AMA4P8PAAAAAMD/PwAA/wEAAAAAAAAAAAAAAADg'+
'HwAA//8HAAAAAAAAAAAAAAAAAAAAAAAA+A8A/uEPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIB/AAD8//////////////////////8AAAAAAAAAAP4fAAAA'+
'AADgHwAAAAAAAAAAAA4AAAAAAAAAAAAAgB8AfgAAAAAAAAAAAAAAAAAAAAAA+AcAwP8fAAAAAID/fwAA/gMAAAAAAAAAAAAAAADAPwAA/v8PAAAAAAAAAAAA'+
'AAAAAAAAAAAA8B8A/MMfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/AAD4//////////////////////8BAAAAAAAAAPw/AAAAAADAPwAAAAAAAAAAABwA'+
'AAAAAAAAAAAAAD8A/AAAAAAAAAAAAAAAAAAAAAAA8A8AgP8/AAAAAAD//wAA/AcAAAAAAAAAAAAAAACAfwAA/P8fAAAAAAAAAAAAAAAAAAAAAAAA4D8A+Ic/'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AQDw//////////////////////8DAAAAAAAAAPh/AAAAAACAfwAAAAAAAAAAADgAAAAAAAAAAAAAAH4A+AEA'+
'AAAAAAAAAAAAAAAAAAAA4B8AAP9/AAAAAAD+/wEA+A8AAAAAAAAAAAAAAAAA/wAA+P8/AAAAAAAAAAAAAAAAAAAAAAAAwH8A8A9/AAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAD8AwDg//////////////////////8HAAAAAAAAAPD/AAAAAAAA/wAAAAAAAAAAAHAAAAAAAAAAAAAAAPwA8AMAAAAAAAAAAAAAAAAAAAAA'+
'wD8AAP7/AQAAAAD+/wMA8B8AAAAAAAAAAAAAAAAA/gEA8P9/AAAAAAAAAAAAAAAAAAAAAAAAgP8A4B/+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4BwDA'+
'//8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgB4AcAAAAAAAAAAAAAAAAAAAAAgH8AAPz/AwAAAAD8/wcA'+
'4D8AAAAAAAAAAAAAAAAA/AMA4P//AAAAAAAAAAAAAAAAAAAAAAAAAP8BwD/8AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwDwCA//8DAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPADwA8AAAAAAAAAAAAAAAAAAAAAAP8AAPj/BwAAAAD4/w8AwH8AAAAAAAAAAAAAAAAA'+
'+AcAwP//AQAAAAAAAAAAAAAAAAAAAAAAAP4DgH/4AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgHwAA//8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAPAD8AAAAAAAAAAAAAAAAAAAAAAP4BAPD/DwAAAADw/x8AgP8AAAAAAAAAAAAAAAAA8A8AgP//AwAAAAAAAAAA'+
'AAAAAAAAAAAAAPwHAP/wBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAPwAA/v8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAMAfAPwBAAAAAAAAAAAAAAAAAAAAAPwDAOD/HwAAAADg/z8AAP8BAAAAAAAAAAAAAAAA4B8AAP//BwAAAAAAAAAAAAAAAAAAAAAAAPgPAP7h'+
'DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPD/fwAA/P8fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIB/APgH'+
'AAAAAAAAAAAAAAAAAAAAAPgHAMD/HwAAAACA/38AAP4DAAAAAAAAAAAAAAAAwD8AAP7/DwAAAAAAAAAAAAAAAAAAAAAAAOAfAPzDHwAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAOD//wAA+P8/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AeAfAAAAAAAAAAAAAAAAAAAA'+
'APAPAID/PwAAAAAA//8AAPwHAAAAAAAAAAAAAAAAgH8AAPz/HwAAAAAAAAAAAAAAAAAAAAAAAMA/APiHPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD//wEA'+
'8P9/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4A4A/AAAAAAAAAAAAAAAAAAAAAOAfAAD/fwAAAAAA/v8B'+
'APgPAAAAAAAAAAAAAAAAAP8AAPj/PwAAAAAAAAAAAAAAAAAAAAAAAIB/APAPfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID//wMA4P//AAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwDwD+AAAAAAAAAAAAAAAAAAAAAMA/AAD+/wAAAAAA/P8DAPAfAAAAAAAAAAAAAAAA'+
'AP4BAPD/fwAAAAAAAAAAAAAAAAAAAAAAAAD/AOAf/gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wcAwP//AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAPwD8AwAAAAAAAAAAAAAAAAAAAIB/AAD8/wEAAAAA+P8HAOA/AAAAAAAAAAAAAAAAAPwDAOD//wAAAAAAAAAA'+
'AAAAAAAAAAAAAAD+AcA//AEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+/w8AgP//AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAA/wDwDwAAAAAAAAAAAAAAAAAAAAD/AAD4/wMAAAAA8P8PAMB/AAAAAAAAAAAAAAAAAPgHAMD//wEAAAAAAAAAAAAAAAAAAAAAAAD8A4B/'+
'+AMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwB8AAP//BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gHA'+
'HwAAAAAAAAAAAAAAAAAAAAD+AQDw/wcAAAAA4P8fAID/AAAAAAAAAAAAAAAAAPAPAID//wMAAAAAAAAAAAAAAAAAAAAAAAD4BwD/8AcAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAD8AAP7/DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AeAfwAAAAAAAAAAAAAAAAAA'+
'AAD8AwDg/w8AAAAAwP8/AAD/AQAAAAAAAAAAAAAAAOAfAAD//wcAAAAAAAAAAAAAAAAAAAAAAADwDwD+4Q8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH4A'+
'APz/HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4B8A/gEAAAAAAAAAAAAAAAAAAAD4BwDA/x8AAAAAgP9/'+
'AAD+AwAAAAAAAAAAAAAAAMA/AAD+/w8AAAAAAAAAAAAAAAAAAAAAAADgHwD8wx8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPj/PwAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgD8A/AMAAAAAAAAAAAAAAAAAAADwDwCA/wEAAAAAAMD/AAD8BwAAAAAAAAAAAAAA'+
'AIB/AAD8/x8AAAAAAAAAAAAAAAAAAAAAAADAPwD4hz8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgBAPD/fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8A8A8AAAAAAAAAAAAAAAAAAADgHwAA/wEAAAAAAAD/AQD4DwAAAAAAAAAAAAAAAAD/AAD4/z8AAAAAAAAA'+
'AAAAAAAAAAAAAACAfwDwD38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPADAOD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAPwDwD8AAAAAAAAAAAAAAAAAAADAPwAA/gMAAAAAAAD+AwDwHwAAAAAAAAAAAAAAAAD+AQDw/38AAAAAAAAAAAAAAAAAAAAAAAAA/wDg'+
'H/4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAHAMD//wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAH'+
'gH8AAAAAAAAAAAAAAAAAAACAfwAA/AcAAAAAAAD8BwDgPwAAAAAAAAAAAAAAAAD8AwDg//8AAAAAAAAAAAAAAAAAAAAAAAAA/gHAP/wBAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAMAPAID//wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAfAP4BAAAAAAAAAAAAAAAA'+
'AAAA/wAA+A8AAAAAAAD4DwDAfwAAAAAAAAAAAAAAAAD4BwDA//8BAAAAAAAAAAAAAAAAAAAAAAAA/AOAf/gDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAf'+
'AAD//wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIB/APgHAAAAAAAAAAAAAAAAAAAA/gEA8B8AAAAAAADw'+
'HwCA/wEAAAAAAAAAAAAAAADwDwCA//8DAAAAAAAAAAAAAAAAAAAAAAAA+AcA//AHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAD+/w8AAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AeAfAAAAAAAAAAAAAAAAAAAA/AMA4D8AAAAAAADgPwAA/wcAAAAAAAAAAAAA'+
'AADgHwAA//8HAAAAAAAAAAAAAAAAAAAAAAAA8A8A/uEPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+AAD8/x8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4A8A/AAAAAAAAAAAAAAAAAAAA+AcAwH8AAAAAAADAfwAA/g8AAAAAAAAAAAAAAADAPwAA/v8PAAAAAAAA'+
'AAAAAAAAAAAAAAAA4B8A/MMfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAD4/z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAADgDwD/AAAAAAAAAAAAAAAAAAAA8A8AgP8AAAAAAACA/wAA/B8AAAAAAAAAAAAAAACAfwAA/P8fAAAAAAAAAAAAAAAAAAAAAAAAwD8A'+
'+Ic/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AQDw/38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA'+
'PwD8AQAAAAAAAAAAAAAAAAAA4B8AAP8BAAAAAAAA/wEA+D8AAAAAAAAAAAAAAAAA/wAA+P8/AAAAAAAAAAAAAAAAAAAAAAAAgH8A8A9/AAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAADwAwDg//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfAD4AwAAAAAAAAAAAAAA'+
'AAAAwD8AAP4DAAAAAAAA/gMA8D8AAAAAAAAAAAAAAAAA/gEA8P9/AAAAAAAAAAAAAAAAAAAAAAAAAP8A4B/+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg'+
'BwDA//8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AHgBwAAAAAAAAAAAAAAAAAAgH8AAPwHAAAAAAAA'+
'/AcA4D8AAAAAAAAAAAAAAAAA/AMA4P//AAAAAAAAAAAAAAAAAAAAAAAAAP4BwD/8AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADADwCA//8DAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4APADwAAAAAAAAAAAAAAAAAAAP8AAPgPAAAAAAAA+A8AwH8AAAAAAAAAAAAA'+
'AAAA/AcAwP//AQAAAAAAAAAAAAAAAAAAAAAAAPwDgH/4AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAHwAA//8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAeAHwAAAAAAAAAAAAAAAAAAAP4BAPAfAAAAAAAA8B8AgP8AAAAAAAAAAAAAAAAA/A8AgP//AwAAAAAA'+
'AAAAAAAAAAAAAAAAAPgHAP/wBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAA/v8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAgA8APwAAAAAAAAAAAAAAAAAAAPwDAOA/AAAAAAAA4D8AAP8BAAAAAAAAAAAAAAAA+B8AAP//BwAAAAAAAAAAAAAAAAAAAAAAAPAP'+
'AP7hDwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfgAA/P8fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AB8AfgAAAAAAAAAAAAAAAAAAAPgHAMB/AAAAAAAAwH8AAP4DAAAAAAAAAAAAAAAA8D8AAP7/DwAAAAAAAAAAAAAAAAAAAAAAAOAfAPzDHwAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAA/AAA+P8/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4A/AAAAAAAAAAAAAAA'+
'AAAAAPAPAID/AAAAAAAAgP8AAPwHAAAAAAAAAAAAAAAAwH8AAPz/HwAAAAAAAAAAAAAAAAAAAAAAAMA/APiHPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'+AEA8P9/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHwA+AEAAAAAAAAAAAAAAAAAAOAfAAD/AQAAAAAA'+
'AP8BAPgPAAAAAAAAAAAAAAAAAP8AAPj/PwAAAAAAAAAAAAAAAAAAAAAAAIB/APAPfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AMA4P//AAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgA8AMAAAAAAAAAAAAAAAAAAMA/AAD+AwAAAAAAAP4DAPAfAAAAAAAAAAAA'+
'AAAAAP4BAPD/fwAAAAAAAAAAAAAAAAAAAAAAAAD/AOAf/gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AcAwP//AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAB4AcAAADA////DwAAAAAAAIB/AAD8BwAAAAAAAPwHAOA/AAAAAAAAAAAAAAAAAPwDAOD//wAAAAAA'+
'AAAAAAAAAAAAAAAAAAD+AcA//AEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwA8AgP//AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAOADwA8AAACA////HwAAAAAAAAD/AAD4DwAAAAAAAPgPAMB/AAAAAAAAAAAAAAAAAPgHAMD//wEAAAAAAAAAAAAAAAAAAAAAAAD8'+
'A4B/+AMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgB8AAP//BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AMAHgB8AAAAA////PwAAAAAAAAD+AQDwHwAAAAAAAPAfAID/AAAAAAAAAAAAAAAAAPAPAID//wMAAAAAAAAAAAAAAAAAAAAAAAD4BwD/8AcAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAD8AAP7/DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAPAD8AAAAA/v//fwAA'+
'AAAAAAD8AwDgPwAAAAAAAOA/AAD/AQAAAAAAAAAAAAAAAOAfAAD//wcAAAAAAAAAAAAAAAAAAAAAAADwDwD+4Q8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AH4AAPz/HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfAH4AAAAA/P///wAAAAAAAAD4BwDAfwAAAAAA'+
'AMB/AAD+AwAAAAAAAAAAAAAAAMA/AAD+/w8AAAAAAAAAAAAAAAAAAAAAAADgHwD8wx8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPj/PwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+APwAAAAA+P///wEAAAAAAADwDwCA/wAAAAAAAID/AAD8BwAAAAAAAAAA'+
'AAAAAIB/AAD8/x8AAAAAAAAAAAAAAAAAAAAAAADAPwD4hz8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgBAPD/fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB8APgBAAAA8P///wMAAAAAAADgHwAA/wEAAAAAAAD/AQD4DwAAAAAAAAAAAAAAAAD/AAD4/z8AAAAA'+
'AAAAAAAAAAAAAAAAAACAfwDwD38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPADAOD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA//8AAAAAAAAAAAD4APADAAAA4P///wcAAAAAAADAPwAA/gMAAAAAAAD+AwDwHwAAAAAAAAAAAAAAAAD+AQDw/38AAAAAAAAAAAAAAAAAAAAAAAAA'+
'/wDgH/4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAHAMD//wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/v8BAAAAAAAA'+
'AADwAeAHAAAAwP///w8AAAAAAACAfwAA/AcAAAAAAAD8BwDgPwAAAAAAAAAAAAAAAAD8AwDg//8AAAAAAAAAAAAAAAAAAAAAAAAA/gHAP/wBAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAMAPAID//wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/v8DAAAAAAAAAADgA8APAAAAgP///x8A'+
'AAAAAAAA/wAA+A8AAAAAAAD4DwDAfwAAAAAAAAAAAAAAAAD4BwDA//8BAAAAAAAAAAAAAAAAAAAAAAAA/AOAf/gDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AIAfAAD//wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgHAAAAAAAAAADAB4AfAAAAAP///z8AAAAAAAAA/gEA8B8AAAAA'+
'AADwHwCA/wAAAAAAAAAAAAAAAADwDwCA//8DAAAAAAAAAAAAAAAAAAAAAAAA+AcA//AHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAD+/w8AAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAPAAAAAAAAAACADwA/AAAAAP7//38AAAAAAAAA/AMA4D8AAAAAAADgPwAA/wEAAAAAAAAA'+
'AAAAAADgHwAA//8HAAAAAAAAAAAAAAAAAAAAAAAA8A8A/uEPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+AAD8/x8AAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAMA/AAAAAAAAAACAHwD+AAAAAP7///8BAAAAAAAA+AcAwH8AAAAAAADAfwAA/gMAAAAAAAAAAAAAAADAPwAA/v8PAAAA'+
'AAAAAAAAAAAAAAAAAAAA8B8A/MMfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAD4/z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAID/////////////PwD8/////////////38AAAAA8A8AgP8AAAAAAACA/wAA/AcAAAAAAAAAAAAAAACAfwAA/P8fAAAAAAAAAAAAAAAAAAAAAAAA'+
'4D8A+Ic/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AQDw/38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/////////'+
'////fwDw//////////////8AAAAA4B8AAP8BAAAAAAAA/wEA+A8AAAAAAAAAAAAAAAAA/wAA+P8/AAAAAAAAAAAAAAAAAAAAAAAAwH8A8A9/AAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAADwAwDg//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+////////////fwDg////////////'+
'//8BAAAAwD8AAP4DAAAAAAAA/gMA8B8AAAAAAAAAAAAAAAAA/gEA8P9/AAAAAAAAAAAAAAAAAAAAAAAAgP8A4B/+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AADgBwDA//8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8////////////fwCA//////////////8DAAAAgH8AAPwHAAAA'+
'AAAA/AcA4D8AAAAAAAAAAAAAAAAA/AMA4P//AAAAAAAAAAAAAAAAAAAAAAAAAP8BwD/8AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADADwCA//8DAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4////////////fwAA/v////////////8HAAAAAP8AAPgPAAAAAAAA+A8AwH8AAAAAAAAA'+
'AAAAAAAA+AcAwP//AQAAAAAAAAAAAAAAAAAAAAAAAP4DgH/4AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAHwAA//8HAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAADw////////////PwAA4P////////////8PAAAAAP4BAPAfAAD4HwAA8B8AgP8AAAAAAAAAAAAAAAAA8A8AgP//AwAA'+
'AAAAAAAAAAAAAAAAAAAAAPwHAP/wBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAPwAA/v8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAADgBwAAAAAAAAAAAAAAAAAAAAAAAAAAAOAfAAAAAPwDAOB/AAD4fwAA8D8AAP8BAAAAAAAAAAAAAAAA4B8AAP//BwAAAAAAAAAAAAAAAAAAAAAA'+
'APgPAP7hDwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPD/fwAA/P8fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADADwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAMA/AAAAAPgHAMD//////////38AAP4DAAAAAAAAAAAAAAAAwD8AAP7/DwAAAAAAAAAAAAAAAAAAAAAAAPAfAPzDHwAAAAAAAAAA'+
'AAAMAAAAAAAAAAAAAAAAAOD//wAA+P8/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAHwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AIB/AAAAAPAPAID///////////8AAPwHAAAAAAAAAAAAAAAAgH8AAPz/HwAAAAAAAAAAAAAAAAAAAAAAAOA/APiHPwAAAAAAAAEAAAA4AAAAAAAAAAAAAAAA'+
'AMD//wEA8P9/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/AAAAAOAfAAD/////'+
'//////8BAPgPAAAAAAAAAAAAAAAAAP8AAPj/PwAAAAAAAAAAAAAAAAAAAAAAAMB/APAPfwAAAAAAAAMAAADwAAAAAAAAAAAAAAAAAAAA+AMA4P//AAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfgAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AQAAAMA/AAD+//////////8DAPAfAAAAAAAA'+
'AAAAAAAAAP4BAPD/fwAAAAAAAAAAAAAAAAAAAAAAAID/AOAf/gAAAAAAAAcAAADgAwAAAAAAAAAAAAAAAAAA4AcAwP//AQAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AwAAAIB/AAD4//////////8DAOA/AAAAAAAAAAAAAAAAAPwDAOD//wAA'+
'AAAAAAAAAAAAAAAAAAAAAAD+AcA//AEAAAAAAA4AAADABwAAAAAAAAAAAAAAAAAAwA8AgP//AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAA+AEAAAAAAAAAAAAAAAAAAAAAAAAAAAD4BwAAAAD/AADw//////////8HAMB/AAAAAAAAAAAAAAAAAPgHAMD//wEAAAAAAAAAAAAAAAAAAAAA'+
'AAD8A4B/+AMAAAAAAB4AAACAHwAAAAAAAAAAAAAAAAAAgB8AAP//BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AMAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAADwDwAAAAD+AQDA//////////8HAID/AAAAAAAAAAAAAAAAAPAPAID//wMAAAAAAAAAAAAAAAAAAAAAAAD4BwD/8AcAAAAAAD4A'+
'AAAAfwAAAAAAAAAAAAAAAAAAAD8AAP7/DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AcAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AADgHwAAAAD8AwAA//////////8HAAD/AQAAAAAAAAAAAAAAAOAfAAD//wcAAAAAAAAAAAAAAAAAAAAAAADwDwD+4Q8AAAAAAHwAAAAA/gAAAAAAAAAAAAAA'+
'AAAAAH4AAPz/HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwA8AAAAAAAAAAAAAAAAAAAAAAAAAAADAPwAAAAD4BwAA+P//'+
'//////8DAAD+AwAAAAAAAAAAAAAAAMA/AAD+/w8AAAAAAAAAAAAAAAAAAAAAAADgHwD8wx8AAAAAAPgAAAAA/AEAAAAAAAAAAAAAAAAAAPwAAPj/PwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgB8AAAAAAAAAAAAAAAAAAAAAAAAAAACAfwAAAADwDwAAAAAAAAAAAAAAAAD8BwAAAAAA'+
'AAAAAAAAAIB/AAD8/x8AAAAAAAAAAAAAAAAAAAAAAADAPwD4hz8AAAAAAPgBAAAA+AcAAAAAAAAAAAAAAAAAAPgBAPD/fwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wAAAADgHwAAAAAAAAAAAAAAAAD4DwAAAAAAAAAAAAAAAAD/AAD4/z8A'+
'AAAAAAAAAAAAAAAAAAAAAACAfwDwD38AAAAAAPADAAAA8A8AAAAAAAAAAAAAAAAAAPADAOD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAH4AAP///////////////////////wAA/gEAAADAPwAAAAAAAAAAAAAAAADwHwAAAAAAAAAAAAAAAAD+AQDw/38AAAAAAAAAAAAAAAAAAAAA'+
'AAAA/wDgH/4AAAAAAOAHAAAA4B8AAAAAAAAAAAAAAAAAAOAHAMD//wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAgP//'+
'/////////////////////wcA/AMAAACAfwAAAAAAAAAAAAAAAADgfwAAAAAAAAAAAAAAAAD+AwDg//8AAAAAAAAAAAAAAAAAAAAAAAAA/gHAP/wBAAAAAMAP'+
'AAAAwD8AAAAAAAAAAAAAAAAAAMAPAID//wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgBgP//////////////////////'+
'/x8A+AcAAAAA/wAAAAAAAAAAAAAAAADA//8BAAAAAAAAAAAAAP//BwDA//8BAAAAAAAAAAAAAAAAAAAAAAAA/AOAf/gDAAAAAIAfAAAAgH8AAAAAAAAAAAAA'+
'AAAAAIAfAAD//wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPADgP///////////////////////38A8A8AAAAA/gEAAAAA'+
'AAAAAAAAAACA//8DAAAAAAAAAAAAAP7/DwCA//8DAAAAAAAAAAAAAAAAAAAAAAAA+AcA//AHAAAAAIA//gPA//8BAAAAAAAAAAAAAAAAAAA/AAD+/w8AAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAHgP////////////////////////8B4B8AAAAA/AMAAAAAAAAAAAAAAAAA//8HAAAA'+
'AAAAAAAAAPz/HwAA//8HAAAAAAAAAAAAAAAAAAAAAAAA8A8A/uEPAAAAAAB//AeA//8DAAAAAAAAAAAAAAAAAAB+AAD8/x8AAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAPAP////////////////////////8DwD8AAAAA+AcAAAAAAAAAAAAAAAAA/v8PAAAAAAAAAAAAAPj/PwAA/v8P'+
'AAAAAAAAAAAAAAAAAAAAAAAA4B8A/MP/////////+A8A//8HAAAAAAAAAAAAAAAAAAD8AAD4/z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAIAfAP7///////////////////////8HgH8AAAAA8A8AAAAAAAAAAAAAAAAA/A8AAAAAAAAAAAAAAADAfwAA/P8fAAAAAAAAAAAAAAAAAAAA'+
'AAAAwD8A+If/////////8R8A/v8PAAAAAAAAAAAAAAAAAAD4AQDw/38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/APz/'+
'//////////////////////8PAP8AAAAA4B8AAAAAAAAAAAAAAAAA+A8AAAAAAAAAAAAAAAAA/wAA+P8/AAAAAAAAAAAAAAAAAAAAAAAAgH8A8A//////////'+
'4z8A/P8fAAAAAAAAAAAAAAAAAADwAwDg//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+APgDAAAAAAAAAAAAAAAAAAAA'+
'AMAfAP4BAAAA4D8AAAAAAAAAAAAAAAAA8B8AAAAAAAAAAAAAAAAA/gEA8P9/AAAAAAAAAAAAAAAAAAAAAAAAAP8A4B/+////////x38A+P8/AAAAAAAAAAAA'+
'AAAAAADgBwDA//8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8APAHAAAAAAAAAAAAAAAAAAAAAIA/APwDAAAA4H8AAAAA'+
'AAAAAAAAAAAA4D8AAAAAAAAAAAAAAAAA/AMA4P//AAAAAAAAAAAAAAAAAAAAAAAAAP4BwD/8////////j/8A8P9/AAAAAAAAAAAAAAAAAADADwCA//8DAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AeAPAAAAAAAAAAAAAAAAAAAAAAB/APgHAAAAwP8AAAAAAAAAAAAAAAAAwH8AAAAA'+
'AAAAAAAAAAAA+AcAwP//AQAAAAAAAAAAAAAAAAAAAAAAAPwDgH/4////////H/8B4P//AAAAAAAAAAAAAAAAAACAHwAA//8HAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwA8AfAAAAAAAAAAAAAAAAAAAAAAD+APAPAAAAgP8DAAAAAAAAAAAAAAAAgP8AAAAAAAAAAAAAAAAA8A8AgP//'+
'AwAAAAAAAAAAAAAAAAAAAAAAAPgHAP8AAAAAAAAAAP4DwP//AQAAAAAAAAAAAAAAAAAAPwAA/v8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAADgB4A/AAAAAAAAAAAAAAAAAAAAAAD8AeAfAAAAAP8HAAAAAAAAAAAAAAAAAP8BAAAAAAAAAAAAAAAA4B8AAP//BwAAAAAAAAAAAAAAAAAA'+
'AAAAAPAPAP4BAAAAAAAAAPwHgP//AwAAAAAAAAAAAAAAAAAAfgAA/P8fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADADwB/'+
'AAAAAAAAAAAAAAAAAAAAAAD4A8A/AAAAAP4fAAAAAAAAAAAAAAAAAP4DAAAAAAAAAAAAAAAAwD8AAP7/DwAAAAAAAAAAAAAAAADAAQAAAOAfAPwDAAAAAAAA'+
'APgPAP//BwAAAAAAAAAAAAAAAAAA/AAA+P8/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAHwD+AAAAAAAAAAAAAAAAAAAA'+
'AADwB4B/AAAAAPx/AAAAAAAAAAAAAAAAAPwHAAAAAAAAAAAAAAAAgH8AAPz/HwAAAAAAAAAAAAAAAADABwAAAOA/APgPAAAAAAAAAPgfAP7/DwAAAAAAAAAA'+
'AAAAAAAA+AEA8P9/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwD8AQAAAAAAAAAAAAAAAAAAAADgDwD/AAAAAPj/AQAA'+
'AAAAAAAAAAAAAPgPAAAAAAAAAAAAAAAAAP8AAPj/PwAAAAAAAAAAAAAAAAD+//////9/APD///////////8/APz/HwAAAAAAAAAAAAAAAAAA8AMA4P//AAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfgD4AwAAAAAAAAAAAAAAAAAAAADAHwD+AQAAAPD//////////////x8AAPAfAAAA'+
'AAAAAAAAAAAAAP4BAPD/fwAAAAAAAAAAAAAAAAD+////////AOD///////////9/APj/PwAAAAAAAAAAAAAAAAAA4AcAwP//AQAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gDwBwAAAAAAAAAAAAAAAAAAAACAPwD8AwAAAOD///////////////8AAOA/AAAAAAAAAAAAAAAAAPwDAOD/'+
'/wAAAAAAAAAAAAAAAAD+////////AcD/////////////APD/fwAAAAAAAAAAAAAAAAAAwA8AgP//AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAA/AHgDwAAAAAAAAAAAAAAAAAAAAAAfwD4BwAAAMD///////////////8DAMB/AAAAAAAAAAAAAAAAAPgHAMD//wEAAAAAAAAAAAAAAAD8'+
'////////A4D/////////////AeD//wAAAAAAAAAAAAAAAAAAgB8AAP//BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+APA'+
'HwAAAAAAAAAAAAAAAAAAAAAA/gDwDwAAAID///////////////8PAID/AAAAAAAAAAAAAAAAAPAPAID//wMAAAAAAAAAAAAAAAD8////////BwD/////////'+
'////A8D//wEAAAAAAAAAAAAAAAAAAD8AAP7/DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AeAPwAAAAAAAAAAAAAAAAAA'+
'AAAA/AHg//8AAPz///////////////8fAAD/AQAAAAAAAAAAAAAAAOAfAAD//wcAAAAAAAAAAAAAAAD8////////BwD8////////////A4D/AQAAAAAAAAAA'+
'AAAAAAAAAH4AAPz/HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4A8AfwAAAAAAAAAAAAAAAAAAAAAA+APA//8BAPD/////'+
'//////////9/AAD+AwAAAAAAAAAAAAAAAMA/AAD+/w8AAAAAAAAAAAAAAAD4////////DwD4////////////AwD/AQAAAAAAAAAAAAAAAAAAAPwAAPj/PwAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAIADAAAABgAAAAAAAAAAAAAAAAAAwB8A/gAAAAAAAAAAAAAAAAAAAAAA8AeA//8DAMD/////////////////AAD8BwAA'+
'AAAAAAAAAAAAAIB/AAD8/x8AAAAAAAAAAAAAAAD4////////DwDg////////////AwD+AwAAAAAAAAAAAAAAAAAAAPgBAPD/fwAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAOAHAAAADAAAAAAAAAAAAAAAAAAAAD8A/AEAAAAAAAAAAAAAAAAAAAAA4A8A//8HAID/////////////////AQD4DwAAAAAAAAAAAAAAAAD/AAD4'+
'/z8AAAAAAAAAAAAAAADw////////AwAA/v//////////AQD8BwAAAAAAAAAAAAAAAAAAAPADAOD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAPAAAAGAAA'+
'AAAAAAAAAAAAAAAAAH4A+AMAAAAAAAAAAAAAAAAAAAAAwB8A/v8PAAD+////////////////AwDwHwAAAAAAAAAAAAAAAAD+AQDw/38AAAAAAAAAAAAAAADg'+
'//8HAAAAAAAAAAAAAAAAAAAAAAD4DwAAAAAAAAAAAAAAAAAAAOAHAMD//wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAfAAAAMAAAAAAAAAAAAAAAAAAAAPwA'+
'8AcAAAAAAAAAAAAAAAAAAAAAgD8A/AEAAAAAAAAAAACADwAAAAD+BwDgPwAAAAAAAAAAAAAAAAD8AwDg//8AAAAAAAAAAAAAAADg//8HAAAAAAAAAAAAAAAA'+
'AAAAAADwHwAAAAAAAAAAAAAAAAAAAMAPAID//wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOA/AAAAYAAAAAAAAAAAAAAAAAAAAPgB4A8AAAAAAAAAAAAAAAAA'+
'AAAAAH8A+AEAAAAAAAAAAAAAAAAAAAD4DwDAfwAAAAAAAAAAAAAAAAD4BwDA//8BAAAAAAAAAAAAAADA//8HAAAAAAAAAAAAAAAAAAAAAADgPwAAAAAAAAAA'+
'AAAAAAAAAIAfAAD//wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMB/AAAAwAAAAAAAAAAAAAAAAAAAAPADwB8AAAAAAAAAAAAAAAAAAAAAAH8A+AMAAAAAAAAA'+
'AAAAAAAAAADwHwCA/wAAAAAAAAAAAAAAAADwDwCA//8DAAAAAAAAAAAAAACA//8HAAAAAAAAAAAAAAAAAAAAAADAfwAAAAAAAAAAAAAAAAAAAAA/AAD+/w8A'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AAAAgAEAAAAAAAAAAAAAAAAAAOAHgD8AAAAAAAAAAAAAAAAAAAAAAP4A8AcAAAAAAAAAAAAAAAAAAADgPwAA/wEA'+
'AAAAAAAAAAAAAADgHwAA//8HAAAAAAAAAAAAAAAA//8HAAAAAAAAAAAAAAAAAAAAAACA/wEAAAAAAAAAAAAAAAAAAAB+AAD8/x8AAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAD/AQAAAAMAAAAAAAAAAAAAAAAAAMAPAH8AAAAAAAAAAAAAAAAAAAAAAP4A8A8AAAAAAAAAAAAAAAAAAADAfwAA/gMAAAAAAAAAAAAAAADAPwAA'+
'/v8PAAAAAAAAAAAAAAAA/v8HAAAAAAAAAAAAAAAAAAAAAAAA/wcAAAAAAAAAAAAAAAAAAAD8AAD4/z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AwAAAAYA'+
'AAAAAAAAAAAAAAAAAIAfAP4AAAAAAAAAAAAAAAAAAAAAAP4A8B8AAAAAAAAAAAAAAAAAAACA/wAA/AcAAAAAAAAAAAAAAACAfwAA/P8fAAAAAAAAAAAAAAAA'+
'/P8PAAAAAAAAAAAAAAAAAAAAAAAA/g8AAAAAAAAAAAAAAAAAAAD4AQDw/38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8BwAAAAwAAAAAAAAAAAAAAAAAAAA/'+
'APwBAAAAAAAAAAAAAAAAAAAAAP4B8D8AAAAAAAAAAAAAAAAAAAAA/wEA+A8AAAAAAAAAAAAAAAAA/wAA+P8/AAAAAAAAAAAAAAAA+P8fAAAAAAAAAAAAAAAA'+
'AAAAAAAA/h8AAAAAAAAAAAAAAAAAAADwAwDg//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4DwAAABgAAAAAAAAAAAAAAAAAAAB+APgDAAAAAAAAAAAAAAAA'+
'AAAAAPwB4D8AAAAAAAAAAAAAAAAAAAAA/gMA8B8AAAAAAAAAAAAAAAAA/gEA8P9/AAAAAAAAAAAAAAAA8P8/AAAAAAAAAAAAAAAAAAAAAAAA/j8AAAAAAAAA'+
'AAAAAAAAAADgBwDA//8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwHwAAADAAAAAAAAAAAAAAAAAAAAD8APAHAAAAAAAAAAAAAAAAAAAAAPwB4D8AAAAAAAAA'+
'AAAAAAAAAAAA/AcA4D8AAAAAAAAAAAAAAAAA/AMA4P//AAAAAAAAAAAAAAAA4P9/AAAAAAAAAAAAAAAAAAAAAAAA/H8AAAAAAAAAAAAAAAAAAADADwCA//8D'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgPwAAAGAAAAAAAAAAAAAAAAAAAAD4AeAPAAAAAAAAAAAAAAAAAAAAAPwD4H8AAAAAAAAAAAAAAAAAAAAA+A8AwH8A'+
'AAAAAAAAAAAAAAAA+AcAwP//AQAAAAAAAAAAAAAAwP//AAAAAAAAAAAAAAAAAAAAAAAA/P8AAAAAAAAAAAAAAAAAAACAHwAA//8HAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAADAfwAAAMAAAAAAAAAAAAAAAAAAAADwA8AfAAAAAAAAAAAAAAAAAAAAAPwDwP8AAAAAAAAAAAAAAAAAAAAA8B8AgP8AAAAAAAAAAAAAAAAA8A8A'+
'gP//AwAAAAAAAAAAAAAAgP//AQAAAAAAAAAAAAAAAAAAAAAA/P8BAAAAAAAAAAAAAAAAAAAAPwAA/v8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wAAAIAB'+
'AAAAAAAAAAAAAAAAAADgB4A/AAAAAAAAAAAAAAAAAAAAAPgDwP8BAAAAAAAAAAAAAAAAAAAA4D8AAP8BAAAAAAAAAAAAAAAA4B8AAP//BwAAAAAAAAAAAAAA'+
'AP//AwD8//////////8fAAD+//////8DAAAAAAAAAAAAAAAAAAAAfgAA/P8fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wEAAAADAAAAAAAAAAAAAAAAAADA'+
'DwB/AAAAAAAAAAAAAAAAAAAAAPgHwP8DAAAAAAAAAAAAAAAAAAAAwH8AAP4DAAAAAAAAAAAAAAAAwD8AAP7/DwAAAAAAAAAAAAAAAP7/BwD8//////////9/'+
'AAD+//////8HAAAAAAAAAAAAAAAAAAAA/AAA+P8/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gMAAAAGAAAAAAAAAAAAAAAAAACAHwD+AAAAAAAAAAAAAAAA'+
'AAAAAPgHwP8PAAAAAAAAAAAAAAAAAAAAgP8AAPwHAAAAAAAAAAAAAAAAgH8AAPz/HwAAAAAAAAAAAAAAAPz/DwD8////////////AQD+//////8PAAAAAAAA'+
'AAAAAAAAAAAA+AEA8P9/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AcAAAAMAAAAAAAAAAAAAAAAAAAAPwD8AQAAAAAAAAAAAAAAAAAAAPgHgP8PAAAAAAAA'+
'AAAAAAAAAAAAAP8BAPgPAAAAAAAAAAAAAAAAAP8AAPj/PwAAAAAAAAAAAAAAAPj/HwD8////////////BwD+//////8PAAAAAAAAAAAAAAAAAAAA+AMA4P//'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+A8AAAAYAAAAAAAAAAAAAAAAAAAAfgD4AwAAAAAAAAAAAAAAAAAAAPAHgP8fAAAAAAAAAAAAAAAAAAAAAP4DAPAf'+
'AAAAAAAAAAAAAAAAAP4BAPD/fwAAAAAAAAAAAAAAAPD/PwD4////////////DwD+//////8PAAAAAAAAAAAAAAAAAAD//wcAwP//AQAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAA8B8AAAAwAAAAAAAAAAAAAAAAAAAA/ADwBwAAAAAAAAAAAAAAAAAAAPAPgP8/AAAAAAAAAAAAAAAAAAAAAPwHAOA/AAAAAAAAAAAAAAAAAPwD'+
'AOD//wAAAAAAAAAAAAAAAOD/fwD4////////////PwD8//////8fAAAAAAAAAAAAAAAAAAD+/w8AgP//AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4D8AAABg'+
'AAAAAAAAAAAAAAAAAAAA+AHgDwAAAAAAAAAAAAAAAAAAAPAPgP9/AAAAAAAAAAAAAAAAAAAAAPgPAMB/AAAAAAAAAAAAAAAAAPgHAMD//wEAAAAAAAAAAAAA'+
'AMD//wDw////////////fwD4//////8/AAAAAAAAAAAAAAAAAAD8/x8AAP//BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwH8AAADAAAAAAAAAAAAAAAAAAAAA'+
'8APAHwAAAAAAAAAAAAAAAAAAAPAPAP//AAAAAAAAAAAAAAAAAAAAAPAfAID/AAAAAAAAAAAAAAAAAPAPAID//wMAAAAAAAAAAAAAAID//wHg////////////'+
'/wDw//////9/AAAAAAAAAAAAAAAAAAD4/z8AAP7/DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8AAACAAQAAAAAAAAAAAAAAAAAA4AeAPwAAAAAAAAAAAAAA'+
'AAAAAOAfAP//AQAAAAAAAAAAAAAAAAAAAOA/AAD/AQAAAAAAAAAAAAAAAOAfAAD//wcAAAAAAAAAAAAAAAD//wPA/////////////wHg////////AAAAAAAA'+
'AAAAAAAAAADw/38AAPz/HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8BAAAAAwAAAAAAAAAAAAAAAAAAwA8AfwAAAAAAAAAAAAAAAAAAAOAfAP//BwAAAAAA'+
'AAAAAAAAAAAAAMB/AAD+AwAAAAAAAAAAAAAAAMA/AAD+/w8AAAAAAAAAAAAAAAD+/weA/wEAAAD4AAAA/wPA//ABAAAAAAAAAAAAAAAAAAAAAADg//8AAPj/'+
'PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4DAAAABgAAAAAAAAAAAAAAAAAAgB8A/gAAAAAAAAAAAAAAAAAAAOAfAP7/HwAAAAAAAAAAAAAAAAAAAID/AAD8'+
'BwAAAAAAAAAAAAAAAIB/AAD8/x8AAAAAAAAAAAAAAAD8/w8A/wEAAAAAAAAA/AeA/8ABAAAAAAAAAAAAAAAAAAAAAADA//8BAPD/fwAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAPwHAAAADAAAAAAAAAAAAAAAAAAAAD8A/AEAAAAAAAAAAAAAAAAAAOAfAP7/PwAAAAAAAAAAAAAAAAAAAAD/AQD4HwAAAAAAAAAAAAAAAID/'+
'AAD4/z8AAAAAAAAAAAAAAAD4/x8A/gMAAAAAAAAA+A8A/4EDAAAAAAAAAAAAAAAAAAAAAACA//8DAOD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgPAAAA'+
'GAAAAAAAAAAAAAAAAAAAAH4A+AMAAAAAAAAAAAAAAAAAAMA/AHwAYAAAAAAAAAAAAAAAAAAAAAD+AwDwfwAAAAAAAAAAAAAAAID/AQDw/38AAAAAAAAAAAAA'+
'AADw/z8A/AcAAAAAAAAA8B8A/gMAAAAAAAAAAAAAAAAAAAAAAAAA//8HAMD//wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAfAAAAMAAAAAAAAAAAAAAAAAAA'+
'APwA8AcAAAAAAAAAAAAAAAAAAMA/AHwAgAAAAAAAAAAAAAAAAAAAAAD8BwDg/wAAAAAAAAAAAAAAAAD/AwDg//8AAAAAAAAAAAAAAADg/38A+A8AAAAAAAAA'+
'4D8A/AcAAAAAAAAAAAAAAAAAAAAAAAAA/v8PAID//wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOA/AAAAYAAAAAAAAAAAAAAAAAAAAPgB4A8AAAAAAAAAAAAA'+
'AAAAAIB/APgAAAEAAAAAAAAAAAAAAAAAAAD4DwDA/wEAAAAAAAAAAAAAAAD+BwDA//8BAAAAAAAAAAAAAADA//8A8B8AAAAAAAAAwH8A+A8AAAAAAAAAAAAA'+
'AAAAAAAAAAAA/P8fAAD//////////////////////z8AAAAAAAAAAMB/AAAAwAAAAAAAAAAAAAAAAAAAAPADwB8AAAAAAAAAAAAAAAAAAAD/APDhPwAAAAAA'+
'AAAAAAAAAAAAAADwHwCA/wMAAAAAAAAAAAAAAAD8DwCA//8DAAAAAAAAAAAAAACA//8B4D8AAAAAAAAAgP8A8B8AAAAAAAAAAAAAAAAAAAAAAAAA+P8/AAD+'+
'/////////////////////38AAAAAAAAAAID/AAAAgAEAAAAAAAAAAAAAAAAAAOAHgD8AAAAAAAAAAAAAAAAAAAD+AeDDfwAAAAAAAAAAAAAAAAAAAADgPwAA'+
'/wcAAAAAAAAAAAAAAAD4HwAA//8HAAAAAAAAAAAAAAAA//8DwH8AAAAAAAAAAP8B4D8AAAAAAAAAAAAAAAAAAAAAAAAA8P9/AAD8////////////////////'+
'//8AAAAAAAAAAAD/AwAAgAMAAAAAAAAAAAAAAAAAAMAPAH8AAAAAAAAAAAAAAAAAAAD8A8CH/wAAAAAAAAAAAAAAAAAAAADAfwAA/g8AAAAAAAAAAAAAAADw'+
'PwAA/v8PAAAAAAAAAAAAAAAA/v8HgP8AAAAAAAAAAP4DwH8AAAAAAAAAAAAAAAAAAAAAAAAA4P//AAD4//////////////////////8BAAAAAAAAAAD+HwAA'+
'wAcAAQAAAAAAAAAAAAAAAIAfAP4AAAAAAAAAAAAAAAAAAAD4B4AP/wEAAAAAAAAAAAAAAAAAAACA/wAA/B8AAAAAAAAAAAAAAADgfwAA/P8fAAAAAAAAAAAA'+
'AAAA/P8PAP8BAAAAAAAAAPwHgP8AAAAAAAAAAAAAAAAAAAAAAAAAwP////////////////////////////8DAAAAAAAAAAD8PwAAgB8AAwAAAAAAAAAAAAAA'+
'AAA/APwBAAAAAAAAAAAAAAAAAADwDwAf/gMAAAAAAAAAAAAAAAAAAAAA/wEA+D8AAAAAAAAAAAAAAADA/wAA+P8/AAAAAAAAAAAAAAAA+P8fAP4DAAAAAAAA'+
'APgPAP8BAAAAAAAAAAAAAAAAAAAAAAAAgP////////////////////////////8HAAAAAAAAAAD4fwAAAP//BwAAAAAAAAAAAAAAAAB+APgDAAAAAAAAAAAA'+
'AAAAAADgHwA+/AcAAAAAAAAAAAAAAAAAAAAA/gMA8H8AAAAAAAAAAAAAAACA/wEA8P9/AAAAAAAAAAAAAAAA8P8/APwHAAAAAAAAAPAfAP4DAAAAAAAAAAAA'+
'AAAAAAAAAAAAAP////////////////////////////8PAAAAAAAAAADw/wAAAP7/DwAAAAAAAAAAAAAAAAD8APAHAAAAAAAAAAAAAAAAAADAPwB8+N8AAAAA'+
'AAAAAAAAAAAAAAAA/AcA4P8AAAAAAAAAAAAAAAAA/wMA4P//AAAAAAAAAAAAAAAA4P9/APgPAAAAAAAAAOA/APwHAAAAAAAAAAAAAAAAAAAAAAAAAP7/////'+
'//////////////////////8fAAAAAAAAAADg/wEAAPz/HwAAAAAAAAAAAAAAAAD4AeAPAAAAAAAAAAAAAAAAAACAfwD48B8BAAAAAAAAAAAAAAAAAAAA+A8A'+
'wP8AAAAAAAAAAAAAAAAA/AcAwP//AQAAAAAAAAAAAAAAwP//APAfAAAAAAAAAMB/APgPAAAAAAAAAAAAAAAAAAAAAAAAAPz/////////////////////////'+
'//8/AAAAAAAAAADA/wMAAPjhPwAAAAAAAAAAAAAAAADwA8AfAAAAAAAAAAAAAAAAAAAA/wDw4T8CAAAAAAAAAAAAAAAAAAAA8B8AgP8AAAAAAAAAAAAAAAAA'+
'8A8AgP//AwAAAAAAAAAAAAAAgP//AeA/AAAAAAAAAID/APAfAAAAAAAAAAAAAAAAAAAAAAAAAPj///////////////////////////9/AAAAAAAAAACA/wcA'+
'APCBfwAAAAAAAAAAAAAAAADgB4A/AAAAAAAAAAAAAAAAAAAA/gHgw38EAAAAAAAAAAAAAAAAAAAA4D8AAP8BAAAAAAAAAAAAAAAA4B8AAP//BwAAAAAAAAAA'+
'AAAAAP//A8B/AAAAAAAAAAD/AeA/AAAAAAAAAAAAAAAAAAAAAAAAAPD/////////////////////////////AAAAAAAAAAAA/w8AAOAD/wAAAAAAAAAAAAAA'+
'AADADwB/AAAAAAAAAAAAAAAAAAAA/APAh/8IAAAAAAAAAAAAAAAAAAAAwH8AAP4DAAAAAAAAAAAAAAAAwD8AAP7/DwAAAAAAAAAAAAAAAP7/B4D/AAAAAAAA'+
'AAD+A8B/AAAAAAAAAAAAAAAAAAAAAAAAAOD/////////////////////////////AQAA/wMAAAAA/h8AAMAH/gEAAAAAAAAAAAAAAACAHwD+AAAAAAAAAAAA'+
'AAAAAAAA+AeAD/8RAAAAAAAAAAAAAAAAAAAAgP8AAPwHAAAAAAAAAAAAAAAAgH8AAPz/HwAAAAAAAAAAAAAAAPz/DwD/AQAAAAAAAAD8B4D/AAAAAAAAAAAA'+
'AAAAAAAAAAAAAMD//wEA8P//////////////////////BwAA/w8AAAAA/j8AAIAf/gMAAAAAAAAAAAAAAACAPwD8AQAAAAAAAAAAAAAAAAAA8A8AH/4jAAAA'+
'AAAAAAAAAAAAAAAAAP8BAPgPAAAAAAAAAAAAAAAAAP8AAPj/PwAAAAAAAAAAAAAAAPj/HwD+AwAAAAAAAAD4DwD/AQAAAAAAAAAAAAAAAAAAAAAAAID//wMA'+
'4P///////////////////////////////////38AAID//wMAAAAAAAAAAAAAAPD/fwD4AwAAAAAAAAAAAAAAAAAA4B8APvxHAAAAAAAAAAAAAAAAAAAAAP4D'+
'APAfAAAAAAAAAAAAAAAAAP4BAPD/fwAAAAAAAAAAAAAAAPD/PwD8BwAAAAAAAADwHwD+AwAAAAAAAAAAAAAAAAAAAAAAAAD//wcAgP//////////////////'+
'/////////////////38AAAD//wcAAAAAAAAAAAAAAOD//wDwBwAAAAAAAAAAAAAAAAAAwD8AfPiPAAAAAAAAAAAAAAAAAAAAAPwHAOA/AAAAAAAAAAAAAAAA'+
'APwDAOD//wAAAAAAAAAAAAAAAOD/fwD4DwAAAAAAAADgPwD8BwAAAAAAAAAAAAAAAAAAAAAAAAD+/w8AAP////////////////////////////////////8A'+
'AAD+/w8AAAAAAAAAAAAAAMD//wHgDwAAAAAAAAAAAAAAAAAAgH8A+PAfAQAAAAAAAAAAAAAAAAAAAPgPAMB/AAAAAAAAAAAAAAAAAPgHAMD//wEAAAAAAAAA'+
'AAAAAMD//wDwPwAAAAAAAADgfwD4DwAAAAAAAAAAAAAAAAAAAAAAAAD8/x8AAPz///////////////////////////////////8AAAD8/x8AAAAAAAAAAAAA'+
'AID//wPAHwAAAAAAAAAAAAAAAAAAAP8A8AEAAgAAAAAAAAAAAAAAAAAAAPAfAID/AAAAAAAAAAAAAAAAAPAPAID//wMAAAAAAAAAAAAAAID//wHgfwAAAAAA'+
'AADA/wDwHwAAAAAAAAAAAAAAAAAAAAAAAAD4/z8AAOD//////////////////////////////////38AAAB8AAAAAAAAAAAAAAAAAAAA8AeAPwAAAAAAAAAA'+
'AAAAAAAAAP4B4AMABAAAAAAAAAAAAAAAAAAAAOA/AAD/AQAAAAAAAAAAAAAAAOAfAAD//wcAAAAAAAAAAAAAAAD//wPA/wAAAAAAAACA/wHgPwAAAAAAAAAA'+
'AAAAAAAAAAAAAADw/38AAAD///////////////////////////////////8AAAB4AAAAAAAAAAAAAAAAAAAAwA8AfwAAAAAAAAD+//////////8DwAcACAAA'+
'AAAAAAAAAAAAAAAAAMB/AAD+AwAAAAAAAAAAAAAAAMA/AAD+/w8AAAAAAAAAAAAAAAD+/weA/wEAAAAAAAAA/wPAfwAAAAAAAAAAAAAAAAAAAAAAAADg//8A'+
'AAD+AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwBAADwAAAAAAAAAAAAAAAAAAAAgB8A/gAAAAAAAAD8//////////8HgB8AOAAAAAAAAAAAAAAAAAAAAID/'+
'AAD8BwAAAAAAAAAAAAAAAIB/AAD8/x8AAAAAAAAAAAAAAAD8/w8A/wMAAAAAAAAA/geA/wAAAAAAAAAAAAAAAAAAAAAAAADA//8BAAD8AwAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAPgDAADwAQAAAAAAAAAAAAAAAAAAAD8A/AEAAAAAAAD4//////////8HAP//////////fwAAAAAAAAAAAAD/AQD4DwAAAAAAAAAAAAAA'+
'AAD/AAD4/z8AAAAAAAAAAAAAAAD4/x8A/gcAAAAAAAAA/A8A/wEAAAAAAAAAAAAAAAAAAAAAAACA//8DAAD4BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAH'+
'AADgAwAAAAAAAAAAAAAAAAAAAH4A+AMAAAAAAADw//////////8PAPz//////////wAAAAAAAAAAAAD+AwDwHwAAAAAAAAAAAAAAAAD+AQDw/38AAAAAAAAA'+
'AAAAAADw/z8A/A8AAAAAAAAA+B8A/gMAAAAAAAAAAAAAAAAAAAAAAAAA//8HAADwDwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAPAADABwAAAAAAAAAAAAAA'+
'AAAAAPwA8AcAAAAAAADg//////////8PAPD//////////wEAAAAAAAAAAAD8BwDgPwAAAAAAAAAAAAAAAAD8AwDg//8AAAAAAAAAAAAAAADg/38A+B8AAAAA'+
'AAAA8D8A/AcAAAAAAAAAAAAAAAAAAAAAAAAA/v8PAADgHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAfAACADwAAAAAAAAAAAAAAAAAAAPgB4A8AAAAAAADA'+
'//////////8PAMD//////////wMAAAAAAAAAAAD4DwDAfwAAAAAAAAAAAAAAAAD4BwDA//8BAAAAAAAAAAAAAADA//8A8D8AAAAAAAAA4H8A+A8AAAAAAAAA'+
'AAAAAAAAAAAAAAAA/P8fAADAPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIA/AAAAHwAAAAAAAAAAAAAAAAAAAPADwB8AAAAAAACA//////////8PAAD/////'+
'/////wcAAAAAAAAAAADwHwCA/wAAAAAAAAAAAAAAAADwDwCA//8DAAAAAAAAAAAAAACA//8B4H8AAAAAAAAAwP8A8B8AAAAAAAAAAAAAAAAAAAAAAAAA+P8/'+
'AACAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/AAAAPgAAAAAAAAAAAAAAAAAAAOAHgD8AAAAAAAAA/wAAAAAAAAAAAAAAAAAAAAAAwA8AAAAAAAAAAADg'+
'PwAA/wEAAAAAAAAAAAAAAADgHwAA//8HAAAAAAAAAAAAAAAA//8DwP8AAAAAAAAAgP8B4D8AAAAAAAAAAAAAAAAAAAAAAAAA8P9/AAAA/wAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAD+AAAAfAAAAAAAAAAAAAAAAAAAAMAPAH8AAAAAAAAA/gEAAAAAAAAAAAAAAAAAAAAAgB8AAAAAAAAAAADAfwAA/gMAAAAAAAAAAAAA'+
'AADAPwAA/v8PAAAAAAAAAAAAAAAA/v8HgP8BAAAAAAAAAP8DwH8AAAAAAAAAAAAAAAAAAAAAAAAA4P//AAAA/gEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8'+
'AQAA+AAAAAAAAAAAAAAAAAAAAIAfAP4AAAAAAAAA/AMAAAAAAAAAAAAAAAAAAAAAAD8AAAAAAAAAAACA/wAA/AcAAAAAAAAAAAAAAACAfwAA/P8fAAAAAAAA'+
'AAAAAAAA/P8PAP8BAAAAAAAAAPwHgP8AAAAAAAAAAAAAAAAAAAAAAAAAwP//AQAA/AMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AwAA8AEAAAAAAAAAAAAA'+
'AAAAAAA/APwBAAAAAAAA+AcAAAAAAAAAAAAAAAAAAAAAAH4AAAAAAAAAAAAA/wEA+A8AAAAAAAAAAAAAAAAA/wAA+P8/AAAAAAAAAAAAAAAA+P8fAP4DAAAA'+
'AAAAAPgPAP8BAAAAAAAAAAAAAAAAAAAAAAAAgP//AwAA+AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwBwAA4AMAAAAAAAAAAAAAAAAAAAB+APgDAAAAAAAA'+
'8A8AAAAAAAAAAAAAAAAAAAAAAPwAAAAAAAAAAAAA/gMA8B8AAAAAAAAAAAAAAAAA/gEA8P9/AAAAAAAAAAAAAAAA8P8/APwHAAAAAAAAAPAfAP4DAAAAAAAA'+
'AAAAAAAAAAAAAAAAAP//BwAA8A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgDwAAwAcAAAAAAAAAAAAAAAAAAAD8APAHAAAAAAAA4B8AAAAAAAAAAAAAAAAA'+
'AAAAAPgBAAAAAAAAAAAA/AcA4D8AAAAAAAAAAAAAAAAA/AMA4P//AAAAAAAAAAAAAAAA4P9/APgPAAAAAAAAAOA/APwHAAAAAAAAAAAAAAAAAAAAAAAAAP7/'+
'DwAA4B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAHwAAgA8AAAAAAAAAAAAAAAAAAAD4AeAPAAAAAAAAwD8AAAAAAAAAAAAAAAAAAAAAAPADAAAAAAAAAAAA'+
'+A8AwH8AAAAAAAAAAAAAAAAA+AcAwP//AQAAAAAAAAAAAAAAwP//APAfAAAAAAAAAMB/APgPAAAAAAAAAAAAAAAAAAAAAAAAAPz/HwAAwD8AAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAACAPwAAAB8AAAAAAAAAAAAAAAAAAADwA8AfAAAAAAAAgH8AAAAAAAAAAAAAAAAAAAAAAOAHAAAAAAAAAAAA8B8AgP8AAAAAAAAAAAAA'+
'AAAA8A8AgP//AwAAAAAAAAAAAAAAgP//AeA/AAAAAAAAAID/APAfAAAAAAAAAAAAAAAAAAAAAAAAAPj/PwAAgH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'fwAAAD4AAAAAAAAAAAAAAAAAAADgB4A/AAAAAAAAAP8AAAAAAAAAAAAAAAAAAAAAAMAPAAAAAAAAAAAA4D8AAP8BAAAAAAAAAAAAAAAA4B8AAP//BwAAAAAA'+
'AAAAAAAAAP//A8B/AAAAAAAAAAD/AeA/AAAAAAAAAAAAAAAAAAAAAAAAAPD/fwAAAP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gAAAHwAAAAAAAAAAAAA'+
'AAAAAADADwB/AAAAAAAAAP4BAAAAAAAAAAAAAAAAAAAAAIAfAAAAAAAAAAAAwH8AAP4DAAAAAAAAAAAAAAAAwD8AAP7/DwAAAAAAAAAAAAAAAP7/B4D/AAAA'+
'AAAAAAD+A8B/AAAAAAAAAAAAAAAAAAAAAAAAAOD//wAAAP4BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AEAAPgAAAAAAAAAAAAAAAAAAACAHwD+AAAAAAAA'+
'APwDAAAAAAAAAAAAAAAAAAAAAAA/AAAAAAAAAAAAgP8AAPwHAAAAAAAAAAAAAAAAgH8AAPz/HwAAAAAAAAAAAAAAAPz/DwD/AQAAAAAAAAD8B4D/AAAAAAAA'+
'AAAAAAAAAAAAAAAAAMD//wEAAPwDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AMAAPABAAAAAAAAAAAAAAAAAAAAPwD8AQAAAAAAAPgHAAAAAAAAAAAAAAAA'+
'AAAAAAB+AAAAAAAAAAAAAP8BAPgPAAAAAAAAAAAAAAAAAP8AAPj/PwAAAAAAAAAAAAAAAPj/HwD+AwAAAAAAAAD4DwD/AQAAAAAAAAAAAAAAAAAAAAAAAID/'+
'/wMAAPz//////////////////////////////////x8AAOADAAAAAAAAAAAAAAAAAAAAfgD4AwAAAAAAAPAPAOD/////////////////AQD8AAAAAAAAAAAA'+
'AP4DAPAfAAAAAAAAAAAAAAAAAP4BAPD/fwAAAAAAAAAAAAAAAPD/PwD8BwAAAAAAAADwHwD+AwAAAAAAAAAAAAAAAAAAAAAAAAD//wcAAP//////////////'+
'//////////////////////8AAMAHAAAAAAAAAAAAAAAAAAAA/ADwBwAAAAAAAOAfAPj/////////////////DwD4AQAAAAAAAAAAAPwHAOA/AAAAAAAAAAAA'+
'AAAAAPwDAOD//wAAAAAAAAAAAAAAAOD/fwD4DwAAAAAAAADgPwD8BwAAAAAAAAAAAAAAAAAAAAAAAAD+/w8AAP//////////////////////////////////'+
'//8DAIAPAAAAAAAAAAAAAAAAAAAA+AHgDwAAAAAAAMA/APD/////////////////PwDwAwAAAAAAAAAAAPgPAMB/AAAAAAAAAAAAAAAAAPgHAMD//wEAAAAA'+
'AAAAAAAAAMD//wDwHwAAAAAAAADAfwD4DwAAAAAAAAAAAAAAAAAAAAAAAAD8/x8AAP7///////////////////////////////////8PAAAfAAAAAAAAAAAA'+
'AAAAAAAA8APAHwAAAAAAAIB/APD//////////////////wDgBwAAAAAAAAAAAPAfAID/AAAAAAAAAAAAAAAAAPAPAID//wMAAAAAAAAAAAAAAID//wHgPwAA'+
'AAAAAACA/wDwHwAAAAAAAAAAAAAAAAAAAAAAAAD4/z8AAP7///////////////////////////////////8/AAA+AAAAAAAAAAAAAAAAAAAA4AeAPwAAAAAA'+
'AAD/APD//////////////////wPAHwAAAAAAAAAAAPA/AAD/AQAAAAAAAAAAAAAAAOAfAAD//wcAAAAAAAAAAAAAAAD//wPAfwAAAAAAAAAA/wHgPwAAAAAA'+
'AAAAAAAAAAAAAAAAAADw/38AAPz///////////////////////////////////9/AAB8AAAAAAAAAAAAAAAAAAAAwA8AfwAAAAAAAAD+AeD/////////////'+
'/////weAPwAAAAAAAAAAAPB/AAD+AwAAAAAAAAAAAAAAAMA/AAD+/w8AAAAAAAAAAAAAAAD+/weA/wAAAAAAAAAA/gPAfwAAAAAAAAAAAAAAAAAAAAAAAADg'+
'//8AAPgBAAAAAOAfAAAAAAAAAIAfAAAAAOAHAAAAAAD+AAD4AAAAAAAAAAAAAAAAAAAAgB8A/gAAAAAAAAD8A8D//////////////////w8AfwAAAAAAAAAA'+
'AOD/AAD8BwAAAAAAAAAAAAAAAIB/AAD8/x8AAAAAAAAAAAAAAAD8/w8A/wEAAAAAAAAA/AeA/wAAAAAAAAAAAAAAAAAAAAAAAADA//////8BAAAAAIAfAAAA'+
'AAAAAAAeAAAAAIAHAAAAAAD4////AQAAAAAAAAAAAAAAAAAAAD8A/AEAAAAAAAD4B4D//////////////////x8A/gAAAAAAAAAAAMD/AQD4DwAAAAAAAAAA'+
'AAAAAAD/AAD4/z8AAAAAAAAAAAAAAAD4/x8A/gMAAAAAAAAA+A8A/wEAAAAAAAAAAAAAAAAAAAAAAACA//////8DAAAAAAA/AAAAAAAAAAA8AAAAAAAPAAAA'+
'AADw////AwAAAAAAAAAAAAAAAAAAAH4A+AMAAAAAAADwDwB/AAAAAAAAAAAAAAAAgD8A/AEAAAAAAAAAAID/AwDwHwAAAAAAAAAAAAAAAAD+AQDw/38AAAAA'+
'AAAAAAAAAADw/z8A/AcAAAAAAAAA8B8A/gMAAAAAAAAAAAAAAAAAAAAAAAAA//////8HAAAAAAB+AAAAAAAAAAB4/P///z8A///////j////BwAAAAAAAAAA'+
'AAAAAAAAAPwA8AcAAAAAAADgHwD+AAAAAAAAAAAAAAAAAH8A+AMAAAAAAAAAAAD+BwDgPwAAAAAAAAAAAAAAAAD8AwDg//8AAAAAAAAAAAAAAADg/38A+A8A'+
'AAAAAAAA4D8A/AcAAAAAAAAAAAAAAAAAAAAAAAAA/v////8PAAAAAAD8AAAAAAAAAADw+P///38A/v/////H////DwAAAAAAAAAAAAAAAAAAAPgB4A8AAAAA'+
'AADAPwD8AQAAAAAAAAAAAAAAAP4A8AMAAAAAAAAAAAD4DwDAfwAAAAAAAAAAAAAAAAD4BwDA//8BAAAAAAAAAAAAAADA//8A8B8AAAAAAAAAwH8A+A8AAAAA'+
'AAAAAAAAAAAAAAAAAAAA/P////8fAAAAAAD4AQAAAAAAAADg8f////8B/v////+P////HwAAAAAAAAAAAAAAAAAAAPADwB8AAAAAAACAfwD4AwAAAAAAAAAA'+
'AAAAAPwB4AcAAAAAAAAAAADwHwCA/wEAAAAAAAAAAAAAAAD4DwCA//8DAAAAAAAAAAAAAACA//8B4H8AAAAAAAAAgP8A8B8AAAAAAAAAAAAAAAAAAAAAAAAA'+
'+P////8/AAAAAADwAwAAAAAAAADA4/////////////8f////PwAAAAAAAAAAAAAAAAAAAOAHgD8AAAAAAAAA/wDwBwAAAAAAAAAAAAAAAPgDwA8AAAAAAAAA'+
'AADgPwAA//8HAAAAAAAAAAAAAPz/HwAA//8HAAAAAAAAAAAAAAAA//8DwP//AQAAAAAAAP8B4D8AAAAAAAAAAAAAAAAAAAAAAAAA8P////9/AAAAAADgBwAA'+
'AAAAAACAx/////////////8//v//fwAAAAAAAAAAAAAAAAAAAMAPAH8AAAAAAAAA/gHgDwAAAAAAAAAAAAAAAPAHgB8AAAAAAAAAAADAfwAA/v8PAAAAAAAA'+
'AAAAAPj/PwAA/v8PAAAAAAAAAAAAAAAA/v8HgP//AwAAAAAAAP4DwH8AAAAAAAAAAAAAAAAAAAAAAAAA4P//AAD4AAAAAADADwAAAAAAAAAAj///////////'+
'//9//AAA+AAAAAAAAAAAAAAAAAAAAIAfAP4AAAAAAAAA/APAHwAAAAAAAAAAAAAAAOAPAD8AAAAAAAAAAACA/wAA/P8fAAAAAAAAAAAAAPD/fwAA/P8fAAAA'+
'AAAAAAAAAAAA/P8PAP//BwAAAAAAAPwHgP8AAAAAAAAAAAAAAAAAAAAAAAAAwP//AQDwAQAAAACAHwAAAAAAAAAAHv//////////////+AEA8AEAAAAAAAAA'+
'AAAAAAAAAAA/APwBAAAAAAAA+AeAPwAAAAAAAAAAAAAAAMAfAH4AAAAAAAAAAAAA/wEA+P8/AAAAAAAAAAAAAOD//wAA+P8/AAAAAAAAAAAAAAAA+P8fAP7/'+
'DwAAAAAAAPgPAP8BAAAAAAAAAAAAAAAAAAAAAAAAgP//AwDgAwAAAAAAPwAAAAAAAAAAPP7/////////////8QMA4AMAAAAAAAAAAAAAAAAAAAB+APgDAAAA'+
'AAAA8A8AfwAAAAAAAAAAAAAAAIA/APwAAAAAAAAAAAAA/gMA8P9/AAAAAAAAAAAAAMD//wEA8P9/AAAAAAAAAAAAAAAA8P8/APz/HwAAAAAAAPAfAP4DAAAA'+
'AAAAAAAAAAAAAAAAAAAAAP//BwDABwAAAAAAfgAAAAAAAAAAePz/////////////4wcAwA8AAAAAAAAAAAAAAAAAAAD+APAHAAAAAAAA4B8A/gAAAAAAAAAA'+
'AAAAAAB/APgBAAAAAAAAAAAA/AcA4P//AAAAAAAAAAAAAAAA/gMA4P//AAAAAAAAAAAAAAAA4P9/APj/PwAAAAAAAOA/APwHAAAAAAAAAAAAAAAAAAAAAAAA'+
'AP7/DwCADwAAAAAA/AAAAAAAAAAA8Pj/////////////xw8AgH8AAAAAAAAAAAAAAAAAAAD8AeAPAAAAAAAAwD8A/AEAAAAAAAAAAAAAAAD+APADAAAAAAAA'+
'AAAA+A8AwP//AQAAAAAAAAAAAAAA+AcAwP//AQAAAAAAAAAAAAAAwP//APD/fwAAAAAAAMB/APgPAAAAAAAAAAAAAAAAAAAAAAAAAPz/HwAAHwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAD8jx8AAP8AAAAAAAAAAAAAAAAAAAD4A8AfAAAAAAAAgH8A+AMAAAAAAAAAAAAAAAD8AeAHAAAAAAAAAAAA8B8AgP//AwAAAAAA'+
'AAAAAAAA8A8AgP//AwAAAAAAAAAAAAAAgP//AeD//wAAAAAAAID/APAfAAAAAAAAAAAAAAAAAAAAAAAAAPj/PwAAPgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAD4Hz8AAP4BAAAAAAAAAAAAAAAAAADwB4D///////////8A8AcAAAAAAAAAAAAAAAD4A8APAAAAAAAAAAAA4D8AAP//BwAAAAAAAAAAAAAA4B8AAP//BwAA'+
'AAAAAAAAAAAAAP//A8D//wEAAAAAAAD/AeA/AAAAAAAAAAAAAAAAAAAAAAAAAPD/fwAAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwP34AAPwDAAAAAAAA'+
'AAAAAAAAAADgDwD///////////8A4A8AAAAAAAAAAAAAAADwB4AfAAAAAAAAAAAAwH8AAP7/DwAAAAAAAAAAAAAAwD8AAP7/DwAAAAAAAAAAAAAAAP7/B4D/'+
'/wMAAAAAAAD+A8B/AAAAAAAAAAAAAAAAAAAAAAAAAOD//wAA+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgf/wAAPgBAAAAAAAAAAAAAAAAAADAHwD+////'+
'//////8BwB8AAAAAAAAAAAAAAADgDwA/AAAAAAAAAAAAgP8AAPz/HwAAAAAAAAAAAAAAgH8AAPz/HwAAAAAAAAAAAAAAAPz/DwD//wcAAAAAAAD8B4D/AAAA'+
'AAAAAAAAAAAAAAAAAAAAAMD//wEA8AEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA//gBAPABAAAAAAAAAAAAAAAAAAAAPwD4//////////8BgD8AAAAAAAAA'+
'AAAAAADAHwB+AAAAAAAAAAAAAP8BAPj/PwAAAAAAAAAAAAAAAP8AAPj/PwAAAAAAAAAAAAAAAPj/HwD+/w8AAAAAAAD4DwD/AQAAAAAAAAAAAAAAAAAAAAAA'+
'AID//wMA4AMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA//EDAOADAAAAAAAAAAAAAAAAAAAAfgDg//////////8DAH8AAAAAAAAAAAAAAACAPwD8AAAAAAAA'+
'AAAAAP4DAPA/AAAAAAAAAAAAAAAAAP4BAPD/fwAAAAAAAAAAAAAAAPD/PwD8/x8AAAAAAADwHwD+AwAAAAAAAAAAAAAAAAAAAAAAAAD//wcAwAcAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAA/+MHAMAHAAAAAAAAAAAAAAAAAAAA/ACA//////////8DAP4AAAAAAAAAAAAAAAAAfwD4AQAAAAAAAAAAAPwHAOA/AAAAAAAA'+
'AAAAAAAAAPwDAOD//wAAAAAAAAAAAAAAAOD/fwD4/z8AAAAAAADgPwD8BwAAAAAAAAAAAAAAAAAAAAAAAAD+/w8AgA8AAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAA/scPAIAPAAAAAAAAAAAAAAAAAAAA+AEA/v////////8DAPwBAAAAAAAAAAAAAAAA/gDwAwAAAAAAAAAAAPgPAMB/AAAAAAAAAAAAAAAAAPgHAMD//wEA'+
'AAAAAAAAAAAAAMD//wDw/38AAAAAAADAfwD4DwAAAAAAAAAAAAAAAAAAAAAAAAD8/x8AAB8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/I8fAAAfAAAAAAAA'+
'AAAAAAAAAAAA8AMAAAAAAAAAAAAAAPgDAAAAAAAAAAAAAAAA+APADwAAAAAAAAAAAPgfAID/AAAAAAAAAAAAAAAAAPAPAID//wMAAAAAAAAAAAAAAID//wHg'+
'//8AAAAAAACA/wDwHwAAAAAAAAAAAAAAAAAAAAAAAAD4/z8AAD4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+B8/AAA+AAAAAAAAAAAAAAAAAAAA4AcAAAAA'+
'AAAAAAAAAPAHAAAAAAAAAAAAAAAA8AeAHwAAAAAAAAAAAPg/AAD/AQAAAAAAAAAAAAAAAOAfAAD//wcAAAAAAAAAAAAAAAD//wPA//8BAAAAAAAA/wHgPwAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAH8AAHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8D9+AAB8AAAAAAAAAAAAAAAAAAAAwA8AAAAAAAAAAAAAAOAPAAAAAAAA'+
'AAAAAAAAwB8AfgAAAAAAAAAAAPB/AAD+AwAAAAAAAAAAAAAAAMA/AAD+/w8AAAAAAAAAAAAAAAD+/weA//8DAAAAAAAA/gPAfwAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAPwAAPgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4H/8AAD4AAAAAAAAAAAAAAAAAAAAgB8AAAAAAAAAAAAAAMAfAAAAAAAAAAAAAAAAgH8A/AAAAAAA'+
'AAAAAOD/AAD8BwAAAAAAAAAAAAAAAIB/AAD8/x8AAAAAAAAAAAAAAAD8/w8A//8HAAAAAAAA/AeA/wAAAAAAAAAAAAAAAAAAAAAAAAAAAPgBAPABAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAwP/4AQDwAQAAAAAAAAAAAAAAAAAAAD8AAAAAAAAAAAAAAIA/AAAAAAAAAAAAAAAAAP4A8AMAAAAAAAAAAMD/AQD4DwAAAAAA'+
'AAAAAAAAAAD/AAD4/z8AAAAAAAAAAAAAAAD4/x8A/v8PAAAAAAAA/A8A/wEAAAAAAAAAAAAAAAAAAAAAAAAAAPADAOADAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAgP/xAwDgAwAAAAAAAAAAAAAAAAAAAH4AAAAAAAAAAAAAAAB/AAAAAAAAAAAAAAAAAPgDwA8AAAAAAAAAAID/AwDwHwAAAAAAAAAAAAAAAAD+AQDw/38A'+
'AAAAAAAAAAAAAADw/z8A/P8fAAAAAAAA+B8A/gMAAAAAAAAAAAAAAAAAAAAAAAAAAOAHAMAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/jBwDABwAAAAAA'+
'AAAAAAAAAAAAAPwAAAAAAAAAAAAAAAD+AAAAAAAAAAAAAAAAAPAPgB8AAAAAAAAAAAD/BwDgPwAAAAAAAAAAAAAAAAD8AwDg//8AAAAAAAAAAAAAAADg/38A'+
'+P8/AAAAAAAA8D8A/AcAAAAAAAAAAAAAAAAAAAAAAAAAAMAPAIAPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP7HDwCADwAAAAAAAAAAAAAAAAAAAPgBAAAA'+
'AAAAAAAAAAD8AQAAAAAAAAAAAAAAAMA/AH4AAAAAAAAAAAD+DwDAfwAAAAAAAAAAAAAAAAD4BwDA//8BAAAAAAAAAAAAAADA//8A8P9/AAAAAAAA4H8A+A8A'+
'AAAAAAAAAAAAAAAAAAAAAAAAAIAfAAAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPyPHwAAHwAAAAAAAAAAAAAAAAAAAPADAAAAAAAAAAAAAAD4AwAAAAAA'+
'AAAAAAAAAAB/APgAAAAAAAAAAAD8HwCA/wAAAAAAAAAAAAAAAADwDwCA//8DAAAAAAAAAAAAAACA//8B4P//AAAAAAAAwP8A8B8AAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAA/AAA+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgfPwAAPgAAAAAAAAAAAAAAAAAAAOAHAAAAAAAAAAAAAADwBwAAAAAAAAAAAAAAAAD8AeADAAAA'+
'AAAAAAD4PwAA/wEAAAAAAAAAAAAAAADgHwAA//8HAAAAAAAAAAAAAAAA//8DwP//AQAAAAAAgP8B4D8AAAAAAAAAAAAAAAAAAAAAAAAAAAB+AAB8AAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAPA/fgAAfAAAAAAAAAAAAAAAAAAAAMAPAAAAAAAAAAAAAADgDwAAAAAAAAAAAAAAAAD4B8APAAAAAAAAAADwfwAA/gMAAAAA'+
'AAAAAAAAAADAPwAA/v8PAAAAAAAAAAAAAAAA/v8HgP//AwAAAAAAAP8DwH8AAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAD4AAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAOB//AAA+AAAAAAAAAAAAAAAAAAAAIAfAAAAAAAAAAAAAADAHwAAAAAAAAAAAAAAAADgDwA/AAAAAAAAAADg/wAA/AcAAAAAAAAAAAAAAACAfwAA/P8f'+
'AAAAAAAAAAAAAAAA/P8PAP//BwAAAAAAAP4HgP8AAAAAAAAAAAAAAAAAAAAAAAAAAAD4AQDwAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/+AEA8AEAAAAA'+
'AAAAAAAAAAAAAAD/////////////HwCAPwAAAAAAAAAAAAAAAACAPwB8AAAAAAAAAADA/wEA+A8AAAAAAAAAAAAAAACA/wAA+P8/AAAAAAAAAAAAAAAA+P8f'+
'AP7/DwAAAAAAAPwPAP8BAAAAAAAAAAAAAAAAAAAAAAAAAADwAwDgAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/8QMA4AMAAAAAAAAAAAAAAAAAAAD+////'+
'/////////wEAfwAAAAAAAAAAAAAAAAAA/gDwAQAAAAAAAACA/wMA8B8AAAAAAAAAAAAAAAAA/wEA8P9/AAAAAAAAAAAAAAAA8P8/APz/HwAAAAAAAPgfAP4D'+
'AAAAAAAAAAAAAAAAAAAAAAAAAADgBwDABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/4wcAwAcAAAAAAAAAAAAAAAAAAAD8/////////////wcA/gAAAAAA'+
'AAAAAAAAAAAA/AHgBwAAAAAAAAAA/wcA4D8AAAAAAAAAAAAAAAAA/gMA4P//AAAAAAAAAAAAAAAA4P9/APj/PwAAAAAAAPA/APwHAAAAAAAAAAAAAAAAAAAA'+
'AAAAAADADwCADwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+xw8AgA8AAAAAAAAAAAAAAAAAAAD4/////////////w8A/AEAAAAAAAAAAAAAAAAA8AeAHwAA'+
'AAAAAAAA/g8AwH8AAAAAAAAAAAAAAAAA/AcAwP//AQAAAAAAAAAAAAAAwP//APD/fwAAAAAAAOB/APgPAAAAAAAAAAAAAAAAAAAAAAAAAACAHwAAHwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAD8jx8AAB8AAAAAAAAAAAAAAAAAAADw/////////////z8A+AMAAAAAAAAAAAAAAAAAwB8APgAAAAAAAAAA/B8AgP8AAAAA'+
'AAAAAAAAAAAA+A8AgP//AwAAAAAAAAAAAAAAgP//AeD//wAAAAAAAID/APAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPgAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAD4Hz8AAD4AAAAAAAAAAAAAAAAAAADg/////////////38A8AcAAAAAAAAAAAAAAAAAgH8A/AAAAAAAAAAA+D8AAP8BAAAAAAAAAAAAAAAA4B8AAP//'+
'BwAAAAAAAAAAAAAAAP//A8D//wEAAAAAAAD/AeA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAfgAAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwD34AAHwAAAAA'+
'AAAAAAAAAAAAAADABwAAAAAAAAAAAPwA4A8AAAAAAAAAAAAAAAAAAP4A8AMAAAAAAAAA8H8AAP4HAAAAAAAAAAAAAAAAwD8AAP7/DwAAAAAAAAAAAAAAAP7/'+
'B4D//wMAAAAAAAD+A8B/AAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAA+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgD/wAAPgAAAAAAAAAAAAAAAAAAACABwAA'+
'AAAAAAAAAPADwB8AAAAAAAAAAAAAAAAAAPgDwA8AAAAAAAAA4P8AAPwPAAAAAAAAAAAAAAAAgH8AAPz/HwAAAAAAAAAAAAAAAPz/DwD//wcAAAAAAAD8B4D/'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAA+AEA8AEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAH/wBAPABAAAAAAAAAAAAAAAAAAAADwAAAAAAAAAAAOAHgD8AAAAA'+
'AAAAAAAAAAAAAOAPAB8AAAAAAAAfwP8BAPgfAAAAAAAAAAAAAAAAAP8AAPj//z8AAAAAAAAAAAAAAPj/HwD+/w8AAAAAAAD4DwD/AQAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA8AMA4AMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAP/4DAOADAAAAAAAAAAAAAAAAAAAAHgAAAAAAAAAAAMAPAH8AAAAAAAAAAAAAAAAAAMAfAH4A'+
'AAAAAAA+gP8DAPA/AAAAAAAAAAAAAAAAAP4BAPD//38AAAAAAAAAAAAAAPD/PwD8/x8AAAAAAADwHwD+AwAAAAAAAAAAAAAAAAAAAAAAAAAA4AcAwAcAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAf/wHAMAHAAAAAAAAAAAAAAAAAAAAPAAAAAAAAAAAAIAfAP4AAAAAAAAAAAAAAAAAAAB/APgBAAAAAAB8AP8HAOB/AAAA'+
'AAAAAAAAAAAAAPwDAOD///8AAAAAAAAAAAAAAOD/fwD4/z8AAAAAAADgPwD8BwAAAAAAAAAAAAAAAAAAAAAAAAAAwA8AgA8AAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA/vgPAIAPAAAAAAAAAAAAAAAAAAAAeAAAAAAAAAAAAAA/APwBAAAAAAAAAAAAAAAAAAD+APADAAAAAAD4AP4PAMD/AAAAAAAAAAAAAAAAAPgHAMD/'+
'//8BAAAAAAAAAAAAAMD//wDw/38AAAAAAADAfwD4DwAAAAAAAAAAAAAAAAAAAAAAAAAAgB8AAB8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/PEfAAAfAAAA'+
'AAAAAAAAAAAAAAAA8AAAAAAAAAAAAAB+APgDAAAAAAAAAAAAAAAAAAD8AeAHAAAAAADwAfwfAID/AAAAAAAAAAAAAAAAAPAPAID///8DAAAAAAAAAAAAAID/'+
'/wHg//8AAAAAAACA/wDwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAD4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+OM/AAA+AAAAAAAAAAAAAAAAAAAA4AEA'+
'AAAAAAAAAAD8APAHAAAAAAAAAAAAAAAAAAD4A8APAAAAAADgA/g/AAD/AQAAAAAAAAAAAAAAAOAfAAD///8HAAAAAAAAAAAAAAD//wPA//8BAAAAAAAA/wHg'+
'PwAAAAAAAAAAAAAAAAAAAAAAAAAAAH8AAHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8Md/AAB8AAAAAAAAAAAAAAAAAAAAwAMAAAAAAAAAAAD4AeAPAAAA'+
'AAAAAAAAAAAAAADwB4AfAAAAAADAB/B/AAD+AwAAAAAAAAAAAAAAAMA/AAD+//8PAAAAAAAAAAAAAAD+/weA//8DAAAAAAAA/gPAfwAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAP4AAPgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4I//AAD4AAAAAAAAAAAAAAAAAAAAgAcAAAAAAAAAAADwA8AfAAAAAAAAAAAAAAAAAADgDwA/'+
'AAAAAACAD+D/AAD8BwAAAAAAAAAAAAAAAIB/AAD8//8fAAAAAAAAAAAAAAD8/w8A//8HAAAAAAAA/AeA/wAAAAAAAAAAAAAAAAAAAAAAAAAAAPwBAPABAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAwB//AQDwAQAAAAAAAAAAAAAAAAAAAA8AAAAAAAAAAADgB4A/AAAAAAAAAAAAAAAAAADAHwB+AAAAAAAAH8D/AQD4DwAA'+
'AAAAAAAAAAAAAAD/AAD4//8/AAAAAAAAAAAAAAD4/x8A/v8PAAAAAAAA+A8A/wEAAAAAAAAAAAAAAAAAAAAAAAAAAPgDAOADAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAgD/+AwDgAwAAAAAAAAAAAAAAAAAAAB4AAAAAAAAAAADADwB/AAAAAAAAAAAAAAAAAACAPwD8AAAAAAAA/v//AwDwHwAAAAAAAAAAAAAAAAD+AQDw'+
'//9/AAAAAAAAAAAAAADw/z8A/P8fAAAAAAAA8B8A/gMAAAAAAAAAAAAAAAAAAAAAAAAAAPAHAMAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH/8BwDABwAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAHwD+AAAAAAAAAAAAAAAAAAAAfwD4AQAAAAAA/P//BwDgPwAAAAAAAAAAAAAAAAD8AwDg////AAAAAAAAAAAAAADg'+
'/38A+P8/AAAAAAAA4D8A/AcAAAAAAAAAAAAAAAAAAAAAAAAAAOAPAIAPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP7gDwCADwAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAPwD8AQAAAAAAAAAAAAAAAAAA/gDwAwAAAAAA+P//DwDAfwAAAAAAAAAAAAAAAAD4BwDA////AQAAAAAAAAAAAADA//8A8P9/AAAAAAAAwH8A'+
'+A8AAAAAAAAAAAAAAAAAAAAAAAAAAMAfAAAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPyBHwAAHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfgD4AwAA'+
'AAAAAAAAAAAAAAAA/AHgBwAAAAAA8P//HwCA/wAAAAAAAAAAAAAAAADwDwCA////AwAAAAAAAAAAAACA//8B4P//AAAAAAAAgP8A8B8AAAAAAAAAAAAAAAAA'+
'AAAAAAAAAIA/AAA+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgHPwAAPgAAAAAAAAAAAID/AwAAAOABAAAAAAAAAAAA/ADwBwAAAAAAAAAAAAAAAAAA+APA'+
'DwAAAAAA8P//PwAA/wEAAAAAAAAAAAAAAADgHwAA////BwAAAAAAAAAAAAAA//8DwP//AQAAAAAAAP8B4D8AAAAAAAAAAAAAAAAAAAAAAAAAAAB/AAB8AAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAPA/fgAAfAAAAAAAAAAAAAD/BwAAAMADAAAAAAAAAAAA+AHgDwAAAAAAAAAAAAAAAAAA8AeAHwAAAP7/////PwAA/gMA'+
'AAAAAAAAAAAAAADAPwAA/v//BwAAAAAAAAAAAAAA/v8HgP//AwAAAAAAAP4DwH8AAAAAAAAAAAAAAAAAAAAAAAAAAAD+AAD4AAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAOB//AAA+AAAAAAAAAAAAAD+DwAAAIAHAAAAAAAAAAAA8APAHwAAAAAAAAAAAAAAAAAA4A8APwAAAP7/////fwAA/AcAAAAAAAAAAAAAAACAfwAA'+
'+P//BwAAAAAAAAAAAAAA/P8HAP//BwAAAAAAAPwHgP8AAAAAAAAAAAAAAAAAAAAAAAAAAAD8AQDwAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/+AEA8AEA'+
'AAAAAAAAAAD8HwAAAAAPAAAAAAAAAAAA4AeAPwAAAAAAAAAAAAAAAAAAwB8AfgAAAP7/////fwAA+A8AAAAAAAAAAAAAAAAA/wAA8P//HwAAAAAAAAAAAAAA'+
'/P8PAP7/DwAAAAAAAPwPAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAD4AwDgAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/8QMA4AMAAAAAAAAAAAD4PwAAAAAe'+
'AAAAAAAAAAAAwA8AfwAAAAAAAAAAAAAAAAAAgD8A/AAAAP7//////wAA8B8AAAAAAAAAAAAAAAAA/gEAwP////////////////////8PAPz/HwAAAAAA/P8f'+
'AP4DAAAAAAAAAAAAAAAAAAAAAAAAAADgBwDABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/4wcAwAcAAAAAAAAAAADwfwAAAAA8AAAAAAAAAAAAgB8A/gAA'+
'AAAAAAAAAAAAAAAAAH8A+AEAAP//////fwAA4D8AAAAAAAAAAAAAAAAA/gMAAP7///////////////////8HAPj/PwAAAAAA+P8/APwHAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+xw8AgA8AAAAAAAAAAADg/wAAAAB4AAAAAAAAAAAAAD8A/AEAAAAAAAAAAAAAAAAAAP4A'+
'8AcAAP8AAAAAAAAAwH8AAAAAAAAAAAAAAAD//wcAAAAAAAAAAAAAAAAAAAAAAAAAAPD/fwAAAAAA8P9/APgPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8jx8AAB8AAAAAAAAAAADA/wEAAADwAAAAAAAAAAAAAH4A+AMAAAAAAAAAAAAAAAAAAPwBwP////8AAAAAAAAAgP8A'+
'AAAAAAAAAAAAAAD+/w8AAAAAAAAAAAAAAAAAAAAAAAAAAOD//wAAAAAA4P//APAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAD4Hz8AAD4AAAAAAAAAAACA/wMAAADgAQAAAAAAAAAAAPwA8AcAAAAAAAAAAAAAAAAAAPgDgP////8BAAAAAAAAAP8BAAAAAAAAAAAAAAD8/x8A'+
'AAAAAAAAAAAAAAAAAAAAAAAAAMD//wEAAAAAwP//AeA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwP34AAHwA'+
'AAAAAAAAAAAA/wcAAADAAwAAAAAAAAAAAPgB4A8AAAAAAAAAAAAAAAAAAPAHAP////8BAAAAAAAAAP4DAAAAAAAAAAAAAAD4/z8AAAAAAAAAAAAAAAAAAAAA'+
'AAAAAID//wMAAAAAgP//A8B/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgf/wAAPgAAAAAAAAAAAAA/g8AAACA'+
'BwAAAAAAAAAAAPgDwB8AAAAAAAAAAAAAAAAAAOAPAPz///8BAAAAAAAAAPwHAAAAAAAAAAAAAADw/38AAAAAAAAAAAAAAAAAAAAAAAAAAAD//wcAAAAAAP//'+
'B4D/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA//gBAPABAAAAAAAcAAAA/B8AAAAADwAAAAAAAAAAAPAHgD8A'+
'AAAAAAAAAAAAAAAAAMAfAPD///8BAAAAAAAAAPgfAAAAAAAAAAAAAADg//8AAAAAAAAAAAAAAAAAAAAAAAAAAAD+/w8AAAAAAP7/DwD/AQAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA//EDAOADAAAAAAA4AAAA+D8AAAAAHgAAAAAAAAAAAOAPAH8AAAAAAAAAAAAAAAAAAIA/'+
'AAD///8BAAAAAAAAAPD/fwAAAAAAAAAAAADA//8BAAAAAAAAAAAAAAAAAAAAAAAAAAD8/x8AAAAAAPz/HwD+AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/+MHAMAHAAAAAAD4AAAA+P8AAAAAfgAAAAAAAAAAAMAfAP4AAAAAAAAAAAAAAAAAAAB/AAAAAAAAAAAAAAAAAOD/'+
'/wAAAAAAAAAAAACA//8DAAAAAAAAAAAAAAAAAAAAAAAAAAD4/z8AAAAAAPj/PwD8BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAA/scPAIAPAAAAAAD8////////////////PwAAAAAAAIA/APwBAAAAAAAAAAAAAAAAAAD+AAAAAAAAAAAAAAAAAMD//wEAAAAAAAAAAAAA//8H'+
'AAAAAAAAAAAAAAAAAAAAAAAAAADwPwAAAAAAAADgfwD4DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/I8fAAAf'+
'AAAAAAD4////////////////fwAAAAAAAAB+APgDAAAAAAAAAAAAAAAAAAD8AQAAAAAAAAAAAAAAAID//wMAAAAAAAAAAAAA/v8PAAAAAAAAAAAAAAAAAAAA'+
'AAAAAADgPwAAAAAAAACA/wDwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+B8/AAA+AAAAAAD4////////////'+
'/////wAAAAAAAAD8APAHAAAAAAAAAAAAAAAAAAD4AwAAAAAAAAAAAAAAAAD/AwAAAAAAAAAAAAAAAPAfAAAAAAAAAAAAAAAAAAAAAAAAAADAfwAAAAAAAAAA'+
'/wHgPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8D9+AAB8AAAAAAD+////////////////AAAAAAAAAAD4AeAP'+
'AAAAAAAAAAAAAAAAAADwBwAAAAAAAAAAAAAAAAD+AwAAAAAAAAAAAAAAAMA/AAAAAAAAAAAAAAAAAAAAAAAAAACA/wAAAAAAAAAA/gPAfwAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4H/8AAD4AAAAAAD8////////////////AAAAAAAAAADwA8AfAAAAAAAAAAAAAAAAAADg'+
'DwAAAAAAAAAAAAAAAAD8BwAAAAAAAAAAAAAAAIB/AAAAAMD/////////////////PwAA/wEAAAAAAAAA/AeA/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP/4AQDwAQAAAAD4fwAAAAAAAPgDAAD4AQAAAAAAAADgB4A/AAAAAAAAAAAAAAAAAADAHwAAAAAAAAAAAAAAAAD4'+
'DwAAAAAAAAAAAAAAAAD/AAAAAMD//////////////////wEA/gMAAAAAAAAA+A8A/wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAgP/xAwDgAwAAAADw/wAAAAAAAPAHAADwAwAAAAAAAADADwB/AAAAAAAAAAAAAAAAAACAPwAAAAAAAAAAAAAAAADwHwAAAAAAAAAAAAAAAAD+'+
'AQAAAMD//////////////////w8A/AcAAAAAAAAA8B8A/gMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/jBwDA'+
'BwAAAAAA/wEAAAAAAOAPAADgBwAAAAAAAACAHwD+AAAAAAAAAAAAAAAAAAAAfwAAAAAAAAAAAAAAAADgPwAAAAAAAAAAAAAAAAD8AwAAAMB/AAAAAAAAAAAA'+
'AADw/z8A+A8AAAAAAAAA4D8A/AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP7HDwCADwAAAAAA/AMAAAAAAMAf'+
'AADADwAAAAAAAAAAPwD8AQAAAAAAAAAAAAAAAAAA/gAAAAAAAAAAAAAAAADAfwAAAAAAAAAAAAAAAAD4BwAAAMB/AAAAAAAAAAAAAADA//8A8B8AAAAAAAAA'+
'wH8A+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPyPHwAAHwAAAAAA+AcAAAAAAIA/AACAHwAAAAAAAAAAfgD4'+
'AwAAAAAAAAAAAAAAAAAA/AEAAAAAAAAAAAAAAACA/wAAAAAAAAAAAAAAAADwDwAAAMD/AQAAAAAAAAAAAACA//8B4D8AAAAAAAAAgP8A8D8AAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgfPwAAPgAAAAAA8A8AAAAAAAB/AAAAPwAAAAAAAAAA/ADwBwAAAAAAAAAAAAAAAAAA'+
'+AMAAAAAAAAAAAAAAAAA/wEAAAAAAAAAAAAAAADgHwAAAMD/BwAAAAAAAAAAAAAA//8DwH8AAAAAAAAAAP8B4P//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPA/fgAAfAAAAAAA4B8AAAAAAAD+AAAAfgAAAAAAAAAA+AHgDwAAAAAAAAAAAAAAAAAA8AcA8P//////////BwAA'+
'/gMAAAAAAAAAAAAAAADAPwAA4P//DwAAAAAAAAAAAAAA/v8HgP8AAAAAAAAAAP4DwP//AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAOB//AAA+AAAAAAAwD8AAAAAAAD8AQAA/AAAAAAAAAAA8APAHwAAAAAAAAAAAAAAAAAA4A8A+P//////////HwAA/AcAAAAAAAAAAAAAAACA'+
'fwAA4P//HwAAAAAAAAAAAAAA/P8PAP8BAAAAAAAAAPwHgP//AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/+AEA'+
'8AEAAAAAgH8AAAAAAAD4AwAA+AEAAAAAAAAA4AeAPwAAAAAAAAAAAAAAAAAAwB8A+P//////////fwAA+A8AAAAAAAAAAAAAAAAA/wAA4P//PwAAAAAAAAAA'+
'AAAA+P8fAP4DAAAAAAAAAPgPAP//BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/8QMA4AMAAAAAAP8AAAAAAADw'+
'BwAA8AMAAAAAAAAAwA8AfwAAAAAAAAAAAAAAAAAAgD8A8P///////////wEA8B8AAAAAAAAAAAAAAAAA/gEA4P//fwAAAAAAAAAAAAAA8P8/APwHAAAAAAAA'+
'APAfAP7/DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/4wcAwA8AAAAAAP8BAAAAAADgDwAA4AcAAAAAAAAAgB8A'+
'/gAAAAAAAAAAAAAAAAAAAH8A8P///////8H//wMA4D8AAAAAAAAAAAAAAAAA/AMA4P///wAAAAAAAAAAAAAAAPB/APgPAAAAAAAAAOA/APz/HwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+xw8AgP//AwCA//8DAAAAAADAHwAAwA8AAAAAAAAAAD8A/AEAAAAAAAAAAAAAAAAA'+
'AP4A4P///////4P//w8AwH8AAAAAAAAAAAAAAAAA+AcAwP///wEAAAAAAAAAAAAAAOD/APAfAAAAAAAAAMB/APj/PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8jx8AAP//BwAA//8HAAAAAACAPwAAgB8AAAAAAAAAAH4A+AMAAAAAAAAAAAAAAAAAAPwB4A8AAAAAAAAA+B8A'+
'gP8AAAAAAAAAAAAAAAAA8A8AgP///wMAAAAAAAAAAAAAAMD/AeA/AAAAAAAAAID/APD/fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAD4Hz8AAP7/DwAA/v8PAAAAAAAAfwAAAD8AAAAAAAAAAPwA8AcAAAAAAAAAAAAAAAAAAPgDwA8AAAAAAAAA4D8AAP8BAAAAAAAAAAAAAAAA'+
'4B8AAP///wcAAAAAAAAAAAAAAID/A8B/AAAAAAAAAAD/AeD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwP34A'+
'APz/HwAA/P8fAAAAAAAA/gAAAH4AAAAAAAAAAPgB4A8AAAAAAAAAAAAAAAAAAPAHgB8AAAAAAAAAwH8AAP4DAAAAAAAAAAAAAAAAwD8AAP7//w8AAAAAAAAA'+
'AAAAAAD/B4D/AAAAAAAAAAD/A8D//wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgf/wAAPgBAAAAAAAAAAAAAAAA'+
'/AEAAPwAAAAAAAAAAPADwB8AAAAAAAAAAAAAAAAAAOAPAD8AAAAAAAAAgP8AAPwHAAAAAAAAAAAAAAAAgH8AAPz//x8AAAAAAAAAAAAAAAD+DwD/AQAAAAAA'+
'AID/B4D//wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA//gBAPABAAAAAAAAAAAAAAAA+AMAAPgBAAAAAAAAAOAH'+
'gD8AAAAAAAAAAAAAAAAAAMAfAH4AAAAAAAAAAP8BAPgfAAAAAAAAAAAAAAAAgP8AAPj//z8AAAAAAAAAAAAAAAD8HwD+AwAAAAAAAAD/DwD//wcAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA//EDAOADAAAAAAAAAAAAAAAA8AcAAPAHAAAAAAAAAOAPAH8AAAAAAAAAAAAAAAAA'+
'AIA/APwAAAAAAAAAAP4DAPA/AAAAAAAAAAAAAAAAgP8BAPD//38AAAAAAAAAAAAAAAD4PwD8BwAAAAAAAAD+HwD+/w8AAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/+MHAMAHAAAAAAAAAAAAAAAA4A8AAOD//wAAAADg//8fAP4AAAAAAAAAAAAAAAAAAAB/APgBAAAAAAAAAPwH'+
'AOB/AAAAAAAAAAAAAAAAAP8DAOD///8AAAAAAAAAAAAAAADwfwD4DwAAAAAAAAD8PwD8/x8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAA/scPAIAPAAAAAAAA+P///////38AAMD//wEAAADA//8/APwBAAAAAAAAAAAAAAAAAAD+APADAAAAAAAAAPgPAMD/AAAAAAAAAAAAAAAA'+
'APwHAMD///8AAAAAAAAAAAAAAADg/wDwHwAAAAAAAAD4fwD4/z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/I8f'+
'AAAfAAAAAAAA8P////////8DAID//wMAAACA//8/APgDAAAAAAAAAAAAAAAAAAD8AeAHAAAAAAAAAPAfAID/AAAAAAAAAAAAAAAAAPAPAID///8AAAAAAAAA'+
'AAAAAADA/wHgPwAAAAAAAADw/wDw/38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+B8/AAA+AAAAAAAA4P//////'+
'//8PAAD//wcAAACA//8/APAHAAAAAAAAAAAAAAAAAAD4A8APAAAAAAAAAOA/AAD/AQAAAAAAAAAAAAAAAOAfAAD//38AAAAAAAAAAAAAAACA/wPAfwAAAAAA'+
'AADg/wHg//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8D9+AAB8AAAAAAAAwP////////8/AAD+/w8AAAAA//8/'+
'AOAPAAAAAAAAAAAAAAAAAADwB4AfAAAAAAAAAMB/AAD+AwAAAAAAAAAAAAAAAMA/AAD+/38AAAAAAAAAAAAAAAAA/weA/wAAAAAAAADA/wPA//8BAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4H/8AAD4AAAAAAAAgP////////9/AAD8/x8AAAAA/v8/AMAfAAAAAAAAAAAAAAAA'+
'AADgDwA/AAAAAAAAAID/AAD8BwAAAAAAAAAAAAAAAIB/AAD8/x8AAAAAAAAAAAAAAAAA/g8A/wEAAAAAAACA/weA//8DAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP/4AQDwAQAAAAAAAP//////////AQD4/z8AAAAA/P8/AIA/AAAAAAAAAAAAAAAAAADAHwB+AAAAAAAAAAD/'+
'AQD4DwAAAAAAAAAAAAAAAAD/AAD4/z8AAAAAAAAAAAAAAAAA/B8A/gMAAAAAAAAA/w8A//8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAgP/xAwDgAwAAAAAAAAAAAPwAAAD4AwDwBwAAAAAAAMA/AAB/AAAAAAAAAAAAAAAAAACAPwD8AAAAAAAAAAD+AwDwHwAAAAAAAAAAAAAA'+
'AAD+AQDw/38AAAAAAAAAAAAAAAAA+D8A/AcAAAAAAAAA+B8A/v8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/j'+
'BwDABwAAAAAAAAAAAAAAAADg////BwAAAAAAAAA/AAD+AAAAAAAAAAAAAAAAAAAAfwD4AQAAAAAAAAD8BwDgPwAAAAAAAAAAAAAAAAD8AwDg//8AAAAAAAAA'+
'AAAAAAAA8H8A+A8AAAAAAAAA4D8A/P8fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP7HDwCAHwAAAAAAAAAAAAAA'+
'AADA////DwAAAAAAAAB+AAD8AQAAAAAAAAAAAAAAAAAA/gDwAwAAAAAAAAD4DwDAfwAAAAAAAAAAAAAAAAD4BwDA//8BAAAAAAAAAAAAAAAA4P8A8B8AAAAA'+
'AAAAwH8A+P8/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPyPHwAA/wAAAAAAAAAAAAAAAACA////HwAAAAAAAAD8'+
'AAD4AwAAAAAAAAAAAAAAAAAA/AHgBwAAAAAAAADwHwCA/wAAAAAAAAAAAAAAAADwDwCA//8DAAAAAAAAAAAAAAAAwP8B4D8AAAAAAAAAgP8A8P9/AAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgfPwAA/gEAAAAAAAAAAAAAAAAA////PwAAAAAAAAD4AQDwBwAAAAAAAAAAAAAA'+
'AAAA+APADwAAAAAAAADgPwAA/wEAAAAAAAAAAAAAAADgHwAA//8HAAAAAAAAAAAAAAAAgP8DwH8AAAAAAAAAAP8B4P//AAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPA/fgAA/AMAAAAAAAAAAAAAAAAA/v//fwAAAAAAAADwAwDgDwAAAAAAAAAAAAAAAAAA+APAHwAAAAAAAADA'+
'fwAA/gMAAAAAAAAAAAAAAADAPwAA/v8PAAAAAAAAAAAAAAAAAP8HgP8AAAAAAAAAAP4DwP//AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAOB//AAA+AEAAAAAAAAAAAAAAAAA/P///wAAAAAAAADgBwDAHwAAAAAAAAAAAAAAAAAA8AeAPwAAAAAAAACA/wAA/AcAAAAAAAAAAAAA'+
'AACAfwAA/P8fAAAAAAAAAAAAAAAAAP4PAP8BAAAAAAAAAPwHgP//AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/'+
'+AEA8AEAAAAAAAAAAAAAAAAA+P///wEAAAAAAADADwCAPwAAAAAAAAAAAAAAAAAA8AeAfwAAAAAAAAAA/wEA+A8AAAAAAAAAAAAAAAAA/wAA+P8/AAAAAAAA'+
'AAAAAAAAAPwfAP4DAAAAAAAAAPgPAP//BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/8QMA4AMAAAAAAAAAAAAA'+
'AAAA8AMA8AMAAAAAAACAHwAAfwAAAAAAAAAAAAAAAAAA8AeA/wAAAAAAAAAA/gMA8B8AAAAAAAAAAAAAAAAA/gEA8P9/AAAAAAAAAAAAAAAAAPg/APwHAAAA'+
'AAAAAPAfAP7/DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/4wcAwAcAAAAAAAAAAAAAAAAA4AcA4AcAAAAAAAAA'+
'PwAA/gAAAAAAAAAAAAAAAAAA4A8A/wEAAAAAAAAA/AcA4D8AAAAAAAAAAAAAAAAA/AMA4P//AAAAAAAAAAAAAAAAAPB/APgPAAAAAAAAAOA/APz/HwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+xw8AgA8AAAAAAAAAAAAAAAAAwA8AwA8AAAAAAAAAfgAA/AEAAAAAAAAAAAAA'+
'AAAA4A8A/wMAAAAAAAAA+A8AwH8AAAAAAAAAAAAAAAAA+AcAwP//AQAAAAAAAAAAAAAAAOD/APAfAAAAAAAAAMB/APj/PwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8jx8AAB8AAAAAAAAAAAAAAAAAgB8AgB8AAAAAAAAA/AAA+AMAAAAAAAAAAAAAAAAA4A8A/wcAAAAAAAAA'+
'8B8AgP8AAAAAAAAAAAAAAAAA8A8AgP//AwAAAAAAAAAAAAAAAMD/AeA/AAAAAAAAAID/APD/fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAD4Hz8AAD4AAAAAAAAAAAAAAAAAAD8AAD8AAAAAAAAA+AEA8AcAAAAAAAAAAAAAAAAA4A8A/w8AAAAAAAAA4D8AAP8BAAAAAAAAAAAA'+
'AAAA4B8AAP//BwAAAAAAAAAAAAAAAID/A8B/AAAAAAAAAAD/AeD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADw'+
'P34AAHwAAAAAAAAAAAAAAAAAAH4AAH4AAAAAAAAA8AMA4A8AAAAAAAAAAAAAAAAAwB8A/h8AAAAAAAAAwH8AAP4DAAAAAAAAAAAAAAAAwD8AAP7/DwAAAAAA'+
'AAAAAAAAAAD/B4D/AAAAAAAAAAD+A8D//wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgf/wAAPgAAAAAAAAAAAAA'+
'AAAAAPwAAPwAAAAAAAAA4AcAwB8AAAAAAAAAAAAAAAAAwB8A/j8AAAAAAAAAgP8AAPwHAAAAAAAAAAAAAAAAgH8AAPz/HwAAAAAAAAAAAAAAAAD+DwD/AQAA'+
'AAAAAAD8B4D//wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA//gBAPABAAAAAAAAAAAAAAAAAPgBAPgBAAAAAAAA'+
'wA8AgD8AAAAAAAAAAAAAAAAAwB8A/v8AAAAAAAAAgP8BAPgPAAAAAAAAAAAAAAAAAP8AAPj/PwAAAAAAAAAAAAAAAAD8HwD+AwAAAAAAAAD4DwD//wcAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPADAOADAAAAAAAAAAAAAAAAAPADAPADAAAAAAAAgB8AAH8AAAAAAAAAAAAA'+
'AAAAgD8A/P0DAAAAAAAAgP8DAPAfAAAAAAAAAAAAAAAAAP4BAPD/fwAAAAAAAAAAAAAAAAD4PwD8BwAAAAAAAADwHwD+BwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAHAMAHAAAAAAAAAAAAAAAAAOAHAOAHAAAAAAAAAD8AAP4AAAAAAAAAAAAAAAAAgD8A/PsHAAAAAAAA'+
'AP8HAOA/AAAAAAAAAAAAAAAAAPwDAOD//wAAAAAAAAAAAAAAAADwfwD4DwAAAAAAAADgPwD8BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAOAPAIAPAAAAAAAAAAAAAAAAAMAPAMAPAAAAAAAAAH4AAPwBAAAAAAAAAAAAAAAAgD8A/PMPAAAAAAAAAP4PAMB/AAAAAAAAAAAA'+
'AAAAAPgHAMD//wEAAAAAAAAAAAAAAADg/wDwHwAAAAAAAADAfwD4DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'/P8fAAAfAAAAAAAAAAAAAAAAAIAfAIAfAAAAAAAAAPwAAPgDAAAAAAAAAAAAAAAAgH8A+OcfAAAAAAAAAPwfAID/AAAAAAAAAAAAAAAAAPAPAID//wMAAAAA'+
'AAAAAAAAAADA/wHgPwAAAAAAAACA/wDwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+P8/AAA+AAAAAAAAAAAA'+
'AAAAAAA/AAA/AAAAAAAAAPgBAPAHAAAAAAAAAAAAAAAAAH8A+Mc/AAAAAAAAAPg/AAD/AQAAAAAAAAAAAAAAAOAfAAD//wcAAAAAAAAAAAAAAACA/wPAfwAA'+
'AAAAAAAA/wHgPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8P9/AAB8AAAAAAAAAAAAAAAAAAB+AAB+AAAAAAAA'+
'APADAOAPAAAAAAAAAAAAAAAAAH8A+Id/AAAAAAAAAPB/AAD+AwAAAAAAAAAAAAAAAMA/AAD+/w8AAAAAAAAAAAAAAAAA/weA/wAAAAAAAAAA/gPAfwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AAD4AAAAAAAAAAAAAAAAAAD8AAD8AAAAAAAAAOAHAMAfAAAAAAAAAAAA'+
'AAAAAH8A8Af/AAAAAAAAAOD/AAD8BwAAAAAAAAAAAAAAAIB/AAD8/x8AAAAAAAAAAAAAAAAA/g8A/wEAAAAAAAAA/AeA/wAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AQDwAQAAAAAAAAAAAAAAAAD4AQD4AQAAAAAAAMAPAIA/AAAAAAAAAAAAAAAAAP8A8A/+AQAAAAAA'+
'AMD/AQD4DwAAAAAAAAAAAAAAAAD/AAD4/z8AAAAAAAAAAAAAAAAA/B8A/gMAAAAAAAAA+A8A/wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAADwAwDgAwAAAAAAAAAAAAAAAADwAwDwAwAAAAAAAIAfAAB/AAAAAAAAAAAAAAAAAP4A8A/8AwAAAAAAAID/AwDwHwAAAAAAAAAA'+
'AAAAAAD+AQDw/38AAAAAAAAAAAAAAAAA+D8A/AcAAAAAAAAA8B8A/gMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AADgBwDABwAAAAAAAAAAAAAAAADgBwDgBwAAAAAAAAA/AAD+AAAAAAAAAAAAAAAAAP4A8A/4BwAAAAAAAAD/BwDgPwAAAAAAAAAAAAAAAAD8AwDg//8AAAAA'+
'AAAAAAAAAAAA8H8A+A8AAAAAAAAA4D8A/AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADADwCADwAAAAAAAAAA'+
'AAAAAADADwDADwAAAAAAAAB+AAD8AQAAAAAAAAAAAAAAAPwB4B/wBwAAAAAAAAD8DwDAfwAAAAAAAAAAAAAAAAD4BwDA//8BAAAAAAAAAAAAAAAA4P8A8B8A'+
'AAAAAAAAwH8A+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAHwAAHwAAAAAAAAAAAAAAAACAHwCAHwAAAAAA'+
'AAD8AAD4AwAAAAAAAAAAAAAAAPwB4B/gBwAAAAAAAADwHwCA/wAAAAAAAAAAAAAAAADwDwCA//8DAAAAAAAAAAAAAAAAwP8B4D8AAAAAAAAAgP8A8B8AAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPgAAAAAAAAAAAAAAAAAAPwAAPwAAAAAAAAD4AQDwBwAAAAAAAAAA'+
'AAAAAPgDwD/ADwAAAAAAAADgPwAA/wEAAAAAAAAAAAAAAADgHwAA//8HAAAAAAAAAAAAAAAAgP8DwH8AAAAAAAAAAP8B4D8AAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfgAAfAAAAAAAAAAAAAAAAAAAfgAAfgAAAAAAAADwAwDgDwAAAAAAAAAAAAAAAPAHgH+ADwAAAAAA'+
'AADAfwAA/gMAAAAAAAAAAAAAAADAPwAA/v8PAAAAAAAAAAAAAAAAAP8HgP8AAAAAAAAAAP4DwH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAA/P///wAAAAAAAAAAAAAAAAAA/P///wAAAAAAAADg////HwAAAAAAAAAAAAAAAOAPAP8AHwAAAAAAAACA/wAA/AcAAAAAAAAA'+
'AAAAAACAfwAA/P8fAAAAAAAAAAAAAAAAAP4PAP8BAAAAAAAAAPwHgP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAA+P///wEAAAAAAAAAAAAAAAAA+P///wEAAAAAAADA////PwAAAAAAAAAAAAAAAMAfAP4BHgAAAAAAAAAA/wEA+A8AAAAAAAAAAAAAAAAA/wAA+P8/AAAA'+
'AAAAAAAAAAAAAPwfAP4DAAAAAAAAAPgPAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8P///wMAAAAAAAAA'+
'AAAAAAAA8P///wMAAAAAAACA////fwAAAAAAAAAAAAAAAIA/APwDHAAAAAAAAAAA/gMA8B8AAAAAAAAAAAAAAAAA/wEA8P9/AAAAAAAAAAAAAAAAAPg/APwH'+
'AAAAAAAAAPAfAP4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4P///wcAAAAAAAAAAAAAAAAA4P///wcAAAAA'+
'AAAA/////wAAAAAAAAAAAAAAAAB/APgHOAAAAAAAAAAA/AcA4D8AAAAAAAAAAAAAAID//wMA4P//AAAAAAAAAAAAAAAAAPB/APgPAAAAAAAAAOA/APwHAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwP///w8AAAAAAAAAAAAAAAAAwP///w8AAAAAAAAA/v///wEAAAAAAAAA'+
'AAAAAAD+APAPcAAAAAAAAAAA+A8AwH8AAAAAAAAAAAAAAAD//wcAwP//AQAAAAAAAAAAAAAAAOD/APAfAAAAAAAAAMB/APgPAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP///x8AAAAAAAAAAAAAAAAAgP///x8AAAAAAAAA/P///wMAAAAAAAAAAAAAAAD8AeAf4AAAAAAA'+
'AAAA8B8AgP8AAAAAAAAAAAAAAAD+/w8AgP//AwAAAAAAAAAAAAAAAMD/AeA/AAAAAAAAAID/APAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAP///z8AAAAAAAAAAAAAAAAAAP///z8AAAAAAAAA+P//////////////////////A8A/wAEAAAAAAAAA4D8AAP8BAAAAAAAA'+
'AAAAAAD8/x8AAP//BwAAAAAAAAAAAAAAAID/A8B/AAAAAAAAAAD/AeA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAH4AAPwAAAAAAAAAAAAAAAAAAH8AAP4AAAAAAAAA+AMA4P//////////////////B4B/gAMAAAAAAAAAwH8AAP4DAAAAAAAAAAAAAAD4/z8AAP7/DwAA'+
'AAAAAAAAAAAAAAD/B4D/AAAAAAAAAAD+A8B/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPj/////////'+
'//////////8AAPz//////////wcAwP//////////////////DwD/AAcAAAAAAAAAgP8AAPwHAAAAAAAAAAAAAADw/38AAPz/HwAAAAAAAAAAAAAAAAD+DwD/'+
'AQAAAAAAAAD8B4D/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgBAPD///////////////////8AAPD/////'+
'/////w8AgP//////////////////HwD+AQ4AAAAAAAAAAP8BAPgPAAAAAAAAAAAAAADg//8AAPj/PwAAAAAAAAAAAAAAAAD8HwD+AwAAAAAAAAD4DwD/AQAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPADAMD///////////////////8BAOD//////////w8AAP7/////////'+
'////////HwD8AxwAAAAAAAAAAP4DAPAfAAAAAAAAAAAAAADA//8BAPD/fwAAAAAAAAAAAAAAAAD4PwD8BwAAAAAAAADwHwD+AwAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAHAAD///////////////////8BAID//////////w8AAPj/////////////////HwD4BzgAAAAA'+
'AAAAAPwHAOA/AAAAAAAAAAAAAACA//8DAOD//wAAAAAAAAAAAAAAAADwfwD4DwAAAAAAAADgPwD8BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAMAPAAD+//////////////////8BAAD+/////////w8AAPD/////////////////HwDwD3AAAAAAAAAAAPgPAMB/AAAAAAAA'+
'AAAAAAAA//8HAMD//wEAAAAAAAAAAAAAAADg/wDwHwAAAAAAAADAfwD4DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAIAfAADg//////////////////8AAADw/////////wcAAAD/////////////////DwDgH+AAAAAAAAAAAPAfAID/AAAAAAAAAAAAAAAA/v8PAID//wMA'+
'AAAAAAAAAAAAAADA/wHgPwAAAAAAAACA/wDwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AACAfwAAAAAA'+
'APwBAAAAAH8AAACAPwAAAAAA+AMAAAD8AwAAAAAAAAAAAAAAAADAP8ABAAAAAAAAAPA/AAD/AQAAAAAAAAAAAAAA/P8fAAD//wcAAAAAAAAAAAAAAACA/wPA'+
'fwAAAAAAAAAA/wHgPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+AAAA/wAAAAAAAPgDAAAAAP4AAAAAfwAA'+
'AAAA8AcAAAD4BwAAAAAAAAAAAAAAAACAf4ADAAAAAAAAAPB/AAD+AwAAAAAAAAAAAAAA+P8/AAD+/w8AAAAAAAAAAAAAAAAA/weA/wAAAAAAAAAA/gPAfwAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAAA/gEAAAAAAPAHAAAAAPwBAAAA/gAAAAAA4A8AAADwDwAAAAAA'+
'AAAAAAAAAAAA//8HAAAAAAAA4P//AAD8BwAAAAAAAAAAAAAA8P9/AAD8/x8AAAAAAAAAAAAAAAAA/g8A/wEAAAAAAAAA/AeA/wAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AQAA/AMAAAAAAOAPAAAAAPgDAAAA/AEAAAAAwB8AAADgHwAAAAAAAAAAAAAAAAAA/v8PAAAA'+
'AAAAwP//AQD4HwAAAAAAAAAAAAAA4P//AAD4/z8AAAAAAAAAAAAAAAAA/B8A/gMAAAAAAAAA+A8A/wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAADwAwAA+AcAAAAAAMAfAAAAAPAHAAAA+AMAAAAAgD8AAADAPwAAAAAAAAAAAAAAAAAA/P8fAAAAAAAAgP//AwDw/38AAAAA'+
'AAAAAAAAwP//AQDw/38AAAAAAAAAAAAAAAAA+D8A/AcAAAAAAAAA8B8A/gMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAADgBwAA8A8AAAAAAIA/AAAAAOAPAAAA8AcAAAAAAH8AAACAfwAAAAAAAAAAAAAAAAAA+P8/AAAAAAAAAP//BwDg//8AAAAAAAAAAAAAgP//AwDg//8A'+
'AAAAAAAAAAAAAAAA8H8A+A8AAAAAAAAA4D8A/AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADADwAA4B8AAAAA'+
'AAB/AAAAAMAfAAAA4A8AAAAAAP4AAAAA/wAAAAAAAAAAAAAAAAAA8P9/AAAAAAAAAP7/DwDA//8BAAAAAAAAAAAAAP//BwDA//8BAAAAAAAAAAAAAAAA4P8A'+
'8B8AAAAAAAAAwH8A+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAHwAAwD8AAAAAAAD+AAAAAIA/AAAAwB8A'+
'AAAAAPwBAAAA/gEAAAAAAAAAAAAAAAAA4P//AAAAAAAAAPz/HwCA//8DAAAAAAAAAAAAAP7/DwCA//8DAAAAAAAAAAAAAAAAwP8B4D8AAAAAAAAAgP8A8B8A'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAgH8AAAAAAAD8AQAAAAB/AAAAgD8AAAAAAPgDAAAA/AMAAAAA'+
'AAAAAAAAAAAAwB8AAAAAAAAAAADwPwAA//8HAAAAAAAAAAAAAPz/HwAA//8HAAAAAAAAAAAAAAAAgP8DwH8AAAAAAAAAAP8B4D8AAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfgAAAP8AAAAAAAD4AwAAAAD+AAAAAH8AAAAAAPAHAAAA+AcAAAAAAAAAAAAAAAAAgB8AAAAA'+
'AAAAAADAfwAA/v8PAAAAAAAAAAAAAPj/PwAA/v8PAAAAAAAAAAAAAAAAAP8HgP8AAAAAAAAAAP4DwH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAAAP4BAAAAAADwBwAAAAD8AQAAAP4AAAAAAOAPAAAA8A8AAAAAAAAAAAAAAAAAAD8AAAAAAAAAAACA/wAA/P8fAAAA'+
'AAAAAAAAAPD/fwAA/P8fAAAAAAAAAAAAAAAAAP4PAP8BAAAAAAAAAPwHgP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA+AEAAPwDAAAAAADgDwAAAAD4AwAAAPwBAAAAAMAfAAAA4B8AAAAAAAAAAAAAAAAAAH4AAAAAAAAAAAAA/wEA+P8/AAAAAAAAAAAAAOD//wAA+P8/'+
'AAAAAAAAAAAAAAAAAPwfAP4DAAAAAAAAAPgPAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AMAAPgHAAAA'+
'AADAHwAAAADwBwAAAPgDAAAAAIA/AAAAwD8AAAAA/v////////////8AAAAAAAAAAAAA/gMA8P9/AAAAAAAAAAAAAMD//wEA8P9/AAAAAAAAAAAAAAAAAPg/'+
'APwHAAAAAAAAAPAfAP4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AcAAPAPAAAAAACAPwAAAADgDwAAAPAH'+
'AAAAAAB/AAAAgH8AAAAA/v////////////8BAAAAAAAAAAAA/AcA4P//AAAAAAAAAAAAAID//wMA4P//AAAAAAAAAAAAAAAAAPB/APgPAAAAAAAAAOA/APwH'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwA8AAOAfAAAAAAAAfwAAAADAHwAAAOAPAAAAAAD+AAAAAP8AAAAA'+
'/v////////////8DAAAAAAAAAAAA+A8AwP//AQAAAAAAAAAAAAD//wcAwP//AQAAAAAAAAAAAAAAAOD/APAfAAAAAAAAAMB/APgPAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgB8AAMA/AAAAAAAA/gAAAACAPwAAAMAfAAAAAAD8AQAAAP4BAAAA/v////////////8HAAAA'+
'AAAAAAAA8B8AgP//AwAAAAAAAAAAAAD+/w8AgP//AwAAAAAAAAAAAAAAAMD/AeA/AAAAAAAAAID/APAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAIB/AAAAAAAA/AEAAAAAfwAAAIA/AAAAAAD4AwAAAPwDAAAA/v////////////8PAAAAAAAAAAAA4D8AAP//BwAA'+
'AAAAAAAAAAD8/x8AAP//BwAAAAAAAAAAAAAAAID/A8B/AAAAAAAAAAD/AeA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAH4AAAD/AAAAAAAA+AMAAAAA/gAAAAB/AAAAAADwBwAAAPgHAAAA/v////////////8fAAAAAAAAAAAAwH8AAP7/DwAAAAAAAAAAAAD4/z8AAP7/'+
'DwAAAAAAAAAAAAAAAAD/B4D/AAAAAAA8AAD+A8B/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAAD+AQAA'+
'AAAA8AcAAAAA/AEAAAD+AAAAAADgDwAAAPAPAAAAfgAAAOA/4D8AAAA+AAAAAAAAAAAAgP8AAPz/HwAAAAAAAAAAAADw/38AAPz/HwAAAAAAAAAAAAAAAAD+'+
'DwD/AQAAAAB4AAD8B4D/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPj//////////////38AAAD8////////'+
'/////////wAAAPj/////fwAAAAAAAAAAAAB4AAAAAAAAAAAAAP8BAPj/PwAAAAAAAAAAAADg//8AAPj/PwAAAAAAAAAAAAAAAAD8HwD+AwAAAADwAAD4DwD/'+
'AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPD///////////////8BAAD+/////////////////wMAAPz/////'+
'/wAAAAAAAAAAAADwAAAAAAAAAAAAAP4DAPD/fwAAAAAAAAAAAADA//8BAPD/fwAAAAAAAAAAAAAAAAD4PwD8DwAAAADwAwD4HwD+BwAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD///////////////8PAAD+/////////////////x8AAPz//////wEAAAAAAAAAAADgAQAA'+
'AAAAAAAAAPwHAOD//wAAAAAAAAAAAACA//8DAOD//wAAAAAAAAAAAAAAAADwfwD4////////////PwD8DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD///////////////8fAAD8/////////////////z8AAPj//////wMAAAAAAAAAAADAAwAAAAAAAAAAAPgPAMD//wEA'+
'AAAAAAAAAAAA//8HAMD//wEAAAAAAAAAAAAAAADg/wDw////////////fwD4HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAID///////////////8/AAD8//////////////////8AAPj//////wcAAAAAAAAAAACABwAAAAAAAAAAAPAfAID//wMAAAAAAAAAAAAA/v8PAID/'+
'/wMAAAAAAAAAAAAAAADA/wHg/////////////wDwPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfAAAAAAAA'+
'AAAAAAD+AAD4/wcAAAAAAAAAAAAAAPwBAPADAPgB8A8AAAAAAAAAAAAADwAAAAAAAAAAAOA/AAD//wcAAAAAAAAAAAAA/P8fAAD//wcAAAAAAAAAAAAAAACA'+
'/wOA/////////////wDgfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAeAAAAAAAAAAAAAAD4/////wcAAAAA'+
'AAAAAAAAAPD///8DAOABwB8AAAAAAAAAAAAAHgAAAAAAAAAAAMB/AAD+/w8AAAAAAAAAAAAA+P8/AAD+/w8AAAAAAAAAAAAAAAAA/wcA/////////////wHA'+
'/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADw////DwAAAAAAAAAAAAAAAOD///8HAAAA'+
'gD8AAAAAAAAAAAAAPAAAAAAAAAAAAID/AAD8/x8AAAAAAAAAAAAA8P9/AAD8HwAAAAAAAAAAAAAAAAAA/g8A/P///////////wGA/wEAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg////HwAAAAAAAAAAAAAAAMD///8PAAAAAH8AAAAAAAAAAAAAeAAA'+
'AAAAAAAAAAD/AQD4/z8AAAAAAAAAAAAAwP//AAD4PwAAAAAAAAAAAAAAAAAA/B8A8P///////////wEA/wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA////PwAAAAAAAAAAAAAAAID///8fAAAAAP4AAAAAAAAAAAAA8AAAAAAAAAAAAAD+AwDw/38A'+
'AAAAAAAAAAAAAP//AQDwfwAAAAAAAAAAAAAAAAAA+D8AwP///////////wEA/gcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAACA////fwAAAAAAAAAAAAAAAAD///8/AAAAAPwBAAAAAAAAAAAA4AEAAAAAAAAAAAD8BwDg//8AAAAAAAAAAAAAAPz/AwDg'+
'/wAAAAAAAAAAAAAAAAAA8H8AAAAAAAAAAAAAAAAA/A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA/////wAAAAAAAAAAAAAAAAD+//9/AAAAAPgDAAAAAAAAAAAAAAAAAAAAAAAAAAD4DwDA//8BAAAAAAAAAAAAAOD/BwDA/wEAAAAAAAAAAAAAAAAA'+
'4P8AAAAAAAAAAAAAAAAA+B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/v///wEAAAAA'+
'AAAAAAAAAAD8////AAAAAPAHAAAAAAAAAAAAAAAAAAAAAAAAAADwHwCA//8DAAAAAAAAAAAAAID/DwCA/wMAAAAAAAAAAAAAAAAAwP8BAAAAAAAAAAAAAAAA'+
'8D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/P///wMAAAAAAAAAAAAAAAD4////AQAA'+
'AOAPAAAAAAAAAAAAAAAAAAAAAAAAAADgPwAA//8HAAAAAAAAAAAAAAD+HwAA/wcAAAAAAAAAAAAAAAAAgP8DAAAAAAAAAAAAAAAA4D8AAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AEA8AcAAAAAAAAAAAAAAADwAwDgAwAAAMAfAAAAAAAAAAAAAAAA'+
'AAAAAAAAAADAfwAA/v8PAAAAAAAAAAAAAADwPwAA/g8AAAAAAAAAAAAAAAAAAP8HAAAAAAAAAAAAAAAAwH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AMA4A8AAAAAAAAAAAAAAADgBwDABwAAAIA/AAAAAAAAAAAAAAAAAAAAAAAAAACA/wAA/P8f'+
'AAAAAAAAAAAAAADAfwAA/B8AAAAAAAAAAAAAAAAAAP4PAAAAAAAAAAAAAAAAgP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAA4AcAwB8AAAAAAAAAAAAAAADADwCADwAAAAB/AAAAAAAAAAAAAAAAAAAAAAAAAAAA/wEA+P8/AAAAAAAAAAAAAAAA/wAA'+
'+D8AAAAAAAAAAAAAAAAAAPwfAAAAAAAAAAAAAAAAAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAwA8AgD8AAAAAAAAAAAAAAACAHwAAHwAAAAD+AAAAAAAAAAAAAAAAAAAAAAAAAAAA/gMA8P9/AAAAAAAAAAAAAAAA/gEA8H8AAAAAAAAAAAAAAAAA'+
'APh/AAAAAAAAAAAAAAAAAP8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgB8AAH8AAAAA'+
'AAAAAAAAAAAAPwAAPgAAAAAMAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AcA4P//AAAAAAAAAAAAAAAA/AMA4P8AAAAAAAAAAAAAAAAAAPD/AAAAAAAAAAAAAAAA'+
'AP4HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAP4AAAAAAAAAAAAAAAAAfgAAfAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+A8AwP//AQAAAAAAAAAAAAAA+AcAwP8BAAAAAAAAAAAAAAAAAOD/AwAAAAAAAAAAAAAAAP4PAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH4AAPwBAAAAAAAAAAAAAAAA/AAA+AAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAA8B8AgP//AwAAAAAAAAAAAAAA8A8AgP8DAAAAAAAAAAAAAAAAAMD/DwAAAAAAAAAAAAAAAP4fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPgDAAAAAAAAAAAAAAAA+AEA8AEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4D8AAP//'+
'BwAAAAAAAAAAAAAA4B8AAP8HAAAAAAAAAAAAAAAAAID/PwAAAAAAAAAAAAAAAP4/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgBAPAHAAAAAAAAAAAAAAAA8AMA4AMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwH8AAP7/DwAAAAAAAAAAAAAAwD8A'+
'AP4PAAAAAAAAAAAAAAAAAAD///////////////////9/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAPADAOAPAAAAAAAAAAAAAAAA4AcAwAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8AAPz/HwAAAAAAAAAAAAAAgH8AAPwfAAAAAAAAAAAAAAAA'+
'AAD+////////////////////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAHAMAfAAAA'+
'AAAAAAAAAAAAwA8AgA8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8BAPj/PwAAAAAAAAAAAAAAAP8AAPg/AAAAAAAAAAAAAAAAAAD8////////////////'+
'////AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAPAIA/AAAAAAAAAAAAAAAAgB8AAB8A'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4DAPD/fwAAAAAAAAAAAAAAAP4BAPB/AAAAAAAAAAAAAAAAAAD4////////////////////AwAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAfAAD/fwAAAAAAAAAAAAAAAD8AAD4AAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAPwHAOD//wAAAAAAAAAAAAAAAPwDAOD/AAAAAAAAAAAAAAAAAADw////////////////////BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAD+/wEAAAAAAAAAAAAAAH4AAHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgPAMD/'+
'/wEAAAAAAAAAAAAAAPgHAMD/AQAAAAAAAAAAAAAAAADg////////////////////DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+AAD8/w8AAAAAAAAAAAAAAPwAAPgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAfAID//wMAAAAAAAAAAAAAAPAP'+
'AID/AwAAAAAAAAAAAAAAAADA////////////////////HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAD8AAD4/x8AAAAAAAAAAAAAAPgBAPABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOA/AAD//wcAAAAAAAAAAAAAAOAfAAD/BwAAAAAAAAAAAAAA'+
'AACA////////////////////PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AQDw/z8A'+
'AAAAAAAAAAAAAPADAOADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMB/AAD+/w8AAAAAAAAAAAAAAMA/AAD+DwAAAAAAAAAAAAAAAAAA////////////////'+
'////fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwAwDg/x8AAAAAAAAAAAAAAOAHAMAH'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AAD8/x8AAAAAAAAAAAAAAIB/AAD8HwAAAAAAAAAAAAAAAAAAAADA/wMAAAAA/D8AAPj//wAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgBwDA/x8AAAAAAAAAAAAAAMAPAIAPAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAD/AQD4/z8AAAAAAAAAAAAAAAD/AAD4PwAAAAAAAAAAAAAAAAAAAAAA/wMAAAAA8D8AAOD//wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgDwCAPwAAAAAAAAAAAAAAAIAfAAAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AwDw'+
'/38AAAAAAAAAAAAAAAD/AQDwfwAAAAAAAAAAAAAAAAAAAAAA/gcAAAAA4H8AAMD//wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwHwAAfwAAAAAAAAAAAAAAAAA/AAA+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8BwDg//8AAAAAAAAAAAAAAAD/'+
'AwDg/wAAAAAAAAAAAAAAAAAAAAAA/A8AAAAAwP8AAID//wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAADgPwAA/gAAAAAAAAAAAAAAAAB+AAB8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4DwDA//8BAAAAAAAAAAAAAAD+BwDA/wEAAAAAAAAAAAAA'+
'AAAAAAAA+B8AAAAAgP8BAAD//wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAfwAA/AEA'+
'AAAAAAAAAAAAAAD8AAD4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwHwCA//8DAAAAAAAAAAAAAAD8DwCA/wMAAAAAAAAAAAAAAAAAAAAA8D8AAAAAAP8D'+
'AAD+/wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wAA+AMAAAAAAAAAAAAAAAD4AQDw'+
'AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgPwAA//8HAAAAAAAAAAAAAAD4HwAA/wcAAAAAAAAAAAAAAAAAAAAA4H8AAAAAAP4HAAD8/wMAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wEA8AcAAAAAAAAAAAAAAADwAwDgAwAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAADAfwAA/v8PAAAAAAAAAAAAAADgPwAA/g8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4/wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gMA4A8AAAAAAAAAAAAAAADgBwDABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wAA'+
'/P8fAAAAAAAAAAAAAACAfwAA/B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADw/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AcAwB8AAAAAAAAAAAAAAADADwCADwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wEA+P8/AAAAAAAAAAAAAAAA'+
'/wAA+D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgDwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAA+A8AgD8AAAAAAAAAAAAAAACAHwAAHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gMA8P9/AAAAAAAAAAAAAAAA/gEA8H8AAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8B8AAH8A'+
'AAAAAAAAAAAAAAAAPwAAPgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AcA4P//AAAAAAAAAAAAAAAA/AMA4P8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4D8AAP4AAAAAAAAAAAAAAAAAfgAA'+
'fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+A8AwP//AQAAAAAAAAAAAAAA+AcAwP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH8AAPwBAAAAAAAAAAAAAAAA/AAA+AAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAA8B8AgP//AwAAAAAAAAAAAAAA8A8AgP8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPgDAAAAAAAAAAAAAAAA+AEA8AEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4D8A'+
'AP//BwAAAAAAAAAAAAAA4B8AAP8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgBAPAHAAAAAAAAAAAAAAAA8AMA4AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwH8AAP7/DwAAAAAAAAAAAAAA'+
'wD8AAP4PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAPADAOAPAAAAAAAAAAAAAAAA4AcAwA8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8AAPz/HwAAAAAAAAAAAAAAgH8AAPwfAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAHAMAf'+
'AAAAAAAAAAAAAAAAwA8AgB8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8BAPj/PwAAAAAAAAAAAAAAAP8AAPg/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAPAIA/AAAAAAAAAAAAAAAAgB8A'+
'AD8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4DAPD/fwAAAAAAAAAAAAAAAP4BAPB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAfAAB/AAAAAAAAAAAAAAAAAD8AAH4AAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAPwHAOD//wAAAAAAAAAAAAAAAPwDAOD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAD+AAAAAAAAAAAAAAAAAH4AAPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgP'+
'AMD//wEAAAAAAAAAAAAAAPgHAMD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+AAD8AQAAAAAAAAAAAAAAAPwAAPgBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAfAID//wMAAAAAAAAAAAAA'+
'APAPAID/AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAD8AAD4AwAAAAAAAAAAAAAAAPgBAPADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPA/AAD//wcAAAAAAAAAAAAAAOAfAAD/BwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AQDw'+
'BwAAAAAAAAAAAAAAAPADAOAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPB/AAD+/w8AAAAAAAAAAAAAAMA/AAD+DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwAwDgDwAAAAAAAAAAAAAAAOAH'+
'AMAPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AAD8/x8AAAAAAAAAAAAAAIB/AAD8HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgBwDAHwAAAAAAAAAAAAAAAMAPAIAfAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAMD/AQD4/z8AAAAAAAAAAAAAAID/AAD4PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADADwCAPwAAAAAAAAAAAAAAAIAfAAA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/'+
'AwDw/38AAAAAAAAAAAAAAMD/AQDwfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAHwAA/38AAAAAAAAAAAAAAAA/AAA+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8BwDg//8AAAAAAAAAAAAA'+
'AMD/AwDg/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAPwAA/v8BAAAAAAAAAAAAAAB+AAB8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4DwDA//8BAAAAAAAAAAAAAMD/BwDA/wEAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfgAA'+
'/P8fAAAAAAAAAAAAAAD8AAD4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwHwCA//8DAAAAAAAAAAAAAMD/DwCA/wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAA+P8/AAAAAAAAAAAAAAD4'+
'AQDwAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgPwAA//8HAAAAAAAAAAAAAMD/HwAA/wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AEA8P9/AAAAAAAAAAAAAADwAwDgAwAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAADAfwAA/v8PAAAAAAAAAAAAAOD/PwAA/g8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AMA4P//AAAAAAAAAAAAAADgBwDABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA'+
'/wAA/P8fAAAAAAAAAAAAAOD/fwAA/B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AcAwP//AQAAAAAAAAAAAADADwCADwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wEA+P8/AAAAAAAAAAAA'+
'AOD//wAA+D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAwA8AgP//AQAAAAAAAAAAAACAHwAAHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gMA8P9/AAAAAAAAAAAAAMD//wEA8H8AAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgB8A'+
'AH8AAAAAAAAAAAAAAAAAPwAAPgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AcA4P//AAAAAAAAAAAAAID//wMA4P8AAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAP4AAAAAAAAAAAAAAAAA'+
'fgAAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+A8AwP//AQAAAAAAAAAAAAD//wcAwP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH4AAPwBAAAAAAAAAAAAAAAA/AAA+AAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAA8B8AgP//AwAAAAAAAAAAAAD+/w8AgP8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPgDAAAAAAAAAAAAAAAA+AEA8AEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'4D8AAP//BwAAAAAAAAAAAAD8/x8AAP8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgBAPAHAAAAAAAAAAAAAAAA8AMA4AMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwH8AAP7/DwAAAAAAAAAA'+
'AAD4/z8AAP4PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAPADAOAPAAAAAAAAAAAAAAAA4AcAwAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8AAPz/HwAAAAAAAAAAAADw/38AAPwfAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAH'+
'AMAfAAAAAAAAAAAAAAAAwA8AgA8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8BAPj/PwAAAAAAAAAAAADg//8AAPg/AAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAPAIA/AAAAAAAAAAAAAAAA'+
'gB8AAB8AAAAA/gAAAAAAAAAAAADwAAAAAAAAAAAAAP4DAPD//////wcAAAAAAP////8BAPB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAfAAB/AAAAAAAAAAAAAAAAAD8AAD4AAAAA/AEAAAAA'+
'AAAAAADgAQAAAAAAAAAAAPwHAOD//////x8AAAAAAP////8DAOD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAD+AAAAAAAAAAAAAAAAAH4AAHwAAAAA+AMAAAAAAAAAAADAAwAAAAAAAAAA'+
'APgPAMD///////8AAAAAAP////8HAMD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+AAD8AQAAAAAAAAAAAAAAAPwAAPgAAAAA8AcAAAAAAAAAAACABwAAAAAAAAAAAPAfAID///////8DAAAA'+
'AP////8PAID/AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAD8AAD4AwAAAAAAAAAAAAAAAPgBAPABAAAA4A8AAAAAAAAAAAAADwAAAAAAAAAAAOA/AAD///////8PAAAAgP////8fAAD/BwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4'+
'////BwAAAAAAAAAAAAAAAPD///8DAAAAwB8AAAAAAAAAAAAAHgAAAAAAAAAAAMB/AAD+//////8/AAAAgP////8/AAD+DwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAPj/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADw////DwAAAAAAAAAAAAAA'+
'AOD///8HAAAAgD8AAAAAAAAAAAAAPAAAAAAAAAAAAID/AAD8////////AAAAgP////9/AAD8HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPD/BwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg////HwAAAAAAAAAAAAAAAMD///8PAAAAAH8AAAAA'+
'AAAAAAAAeAAAAAAAAAAAAAD/AQD4////////AwAAgP//////AAD4PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/HwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA////PwAAAAAAAAAAAAAAAID///8fAAAAAP4AAAAA//9/AAAA8AAAAAAAAAAA'+
'AAD+AwDw////////DwAAgP//////AQDwfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA////fwAAAAAAAAAAAAAAAAD///8/AAAAAPwDAAAA////AQAA8AMAAAD4fwAAAAD+BwDg////////PwAA'+
'gP//////AwDg/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID//wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAA/////wAAAAAAAAAAAAAAAAD+//9/AAAAAPj/////////////////////////////DwDA////////////////////BwDA/wEAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//x8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'/v////8PAAAAAAAAAAAAAAD8////AAAAAPD/////////////////////////////HwCA////////////////////DwCA/wMAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAD+/x8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gAA+P8/AAAAAAAAAAAA'+
'AAD8AQDwAwD4AfD/////////////////////////////PwAA////////////////////HwAA/wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+/z8AAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPD//wEA8P//////////////////AwDg////////////'+
'////////////////////////fwAA/v//////////////////PwAA/g8AAAAAAAAAAAAAAAAAAP///////////////////38AAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD//wEA4P//////////////////BwDA////////////////////////////////'+
'////fwAA+P//////////////////fwAA/B8AAAAAAAAAAAAAAAAAAP7///////////////////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD//wMAgP//////////////////BwAA/////////////////////////////////////wAA4P//////////'+
'////////fwAA+D8AAAAAAAAAAAAAAAAAAPz///////////////////8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAID//wMAAP//////////////////BwAA/P///////////////////////////////////wAAwP///////////////////wAA8H8AAAAA'+
'AAAAAAAAAAAAAPj///////////////////8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/'+
'/wMAAPz/////////////////BwAA+P///////////////////////////////////wAAAP///////////////////wAA4P8AAAAAAAAAAAAAAAAAAPD/////'+
'//////////////8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+/wEAAMD/////////////'+
'////AwAAgP//////////////////////////////////fwAAAPD/////////////////PwAAwP8BAAAAAAAAAAAAAAAAAOD///////////////////8PAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gAAAAD/AAAAAAAAAAAAAAD8AQAAAP4BAAAAAADw'+
'BwAAAPgHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8DAAAAAAAAAAAAAAAAAMD///////////////////8fAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AEAAAD+AQAAAAAAAAAAAAD4AwAAAPwDAAAAAADgDwAAAPAPAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8HAAAAAAAAAAAAAAAAAID///////////////////8/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AMAAAD8AwAAAAAAAAAAAADwBwAAAPgHAAAAAADAHwAAAOAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAP4PAAAAAAAAAAAAAAAAAAD///////////////////9/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAA8AcAAAD4BwAAAAAAAAAAAADgDwAAAPAPAAAAAACAPwAAAMA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwfAAAA'+
'AAAAAAAAAAAAAAD+/wMAAAAAAAAAAAAAAPz/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'4A8AAADwDwAAAAAAAAAAAADAHwAAAOAfAAAAAAAAfwAAAIB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPg/AAAAAAAAAAAAAAAAAAD8/wEA'+
'AAAAAAAAAAAAAPD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwB8AAADgHwAAAAAAAAAA'+
'AACAPwAAAMA/AAAAAAAA/gAAAAD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPB/AAAAAAAAAAAAAAAAAAD4/wEAAAAAAAAAAAAAAMD/AwAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgD8AAADAPwAAAAAAAAAAAAAAfwAAAIB/AAAAAAAA'+
'/AEAAAD+AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AAAAAAAAAAAAAAAAAADw/wEAAAAAAAAAAAAAAAD/BwAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH8AAACAfwAAAAAAAAAAAAAA/gAAAAD/AAAAAAAA+AMAAAD8AwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/AQAAAAAAAAAAAAAAAADg/wEAAAAAAAAAAAAAAAD8DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4AAAAA/wAAAAAAAAAAAAAA/AEAAAD+AQAAAAAA8AcAAAD4BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAID/AwAAAAAAAAAAAAAAAADA/wEAAAAAAAAAAAAAAADwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAPwBAAAA/gEAAAAAAAAAAAAA+AMAAAD8AwAAAAAA4A8AAADwDwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/BwAA'+
'AAAAAAAAAAAAAACA/wMAAAAAAAAAAAAAAADgPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'APgDAAAA/AMAAAAAAAAAAAAA8AcAAAD4BwAAAAAAwB8AAADgHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+DwAAAAAAAAAAAAAAAAAA/wcA'+
'AAAAAAAAAAAAAADAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAHAAAA+AcAAAAAAAAA'+
'AAAA4A8AAADwDwAAAAAAgD8AAADAPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8HwAAAAAAAAAAAAAAAAAA/g8AAAAAAAAAAAAAAACA/wAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAPAAAA8A8AAAAAAAAAAAAAwB8AAADgHwAAAAAA'+
'AH8AAACAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4PwAAAAAAAAAAAAAAAAAA/B8AAAAAAAAAAAAAAAAA/wEAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAfAAAA4B8AAAAAAAAAAAAAgD8AAADAPwAAAAAAAP4AAAAA/wAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwfwAAAAAAAAAAAAAAAAAA+D8AAAAAAAAAAAAAAAAA/gMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIA/AAAAwD8AAAAAAAAAAAAAAH8AAACAfwAAAAAAAPwBAAAA/gEAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAADg/wAAAAAAAAAAAAAAAAAA8H8AAAAAAAAAAAAAAAAA/AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAB/AAAAgH8AAAAAAAAAAAAAAP4AAAAA/wAAAAAAAPgDAAAA/AMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA/wEA'+
'AAAAAAAAAAAAAAAA4P8AAAAAAAAAAAAAAAAA+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAD+AAAAAP8AAAAAAAAAAAAAAPwBAAAA/gEAAAAAAPAHAAAA+AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wMAAAAAAAAAAAAAAAAAwP8B'+
'AAAAAAAAAAAAAAAA8B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AQAAAP4BAAAAAAAA'+
'AAAAAPgDAAAA/AMAAAAAAOAPAAAA8A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wcAAAAAAAAAAAAAAAAAgP8DAAAAAAAAAAAAAAAA4D8A'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AwAAAPwDAAAAAAAAAAAAAPAHAAAA+AcAAAAA'+
'AMAfAAAA4B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/g8AAAAAAAAAAAAAAAAAAP8HAAAAAAAAAAAAAAAAwH8AAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/PwAAAP//////////////////////////////////AQAA+P//////////'+
'////////DwAAwP//////////////////BwAA/B8AAAAAAAAAAAAAAAAAAP4PAAAAAAAAAAAAAAAAgP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD//wEAgP//////////////////////////////////DwAA/P//////////////////fwAA4P//////'+
'////////////fwAA+D8AAAAAAAAAAAAAAAAAAPwfAAAAAAAAAAAAAAAAAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAID//wcAAP//////////////////////////////////PwAA+P///////////////////wEAwP///////////////////wAA8H8A'+
'AAAAAAAAAAAAAAAAAPg/AAAAAAAAAAAAAAAAAP4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAD//w8AAP//////////////////////////////////fwAA+P///////////////////wMAgP///////////////////wEA4P8AAAAAAAAAAAAAAAAAAPB/'+
'AADA/////////wcAAPwHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+/x8AAP7/////////'+
'/////////////////////////wEA8P///////////////////w8AgP///////////////////wcAwP8BAAAAAAAAAAAAAAAAAOD/AADA/////////x8AAPgP'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH8AAPwAAAAAAAAAAAAAAAD4////////////'+
'/////wMA4P///////////////////x8AgP///////////////////w8AgP8DAAAAAAAAAAAAAAAAAMD/AQDA/////////38AAPAfAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPz///8AAAAAAAAAAAAAAADg////////////////////////////////'+
'/////////z8AAP///////////////////x8AAP8HAAAAAAAAAAAAAAAAAID/AwDA//////////8BAOA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPj///8BAAAAAAAAAAAAAADA/////////////////////z/w/////////////////38AAP7/////'+
'/////////////z8AAP4PAAAAAAAAAAAAAAAAAAD/BwDA//////////8HAMB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAPD///8DAAAAAAAAAAAAAACA/////////////////////z8AAAAAAAAAAD8AAAAAwP8AAPwPAAAAAAD/DwAAAAAAwH8AAPwf'+
'AAAAAAAAAAAAAAAAAAD+DwCA//////////8PAID/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAOD///8HAAAAAAAAAAAAAAAA/////////////////////z8AAAAAAAAAADwAAAAAAP8BAPgPAAAAAAD8DwAAAAAAAP8AAPg/AAAAAAAAAAAAAAAAAAD8'+
'HwAA//////////8fAAD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD///8PAAAAAAAA'+
'AAAAAAAA/v///////////////////38AAAAAAAAAAAAAAAAAAP4DAPAfAAAAAAAAAAAAAAAAAP4BAPB/AAAAAAAAAAAAAAAAAAD4PwAA/v////////8/AAD+'+
'AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID///8fAAAAAAAAAAAAAAAA/P//////////'+
'//////////8AAAAAAAAAAAAAAAAAAPwHAOA/AAAAAAAAAAAAAAAAAPwDAOD/AAAAAAAAAAAAAAAAAADwfwAA/P////////9/AAD8BwAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD///8/AAAAAAAAAAAAAAAA+AcAAADw/wAAAAAA/v////8BAAAAAAAA'+
'AAAAAAAAAPgPAMB/AAAAAAAAAAAAAAAAAPgHAMD/AQAAAAAAAAAAAAAAAADg/wAA+A8+AAAAAMD/AAD4DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+//9/AAAAAAAAAAAAAAAA8AMAAADA/wAAAAAA+P////8DAAAAAAAAAAAAAAAAAPAfAID/AAAA'+
'AAAAAAAAAAAAAPAPAID/AwAAAAAAAAAAAAAAAADA/wEA8A84AAAAAAD/AQDwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAD8AAD4AAAAAAAAAAAAAAAA4AMAAACA/wEAAAAA4P8HAMAHAAAAAAAAAAAAAAAAAOA/AAD/AQAAAAAAAAAAAAAAAOAfAAD/'+
'BwAAAAAAAAAAAAAAAACA/wMA4B9wAAAAAAD+AwDgPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAD4AQDwAQAAAAAAAAAAAAAAwAMAAAAAAAAAAAAAgP8PAIAPAAAAAAAAAAAAAAAAAMB/AAD+AwAAAAAAAAAAAAAAAMA/AAD+DwAAAAAAAAAAAAAAAAAA'+
'/wcAwD8AAAAAAAD8BwDAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwAwDgAwAAAAAA'+
'AAAAAAAAgAMAAAAAAAAAAAAAAP4fAAAfAAAAAAAAAAAAAAAAAID/AAD8BwAAAAAAAAAAAAAAAIB/AAD8HwAAAAAAAAAAAAAAAAAA/g8AgH8AAAAAAAD4DwCA'+
'/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgBwDABwAAAAAAAAAAAAAAAAcAAAAAAAAA'+
'AAAAAPw/AAA+AAAAAAAAAAAAAAAAAAD/AQD4DwAAAAAAAAAAAAAAAAD/AAD4PwAAAAAAAAAAAAAAAAAA/B8AAP8AAAAAAADwHwAA/wEAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADADwCADwAAAAAAAAAAAAAAAA4AAAAAAAAAAAAAAPh/AAB8AAAAAAAA'+
'AAAAAAAAAAD+AwDwHwAAAAAAAAAAAAAAAAD+AQDwfwAAAAAAAAAAAAAAAAAA+D8AAP4BAAAAAADgPwAA/gMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAHwAAHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPD/AAD4AAAAAAAAAAAAAAAAAAD8BwDgPwAA'+
'AAAAAAAAAAAAAAD8AwDg/wAAAAAAAAAAAAAAAAAA8H8AAPwDAAAAAADAfwAA/AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/AQDwAQAAAAAAAAAAAAAAAAD4DwDAfwAAAAAAAAAAAAAAAAD4BwDA'+
'/wEAAAAAAAAAAAAAAAAA4P8AAPgHAAAAAACA/wAA+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAfgAAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/AwDgAwAAAAAAAAAAAAAAAADwHwCA/wAAAAAAAAAAAAAAAADwDwCA/wMAAAAAAAAAAAAAAAAA'+
'wP8BAPAPAAAAAAAA/wEA8B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAA+AAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAID/BwDABwAAAAAAAAAAAAAAAADgPwAA/wEAAAAAAAAAAAAAAADgHwAA/wcAAAAAAAAAAAAAAAAAgP8DAOAfAAAAAAAA/gMA'+
'4D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AEA8AEAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAD/DwCADwAAAAAAAAAAAAAAAADAfwAA/gMAAAAAAAAAAAAAAADAPwAA/g8AAAAAAAAAAAAAAAAAAP8HAMA/AAAAAAAA/AcAwH8AAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AMA4AMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+HwAAHwAAAAAA'+
'AAAAAAAAAACA/wAA/AcAAAAAAAAAAAAAAACAfwAA/B8AAAAAAAAAAAAAAAAAAP4PAIB/AAAAAAAA+A8AgP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AcAwAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8PwAAPgAAAAAAAAAAAAAAAAAA/wEA+A8A'+
'AAAAAAAAAAAAAAAA/wAA+D8AAAAAAAAAAAAAAAAAAPwfAAD/AAAAAAAA8B8AAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAwA8AgA8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4fwAAfAAAAAAAAAAAAAAAAAAA/gMA8B8AAAAAAAAAAAAAAAAA/gEA'+
'8H8AAAAAAAAAAAAAAAAAAPg/AAD+AQAAAAAA4D8AAP4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAgB8AAB8AAAAAAAAAAAAAAAAEAAAAAAAAAAAAAADw/wAA+AAAAAAAAAAAAAAAAAAA/AcA4D8AAAAAAAAAAAAAAAAA/AMA4P8AAAAAAAAAAAAAAAAA'+
'APB/AAD8AwAAAAAAwH8AAPwPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAD4AAAAA'+
'AAAAAAAAAAA4AAAAAAAAAAAAAADg/wEA8AEAAAAAAAAAAAAAAAAA+A8AwH8AAAAAAAAAAAAAAAAA+AcAwP8BAAAAAAAAAAAAAAAAAOD/AAD4BwAAAAAAgP8A'+
'APj/PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH4AAHwAAAAAAAAAAAAAAABwAAAAAAAA'+
'AAAAAADA/wMA4AMAAAAAAAAAAAAAAAAA8B8AgP8AAAAAAAAAAAAAAAAA8A8AgP8DAAAAAAAAAAAAAAAAAMD/AQDwDwAAAAAAAP8BAPD/fwAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPgBAAAAAAAAAAAAAADwAAAAAAAAAAAAAACA/wcAwAcAAAAA'+
'AAAAAAAAAAAA4D8AAP8BAAAAAAAAAAAAAAAA4B8AAP8HAAAAAAAAAAAAAAAAAID/AwDgHwAAAAAAAP4DAOD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgBAPAPAAAAAAAAgP//////AQAAAAAAAAAAAAAA/w8AgA8AAAAAAAAAAAAAAAAAwH8AAP4D'+
'AAAAAAAAAAAAAAAAwD8AAP4PAAAAAAAAAAAAAAAAAAD/BwDAPwAAAAAAAPwHAMD//wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAPADAOAfAAAAAAAAAP//////AwAAAAAAAAAAAAAA/h8AAB8AAAAAAAAAAAAAAAAAgP8AAPwHAAAAAAAAAAAAAAAAgH8A'+
'APwfAAAAAAAAAAAAAAAAAAD+DwCAfwAAAAAAAPgPAID//wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAOAHAMA/AAAAAAAAAP7/////BwAAAAAAAAAAAAAA/D8AAD4AAAAAAAAAAAAAAAAAAP8BAPgPAAAAAAAAAAAAAAAAAP8AAPg/AAAAAAAAAAAAAAAA'+
'AAD8HwAA/wAAAAAAAPAfAAD//wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAPAIB/AAAA'+
'AAAAAPz/////DwAAAAAAAAAAAAAA+H8AAHwAAAAAAAAAAAAAAAAAAP4DAPAfAAAAAAAAAAAAAAAAAP4BAPB/AAAAAAAAAAAAAAAAAAD4PwAA/gEAAAAAAOA/'+
'AAD+/w8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAfAAD/AAAAAAAAAPj/////HwAAAAAA'+
'AAAAAAAA8P8AAPgAAAAAAAAAAAAAAAAAAPwHAOA/AAAAAAAAAAAAAAAAAPwDAOD/AAAAAAAAAAAAAAAAAADwfwAA/AMAAAAAAMB/AAD8/x8AAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAD+AQAAAAAAAPD/////PwAAAAAAAAAAAAAA4P8BAPABAAAA'+
'AAAAAAAAAAAAAPgPAMB/AAAAAAAAAAAAAAAAAPgHAMD/AQAAAAAAAAAAAAAAAADg/wAA+AcAAAAAAID/AAD4/z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+AAD8AwAAAAAAAOD/////fwAAAAAAAAAAAAAAwP8DAOADAAAAAAAAAAAAAAAAAPAfAID/'+
'AAAAAAAAAAAAAAAAAPAPAID/AwAAAAAAAAAAAAAAAADA/wEA8A8AAAAAAAD/AQDw/38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAD4BwAAAAAAAMD//////wAAAAAAAAAAAAAAgP8HAMAHAAAAAAAAAAAAAAAAAOA/AAD/AQAAAAAAAAAAAAAAAOAf'+
'AAD/BwAAAAAAAAAAAAAAAACA/wMA4B8AAAAAAAD+AwDgfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAD4AQDwDwAAAAAAAID//////wEAAAAAAAAAAAAAAP8PAIAPAAAAAAAAAAAAAAAAAMB/AAD+AwAAAAAAAAAAAAAAAMA/AAD+DwAAAAAAAAAAAAAA'+
'AAAA/wcAwD8AAAAAAAD8BwDAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwAwDgHwAA'+
'AAAAAAD//////wMAAAAAAAAAAAAAAP4fAAAfAAAAAAAAAAAAAAAAAID/AAD8BwAAAAAAAAAAAAAAAIB/AAD8HwAAAAAAAAAAAAAAAAAA/g8AgH8AAAAAAAD4'+
'DwCA/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgBwDADwAAAAAAAADA/////wcAAAAA'+
'AAAAAAAAAPw/AAA+AAAAAAAAAAAAAAAAAAD/AQD4DwAAAAAAAAAAAAAAAAD/AAD4PwAAAAAAAAAAAAAAAAAA/B8AAP8AAAAAAADwHwAA/wEAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADADwCADwAAAAAAAAAA/////w8AAAAAAAAAAAAAAPh/AAB8AAAA'+
'AAAAAAAAAAAAAAD+AwDwHwAAAAAAAAAAAAAAAAD+AQDwfwAAAAAAAAAAAAAAAAAA+D8AAP4BAAAAAADgPwAA/uMPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAHwAAHwAAAAAAAAAAfgAA/j8AAAAAAAAAAAAAAPj/AAD4AAAAAAAAAAAAAAAAAAD8BwDg'+
'PwAAAAAAAAAAAAAAAAD8AwDg/wAAAAAAAAAAAAAAAAAA8H8AAPwDAAAAAADAfwAA/McfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPgAAAAAAAAAA/AAA/H8AAAAAAAAAAAAAAPD/AQDwAQAAAAAAAAAAAAAAAAD4DwDAfwAAAAAAAAAAAAAAAAD4'+
'BwDA/wEAAAAAAAAAAAAAAAAA4P8AAPgHAAAAAACA/wAA+I8/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAfgAAfAAAAAAAAAAA+AEA+P8AAAAAAAAAAAAAAOD/AwDgAwAAAAAAAAAAAAAAAADwHwCA/wAAAAAAAAAAAAAAAADwDwCA/wMAAAAAAAAAAAAA'+
'AAAAwP8BAPAPAAAAAAAA/wEA8B9/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gAA+AAA'+
'AAAAAAAA8AMA8P8BAAAAAAAAAAAAAMD/BwDABwAAAAAAAAAAAAAAAADgPwAA/wEAAAAAAAAAAAAAAADgHwAA/wcAAAAAAAAAAAAAAAAAgP8DAOAfAAAAAAAA'+
'/gMA4D/+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wEA8AEAAAAAAAAA4AcA4P8DAAAA'+
'AAAAAAAAAID/DwCADwAAAAAAAAAAAAAAAADAfwAA/gMAAAAAAAAAAAAAAADAPwAA/g8AAAAAAAAAAAAAAAAAAP8HAMA/AAAAAAAA/AcAwH/8AQAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gMA4AMAAAAAAAAAwA8AwP8HAAAAAAAAAAAAAAD/HwAAHwAA'+
'AAAAAAAAAAAAAACA/wAA/AcAAAAAAAAAAAAAAACAfwAA/B8AAAAAAAAAAAAAAAAAAP4PAIB/AAAAAAAA+A8AgP/4AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AcAwAcAAAAAAAAAgB8AgP8PAAAAAAAAAAAAAAD+PwAAPgAAAAAAAAAAAAAAAAAA/wEA'+
'+A8AAAAAAAAAAAAAAAAA/wAA+D8AAAAAAAAAAAAAAAAAAPwfAAD/AAAAAAAA8B8AAP/xBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+A8AgA8AAAAAAAAAAD8AAP8fAAAAAAAAAAAAAAD8fwAAfAAAAAAAAAAAAAAAAAAA/gMA8B8AAAAAAAAAAAAAAAAA'+
'/gEA8H8AAAAAAAAAAAAAAAAAAPg/AAD+AQAAAAAA4D8AAP7jDwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAA8B8AAB8AAAAAAAAAAH4AAP4/AAAAAAAAAAAAAAD4/wAA+AAAAAAAAAAAAAAAAAAA/AcA4D8AAAAAAAAAAAAAAAAA/AMA4P8AAAAAAAAAAAAA'+
'AAAAAPB/AAD8AwAAAAAAwH8AAPzHHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4D8AAD4A'+
'AAAAAAAAAPwAAPx/AAAAAAAAAAAAAADw/wEA8AEAAAAAAAAAAAAAAAAA+A8AwH8AAAAAAAAAAAAAAAAA+AcAwP//AQAAAAAAAAAAAAAAAOD/AAD4BwAAAAAA'+
'gP8AAPiPPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwH8AAHwAAAAAAAAAAPgBAPj/AAAA'+
'AAAAAAAAAADg/wMA4AMAAAAAAAAAAAAAAAAA8B8AgP8AAAAAAAAAAAAAAAAA8A8AgP//AwAAAAAAAAAAAAAAAMD/AQDwDwAAAAAAAP8BAPAffwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8AAPgAAAAAAAAAAPADAPD/AQAAAAAAAAAAAADA/wcAwAcA'+
'AAAAAAAAAAAAAAAA4D8AAP8BAAAAAAAAAAAAAAAA4B8AAP//BwAAAAAAAAAAAAAAAID/AwDgHwAAAAAAAP4DAOA//gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8BAPABAAAAAAAAAOAHAOD/AQAAAAAAAAAAAAAA/w8AgA8AAAAAAAAAAAAAAAAAwH8A'+
'AP4DAAAAAAAAAAAAAAAAwD8AAP7/DwAAAAAAAAAAAAAAAAD/BwDAPwAAAAAAAPwHAMB//AEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4DAOADAAAAAAAAAMAPAMD/AwAAAAAAAAAAAAAA/h8AAB8AAAAAAAAAAAAAAAAAgP8AAPwHAAAAAAAAAAAAAAAA'+
'gH8AAPz/HwAAAAAAAAAAAAAAAAD+DwCAfwAAAAAAAPgPAID/+AMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAPAHAMAHAAAAAAAAAIAfAID/BwAAAAAAAAAAAAAA/D8AAD4AAAAAAAAAAAAAAAAAAP8BAPgPAAAAAAAAAAAAAAAAAP8AAPj/PwAAAAAAAAAA'+
'AAAAAAD8HwAA/wAAAAAAAPAfAAD/8QcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAPAIAP'+
'AAAAAAAAAAA/AAD/DwAAAAAAAAAAAAAA+H8AAHwAAAAAAAAAAAAAAAAAAP4DAPAfAAAAAAAAAAAAAAAAAP4BAPD/fwAAAAAAAAAAAAAAAAD4PwAA/gEAAAAA'+
'AOA/AAD+4w8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAfAAA/AAAAAAAAAAB/AAD+HwAA'+
'AAAAAAAAAAAA8P8AAPgAAAAAAAAAAAAAAAAAAPwHAOA/AAAAAAAAAAAAAAAAAPwDAOD//wAAAAAAAAAAAAAAAADwfwAA/AMAAAAAAMB/AAD8xx8AAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAD+/w8AAAAA4P//AAD8PwAAAAAAAAAAAAAA4P8BAPAB'+
'AAAAAAAAAAAAAAAAAPgPAMB/AAAAAAAAAAAAAAAAAPgHAMD//wEAAAAAAAAAAAAAAADg/wAA+AcAAAAAAID/AAD4jz8AAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+AAD8/x8AAAAAwP//AQD4fwAAAAAAAAAAAAAAwP8DAOADAAAAAAAAAAAAAAAAAPAf'+
'AID/AAAAAAAAAAAAAAAAAPAPAID//wMAAAAAAAAAAAAAAADA/wEA8A8AAAAAAAD/AQDwH38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAD4/z8AAAAAgP//AwDw/wAAAAAAAAAAAAAAgP8HAMAHAAAAAAAAAAAAAAAAAOA/AAD/AQAAAAAAAAAAAAAA'+
'AOAfAAD//wcAAAAAAAAAAAAAAACA/wMA4B8AAAAAAAD+AwDgP/4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAD4AQDw/38AAAAAAP//BwDg/wEAAAAAAAAAAAAAAP8PAIAPAAAAAAAAAAAAAAAAAMB/AAD+AwAAAAAAAAAAAAAAAMA/AAD+/w8AAAAAAAAA'+
'AAAAAAAA/wcAwD8AAAAAAAD8BwDAf/wBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwAwDg'+
'//8AAAAAAP7/DwDA/wMAAAAAAAAAAAAAAP4fAAAfAAAAAAAAAAAAAAAAAID/AAD8BwAAAAAAAAAAAAAAAIB/AAD8/x8AAAAAAAAAAAAAAAAA/g8AgH8AAAAA'+
'AAD4DwCA//gDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgBwDA//8BAAAAAPz/HwCA/wcA'+
'AAAAAAAAAAAAAPw/AAA+AAAAAAAAAAAAAAAAAAD/AQD4DwAAAAAAAAAAAAAAAAD/AAD4/z8AAAAAAAAAAAAAAAAA/B8AAP8AAAAAAADwHwAA//EHAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADADwCAPwAAAAAAAAD/PwAA/w8AAAAAAAAAAAAAAPh/AAB8'+
'AAAAAAAAAAAAAAAAAAD+AwDwHwAAAAAAAAAAAAAAAAD+AQDw/38AAAAAAAAAAAAAAAAA+D8AAP4BAAAAAADgPwAA/uMPAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAHwAAPwAAAAAAAAAAfwAA/h8AAAAAAAAAAAAAAPD/AAD4AAAAAAAAAAAAAAAAAAD8'+
'BwDgPwAAAAAAAAAAAAAAAAD8AwDg//8AAAAAAAAAAAAAAAAA8H8AAPwDAAAAAADAfwAA/McfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPgAAAAAAAAAA/AAA/D8AAAAAAAAAAAAAAOD/AQDwAQAAAAAAAAAAAAAAAAD4DwDAfwAAAAAAAAAAAAAA'+
'AAD4BwDA//8BAAAAAAAAAAAAAAAA4P8AAPgHAAAAAACA/wAA+I8/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAfgAAfAAAAAAAAAAA+AEA+H8AAAAAAAAAAAAAAMD/AwDgAwAAAAAAAAAAAAAAAADwHwCA/wAAAAAAAAAAAAAAAADwDwCA//8DAAAAAAAA'+
'AAAAAAAAwP8BAPAPAAAAAAAA/wEA8B9/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAA'+
'+AAAAAAAAAAA8AMA8P8AAAAAAAAAAAAAAID/BwDABwAAAAAAAAAAAAAAAADgPwAA/wEAAAAAAAAAAAAAAADgHwAA//8HAAAAAAAAAAAAAAAAgP8DAOAfAAAA'+
'AAAA/gMA4D/+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AEA8AEAAAAAAAAA4AcA4P8B'+
'AAAAAAAAAAAAAAD/DwCADwAAAAAAAAAAAAAAAADAfwAA/gMAAAAAAAAAAAAAAADAPwAA/v8PAAAAAAAAAAAAAAAAAP8HAMA/AAAAAAAA/AcAwH/8AQAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AMA4AMAAAAAAAAAwA8AwP8DAAAAAAAAAAAAAAD+HwAA'+
'HwAAAAAAAAAAAAAAAACA/wAA/AcAAAAAAAAAAAAAAACAfwAA/P8fAAAAAAAAAAAAAAAAAP4PAIB/AAAAAAAA+A8AgP/4AwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AcAwAcAAAAAAAAAgB8AgP8HAAAAAAAAAAAAAAD8PwAAPgAAAAAAAAAAAAAAAAAA'+
'/wEA+A8AAAAAAAAAAAAAAAAA/wAA+P8/AAAAAAAAAAAAAAAAAPwfAAD/AAAAAAAA8B8AAP/xBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwA8AgA8AAAAAAAAAAD8AAP8PAAAAAAAAAAAAAAD4fwAAfAAAAAAAAAAAAAAAAAAA/gMA8B8AAAAAAAAAAAAA'+
'AAAA/gEA8P9/AAAAAAAAAAAAAAAAAPg/AAD+AQAAAAAA4D8AAP7jDwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAgB8AAB8AAAAAAAAAAH4AAP4fAAAAAAAAAAAAAADw/wAA+AAAAAAAAAAAAAAAAAAA/AcA4D8AAAAAAAAAAAAAAAAA/AMA4P//AAAAAAAA'+
'AAAAAAAAAPB/AAD8AwAAAAAAwH8AAPzHHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8A'+
'AD4AAAAAAAAAAPwAAPw/AAAAAAAAAAAAAADg/wEA8AEAAAAAAAAAAAAAAAAA+A8AwH8AAAAAAAAAAAAAAAAA+AcAwP//AQAAAAAAAAAAAAAAAOD/AAD4DwAA'+
'AAAAgP8AAPiPPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH4AAHwAAAAAAAAAAPgBAPh/'+
'AAAAAAAAAAAAAADA/wMA4AMAAAAAAAAAAAAAAAAA8B8AgP8AAAAAAAAAAAAAAAAA8A8AgP//AwAAAAAAAAAAAAAAAMD/AQDwHwAAAAAAAP8BAPAffwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPgAAAAAAAAAAPADAPD/AAAAAAAAAAAAAACA/wcA'+
'wAcAAAAAAAAAAAAAAAAA4D8AAP8BAAAAAAAAAAAAAAAA4B8AAP//BwAAAAAAAAAAAAAAAID/AwDgPwAAAAAAAP4DAOA//gAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgBAPABAAAAAAAAAOAHAOD/AQAAAAAAAAAAAAAA/w8AgB8AAAAAAAAAAAAAAAAA'+
'wH8AAP4DAAAAAAAAAAAAAAAAwD8AAP7/DwAAAAAAAAAAAAAAAAD/BwDAfwAAAAAAAPwHAMB//AEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPADAOADAAAAAAAAAMAPAMD/AwAAAAAAAAAAAAAA/h8AAD8AAAAAAAAAAAAAAAAAgP8AAPwHAAAAAAAAAAAA'+
'AAAAgH8AAPz/HwAAAAAAAAAAAAAAAAD+DwCA/wAAAAAAAPgPAID/+AMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAOAHAMAHAAAAAAAAAIAfAID/BwAAAAAAAAAAAAAA/D8AAD4AAAAAAAAAAAAAAAAAAP8BAPgPAAAAAAAAAAAAAAAAAP8AAPj/PwAAAAAA'+
'AAAAAAAAAAD8HwAA/wEAAAAAAPAfAAD/8QcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAP'+
'AIAfAAAAAAAAAIA/AAD/DwAAAAAAAAAAAAAA+H8AAHwAAAAAAAAAAAAAAAAAAP4DAPAfAAAAAAAAAAAAAAAAAP4BAPD/fwAAAAAAAAAAAAAAAAD4PwAA/gMA'+
'AAAAAOA/AAD+4w8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAfAAD/fwAAAAAAAPh/AAD+'+
'HwAAAAAAAAAAAAAA8P8AAPgAAAAAAAAAAAAAAAAAAPwHAOA/AAAAAAAAAAAAAAAAAPwDAOD//wAAAAAAAAAAAAAAAADwfwAA/AcAAAAAAMB/AAD8xx8AAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAD+/wAAAAAAAPD/AAD8PwAAAAAAAAAAAAAA4P8B'+
'APABAAAAAAAAAAAAAAAAAPgPAMB/AAAAAAAAAAAAAAAAAPgHAMD//wEAAAAAAAAAAAAAAADg/wAA+A8AAAAAAID/AAD4jz8AAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+AAD8/wEAAAAAAOD/AQD4fwAAAAAAAAAAAAAAwP8DAOADAAAAAAAAAAAAAAAA'+
'APgfAID/AAAAAAAAAAAAAAAAAPAPAID//wMAAAAAAAAAAAAAAADA/wEA8B8AAAAAAAD/AQDwH38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAD4/wMAAAAAAMD/AwDw/wAAAAAAAAAAAAAAgP8HAMAHAAAAAAAAAAAAAAAAAPg/AAD/AQAAAAAAAAAA'+
'AAAAAOAfAAD//wcAAAAAAAAAAAAAAACA/wMA4D8AAAAAAAD+AwDgP/4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAD4AQDwAwAAAAAAAADwBwDg/wEAAAAAAAAAAAAAAP8PAIAPAAAAAAAAAAAAAAAAAPB/AAD+AwAAAAAAAAAAAAAAAMA/AAD+/w8AAAAA'+
'AAAAAAAAAAAA/wcAwH8AAAAAAAD8BwDAf/wBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADw'+
'AwDgAwAAAAAAAADADwDA/wMAAAAAAAAAAAAAAP4fAAAfAAAAAAAAAAAAAAAAAOD/AAD8BwAAAAAAAAAAAAAAAIB/AAD8/x8AAAAAAAAAAAAAAAAA/g8AgH8A'+
'AAAAAAD4DwCA//gDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgBwDABwAAAAAAAACAHwCA'+
'/wcAAAAAAAAAAAAAAPw/AAA+AAAAAAAAAAAAAAAAAMD/AQD4DwAAAAAAAAAAAAAAAAD/AAD4/z8AAAAAAAAAAAAAAAAA/B8AAP8AAAAAAADwHwAA//EHAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADADwCADwAAAAAAAAAAPwAA/w8AAAAAAAAAAAAAAPh/'+
'AAB8AAAAAAAAAAAAAAAAAID/AwDwHwAAAAAAAAAAAAAAAAD+AQDw/38AAAAAAAAAAAAAAAAA+D8AAP4BAAAAAADgPwAA/uMPAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAHwAAHwAAAAAAAAAAfgAA/h8AAAAAAAAAAAAAAPD/AAD4AAAAAAAAAAAAAAAA'+
'AAD/BwDgPwAAAAAAAAAAAAAAAAD8AwDg//8AAAAAAAAAAAAAAAAA8H8AAPwDAAAAAADAfwAA/McfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPgAAAAAAAAAA/AAA/D8AAAAAAAAAAAAAAOD/AQDwAQAAAAAAAAAAAAAAAAD+DwDAfwAAAAAAAAAA'+
'AAAAAAD4BwDA//8BAAAAAAAAAAAAAAAA4P8AAPgHAAAAAACA/wAA+I8/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAfgAAfAAAAAAAAAAA+AEA+H8AAAAAAAAAAAAAAMD/AwDgAwAAAAAAAAAAAAAAAAD8HwCA/wAAAAAAAAAAAAAAAADwDwCA//8DAAAA'+
'AAAAAAAAAAAAwP8BAPAPAAAAAAAA/wEA8B9/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'/AAA+AAAAAAAAAAA8AMA8P8AAAAAAAAAAAAAAID/BwDABwAAAAAAAAAAAAAAAAD4PwAA/wEAAAAAAAAAAAAAAADgHwAA//8HAAAAAAAAAAAAAAAAgP8DAOAf'+
'AAAAAAAA/gMA4D/+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AEA8AMAAAAAAAAA8AcA'+
'4P8BAAAAAAAAAAAAAAD/DwCADwAAAAAAAAAAAAAAAADwfwAA/gMAAAAAAAAAAAAAAADAPwAA/v8PAAAAAAAAAAAAAAAAAP8HAMA/AAAAAAAA/AcAwH/8AQAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AMA4P8BAAAAAAAA/w8AwP8DAAAAAAAAAAAAAAD+'+
'HwAAHwAAAAAAAAAAAAAAAADA/wAA/AcAAAAAAAAAAAAAAACAfwAA/P8fAAAAAAAAAAAAAAAAAP4PAIB/AAAAAAAA+A8AgP/4AwAAAAAAAAAAAAAAAAAAAAAA'+
'AAD4AQDwAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AcAwP8DAAAAAAAA/h8AgP8HAAAAAAAAAAAAAAD8PwAAPgAAAAAAAAAAAAAA'+
'AAAA/wEA+A8AAAAAAAAAAAAAAAAA/wAA+P8/AAAAAAAAAAAAAAAAAPwfAAD/AAAAAAAA8B8AAP/xBwAAAAAAAAAAAAAAAAAAAAAAAADwAwDgAwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwA8AgP8HAAAAAAAA/D8AAP8PAAAAAAAAAAAAAAD4fwAAfAAAAAAAAAAAAAAAAAAA/gMA8B8AAAAAAAAA'+
'AAAAAAAA/gEA8P9/AAAAAAAAAAAAAAAAAPg/AAD+AQAAAAAA4D8AAP7jDwAAAAAAAAAAAAAAAAAAAAAAAADgBwDABwAAAAAAAAAAAAAAAAAAAAAAAID///9/'+
'AAAAAAAAAAAAAAAAAAAAgB8AAP8PAAAAAAAA+H8AAP4fAAAAAAAAAAAAAADw/wAA+AAAAAAAAAAAAAAAAAAA/AcA4D8AAAAAAAAAAAAAAAAA/AMA4P//AAAA'+
'AAAAAAAAAAAAAPB/AAD8AwAAAAAAwH8AAPzHHwAAAAAAAAAAAAAAAAAAAAAAAADADwCADwAAAAAAAAAAAAAAAAAAAAAAAAD/////AAAAAAAAAAAAAAAAAAAA'+
'AD8AAP4fAAAAAAAA8P8AAPw/AAAAAAAAAAAAAADg/wEA8AEAAAAAAAAAAAAAAAAA+A8AwH8AAAAAAAAAAAAAAAAA+AcAwP//AQAAAAAAAAAAAAAAAOD/AAD4'+
'BwAAAAAAgP8AAPiPPwAAAAAAAAAAAAAAAAAAAAAAAACAHwAAHwAAAAAAAAAAAAAAAAAAAAAAAAD+////AQAAAAAAAAAAAAAAAAAAAH4AAPw/AAAAAAAA4P8B'+
'APh/AAAAAAAAAAAAAADA/wMA4AMAAAAAAAAAAAAAAAAA8B8AgP8AAAAAAAAAAAAAAAAA8A8AgP//AwAAAAAAAAAAAAAAAMD/AQDwDwAAAAAAAP8BAPAffwAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAPwAAPgAAAAAAAAAAAAAAAAAAAAAAAAD8////AwAAAAAAAAAAAAAAAAAAAPwAAPh/AAAAAAAAwP8DAPD/AQAAAAAAAAAAAADA'+
'/wcAwAcAAAAAAAAAAAAAAAAA4D8AAP8BAAAAAAAAAAAAAAAA4B8AAP//BwAAAAAAAAAAAAAAAID/AwDgHwAAAAAAAP4DAOA//gAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAfgAAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgBAPD/AAAAAAAAgP8HAOD/DwAAAAAAAAAAAADA/w8AgA8AAAAAAAAAAAAA'+
'AAAAwH8AAP4DAAAAAAAAAAAAAAAAwD8AAP7/DwAAAAAAAAAAAAAAAAD/BwDAPwAAAAAAAPwHAMB//AEAAAAAAAAAAAAAAAAAAAAAAAAA/P///wAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPD/////AQAAAAAAAP//////PwAAAAAAAAAAAADA/////x8AAAAAAAAAAAAAAAAAgP8AAPwHAAAAAAAA'+
'AAAAAAAAgH8AAPz/HwAAAAAAAAAAAAAAAAD+DwCAfwAAAAAAAPgPAID/+AMAAAAAAAAAAAAAAAAAAAAAAAAA+P///wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAOD/////AwAAAAAAAP7//////wAAAAAAAAAAAADA/////z8AAAAAAAAAAAAAAAAAAP8BAPgPAAAAAAAAAAAAAAAAAP8AAPj/PwAA'+
'AAAAAAAAAAAAAAD8HwAA/wEAAAAAAPgfAAD/8QcAAAAAAAAAAAAAAAAAAAAAAAAA8P///wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AMD/////BwAAAAAAAPz//////////////////////////38AAAAAAAAAAAAAAAAAAP4DAPAfAAAAAAAAAAAAAAAAAP4BAPD/fwAAAAAAAAAAAAAAAAD4PwAA'+
'/v8PAAAA+P8/AAD+4w8AAAAAAAAAAAAAAAAAAAAAAAAA4P///wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/////DwAAAAAAAPj/'+
'//////////////////////////8AAAAAAAAAAAAAAAAAAPwHAOA/AAAAAAAAAAAAAAAAAPwDAOD//wAAAAAAAAAAAAAAAADwfwAA/P8fAAAA8P9/AAD8xx8A'+
'AAAAAAAAAAAAAAAAAAAAAAAAwP///w8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/////HwAAAAAAAPD/////////////////////'+
'//////8BAAAAAAAAAAAAAAAAAPgPAMB/AAAAAAAAAAAAAAAAAPgHAMD//wEAAAAAAAAAAAAAAADg/wAA+P8/AAAA4P//AAD4jz8AAAAAAAAAAAAAAAAAAAAA'+
'AAAAgP///x8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAAAAAAD+////PwAAAAAAAOD///////////////////////////8DAAAAAAAAAAAA'+
'AAAAAPAfAID/AAAAAAAAAAAAAAAAAPAPAID//wMAAAAAAAAAAAAAAADA/wEA8P9/AAAAwP//AQDwH38AAAAAAAAAAAAAAAAAAAAAAAAAAP///z8AAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAeAAAAAAD8////fwAAAAAAAMD///////////////////////////8HAAAAAAAAAAAAAAAAAOA/AAD/AQAAAAAA'+
'AAAAAAAAAOAfAAD//wcAAAAAAAAAAAAAAACA/wMA4P//AAAAgP//AwDgP/4AAAAAAAAAAAAAAAAAAAAAAAAAAP7//38AAAAAAAAAAAAAAACABwAAAAAAAAAA'+
'APD//z8AAAAAAAA8AAAAAAD4/////wAAAAAAAID///////////////////////////8PAAAAAAAAAAAAAAAAAMB/AAD+AwAAAAAAAAAAAAAAAMA/AAD+/w8A'+
'AAAAAAAAAAAAAAAA/wcAwP//AQAAAP//BwDAf/wBAAAAAAAAAAAAAAAAAAAAAAAAAP4AAPgBAAAAAAAAAAAAAACAHwAAAMD/AwAAAPD///8AAAAAAAD8AAAA'+
'AAD4AwDg/wMAAAAAAID/DwCA//////////////////8fAAAfAAAAAAAAAAAAAAAAAID/AAD8BwAAAAAAAAAAAAAAAIB/AAD8/x8AAAAAAAAAAAAAAAAA/g8A'+
'gP//AwAAAP7/DwCA//gDAAAAAAAAAAAAAAAAAAAAAAAAAPwBAPD/////////////////////////////////////////////////////AwDA//8AAAAAAPz/'+
'HwAA//////////////////8fAAA+AAAAAAAAAAAAAAAAAAD/AQD4DwAAAAAAAAAAAAAAAAD/AAD4/z8AAAAAAAAAAAAAAAAA/B8AAP//BwAAAPz/HwAA//EH'+
'AAAAAAAAAAAAAAAAAAAAAAAAAPgDAMD/////////////////////////////////////////////////////BwCA//8BAAAAAPj/PwAA/P//////////////'+
'//8/AAB8AAAAAAAAAAAAAAAAAAD+AwDwHwAAAAAAAAAAAAAAAAD+AQDw/38AAAAAAAAAAAAAAAAA+D8AAP7/DwAAAPj/PwAA/uMPAAAAAAAAAAAAAAAAAAAA'+
'AAAAAPAHAID/////////////////////////////////////////////////////BwAA//8DAAAAAPD/fwAA+P////////////////8/AAD4AQAAAAAAAAAA'+
'AAAAAAD+BwDgPwAAAAAAAAAAAAAAAAD8AwDg//8AAAAAAAAAAAAAAAAA8H8AAPz/HwAAAPD/fwAA/McfAAAAAAAAAAAAAAAAAAAAAAAAAOAPAAD+////////'+
'////////////////////////////////////////////BwAA/v8HAAAAAOD//wAA4P////////////////8/AADw/38AAAAAAAAAAAAAAP7/DwDAfwAAAAAA'+
'AAAAAAAAAAD4BwDA//8BAAAAAAAAAAAAAAAA4P8AAPgPPgAAAADA/wAA+I8/AAAAAAAAAAAAAAAAAAAAAAAAAIAfAADw////////////////////////////'+
'////////////////////////BwAA/P8PAAAAAMD//wEAAP////////////////8/AADg//8AAAAAAAAAAAAAAPz/HwCA/wAAAAAAAAAAAAAAAADwDwCA//8D'+
'AAAAAAAAAAAAAAAAwP8BAPAPOAAAAAAA/wEA8B9/AAAAAAAAAAAAAAAAAAAAAAAAAAA/AACAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAD8AQAA+P8fAAAAAID//wMAAPgDAAAAAAAAAAAAAOAPAADA//8BAAAAAAAAAAAAAPj/PwAA/wEAAAAAAAAAAAAAAADgHwAA//8HAAAAAAAAAAAAAAAAgP8D'+
'AOAfAAAAAAAA/gMA4D/+AAAAAAAAAAAAAAAAAAAAAAAAAAB+AAAA/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AwAA8P8/AAAAAAD/'+
'/wcAAPAHAAAAAAAAAAAAAMAfAACA//8DAAAAAAAAAAAAAPD/fwAA/gMAAAAAAAAAAAAAAADAPwAA/v8PAAAAAAAAAAAAAAAAAP8HAMA/AAAAAAAA/AcAwH/8'+
'AQAAAAAAAAAAAAAAAAAAAAAAAAD8AAAA/gEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwBwAA4P9/AAAAAAD+/w8AAOAPAAAAAAAAAAAA'+
'AIA/AAAA//8HAAAAAAAAAAAAAOD//wAA/AcAAAAAAAAAAAAAAACAfwAA/P8fAAAAAAAAAAAAAAAAAP4PAIB/AAAAAAAA+A8AgP/4AwAAAAAAAAAAAAAAAAAA'+
'AAAAAAD4AQAA/AMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgDwAAwP8HAAAAAAAA/x8AAMAfAAAAAAAAAAAAAAB/AAAA/v8PAAAAAAAA'+
'AAAAAMD//wEA+A8AAAAAAAAAAAAAAAAA/wAA+P8/AAAAAAAAAAAAAAAAAPwfAAD/AAAAAAAA8B8AAP/xBwAAAAAAAAAAAAAAAAAAAAAAAADwAwAA+AcAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAHwAAgP8HAAAAAAAA/D8AAIA/AAAAAAAAAAAAAAD+AAAA/P8fAAAAAAAAAAAAAID//wMA8B8AAAAA'+
'AAAAAAAAAAAA/gEA8P//fwAAAAAAAAAAAAAAAPg/AAD+AQAAAAAA4D8AAP7jDwAAAAAAAAAAAAAAAAAAAAAAAADgBwAA8A8AAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAACAPwAAAP8PAAAAAAAA+H8AAAB/AAAAAAAAAAAAAAD8AQAA+P8/AAAAAAAAAAAAAAD//wcA4D8AAAAAAAAAAAAAAAAA/AMA4P//'+
'/wAAAAAAAAAAAAAAAPB/AAD8AwAAAAAAwH8AAPzHHwAAAAAAAAAAAAAAAAAAAAAAAADADwAA4B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAfwAAAP4fAAAAAAAA8P8AAAD+AAAAAAAAAAAAAAD4AwAA8P8/AAAAAAAAAAAAAAD+/w8AwH8AAAAAAAAAAAAAAAAA+AcAwP///wEAAAAAAAAAAAAAAOD/'+
'AAD4BwAAAAAAgP8AAPiPPwAAAAAAAAAAAAAAAAAAAAAAAACAHwAAwD8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gAAAPw/AAAAAAAA'+
'4P8BAAD8AQAAAAAAAAAAAADwBwAA4P8/AAAAAAAAAAAAAAD8/x8AgP8AAAAAAAAAAAAAAAAA8A8AgP///wMAAAAAAAAAAAAAAMD/AQDwDwAAAAAAAP8BAPAf'+
'fwAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAgH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AEAAPh/AAAAAAAAwP8DAAD4AwAAAAAAAAAA'+
'AADgDwAAwP8/AAAAAAAAAAAAAAD4/z8AAP8BAAAAAAAAAAAAAAAA4B8AAP///wcAAAAAAAAAAAAAAID/AwDgHwAAAAAAAP4DAOA//gAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAfgAAAP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AMAAPD/AAAAAAAAgP8HAADwBwAAAAAAAAAAAADAHwAAgP8/AAAAAAAA'+
'AAAAAADw/38AAP4DAAAAAAAAAAAAAAAAwD8AAP7//w8AAAAAAAAAAAAAAAD/BwDAPwAAAAAAAPwHAMB//AEAAAAAAAAAAAAAAAAAAAAAAAAA/AAAAP4BAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AcAAOD/AQAAAAAAAP8PAADgDwAAAAAAAAAAAACAPwAAAP9/AAAAAAAAAAAAAADg//8AAPwHAAAA'+
'AAAAAAAAAAAAgH8AAPz//x8AAAAAAAAAAAAAAAD+DwCAfwAAAAAAAPgPAID/+AMAAAAAAAAAAAAAAAAAAAAAAAAA+AEAAPwDAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAA4A8AAMD/AwAAAAAAAP4fAADAHwAAAAAAAAAAAAAAfwAAAP7/AAAAAAAAAAAAAADA//8BAPgPAAAAAAAAAAAAAAAAAP8AAPj/'+
'/z8AAAAAAAAAAAAAAAD8HwAA/wAAAAAAAPAfAAD/8QcAAAAAAAAAAAAAAAAAAAAAAAAA8AMAAPgHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAwB8AAID/BwAAAAAAAPw/AACAPwAAAAAAAAAAAAAA/gAAAPz/AQAAAAAAAAAAAACA//8DAPAfAAAAAAD4HwAAAAAAAP4BAPD//38AAAAAAAAAAAAAAPD/'+
'PwAA/gEAAAAAAOA/AAD+4w8AAAAAAAAAAAAAAAAAAAAAAAAA4AcAAPAPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgD8AAAD/DwAAAAAA'+
'APh/AAAAfwAAAAAAAAAAAAAA/AEAAPj/AwAAAAAAAAAAAAAA//8HAOB/AAAAAAD4fwAAAAAAAP4DAOD///8AAAAAAAAAAAAAAOD/fwAA/AMAAAAAAMB/AAD8'+
'xx8AAAAAAAAAAAAAAAAAAAAAAAAAwA8AAOAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH8AAAB+AAAAAAAAAAD+AAAA/gAAAAAAAAAA'+
'AAAA+AMAAPD/BwAAAAAAAAAAAAAA/v8PAMD///////////////////8HAMD///8BAAAAAAAAAAAAAMD//wAA+AcAAAAAAID/AAD4jz8AAAAAAAAAAAAAAAAA'+
'AAAAAAAAgB8AAMA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4AAAB8AAAAAAAAAAD4AQAA/AEAAAAAAAAAAAAA8AcAAOD/DwAAAAAA'+
'AAAAAAAA/P8fAID///////////////////8PAID///8DAAAAAAAAAAAAAID//wEA8A8AAAAAAAD/AQDwH38AAAAAAAAAAAAAAAAAAAAAAAAAAD8AAIB/AAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwBAAD4AAAAAAAAAADwAwAA+AMAAAAAAAAAAAAA4A8AAMD/HwAAAAAAAAAAAAAA+P8/AAD/////'+
'//////////////8fAAD///8HAAAAAAAAAAAAAAD//wMA4B8AAAAAAAD+AwDgP/4AAAAAAAAAAAAAAAAAAAAAAAAAAH4AAAD/AAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAPgDAADwAQAAAAAAAADgBwAA8AcAAAAAAAAAAAAAwB8AAID/PwAAAAAAAAAAAAAA8P9/AAD+//////////////////8/AAD+'+
'//8HAAAAAAAAAAAAAAD+/wcAwD8AAAAAAAD8BwDAf/wBAAAAAAAAAAAAAAAAAAAAAAAAAPwAAAD+AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAPAHAADgAwAAAAAAAADADwAA4A8AAAAAAAAAAAAAgD8AAAD/fwAAAAAAAAAAAAAA4P//AAD4//////////////////9/AAD8//8HAAAAAAAAAAAAAAD8'+
'/w8AgH8AAAAAAAD4DwCA//gDAAAAAAAAAAAAAAAAAAAAAAAAAPj///////////////////////////////////////////////////////9/AADABwAAAAAA'+
'AACAHwAA8P////////////////8DAAD+/wAAAAAAAAAAAAAAwP//AQDg//////////////////9/AADw//8PAAAAAAAAAAAAAAD4/w8AAP8AAAAAAADwHwAA'+
'//EHAAAAAAAAAAAAAAAAAAAAAAAAAPj/////////////////////////////////////////////////////////AQCADwAAAAAAAAAAPwAA+P//////////'+
'//////8PAAD8/wEAAAAAAAAAAAAAgP//AwDA////////////////////AADA//8/AAAAAAAAAAAAAAD4/w8AAP4DAAAAAADgPwAA/uMPAAAAAAAAAAAAAAAA'+
'AAAAAAAA/v//////////////////////////////////////////////////////////DwAAHwAAAAAAAAAAfgAA+P////////////////9/AAD4/wMAAAAA'+
'AAAAAAAAAP//BwAA//////////////////9/AAAA/////////////////////w8AAPwHAAAAAADAfwAA/McfAAAAAAAAAAAAAAAAAAAAAAAA/P//////////'+
'////////////////////////////////////////////////HwAAPgAAAAAAAAAA/AAA8P//////////////////AADw/wcAAAAAAAAAAAAAAP7/DwAA8P//'+
'//////////////8/AAAA+P///////////////////wcAAPgPAAAAAACA/wAA+I8/AAAAAAAAAAAAAAAAAAAAAAAA+P//////////////////////////////'+
'////////////////////////////fwAAfAAAAAAAAAAA+AEA8P//////////////////AwDg/w8AAAAAAAAAAAAAAPz/HwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAPAfAAAAAAAA/wEA8B8AAAAAAAAAAAAAAAAAAAAAAAAAAID/////PwAAAAAAAAAAAHwAAP4BAAAAAAAAAADgBwDwHwAAAAAA'+
'PwAAAAAA/gAA+AAAAAAAAAAA8AMA4AcAAAB+AAAAAP//////BwDA/x8AAAAAAAAAAAAAAPj/PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAOA/AAAAAAAA/gMA4D8AAAAAAAAAAAAAAAAAAAAAAAAAAAD+////PwAAAAAAAAAAAHAAAPgBAAAAAAAAAACABwDAHwAAAAAAPAAAAAAA+P///wEAAAAA'+
'AAAA4P///wcAAAB4AAAAAPz//////////z8AAAAAAAAAAAAAAPD/fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMB/AAAAAAAA/AcA'+
'wH8AAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAAAfgAAAAAAAAAAAAAAAPADAAAAAAAAAAAADwCAPwAAAAAAAAAAAAAA8P///wMAAAAAAAAAwP///w8AAADwAAAA'+
'AAAAAADg/////38AAAAAAAAAAAAAAOD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AAAAAAAA+A8AgP8BAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAD4AQAA/AAAAAAAAAAAAAAAAOAHAAAAAAAAAAAAAAAAfwAAAAAAAAAAAAAA4P///wcAAAAAAAAAgP///x8AAAAAAAAAAAAAAADA//////8AAAAA'+
'AAAAAAAAAMD//wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/AQAAAAAA8B8AAP//BwAAAAAAAAAAAAAAAAAAAAAAAADwAwAA+AEA'+
'AAAAAAAAAAAAAMAPAAAAAAAAAAAAAAAA/gAAAAAAAAAAAAAAwP///w8AAAAAAAAAAP///z8AAAAAAAAAAAAAAACA//////8BAAAAAAAAAAAAAID//wMAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AwAAAAAA4D8AAP7/DwAAAAAAAAAAAAAAAAAAAAAAAADgBwAA8AMAAAAAAAAAAAAAAIAfAAAA'+
'AAAAAAAAAAAA/AEAAAAAAAAAAAAAgP///x8AAAAAAAAAAP7//38AAAAAAAAAAAAAAAAA//////8DAAAAAAAAAAAAAAD//wcAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAD8BwAAAAAAwH8AAPz/HwAAAAAAAAAAAAAAAAAAAAAAAADADwAA4AcAAAAAAAAAAAAAAAA/AAAAAAAAAAAAAAAA+AMAAAAA'+
'AAAAAAAAAP///z8AAAAAAAAAAPz///8AAAAAAAAAAAAAAAAA/v////8HAAAAAAAAAAAAAAD+/w8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAD4DwAAAAAAgP8AAPj/PwAAAAAAAAAAAAAAAAAAAAAAAACAHwAAwA8AAAAAAAAAAAAAAAB+AAAAAAAAAAAAAAAA8AcAAAAAAAAAAAAAAP7//38AAAAA'+
'AAAAAPj///8BAAAAAAAAAAAAAAAA/P////8PAAAAAAAAAAAAAAD8/x8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwHwAAAAAAAP8B'+
'APD/fwAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAgB8AAAAAAAAAAAAAAAD8AAAAAAAAAAAAAAAA4A8AAAAAAAAAAAAAAPz///8AAAAAAAAAAPD///8DAAAAAAAA'+
'AAAAAAAA+P////8fAAAAAAAAAAAAAAD4/z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgHwAAAAAAAP4DAOD//wAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAfgAAAD8AAAAAAAAAAAAAAAD4AQAAAAAAAAAAAAAAwB8AAAAAAAAAAAAAAPgBAPABAAAAAAAAAOAHAOAHAAAAAAAAAAAAAAAA8A8AgP8/AAAA'+
'AAAAAAAAAADw/38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAPwAAAAAAAPwHAMD//wEAAAAAAAAAAAAAAAAAAAAAAAAA/AAAAH4A'+
'AAAAAAAAAAAAAADwAwAAAAAAAAAAAAAAgD8AAAAAAAAAAAAAAPADAOADAAAAAAAAAMAPAMAPAAAAAAAAAAAAAAAA4B8AAP9/AAAAAAAAAAAAAADg//8AAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAfwAAAAAAAPgPAID//wMAAAAAAAAAAAAAAAAAAAAAAAAA+AEAAPwAAAAAAAAAAAAAAADgBwAA'+
'AAAAAAAAAAAAAH8AAAAAAAAAAAAAAOAHAMAHAAAAAAAAAIAfAIAfAAAAAAAAAAAAAAAAwD8AAP7/AAAAAAAAAAAAAADA//8BAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAA/wAAAAAAAPAfAAD//wcAAAAAAAAAAAAAAAAAAAAAAAAA8AMAAPgBAAAAAAAAAAAAAADADwAAAAAAAAAAAAAAAP4AAAAA'+
'AAAAAAAAAMAPAIAPAAAAAAAAAAA/AAA/AAAAAAAAAAAAAAAAgH8AAPz/AQAAAAAAAAAAAACA//8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA/wEAAAAAAOA/AAD+/w8AAAAAAAAAAAAAAAAAAAAAAAAAAAQAAPADAAAAAAAAAAAAAACAHwAAAAAAAAAAAAAAAPwBAAAAAAAAAAAAAIAfAAAfAAAA'+
'AAAAAAB+AAB+AAAAAAAAAAAAAAAAAP8AAPj/AwAAAAAAAAAAAAAA//8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gMAAAAAAMB/'+
'AAD8DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAA+AAAAAAAAAAD8AAD8AAAAAAAA'+
'AAAAAAAAAP4BAPD/BwAAAAAAAAAAAAAA/v8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wcAAAAAAID/AAD4DwAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+AAB8AAAAAAAAAAD4AQD4AQAAAAAAAAAAAAAAAPwDAOD/DwAA'+
'AAAAAAAAAAAA/P8fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/w8AAAAAAAD/AQDwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAD4AAAAAAAAAADwAwDwAwAAAAAAAAAAAAAAAPgHAMD/HwAAAAAAAAAAAAAA+P8/AAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/h8AAAAAAAD+AwDgPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AQDwAQAAAAAAAADgBwDgBwAAAAAAAAAAAAAAAPAPAID/PwAAAAAAAAAAAAAA8P9/AAAA////////////////////'+
'//////////////////////8A8P///z8AAAAAAAD8BwDAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAADwAwDgBwAAAAAAAADgDwDADwAAAAAAAAAAAAAAAOAfAAD/fwAAAAAAAAAAAAAA4P//AADA////////////////////////////////////////'+
'//8B4P///38AAAAAAAD4DwCA/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgBwDA//8B'+
'AAAAAPz/HwCAHwAAAAAAAAAAAAAAAMA/AAD+/wAAAAAAAAAAAAAAwP//AQDg//////////////////////////////////////////8DwP////8AAAAAAADw'+
'HwAA/wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADADwCA//8DAAAAAPj/PwAAPwAAAAAA'+
'AAAAAAAAAIB/AAD8/wEAAAAAAAAAAAAAgP//AwDA//////////////////////////8fAAAAAAAAAAAAAAAAgP////8BAAAAAADgPwAA/gMAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAHwAA//8HAAAAAPD/fwAAfgAAAAAAAAAAAAAAAAD/AAD4/wMA'+
'AAAAAAAAAAAAAP//BwDA//////////////////////////8fAAAAAAAAAAAAAAAAAP////8DAAAAAADAfwAA/AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAA/v8PAAAAAOD//wAA/AAAAAAAAAAAAAAAAAD+AQDw/wcAAAAAAAAAAAAAAP7/DwCA'+
'//////////////////////////8/AAAAAAAAAAAAAAAAAP7///8HAAAAAACA/wAA+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfgAA/P8fAAAAAMD//wEA+AEAAAAAAAAAAAAAAAD8AwDg/w8AAAAAAAAAAAAAAPz/HwCA////////////////////'+
'//////9/AAAAAAAAAAAAAAAAAPz///8PAAAAAAAA/wEA8B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAA/AAA+P8/AAAAAID//wMA8AMAAAAAAAAAAAAAAP//BwDA/x8AAAAAAAAAAAAAAPj/PwAA////////////////////////////AAAAAAAAAAAA'+
'AAAAAPj///8fAAAAAAAA/gMA4D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AEA8P9/'+
'AAAAAAD//wcA4AcAAAAAAAAAAAAAAP7/DwCA/z8AAAAAAAAAAAAAAPD/fwAA/v//////////////////////////AQAAAAAAAAAAAAAAAPD///8/AAAAAAAA'+
'/AcAwH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AMA4AcAAAAAAAAA4A8AwA8AAAAA'+
'AAAAAAAAAPz/HwAA/38AAAAAAAAAAAAAAOD//wAA/H8AAAAAAAAAAAA/AAAAAAAAAAD4AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+A8AgP8AAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AcAwAcAAAAAAAAAgB8AgB8AAAAAAAAAAAAAAPj/PwAA/v8A'+
'AAAAAAAAAAAAAMD//wEA+H8AAAAAAAAAAAAAAAAAAAAAAADgBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8B8AAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwA8AgA8AAAAAAAAAAD8AAD8AAAAAAAAAAAAAAPD/fwAA/P8BAAAAAAAAAAAAAID//wMA'+
'8P8AAAAAAAAAAAAAAAAAAAAAAADADwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4D8AAP4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgB8AAB8AAAAAAAAAAH4AAH4AAAAAAAAAAAAAAOD//wAA+P8DAAAAAAAAAAAAAAD//wcA4P8BAAAAAAAAAAAAAAAA'+
'AAAAAACAHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwH8AAPwHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAD8AAD4AAAAAAAAAAPwAAPwAAAAAAAAAAAAAAAAA/AEA8P8HAAAAAAAAAAAAAAD+/w8AwP8DAAAAAAAAAAAAAAAAAAAAAAAAPwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAgP8AAPgPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH4AAHwA'+
'AAAAAAAAAPgBAPgBAAAAAAAAAAAAAAAA8AMA4P8PAAAAAAAAAAAAAAD8/x8AgP8HAAAAAAAAAAAAAAAAAAAAAAAAfgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AP8BAPAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPgAAAAAAAAAAPADAPADAAAA'+
'AAAAAAAAAAAA4AcAwP8fAAAAAAAAAAAAAAD4/z8AAP8PAAAAAAAAAAAAAAAAAAAAAAAA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4DAOA/AAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgBAPABAAAAAAAAAOAHAOAHAAAAAAAAAAAAAAAAwA8AgP8/'+
'AAAAAAAAAAAAAADw/38AAP4fAAAAAAAAAAAAAAAAAAAAAAAA+AEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwHAMB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPADAOADAAAAAAAAAMAPAMAPAAAAAAAAAAAAAAAAgB8AAP9/AAAAAAAAAAAAAADg//8A'+
'APw/AAAAAAAAAAAAAAAAAAAAAAAA8AMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgPAID/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAHAMAHAAAAAAAAAIAfAIAfAAAAAAAAAAAAAAAAAD8AAP7/AAAAAAAAAAAAAADA//8BAPj/AAAAAAAAAAAAAAAA'+
'AAAAAAAA8AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAfAAD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAMAPAIAPAAAAAAAAAAA/AAA/AAAAAAAAAAAAAAAAAH4AAPz/AQAAAAAAAAAAAACA//8DAPD/DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAOA/AAD+AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAfAAAf'+
'AAAAAAAAAAB+AAB+AAAAAAAAAAAAAAAAAPwAAPj/AwAAAAAAAAAAAAAA//8HAOD/HwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AMB/AAD8BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAA+AAAAAAAAAAD8AAD8AAAA'+
'AAAAAAAAAAAAAPgBAPD/BwAAAAAAAAAAAAAA/v8PAMD/PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AAD4DwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+AAB8AAAAAAAAAAD4AQD4AQAAAAAAAAAAAAAAAPADAOD/'+
'DwAAAAAAAAAAAAAA/P8fAID/DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/AQDwHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAD4AAAAAAAAAADwAwDwAwAAAAAAAAAAAAAAAOAHAMD/HwAAAAAAAAAAAAAA+P8/'+
'AAD/DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AwDgPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AQDwAQAAAAAAAADgBwDgBwAAAAAAAAAAAAAAAMAPAID/PwAAAAAAAAAAAAAA8P9/AAD+HwAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8BwDAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAADwAwDgAwAAAAAAAADADwDADwAAAAAAAAAAAAAAAIAfAAD/fwAAAAAAAAAAAAAA4P//AAD8PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAD4DwCA/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgBwDA'+
'BwAAAAAAAACAHwCAHwAAAAAAAAAAAAAAAAA/AAD+/wAAAAAAAAAAAAAAwP//AQD4fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AADwHwAA/wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADADwCADwAAAAAAAAAAPwAAPwAA'+
'AAAAAAAAAAAAAAB+AAD8/wEAAAAAAAAAAAAAgP//AwDw/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgPwAA/gMAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAHwAAHwAAAAAAAAAAfgAA/gAAAAAAAAAAAAAAAAD+AAD4'+
'/wMAAAAAAAAAAAAAAP//BwDg/wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAfwAA/AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPgAAAAAAAAAA/AAA/P8fAAAAAAAAAAAAAAD/AQDw/wcAAAAAAAAAAAAAAP7/'+
'DwDA/wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wAA+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfgAAfAAAAAAAAAAA+AEA+P8/AAAAAAAAAAAAAAD+AwDg/w8AAAAAAAAAAAAAAPz/HwCA/wcAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wEA8B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAA/AAA+AAAAAAAAAAA8AMA8P9/AAAAAAAAAAAAAAD8BwDA/x8AAAAAAAAAAAAAAPj/PwAA/w8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAA/gMA4D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AEA'+
'8AEAAAAAAAAA4AcA4A8AAAAAAAAAAAAAAADgDwCA/z8AAAAAAAAAAAAAAPD/fwAA/h8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAA/AcAwH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AMA4AMAAAAAAAAAwA8AwA8A'+
'AAAAAAAAAAAAAACAHwAA/38AAAAAAAAAAAAAAOD//wAA/D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+A8AgP8AAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AcAwAcAAAAAAAAAgB8AgB8AAAAAAAAAAAAAAAAAPwAA'+
'/v8AAAAAAAAAAAAAAMD//wEA+H8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8B8AAP8BAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwA8AgA8AAAAAAAAAAD8AAD8AAAAAAAAAAAAAAAAAfgAA/P8BAAAAAAAAAAAAAID/'+
'/wMA8P8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4D8AAP4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgB8AAB8AAAAAAAAAAH4AAH4AAAAAAAAAAAAAAAAA/AAA+P8DAAAAAAAAAAAAAAD//wcA4P8BAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwH8AAPwHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAD8AAD4AAAAAAAAAAPwAAPwAAAAAAAAAAAAAAAAA+AEA8P8HAAAAAAAAAAAAAAD+/w8AwP8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAgP8AAPgPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH4A'+
'AHwAAAAAAAAAAPgBAPgBAAAAAAAAAAAAAAAA8AMA4P8PAAAAAAAAAAAAAAD8/x8AgP8HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAP8BAPAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPgAAAAAAAAAAPADAPAD'+
'AAAAAAAAAAAAAAAA4AcAwP8fAAAAAAAAAAAAAAD4/z8AAP8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4DAOA/AAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgBAPABAAAAAAAAAOAHAOAHAAAAAAAAAAAAAAAAwA8A'+
'gP8/AAAAAAAAAAAAAADw/38AAP4fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwHAMB/AAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPADAOADAAAAAAAAAMAPAMAPAAAAAAAAAAAAAAAAgB8AAP9/AAAAAAAAAAAAAADg'+
'//8AAPw/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgPAID/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAHAMAHAAAAAAAAAIAfAIAfAAAAAAAAAAAAAAAAAD8AAP7/AAAAAAAAAAAAAADA//8BAPh/AAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAfAAD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAMAPAIAPAAAAAAAAAAA/AAA/AAAAAAAAAAAAAAAAAH4AAPz/AQAAAAAAAAAAAACA//8DAPD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAOA/AAD+AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAf'+
'AAAfAAAAAAAAAAB+AAB+AAAAAAAAAAAAAAAAAPwAAPj/AwAAAAAAAAAAAAAA//8HAOD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAMB/AAD8BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAA+AAAAAAAAAAD8AAD8'+
'AAAAAAAAAAAAAAAAAPgBAPD/BwAAAAAAAAAAAAAA/v8PAMD/AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/AAD4DwAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+AAB8AAAAAAAAAAD4AQD4AQAAAAAAAAAAAAAAAPAD'+
'AOD/DwAAAAAAAAAAAAAA/P8fAID/BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/AQDwHwAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAD4AQAAAAAAAAD4AwDwAwAAAAAAAAAAAAAAAOAHAMD/HwAAAAAAAAAAAAAA'+
'+P8/AAD/DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AwDgPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AQDw/wcAAAAAAPD/BwDgBwAAAAAAAAAAAAAAAMAPAID/PwAAAAAAAAAAAAAA8P9/AAD+HwAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8BwDAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAADwAwDg/w8AAAAAAOD/DwDADwAAAAAAAAAAAAAAAIAfAAD/fwAAAAAAAAAAAAAA4P//AAD8PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAD4DwCA/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg'+
'BwDA/x8AAAAAAMD/HwCAHwAAAAAAAAAAAAAAAAA/AAD+/wAAAAAAAAAAAAAAwP//AQD4fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAADwHwAA/wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADADwCA/z8AAAAAAID/PwAA'+
'PwAAAAAAAAAAAAAAAAB+AAD8/wEAAAAAAAAAAAAAgP//AwDw/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgPwAA/gMAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAHwAAPwAAAAAAAAAAfwAAfgAAAAAAAAAAAAAAAAD8'+
'AAD4/wMAAAAAAAAAAAAAAP//BwDg/wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAfwAA/AcAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAPgAAAAAAAAAA/AAA/AAAAAAAAAAAAAAAAAD4AQDw/wcAAAAAAAAAAAAA'+
'AP7/DwDA/wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wAA+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAH4AAAAAAAAAAAAAAADwBwAAAAAAAAAAAAAAfgAAfAAAAAAAAAAA+AEA+AEAAAAAAAAAAAAAAADwAwDg/x8AAAAAAAAAAAAAAP7/HwCA/wcAAAAAAAAA'+
'AAAAAAAAAAAAAAB+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/wEA8B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAAAAAAAAAAAA'+
'AADgDwAAAAAAAAAAAAAA/AAA+AAAAAAAAAAA8AMA8AMAAAAAAAAAAAAAAADgBwDA/38AAAAAgP8BAAAAAP7/PwAA/w8AAAAAAAAAAAAAAAAAAAAAAAD8AAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAA/gMA4D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgBAAAAAAAAAAAAAADAHwAAAAAAAAAAAAAA'+
'+AEA8AEAAAAAAAAA4AcA4AcAAAAAAAAAAAAAAADADwCA//8BAAAAAP8DAAAAAP7/fwAA/h8AAAAAAAAAAAAAAAAAAAAAAAD4AQAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA/AcAwH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPADAAAAAAAAAAAAAACAPwAAAAAAAAAAAAAA8AMA4AMAAAAAAAAAwA8A'+
'wA8AAAAAAAAAAAAAAACAHwAA//8HAAAAAP8PAAAAAP7//wAA/D8AAAAAAAAAAAAAAAAAAAAAAADwAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+A8AgP8AAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAHAAAAAAAAAAAAAAAAfwAAAAAAAAAAAAAA4AcAwAcAAAAAAAAAgB8AgB8AAAAAAAAAAAAAAAAA'+
'PwAA/v///////////////////wEA+H8AAAAAAAAAAAAAAAAAAAAAAADgBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8B8AAP8BAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAMAPAAAAAAAAAAAAAAAA/gAAAAAAAAAAAAAAwP///w8AAAAAAAAAAP///z8AAAAAAAAAAAAAAAAA/v//////////////////'+
'/////wMA8P8AAAAAAAAAAAAAAAAAAAAAAADADwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4D8AAP4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAIAfAAAAAAAAAAAAAAAA/AEAAAAAAAAAAAAAgP///x8AAAAAAAAAAP7//38AAAAAAAAAAAAAAAAA/P///wP//////////////////wcA4P8BAAAAAAAA'+
'AAAAAAAAAAAAAACAHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwH8AAPwHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAAAAAAAAAAA'+
'AAAA+AMAAAAAAAAAAAAAAP///z8AAAAA4AAAAPz///8AAAAAAAAAAAAAAAAA+P///wf+/////////////////w8AwP8DAAAAAAAAAAAAAAAAAAAAAAAAPwAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8AAPgPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+AAAAAAAAAAAAAAAA8AcAAAAAAAAAAAAA'+
'AP7//38AAAAAwAEAAPj///8BAAAAAAAAAAAAAAAA8P///w/8/////////////////x8AgP8HAAAAAAAAAAAAAAAAAAAAAAAAfgAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAP8BAPAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAAAAAAAAAAAAAAA4A8AAAAAAAAAAAAAAPz///8AAAAAgAMAAPD/'+
'//8DAAAAAAAAAAAAAAAA4P///x/4/////////////////z8AAP8fAAAAAAAAAADADwAAAAAAAAAA/gAAAAAAAAAAAAAAAAAAAAAA8AMAAAAAAP8DAOA/AAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AQAAAAAAAAAAgAcAwB8AAAAAAAAAAAAAAPj///8BAAAAAAcAAOD///8HAAAAAAAAAAAAAAAA'+
'wP///z/w/////////////////38AAP7//////////////////////////wEAAAAAAAAAAAAAAADw//////////////8HAMB/AAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAADwAwAAAAAAAAAAAA8AgD8AAAAAAAAAAAAAAPD///8DAAAAAA4AAMD///8PAAAAAAAAAAAAAAAAgP///3/g////////////'+
'//////8AAPz//////////////////////////wMAAAAAAAAAAAAAAADg//////////////8PAID/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AADAAQDgBwAAAAAAAAAAAB4AAH8AAAAAAPAAAAAAAOD///8HAAAAABwAAID///8fAAAAAAAAAAAAAAAAAP////////////////////////8BAPj/////////'+
'/////////////////wcAAAAAAAAAAAAAAADA//////////////8fAAD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADABwDgHwAAAAAAAAAA'+
'AH4AAP8BAAAAAPADAAAAAOAPAIAfAAAAAHwAAIA/AAA/AAAAAAAAAAAAAAAAAH4AAPz///////////////////8DAPD//////////////////////////w8A'+
'AAAAAAAAAAAAAACA//////////////8/AAD+AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA////////////////////////////////////////////////'+
'//8PAAD///////////8/AAB+AAAAAAAAAAAAAAAAAPwAAPj///////////////////8DAMD//////////////////////////x8AAAAAAAAAAAAAAAAA////'+
'//////////9/AAD8BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/v////////////////////////////////////////////////8fAAD8//////////9/'+
'AAD8AAAAAAAAAAAAAAAAAPgBAOD///////////////////8HAAD//////////////////////////z8AAAAAAAAAAAAAAAAA/v////////////9/AAD4DwAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/P////////////////////////////////////////////////8fAAD4//////////9/AAD4AwAAAAAAAAAAAAAA'+
'APgDAMD///////////////////8HAAD+//////////////////////////8AAAAAAAAAAAAAAAAA/P////////////9/AADwHwAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAA+P////////////////////////////////////////////////8fAADg//////////9/AADw/38AAAAAAAAAAAAA//8HAAD/////////////'+
'//////8HAAD4/////////////////////////////////////////38A+P////////////9/AADgPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+P//////'+
'//////////////////////////////////////////8fAAAA//////////9/AADg//8AAAAAAAAAAAAA/v8PAAD4//////////////////8HAADg////////'+
'//////////////////////////////////8A8P////////////9/AADAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAPAHAAAA+AcAAAAAAMAfAADA//8BAAAAAAAAAAAA/P8fAADAPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AOAPAAAA8A8AAAAAAIA/AACA//8DAAAAAAAAAAAA+P8/AACAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAA/wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAfAAAA4B8AAAAAAAB/'+
'AAAA//8HAAAAAAAAAAAAAAB/AAAA/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gMA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIA/AAAAwD8AAAAAAAD+AAAA/v8PAAAAAAAAAAAA'+
'AAD8AAAA/gEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AcAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/AAAAgH8AAAAAAAD8AQAA/AMAAAAAAAAAAAAAAAD4AQAA/AMAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+AAAAAP8AAAAAAAD4AwAA+AcAAAAAAAAAAAAAAADwAwAA+AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAD8AQAAAP4BAAAAAADwBwAA8A8AAAAAAAAAAAAAAADgBwAA8A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAD4AwAAAPwDAAAAAADgDwAA4B8AAAAAAAAAAAAAAADADwAA4B8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAwH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwBwAAAPgHAAAAAADA'+
'HwAAwD8AAAAAAAAAAAAAAACAHwAAwD8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgP8A'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgDwAAAPAPAAAAAACAPwAAgD8AAAAAAAAAAAAA'+
'AAAAPwAAgH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8BAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAHwAAAOAfAAAAAAAAfwAAAD8AAAAAAAAAAAAAAAAAfgAAAP8AAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAPwAAAMA/AAAAAAAA/gAAAH4AAAAAAAAAAAAAAAAA/AAAAP4BAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAfwAAAIB/AAAAAAAA/AEAAPwAAAAAAAAAAAAAAAAA+AEAAPwDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAA/gAAAAD/AAAAAAAA+AMAAPgBAAAAAAAAAAAAAAAA8AMAAPgHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAPAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AEAAAD+AQAAAAAA'+
'8AcAAPADAAAAAAAAAAAAAAAA4AcAAPAPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPA/'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AMAAAD8AwAAAAAA4A8AAOAHAAAAAAAAAAAA'+
'AAAAwA8AAOAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPB/AAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AcAAAD4BwAAAAAAwB8AAMAPAAAAAAAAAAAAAAAAgB8AAMA/AAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4A8AAADwDwAAAAAAgD8AAIAfAAAAAAAAAAAAAAAAAD8AAIB/AAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPD/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAwB8AAADgHwAAAAAAAH8AAAA/AAAAAAAAAAAAAAAAAH4AAAD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPD/AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPj/////////////////////////////////////////'+
'//////////////////////////9/AAAAAAAAAAAAAAAAAPz/////////////////////////////////////////////////////////////////////////'+
'////////////////////BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPD/////////////////////////////////////////////////////////////'+
'////////AAAAAAAAAAAAAAAAAPj/////////////////////////////////////////////////////////////////////////////////////////////'+
'DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD/////////////////////////////////////////////////////////////////////AQAAAAAAAAAA'+
'AAAAAPD///////////////////////////////////////////////////////8AAAAAAAAAAAAAAMD/////////////////////HwAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAMD/////////////////////////////////////////////////////////////////////AwAAAAAAAAAAAAAAAOD/////////////'+
'//////////////////////////////////////////8AAAAAAAAAAAAAAAD/////////////////////PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/'+
'////////////////////////////////////////////////////////////////////BwAAAAAAAAAAAAAAAMD/////////////////////////////////'+
'//////////////////////8BAAAAAAAAAAAAAAD+////////////////////fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/////fwAAAAA+AAAAAAAA'+
'APw/AADABwAAAAA/AAD8AAAAAAAA8AcAAAAA+H8AAAAAgB+ADwAAAAAAAAAAAAAAAID/////////////////////////////////////////////////////'+
'//8DAAAAAAAAAAAAAAD8/////////////////////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+////fwAAAAA4AAAAAAAAAPA/AAAABwAAAAA8AADw'+
'AAAAAAAAwAcAAAAA4H8AAAAAAB4AHgAAAAAAAAAAAAAAAAD///////////////////////////////////////////////////////8HAAAAAAAAAAAAAAD4'+
'/////////////////////wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AAAAABwAAAAAAAAAOB/AAAAAAAAAAB4AAAAAAAAAAAAgA8AAAAAAAAA'+
'AAAAADwAPAAAAAAAAAAAAAAAAAB+AAAA+P////////////////////////////////////////////////8PAAAAAAAAAAAAAADw////////////////////'+
'/wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AEAAADgAAAAAAAAAMD/AAAAAAAAAADwAAAAAAAAAAAAAB8AAAAAAAAAAAAAAHgAeAAAAAAAAAAA'+
'AAAAAAD8AAAA8P////////////////////////////////////////////////8fAAAAAAAAAAAAAADg/////////////////////wcAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAA4AMAAAAAAAAAAAAAAID/AQAAAAAAAADgAQAAAAAAAAAAAD4AAAAAAAAAAAAAAPAA8AAAAAAAAAAAAAAAAAD4AQAA4A8AAAAA'+
'PgAAAAAAAD8AAAAAAAAAAAAAAPwAAAAAfgAAAPz///8/AAAAAAAAAAAAAADA////fwAAAAAAAAAAAAAA8A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAwAcAAAAAAAAAAAAAAAD/AwAAAAAAAADAAwAAAAAAAAAAAHwAAAAAAAAAAAAAAOAB4AEAAAAAAAAAAAAAAADwAwAAwA8AAAAAAAAAAAAAADwAAAAAAAAA'+
'AAAAAPAAAAAAAAAAAPD///9/AAAAAAAAAAAAAACA////fwAAAAAAAAAAAAAAwB8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgA8AAAAAAAAAAAAA'+
'AAD+BwAAAAAAAACABwAAAAAAAAAAAPgAAAAAAAAAAAAAAMADwAMAAAAAAAAAAAAAAADgBwAAgB8AAAAAAAAAAAAAAHgAAAAAAAAAAAAAAOABAAAAAAAAAOD/'+
'////AAAAAAAAAAAAAAAA/////wAAAAAAAAAAAAAAgD8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB8AAAAAAAAAAAAAAAD8DwAAAAAAAAAADwAA'+
'AAAAAAAAAPABAAAAAAAAAAAAAIAHgAcAAAAAAAAAAAAAAADADwAAAD8AAAAAAAAAAAAAAPAAAAAAAAAAAAAAAMADAAAAAAAAAMD/////AQAAAAAAAAAAAAAA'+
'/v///wEAAAAAAAAAAAAAAD8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AAAAAAAAAAAAAAAD4HwAAAAAAAAAAHgAAAAAAAAAAAOADAAAAAAAA'+
'AAAAAAAPAA8AAAAAAAAAAAAAAACAHwAAAH4AAAAAAAAAAAAAAOABAAAAAAAAAAAAAIAHAAAAAAAAAID/////AwAAAAAAAAAAAAAA/P///wMAAAAAAAAAAAAA'+
'AD4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHwAAAAAAAAAAAAAAADwPwAAAAAAAAAAPAAAAAAAAAAAAMAHAAAAAAAAAAAAAAAeAB4AAAAAAAAA'+
'AAAAAAAAPwAAAPwAAAAAAAAAAAAAAMADAAAAAAAAAAAAAAAPAAAAAAAAAAD/////BwAAAAAAAAAAAAAA+P///wcAAAAAAAAAAAAAABwAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAPgAAAAAAAAAAAAAAADgfwAAAAAAAAAAeAAAAAAAAAAAAIAPAAAAAAAAAAAAAAA8ADwAAAAAAAAAAAAAAAAAfgAAAPgBAAAA'+
'AAAAAAAAAIAHAAAAAAAAAAAAAAAeAAAAAAAAAAD+////DwAAAAAAAAAAAAAA8P///w8AAAAAAAAAAAAAABgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAPABAAAAAAAAAAAAAADA/wAAAAAAAAAA8AAAAAAAAAAAAAAfAAAAAAAAAAAAAAB4AHgAAAAAAAAAAAAAAAAA/AAAAPADAAAAAAAAAAAAAAAPAAAAAAAA'+
'AAAAAAA8AAAAAAAAAAD8////HwAAAAAAAAAAAAAA4P///x8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOADAAAAAAAAAAAA'+
'AACA/wEAAAAAAAAA4AEAAAAAAAAAAAA+AAAAAAAAAAAAAADwAPAAAAAAAAAAAAAAAAAA+AEAAOAHAAAAAAAAAAAAAAAeAAAAAAAAAAAAAAB4AAAAAAAAAAD4'+
'////PwAAAAAAAAAAAAAAwP///z8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAHAAAAAAAAAAAAAAAA/wMAAAAAAAAAwAMA'+
'AAAAAAAAAAB8AAAAAAAAAAAAAADgAQAAAAAAAAAAAAAAAAAAAAIAAMAPAAAAAAAAAAAAAAA8AAAAAAAAAAAAAADwAAAAAAAAAADw////fwAAAAAAAAAAAAAA'+
'gP///38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'+
'AAAAAAAA'
);
// NPC-only exclusion for the narrow recessed passage east of the park bend.
// World bounds derived from the existing 0.5m pedestrian raster.
const NPC_EXCLUDED_AREAS=[{minX:-161.5,maxX:-151.5,minZ:-181.5,maxZ:-169.25}];
// Spawn-area bridge: the old 0.5m raster is not precise enough for these curbs.
// Measured from city.glb in world coordinates. Both raised sidewalks are 1.63m
// wide; the original north route z=-121 was almost on the road-side edge.
const NPC_BRIDGE={minX:9.5,maxX:57.5,y:-1.1247,margin:.35,lane:.34,
  strips:[{oldZ:-128.5,minZ:-129.18,maxZ:-127.55,centerZ:-128.365},
          {oldZ:-121,minZ:-121.02,maxZ:-119.39,centerZ:-120.205}]};
function npcBridgeRoutePoint(raw){
  const p=new THREE.Vector3(...raw);
  if(p.x>=NPC_BRIDGE.minX-.01&&p.x<=NPC_BRIDGE.maxX+.01&&Math.abs(p.y-NPC_BRIDGE.y)<.12){
    const strip=NPC_BRIDGE.strips.find(b=>Math.abs(p.z-b.oldZ)<.025);
    if(strip)p.z=strip.centerZ;
  }
  return p;
}
function npcBridgeStrip(center){
  if(center.x<NPC_BRIDGE.minX-.001||center.x>NPC_BRIDGE.maxX+.001||Math.abs(center.y-NPC_BRIDGE.y)>.12)return null;
  return NPC_BRIDGE.strips.find(b=>Math.abs(center.z-b.centerZ)<.82)??null;
}
function npcBridgeInside(strip,z){
  return z>=strip.minZ+NPC_BRIDGE.margin&&z<=strip.maxZ-NPC_BRIDGE.margin;
}
function npcExcluded(x,z){
  return NPC_EXCLUDED_AREAS.some(b=>x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ);
}
function npcSegmentExcluded(a,b){
  // Segment/rectangle clipping, including a segment with both endpoints outside.
  return NPC_EXCLUDED_AREAS.some(box=>{
    let lo=0,hi=1;
    for(const [p,d,min,max] of [[a.x,b.x-a.x,box.minX,box.maxX],[a.z,b.z-a.z,box.minZ,box.maxZ]]){
      if(Math.abs(d)<1e-9){if(p<min||p>max)return false;continue;}
      const t1=(min-p)/d,t2=(max-p)/d;
      lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));
      if(lo>hi)return false;
    }
    return true;
  });
}
function npcWalkable(x,z){
  if(npcExcluded(x,z))return false;
  const ix=Math.round((x-NPC_MASK_X)/NPC_MASK_RES),iz=Math.round((z-NPC_MASK_Z)/NPC_MASK_RES);
  if(ix<0||iz<0||ix>=NPC_MASK_W||iz>=NPC_MASK_H)return false;
  const i=iz*NPC_MASK_W+ix;return !!(npcWalkMask.charCodeAt(i>>3)&(1<<(i&7)));
}

const npcGrid=new Map();
const npcFrustum=new THREE.Frustum(), npcViewProjection=new THREE.Matrix4();
const npcBounds=new THREE.Sphere(new THREE.Vector3(),2.2);
// Exact numeric keys for the ordinary map range; preserve arbitrary editor coordinates.
function npcGridKey(x,z){
  return x>=-32768&&x<=32767&&z>=-32768&&z<=32767
    ? (x+32768)*65536+(z+32768) : `${x},${z}`;
}
const npcBucketPool=[];
function npcClearGrid(){
  for(const bucket of npcGrid.values()){bucket.length=0;npcBucketPool.push(bucket);}
  npcGrid.clear();
}
function npcBucket(key){
  let bucket=npcGrid.get(key);
  if(!bucket){bucket=npcBucketPool.pop()||[];npcGrid.set(key,bucket);}
  return bucket;
}
function rebuildNPCGrid(){
  npcClearGrid();
  for(const n of npcs){
    const key=npcGridKey(Math.floor(n.pos.x/NPC_GRID_SIZE),Math.floor(n.pos.z/NPC_GRID_SIZE));
    npcBucket(key).push(n);
  }
}
function npcUpdateGridCell(n,oldKey){
  const key=npcGridKey(Math.floor(n.pos.x/NPC_GRID_SIZE),Math.floor(n.pos.z/NPC_GRID_SIZE));
  if(key===oldKey)return;
  const old=npcGrid.get(oldKey),i=old?.indexOf(n)??-1;
  if(i>=0){old.splice(i,1);if(!old.length){npcGrid.delete(oldKey);npcBucketPool.push(old);}}
  npcBucket(key).push(n);
}
function npcAdvanceDelay(distanceSq){
  return distanceSq<NPC_NEAR**2?1/30:distanceSq<NPC_MID**2?1/12:distanceSq<NPC_FAR**2?1/5:1/2;
}
const npcFiles=["07_woman_in_pleated_skirt.glb", "08_man_in_flannel_shirt.glb", "09_man_in_parka.glb", "10_woman_in_sweater.glb", "11_woman_in_puffer_vest.glb", "12_woman_in_blue_dress.glb", "13_grandma_in_cardigan.glb", "14_woman_in_long_skirt.glb", "15_man_in_blue_tee.glb", "43_old_man_in_waistcoat.glb", "44_man_in_maroon_shirt.glb", "50_man_in_denim_vest.glb", "51_man_in_pocket_shirt.glb"];
const npcGroup=new THREE.Group();npcGroup.name='Pedestrians';scene.add(npcGroup);
const routeGroup=new THREE.Group();routeGroup.name='Pedestrian route editor';scene.add(routeGroup);routeGroup.visible=false;
const npcs=[],npcAssets=[];
const npcCapsule=new Capsule(new THREE.Vector3(),new THREE.Vector3(),NPC_RADIUS);
const npcTriangles=[];
let npcClock=0,npcStarted=false,routeEditing=false,routeDraft=[],authoredRoutes=[],routeEdges=[],routeNodes=[],routeIndex=new Map(),routeSource='none';
const ROUTE_KEY='chew.pedestrian.routes.bigcity.v2:'+location.pathname.replace(/index\.html$/i,'');
const randRange=(a,b)=>a+Math.random()*(b-a);
const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
function npcClear(x,y,z,height=1.95,index=cityCollision){
  // Ignore the lowest 35 cm only: curb faces are not walls. Head/torso still collide.
  npcCapsule.radius=NPC_RADIUS;
  npcCapsule.start.set(x,y+STEP_UP+NPC_RADIUS+.025,z);
  npcCapsule.end.set(x,y+Math.max(STEP_UP+NPC_RADIUS+.025,height-NPC_RADIUS),z);
  npcTriangles.length=0;index.getCapsuleTriangles(npcCapsule,npcTriangles);
  for(const tri of npcTriangles)if(capsuleTriangleDepth(tri,npcCapsule)>.012)return false;
  return true;
}
function routeSample(a,b){
  if(npcSegmentExcluded(a,b))return null;
  const len=Math.hypot(b.x-a.x,b.z-a.z);
  if(len<.30||len>1500)return null;
  const count=Math.ceil(len/.23),points=[];let y=a.y;
  for(let i=0;i<=count;i++){
    const t=i/count,x=THREE.MathUtils.lerp(a.x,b.x,t),z=THREE.MathUtils.lerp(a.z,b.z,t);
    const yy=curbTopAt(x,z,y-STEP_DROP-.025,y+STEP_UP+.025);
    if(yy===null||Math.abs(yy-y)>STEP_UP+.025||!npcClear(x,yy,z))return null;
    y=yy;points.push(new THREE.Vector3(x,y,z));
  }
  if(Math.abs(y-b.y)>.16)return null;
  // Keep the same validated path for both directions, including curb descent.
  return {points,length:len};
}
function graphNode(p){
  const key=[p.x,p.y,p.z].map(v=>Math.round(v*100)).join(',');
  if(routeIndex.has(key))return routeIndex.get(key);
  const n={p:p.clone(),edges:[]};routeIndex.set(key,n);routeNodes.push(n);return n;
}
function graphEdge(a,b,validated=null){
  if(npcSegmentExcluded(a,b))return false;
  const sample=validated||routeSample(a,b);if(!sample)return false;
  if(sample.points.some(p=>npcExcluded(p.x,p.z)))return false;
  const n1=graphNode(a),n2=graphNode(b);if(n1===n2)return false;
  if(n1.edges.some(e=>e.a===n2||e.b===n2))return true;
  const e={a:n1,b:n2,...sample};n1.edges.push(e);n2.edges.push(e);routeEdges.push(e);return true;
}
function clearGraph(){routeEdges=[];routeNodes=[];routeIndex=new Map();}
function validRouteData(data){
  const raw=Array.isArray(data)?data:data?.routes;
  if(!Array.isArray(raw))return [];
  return raw.slice(0,500).filter(r=>Array.isArray(r)&&r.length>=2&&r.length<=1000&&r.every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)));
}
async function readRoutes(){
  try{const raw=localStorage.getItem(ROUTE_KEY);if(raw!==null)return validRouteData(JSON.parse(raw));}catch(e){console.warn('Route storage:',e);}
  try{const response=await fetch('./npc_routes.json',{cache:'no-store'});if(response.ok)return validRouteData(await response.json());}catch(e){console.warn('Route file:',e);}
  return [];
}
function buildAuthoredGraph(){
  clearGraph();let rejected=0;
  for(const route of authoredRoutes){
    for(let i=1;i<route.length;i++){
      const a=npcBridgeRoutePoint(route[i-1]),b=npcBridgeRoutePoint(route[i]);
      if(!graphEdge(a,b))rejected++;
    }
  }
  routeSource='authored';if(rejected)console.warn('Rejected pedestrian route segments (wall, gap or step):',rejected);
}
// Initial validation is batched so the loading screen can repaint.
async function buildInitialAuthoredGraph(){
  clearGraph();let rejected=0,done=0;
  const total=authoredRoutes.reduce((n,r)=>n+r.length-1,0);
  for(const route of authoredRoutes){
    for(let i=1;i<route.length;i++){
      const a=npcBridgeRoutePoint(route[i-1]),b=npcBridgeRoutePoint(route[i]);
      if(!graphEdge(a,b))rejected++;
      if(++done%24===0){
        status.textContent=`보행 경로 검증 중… ${Math.round(done/Math.max(1,total)*100)}%`;
        await new Promise(resolve=>setTimeout(resolve,0));
      }
    }
  }
  routeSource='authored';console.log('Map pedestrian route validation:',routeEdges.length,'accepted;',rejected,'rejected');
}

// Only accept explicitly named pedestrian surfaces; do not mistake arbitrary flat roads for sidewalks.
const pedestrianTag=/(side[ _-]?walk|cross[ _-]?walk|foot[ _-]?path|footway|pedestrian|zebra[ _-]?cross)/i;
function surfaceLabel(o,m){
  let names=[m?.name,m?.map?.name,m?.map?.source?.data?.src];
  for(let a=o;a&&a!==city;a=a.parent)names.push(a.name);
  return names.filter(v=>typeof v==='string').join(' ');
}
async function buildTaggedGraph(){
  clearGraph();const grid=new Map(),spacing=1,limit=18000;let scans=0;
  const objects=[];city.traverse(o=>{if(o.isMesh&&o.geometry?.attributes?.position)objects.push(o);});
  const va=new THREE.Vector3(),vb=new THREE.Vector3(),vc=new THREE.Vector3(),ab=new THREE.Vector3(),ac=new THREE.Vector3();
  const sleep=()=>new Promise(resolve=>setTimeout(resolve,0));
  for(const o of objects){
    if(grid.size>=limit)break;
    const g=o.geometry,mat=Array.isArray(o.material)?o.material:[o.material];
    const groups=g.groups.length?g.groups:[{start:0,count:g.index?.count??g.attributes.position.count,materialIndex:0}];
    for(const group of groups){
      if(!pedestrianTag.test(surfaceLabel(o,mat[group.materialIndex]??mat[0])))continue;
      for(let i=group.start;i+2<group.start+group.count;i+=3){
        if(grid.size>=limit)break;
        if(++scans%1000===0)await sleep();
        const index=j=>g.index?g.index.getX(j):j;
        va.fromBufferAttribute(g.attributes.position,index(i)).applyMatrix4(o.matrixWorld);
        vb.fromBufferAttribute(g.attributes.position,index(i+1)).applyMatrix4(o.matrixWorld);
        vc.fromBufferAttribute(g.attributes.position,index(i+2)).applyMatrix4(o.matrixWorld);
        ab.subVectors(vb,va);ac.subVectors(vc,va);const normal=ab.clone().cross(ac).normalize();
        if(Math.abs(normal.y)<FLOOR_NORMAL)continue;
        const det=ab.x*ac.z-ab.z*ac.x;if(Math.abs(det)<1e-8)continue;
        const xmin=Math.ceil(Math.min(va.x,vb.x,vc.x)/spacing),xmax=Math.floor(Math.max(va.x,vb.x,vc.x)/spacing);
        const zmin=Math.ceil(Math.min(va.z,vb.z,vc.z)/spacing),zmax=Math.floor(Math.max(va.z,vb.z,vc.z)/spacing);
        if((xmax-xmin+1)*(zmax-zmin+1)>200000)continue;
        for(let ix=xmin;ix<=xmax&&grid.size<limit;ix++)for(let iz=zmin;iz<=zmax&&grid.size<limit;iz++){
          const x=ix*spacing,z=iz*spacing,dx=x-va.x,dz=z-va.z;
          const u=(dx*ac.z-dz*ac.x)/det,v=(ab.x*dz-ab.z*dx)/det;
          if(u<-.0001||v<-.0001||u+v>1.0001)continue;
          const y=va.y+u*ab.y+v*ac.y,key=ix+','+iz;
          let arr=grid.get(key);if(!arr){arr=[];grid.set(key,arr);}
          if(!arr.some(p=>Math.abs(p.y-y)<.10)&&arr.length<5)arr.push(new THREE.Vector3(x,y,z));
        }
      }
    }
  }
  let c=0;
  for(const [key,arr] of grid){
    if(++c%150===0)await sleep();
    const [x,z]=key.split(',').map(Number);
    for(const [dx,dz] of [[1,0],[0,1]]){
      const others=grid.get((x+dx)+','+(z+dz));if(!others)continue;
      for(const a of arr)for(const b of others)if(Math.abs(a.y-b.y)<=STEP_UP+.025)graphEdge(a,b);
    }
  }
  routeSource=routeEdges.length?'tagged':'none';
  console.log('Pedestrian surface scan:',grid.size,'grid cells;',routeEdges.length,'safe edges; source:',routeSource);
}
function routePoint(n,out=n.pos){
  const e=n.edge,t=THREE.MathUtils.clamp(n.s/e.length,0,1)*(e.points.length-1);
  const i=Math.min(e.points.length-2,Math.floor(t));
  return out.copy(e.points[i]).lerp(e.points[i+1],t-i);
}
function routeHeading(n){
  const e=n.edge,dx=e.b.p.x-e.a.p.x,dz=e.b.p.z-e.a.p.z;
  return Math.atan2(dx*n.dir,dz*n.dir);
}
function routeNext(n){
  const node=n.dir>0?n.edge.b:n.edge.a;
  const options=node.edges.filter(e=>e!==n.edge);
  // Prefer continuing along a connected sidewalk, but turn at intersections.
  const old=n.edge;let chosen=old;
  if(options.length){
    const weighted=options.map(e=>{
      const to=e.a===node?e.b:e.a,angle=Math.atan2(to.p.x-node.p.x,to.p.z-node.p.z);
      return {e,w:1+2*Math.max(0,Math.cos(wrapAngle(angle-routeHeading(n))))};
    });
    // Stable route decision: blocked walkers must not roll a new turn every tick.
    let seed=Math.imul((n.id+1)|0,0x9e3779b1)^Math.imul(((n.routeSerial??0)+1)|0,0x85ebca6b);
    seed=Math.imul(seed^(seed>>>16),0x7feb352d);seed=Math.imul(seed^(seed>>>15),0x846ca68b);
    let r=((seed^(seed>>>16))>>>0)/4294967296*weighted.reduce((s,a)=>s+a.w,0);
    for(const a of weighted){chosen=a.e;if((r-=a.w)<=0)break;}
  }
  n.edge=chosen;n.dir=chosen.a===node?1:-1;n.s=n.dir>0?0:chosen.length;n.routeSerial=(n.routeSerial??0)+1;
}
// Follow the verified centerline, but maintain a separate local lateral position.
// World -X is right for an avatar facing +Z (forward cross up).
function npcNeighbors(n,range=NPC_LOOK+.2){
  const gx=Math.floor(n.pos.x/NPC_GRID_SIZE),gz=Math.floor(n.pos.z/NPC_GRID_SIZE),out=[];
  const cells=Math.ceil(range/NPC_GRID_SIZE);
  // Skip only cells outside the existing exact coordinate filter. Preserve iteration order.
  const x=n.pos.x,z=n.pos.z,eps=1e-9*Math.max(1,Math.abs(x),Math.abs(z),range);
  const minX=Math.max(gx-cells,Math.floor((x-range-eps)/NPC_GRID_SIZE));
  const maxX=Math.min(gx+cells,Math.floor((x+range+eps)/NPC_GRID_SIZE));
  const minZ=Math.max(gz-cells,Math.floor((z-range-eps)/NPC_GRID_SIZE));
  const maxZ=Math.min(gz+cells,Math.floor((z+range+eps)/NPC_GRID_SIZE));
  for(let ix=minX;ix<=maxX;ix++)for(let iz=minZ;iz<=maxZ;iz++){
    const bucket=npcGrid.get(npcGridKey(ix,iz));if(!bucket)continue;
    for(const o of bucket)if(o!==n&&Math.abs(o.pos.y-n.pos.y)<.65&&
      Math.abs(o.pos.x-n.pos.x)<range&&Math.abs(o.pos.z-n.pos.z)<range)out.push(o);
  }
  return out;
}
function npcAdvance(n,distance){
  const p={edge:n.edge,dir:n.dir,s:n.s,heading:n.heading,id:n.id,routeSerial:n.routeSerial??0};
  for(let k=0;k<8&&distance>1e-6;k++){
    const available=p.dir>0?p.edge.length-p.s:p.s;
    if(distance<available){p.s+=p.dir*distance;distance=0;}
    else {distance-=available;routeNext(p);}
  }
  return p;
}
function npcSafeOffset(center,x,z,near){
  if(npcExcluded(x,z))return null;
  // Use the measured, body-radius-inset curb corridor instead of the coarse
  // raster on the bridge. Even offscreen walkers must stay inside it.
  const strip=npcBridgeStrip(center);
  if(strip){
    if(!npcBridgeInside(strip,z))return null;
    if(!near)return !npcPropCollision||npcClear(x,center.y,z,1.95,npcPropCollision)?center.y:null;
    const y=curbTopAt(x,z,center.y-.075,center.y+.075);
    return y!==null&&npcClear(x,y,z)?y:null;
  }
  const d=Math.hypot(x-center.x,z-center.z);
  if(d<.025)return center.y; // validated original route
  // Do not sidestep into unmarked roadway or outside the extracted walkable area.
  if(!npcWalkable(x,z))return null;
  // Also check the body footprint on the outside of the offset.
  const ox=(x-center.x)/d*.20,oz=(z-center.z)/d*.20;
  if(!npcWalkable(x+ox,z+oz))return null;
  if(!near)return !npcPropCollision||npcClear(x,center.y,z,1.95,npcPropCollision)?center.y:null; // original raster + added props
  const y=curbTopAt(x,z,center.y-.105,center.y+.105);
  return y!==null&&npcClear(x,y,z)?y:null;
}
function npcFits(n,x,y,z,neighbors){
  for(const o of neighbors){
    if(Math.abs(o.pos.y-y)>.65)continue;
    const d2=(x-o.pos.x)**2+(z-o.pos.z)**2;
    if(d2>=NPC_GAP**2)continue;
    const old=(n.pos.x-o.pos.x)**2+(n.pos.z-o.pos.z)**2;
    // Existing overlap (e.g. at initial placement) can only get smaller.
    if(d2>old+1e-6)continue;
    return false;
  }
  return true;
}
const npcCandidateCenter=new THREE.Vector3(),npcProbeCenter=new THREE.Vector3();
// Geometry selects a lane, never the instantaneous positions of other walkers.
// Once selected it remains locked; traffic can only slow us, not flip our side.
function npcLaneAvailable(n,lane,near){
  for(const d of [.0,.22,.48,.82]){
    const p=npcAdvance(n,d),c=routePoint(p,npcProbeCenter),h=routeHeading(p);
    if(npcSafeOffset(c,c.x-Math.cos(h)*lane,c.z+Math.sin(h)*lane,near)===null)return false;
  }
  return true;
}
function npcCommit(n,p,c,x,y,z,dx,dz,dt){
  const travel=Math.hypot(x-n.pos.x,z-n.pos.z);
  n.sideVX=dx/dt;n.sideVZ=dz/dt;
  n.edge=p.edge;n.dir=p.dir;n.s=p.s;n.routeSerial=p.routeSerial;n.center.copy(c);n.pos.set(x,y,z);
  n.rawMoveRate=Math.min(1.12,travel/Math.max(n.speed*dt,.00001));
  return 'ok';
}
function npcTry(n,p,dt,near,neighbors){
  const c=routePoint(p,npcCandidateCenter),h=routeHeading(p);
  const oldX=n.pos.x-n.center.x,oldZ=n.pos.z-n.center.z;
  const tx=-Math.cos(h)*n.laneTarget,tz=Math.sin(h)*n.laneTarget;
  let vx=n.sideVX+(tx-oldX)*3.5*dt-n.sideVX*3.5*dt;
  let vz=n.sideVZ+(tz-oldZ)*3.5*dt-n.sideVZ*3.5*dt;
  const v=Math.hypot(vx,vz);if(v>NPC_SIDE_SPEED){vx*=NPC_SIDE_SPEED/v;vz*=NPC_SIDE_SPEED/v;}
  let dx=vx*dt,dz=vz*dt;
  if((tx-oldX)*dx>0&&Math.abs(dx)>Math.abs(tx-oldX))dx=tx-oldX;
  if((tz-oldZ)*dz>0&&Math.abs(dz)>Math.abs(tz-oldZ))dz=tz-oldZ;
  const x=c.x+oldX+dx,z=c.z+oldZ+dz;
  const y=npcSafeOffset(c,x,z,near);
  if(y===null)return 'geometry';
  if(!npcFits(n,x,y,z,neighbors))return 'occupied';
  return npcCommit(n,p,c,x,y,z,dx,dz,dt);
}
// At a vertex, a world-space lane offset may point into the wall on the next leg.
// Return toward the verified centreline in bounded steps, not by snapping.
function npcRecenter(n,p,dt,near,neighbors){
  const c=routePoint(p,npcCandidateCenter);
  const ox=n.pos.x-n.center.x,oz=n.pos.z-n.center.z,d=Math.hypot(ox,oz);
  if(d<.0001)return 'geometry';
  const fraction=Math.min(1,.75*dt/d),dx=-ox*fraction,dz=-oz*fraction;
  let x=c.x+ox+dx,z=c.z+oz+dz;
  const strip=npcBridgeStrip(c);
  if(strip&&!npcBridgeInside(strip,z)){
    // At the entry a world-space offset from the preceding corner can be
    // a few centimetres outside the inset corridor. Recover only in a small
    // bounded step; never jump across a sidewalk or another walker.
    const clipped=THREE.MathUtils.clamp(z,strip.minZ+NPC_BRIDGE.margin+.002,strip.maxZ-NPC_BRIDGE.margin-.002);
    if(Math.abs(clipped-z)>.09)return 'geometry';
    z=clipped;
  }
  const y=npcSafeOffset(c,x,z,near);
  if(y===null||!npcFits(n,x,y,z,neighbors))return 'geometry';
  // Also validate the halfway point when recovering around an inside corner.
  if(near){
    const mx=(n.pos.x+x)*.5,mz=(n.pos.z+z)*.5;
    const my=curbTopAt(mx,mz,Math.min(n.pos.y,y)-.105,Math.max(n.pos.y,y)+.105);
    if(my===null||!npcClear(mx,my,mz))return 'geometry';
  }
  return npcCommit(n,p,c,x,y,z,x-c.x-ox,z-c.z-oz,dt);
}
// Local detour: search the actual sidewalk around a blocked walker, then join a
// sampled point farther along the SAME route. No route graph edits or respawns.
// The original raster is a surface constraint, not a forced centreline.
const npcDetourDirections=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]];
function npcDetourSurface(x,z,fromY,anchors){
  if(npcExcluded(x,z))return null;
  // Keep both narrow bridge sidewalks inside their measured physical corridor.
  const bridgeArea=x>=NPC_BRIDGE.minX&&x<=NPC_BRIDGE.maxX&&Math.abs(fromY-NPC_BRIDGE.y)<.22;
  const strip=bridgeArea?NPC_BRIDGE.strips.find(b=>Math.abs(z-b.centerZ)<1.15):null;
  if(strip&&!npcBridgeInside(strip,z))return null;
  // The coarse 0.5m raster may miss a verified route vertex. Allow only a
  // narrow band around sampled, already-validated route points in that case.
  if(!strip&&!npcWalkable(x,z)&&!anchors.some(a=>Math.abs(a.y-fromY)<.36&&Math.hypot(x-a.x,z-a.z)<.27))return null;
  const y=curbTopAt(x,z,fromY-.18,fromY+.18);
  if(y===null||!npcClear(x,y,z))return null;
  return y;
}
function npcDetourSegment(n,a,x,z,anchors,neighbors){
  const distance=Math.hypot(x-a.x,z-a.z),steps=Math.max(1,Math.ceil(distance/.17));
  let y=a.y;
  for(let i=1;i<=steps;i++){
    const t=i/steps,px=a.x+(x-a.x)*t,pz=a.z+(z-a.z)*t;
    y=npcDetourSurface(px,pz,y,anchors);
    if(y===null||!npcFits(n,px,y,pz,neighbors))return null;
  }
  return {x,y,z};
}
function npcPlanDetour(n){
  const config=NPC_DETOUR,neighbors=npcNeighbors(n,config.range+NPC_GAP+.2);
  const start={x:n.pos.x,y:n.pos.y,z:n.pos.z},anchors=[],goals=[];
  // Sample the chosen future route, including bends. Goals are placed past the
  // obstruction; avoid a U-turn masquerading as a forward bypass at a dead end.
  const routeStart=routePoint(n,new THREE.Vector3());
  let lastRouteHeading=routeHeading(n);
  anchors.push(routeStart);
  for(let d=.25;d<=4.5+.001;d+=.25){
    const p=npcAdvance(n,d),c=routePoint(p,new THREE.Vector3());
    const h=routeHeading(p);
    if(Math.abs(wrapAngle(h-lastRouteHeading))>2.65)break;
    lastRouteHeading=h;anchors.push(c);
    if(d<1.5||Math.round(d*4)%3!==0||Math.hypot(c.x-start.x,c.z-start.z)<.9)continue;
    for(const lane of [NPC_LANE,0,-NPC_LANE]){
      const x=c.x-Math.cos(h)*lane,z=c.z+Math.sin(h)*lane;
      const y=npcDetourSurface(x,z,c.y,anchors);
      if(y===null||Math.hypot(x-start.x,z-start.z)>config.range-.2||!npcFits(n,x,y,z,neighbors))continue;
      goals.push({x,y,z,p,c,lane,d});
    }
  }
  if(!goals.length)return null;
  // Multi-goal bounded A*: no full-city navmesh rebuild, and a shared per-tick
  // budget prevents a large queue of NPCs from spiking the frame time.
  const heuristic=(x,z)=>Math.min(...goals.map(g=>Math.hypot(x-g.x,z-g.z)+.12*g.d));
  const key=(ix,iz)=>ix+','+iz;
  const first={...start,ix:0,iz:0,g:0,f:heuristic(start.x,start.z),parent:null};
  const open=[first],best=new Map([[key(0,0),0]]);
  for(let count=0;open.length&&count<config.maxNodes;count++){
    let bi=0;for(let i=1;i<open.length;i++)if(open[i].f<open[bi].f)bi=i;
    const a=open.splice(bi,1)[0];
    if(a.g>best.get(key(a.ix,a.iz))+1e-6)continue;
    for(const goal of goals){
      const d=Math.hypot(goal.x-a.x,goal.z-a.z);
      if(d>.64)continue;
      const end=npcDetourSegment(n,a,goal.x,goal.z,anchors,neighbors);
      if(!end||Math.abs(end.y-goal.y)>.12)continue;
      const points=[end];for(let q=a;q.parent;q=q.parent)points.push({x:q.x,y:q.y,z:q.z});
      points.reverse();
      // Remove redundant intermediate points, keeping every shortcut checked
      // against the actual ground, buildings, props and current pedestrians.
      const path=[];let from=start;
      for(let i=0;i<points.length;){
        let j=points.length-1;
        for(;j>i;j--)if(npcDetourSegment(n,from,points[j].x,points[j].z,anchors,neighbors))break;
        path.push(points[j]);from=points[j];i=j+1;
      }
      return {points:path,index:0,goal,anchors,stalled:0,elapsed:0};
    }
    for(const [dx,dz] of npcDetourDirections){
      const ix=a.ix+dx,iz=a.iz+dz,x=start.x+ix*config.grid,z=start.z+iz*config.grid;
      if(Math.hypot(x-start.x,z-start.z)>config.range)continue;
      // The detour can move outside the centreline but not roam arbitrarily.
      if(!anchors.some(p=>Math.hypot(x-p.x,z-p.z)<2.0))continue;
      const k=key(ix,iz),step=Math.hypot(dx,dz)*config.grid,g=a.g+step;
      if(g>8.5||g>=(best.get(k)??Infinity)-1e-6)continue;
      const end=npcDetourSegment(n,a,x,z,anchors,neighbors);if(!end)continue;
      best.set(k,g);open.push({...end,ix,iz,g,f:g+heuristic(x,z),parent:a});
    }
  }
  return null;
}
function npcFinishDetour(n){
  const g=n.detour.goal;
  n.edge=g.p.edge;n.dir=g.p.dir;n.s=g.p.s;n.routeSerial=g.p.routeSerial;
  n.center.copy(g.c);n.laneTarget=g.lane;n.laneHold=NPC_LANE_HOLD;
  n.detour=null;n.detourRetry=.6;n.blocked=0;n.sideVX=0;n.sideVZ=0;
  n.turning=false;n.forwardSpeed=Math.min(n.speed,n.forwardSpeed);
}
function npcAbortDetour(n){
  // Re-anchor to the nearest sample on the original forward route, WITHOUT
  // changing the actual position. Normal avoidance or another detour recovers.
  let best=npcAdvance(n,0),c=routePoint(best,new THREE.Vector3()),dist=c.distanceToSquared(n.pos);
  for(let d=.25;d<=n.detour.goal.d+.001;d+=.25){
    const p=npcAdvance(n,d),q=routePoint(p,new THREE.Vector3()),v=q.distanceToSquared(n.pos);
    if(v<dist){best=p;c=q;dist=v;}
  }
  n.edge=best.edge;n.dir=best.dir;n.s=best.s;n.routeSerial=best.routeSerial;n.center.copy(c);
  n.detour=null;n.detourRetry=.15;n.blocked=Math.max(n.blocked,NPC_DETOUR.after);
  n.laneTarget=0;n.laneHold=.7;n.sideVX=0;n.sideVZ=0;n.forwardSpeed=0;n.turning=false;
}
function npcDetourStep(n,dt){
  const d=n.detour;if(!d)return false;
  d.elapsed+=dt;
  const target=d.points[d.index];
  const dx=target.x-n.pos.x,dz=target.z-n.pos.z,dist=Math.hypot(dx,dz);
  const desired=dist>.0001?Math.atan2(dx,dz):n.heading;
  const turn=wrapAngle(desired-n.heading);
  n.heading+=THREE.MathUtils.clamp(turn,-NPC_TURN_SPEED*1.25*dt,NPC_TURN_SPEED*1.25*dt);
  const factor=Math.abs(turn)>1.15?0:Math.abs(turn)>.55?.45:.90;
  n.forwardSpeed=npcApproach(n.forwardSpeed,n.speed*factor,2.0*dt);
  const step=Math.min(dist,n.forwardSpeed*dt);
  let moved=0;
  if(dist<.0001){d.index++;d.stalled=0;}
  else if(factor>0&&step>0){
    const neighbors=npcNeighbors(n),a=n.pos;
    const x=a.x+dx/dist*step,z=a.z+dz/dist*step;
    const end=npcDetourSegment(n,a,x,z,d.anchors,neighbors);
    if(end){n.pos.set(end.x,end.y,end.z);moved=step;d.stalled=0;if(step>=dist-1e-6)d.index++;}
    else {d.stalled+=dt;n.forwardSpeed=0;}
  }
  n.rawMoveRate=Math.min(1.12,moved/Math.max(n.speed*dt,.00001));
  n.moveRate+=(n.rawMoveRate-n.moveRate)*(1-Math.exp(-dt*6));
  if(n.moveRate<.015)n.moveRate=0;
  if(n.spitRecovering&&n.moveRate>.05){
    n.idleBlend=Math.max(0,(n.idleBlend??0)-dt/SPIT_REACTION.blendSeconds);
    if(n.idleBlend===0)n.spitRecovering=false;
  }
  if(d.index>=d.points.length){npcFinishDetour(n);return true;}
  // A moving crowd can invalidate a planned path. Replan from the current
  // position; do not force a walker through a newly occupied waypoint.
  if(d.stalled>.65&&npcDetourBudget>0){
    npcDetourBudget--;const next=npcPlanDetour(n);
    if(next){n.detour=next;n.forwardSpeed=0;return true;}
    d.stalled=.35;d.replans=(d.replans??0)+1;
  }
  if((d.replans??0)>=4||d.elapsed>14)npcAbortDetour(n);
  return true;
}
// A corner may make two opposing walkers look perpendicular, so the old
// oncoming-only escape never triggered. Resolve a mutually blocked pair once.
const npcEscapePoint=new THREE.Vector3();
function npcRetreatRoom(n,neighbors){
  const back={...n,dir:-n.dir};
  const available=back.dir>0?back.edge.length-back.s:back.s;
  // A reversal must have room on the current leg; don't turn into a wall/person.
  const distance=Math.min(1.6,available);
  if(distance<.55)return false;
  for(let d=.25;d<=distance+.01;d+=.25){
    const c=routePoint(npcAdvance(back,d),npcEscapePoint);
    if(neighbors.some(o=>Math.abs(o.pos.y-c.y)<.65&&Math.hypot(o.pos.x-c.x,o.pos.z-c.z)<NPC_GAP+.08))return false;
  }
  return true;
}
function npcYield(n,seconds=10){
  npcClearOvertake(n);
  n.dir*=-1;n.routeSerial=(n.routeSerial??0)+1;
  n.turning=true;n.forwardSpeed=0;n.blocked=0;
  n.passHold=0;n.laneTarget=0;n.laneHold=.7;n.yieldCooldown=seconds;
  n.sideVX=0;n.sideVZ=0;n.escapeRemaining=3;n.escapeTime=8;
}
// Gather a contiguous following queue, including followers on the preceding
// connected leg. A whole queue can yield together instead of waiting forever
// for its leading pedestrian to find an empty space immediately behind them.
function npcYieldQueue(head,opponent){
  const group=[head],seen=new Set([head]);
  for(let i=0;i<group.length;i++){
    const a=group[i],h=routeHeading(a),fx=Math.sin(h),fz=Math.cos(h);
    for(const b of npcNeighbors(a)){
      if(seen.has(b)||b===opponent||b.spitReaction||b.detour||b.turning||b.yieldCooldown>0)continue;
      const dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z,d=Math.hypot(dx,dz);
      if(d>1.7||d<.01)continue;
      const bh=routeHeading(b),alignment=Math.cos(wrapAngle(bh-h));
      const behind=-(dx*fx+dz*fz),side=Math.abs(dx*fz-dz*fx);
      const following=dx*Math.sin(bh)+dz*Math.cos(bh)<-.12;
      const shared=a.edge===b.edge&&a.dir===b.dir;
      const previousNode=a.dir>0?a.edge.a:a.edge.b;
      const incomingNode=b.dir>0?b.edge.b:b.edge.a;
      const connected=previousNode===incomingNode&&a.edge!==b.edge;
      if(!(shared&&behind>.10&&side<.95||connected&&alignment>-.40&&following&&behind>-.25))continue;
      seen.add(b);group.push(b);
      if(group.length>48)return null;
    }
  }
  // The tail(s) must have genuine space to move away, not another queue.
  for(const a of group){
    const h=routeHeading(a),fx=Math.sin(h),fz=Math.cos(h);
    const followers=group.some(b=>b!==a&&Math.hypot(b.pos.x-a.pos.x,b.pos.z-a.pos.z)<1.7&&
      (b.pos.x-a.pos.x)*fx+(b.pos.z-a.pos.z)*fz<-.15);
    if(followers)continue;
    const external=npcNeighbors(a).filter(b=>!seen.has(b));
    if(!npcRetreatRoom(a,external))return null;
  }
  return group;
}
function npcResolveCorner(n,neighbors){
  if(n.blocked<2.15||n.turning||n.detour||n.yieldCooldown>0||n.escapeRemaining>0)return;
  for(const o of neighbors){
    if(o.spitReaction||o.detour||o.id>=n.id||o.blocked<.8||o.turning||o.yieldCooldown>0||o.escapeRemaining>0)continue;
    const dx=o.pos.x-n.pos.x,dz=o.pos.z-n.pos.z,d=Math.hypot(dx,dz);
    if(d>1.3||d<.01)continue;
    const h=routeHeading(n),oh=routeHeading(o),alignment=Math.cos(wrapAngle(h-oh));
    if(alignment>.55||dx*Math.sin(h)+dz*Math.cos(h)<-.40||-dx*Math.sin(oh)-dz*Math.cos(oh)<-.40)continue;
    const yielding=[n,o].find(a=>npcRetreatRoom(a,npcNeighbors(a)));
    if(yielding){npcYield(yielding);(yielding===n?o:n).yieldCooldown=3;return;}
    if(Math.max(n.blocked,o.blocked)<2.5)continue;
    const a=npcYieldQueue(n,o),b=npcYieldQueue(o,n);
    const group=a&&b?(a.length<=b.length?a:b):a||b;
    if(!group)continue;
    for(const walker of group)npcYield(walker,12);
    (group[0]===n?o:n).yieldCooldown=4;
    return;
  }
}
// Keep the same route and exact ground position during the reaction.
function npcSpitReactionStep(n,dt){
  const r=n.spitReaction;if(!r)return false;
  const desired=Math.atan2(feet.x-n.pos.x,feet.z-n.pos.z);
  const delta=wrapAngle(desired-n.heading);
  n.heading+=THREE.MathUtils.clamp(delta,-SPIT_REACTION.turnSpeed*dt,SPIT_REACTION.turnSpeed*dt);
  n.rawMoveRate=0;n.moveRate=0;n.forwardSpeed=0;n.sideVX=0;n.sideVZ=0;n.blocked=0;
  n.idleBlend=Math.min(1,(n.idleBlend??0)+dt/SPIT_REACTION.blendSeconds);
  // Begin the three-second hold only once the walker has turned toward us.
  r.turnElapsed+=dt;
  if(!r.facing&&(Math.abs(wrapAngle(desired-n.heading))<=SPIT_REACTION.faceTolerance||r.turnElapsed>=1.1))r.facing=true;
  if(r.facing)r.remaining-=dt;
  if(r.remaining<=0){
    n.spitReaction=null;n.spitRecovering=true;n.turning=true;n.laneHold=0;n.passHold=0;n.blocked=0;
  }
  return true;
}
// CHEW natural crowd v1: personal pace, lateral preference and bounded passing.
// The original walk mask, collision checks, detour and bridge constraints remain authoritative.
let npcOvertakeBudgetTick=-1,npcOvertakeBudget=0;
function npcPersonUnit(n,salt){
  let x=Math.imul((n.id+1)|0,0x9e3779b1)^salt;
  x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);
  return ((x^(x>>>16))>>>0)/4294967296;
}
function npcPersonalLane(n){return .10+.53*npcPersonUnit(n,0x4127);}
function npcPersonalGap(n){return .70+.28*npcPersonUnit(n,0x9371);}
function npcPersonalPace(n){
  const t=npcTickIndex*NPC_TICK;
  const phase=npcPersonUnit(n,0x5182)*Math.PI*2;
  const period=4.5+6*npcPersonUnit(n,0x3361);
  return THREE.MathUtils.clamp(n.speed*(1+.065*Math.sin(phase+t*2*Math.PI/period)),.75,1.65);
}
function npcClearOvertake(n){
  if(n.overtake){n.overtake=null;n.laneHold=0;n.overtakeRetry=Math.max(n.overtakeRetry??0,1.0);}
}
function npcPassPathClear(n,lane,h,near){
  const current=-(n.pos.x-n.center.x)*Math.cos(h)+(n.pos.z-n.center.z)*Math.sin(h);
  // Check the side-step itself as well as the forward corridor, not just its endpoint.
  for(const d of [0,.65,1.35,2.15]){
    const p=npcAdvance(n,d),c=routePoint(p,npcProbeCenter),a=routeHeading(p);
    if(Math.abs(wrapAngle(a-h))>.42||npcBridgeStrip(c))return false;
    if(npcSafeOffset(c,c.x-Math.cos(a)*lane,c.z+Math.sin(a)*lane,near)===null)return false;
    if(d===0){
      const mid=(lane+current)*.5;
      if(npcSafeOffset(c,c.x-Math.cos(a)*mid,c.z+Math.sin(a)*mid,near)===null)return false;
    }
  }
  return true;
}
function npcPassTrafficClear(n,lane,h,neighbors,leader){
  const fx=Math.sin(h),fz=Math.cos(h);
  for(const o of neighbors){
    const dx=o.pos.x-n.pos.x,dz=o.pos.z-n.pos.z;
    const ahead=dx*fx+dz*fz;
    const lateral=-(o.pos.x-n.center.x)*fz+(o.pos.z-n.center.z)*fx;
    if(ahead<-.85||ahead>3.4||Math.abs(lateral-lane)>=NPC_GAP+.13)continue;
    // Do not enter an occupied lane, even if the person is walking away.
    if(o===leader||ahead<1.35||Math.cos(wrapAngle((o.detour?o.heading:routeHeading(o))-h))<.55||
       (o.forwardSpeed??o.speed)<n.speed-.12)return false;
  }
  return true;
}
function npcUpdateOvertake(n,dt,near,h,fx,fz,neighbors,leader,bridge,oncoming,pace){
  n.overtakeRetry=Math.max(0,(n.overtakeRetry??0)-dt);
  if(bridge||oncoming||n.passHold>0||n.turning||n.escapeRemaining>0||n.detour||n.spitRecovering){npcClearOvertake(n);return;}
  if(n.overtake){
    const p=n.overtake,o=p.leader;
    const ahead=(o.pos.x-n.pos.x)*fx+(o.pos.z-n.pos.z)*fz;
    p.remaining-=dt;
    if(p.remaining<=0||ahead<-.85||Math.abs(o.pos.y-n.pos.y)>.65||
       Math.abs(wrapAngle(h-p.heading))>.42||!npcPassTrafficClear(n,p.lane,h,neighbors,o)){
      npcClearOvertake(n);return;
    }
    return;
  }
  if(!near||!leader||n.overtakeRetry>0||Math.abs(wrapAngle(h-n.heading))>.35)return;
  if(pace-(leader.o.forwardSpeed??leader.o.speed)<.16)return;
  // At most two new attempts per 20Hz simulation tick, shared across the city.
  if(npcOvertakeBudgetTick!==npcTickIndex){npcOvertakeBudgetTick=npcTickIndex;npcOvertakeBudget=2;}
  if(npcOvertakeBudget<=0)return;
  npcOvertakeBudget--;n.overtakeRetry=.65+.40*npcPersonUnit(n,0x8123);
  const o=leader.o,ol=-(o.pos.x-n.center.x)*fz+(o.pos.z-n.center.z)*fx;
  // A lane must be separated by more than the hard capsule gap. Prefer passing
  // on the inside without leaving the verified sidewalk; try the other side only if clear.
  for(const lane of [ol-.70,ol+.70]){
    if(Math.abs(lane)>.86||!npcPassTrafficClear(n,lane,h,neighbors,o)||!npcPassPathClear(n,lane,h,near))continue;
    n.overtake={leader:o,lane,heading:h,remaining:7};n.laneTarget=lane;n.laneHold=NPC_LANE_HOLD;
    break;
  }
}
function npcStep(n,dt){
  // State is persistent even when the walker is outside the camera's view.
  if(n.laneTarget===undefined){
    n.laneTarget=npcPersonalLane(n);n.laneHold=0;n.sideVX=0;n.sideVZ=0;n.forwardSpeed=n.speed;
    n.rawMoveRate=0;n.yieldCooldown=0;n.turning=false;n.passHold=0;n.escapeRemaining=0;
  }
  if(npcSpitReactionStep(n,dt)){npcClearOvertake(n);return;}
  n.detourRetry=Math.max(0,(n.detourRetry??0)-dt);
  if(npcDetourStep(n,dt)){npcClearOvertake(n);return;}
  const near=n.pos.distanceToSquared(camera.position)<NPC_AVOID_RANGE**2;
  const neighbors=npcNeighbors(n),h=routeHeading(n),fx=Math.sin(h),fz=Math.cos(h);
  const pace=npcPersonalPace(n);
  let factor=1,oncoming=null,leader=null;
  n.laneHold=Math.max(0,n.laneHold-dt);n.yieldCooldown=Math.max(0,n.yieldCooldown-dt);
  for(const o of neighbors){
    const dx=o.pos.x-n.pos.x,dz=o.pos.z-n.pos.z;
    const ahead=dx*fx+dz*fz,side=dx*fz-dz*fx;
    const alignment=Math.cos(wrapAngle((o.detour?o.heading:routeHeading(o))-h));
    if(alignment<-.45&&ahead>-.15&&ahead<NPC_LOOK&&Math.abs(side)<.95){
      if(!oncoming||ahead<oncoming.ahead)oncoming={o,ahead};
      if(ahead>0){
        const risk=1-THREE.MathUtils.clamp((Math.abs(side)-.40)/.30,0,1);
        const slow=THREE.MathUtils.clamp((ahead-.48)/1.05,0,1);
        factor=Math.min(factor,1-risk*(1-slow));
      }
    }else if(alignment>.55&&ahead>0&&ahead<2.45&&Math.abs(side)<.58){
      if(!leader||ahead<leader.ahead)leader={o,ahead};
      if(Math.abs(side)<.50){
        const following=(o.forwardSpeed??o.speed??0)+(ahead-npcPersonalGap(n))*.90;
        factor=Math.min(factor,THREE.MathUtils.clamp(following/pace,0,1),THREE.MathUtils.clamp((ahead-NPC_GAP)/.42,0,1));
      }
    }else if(Math.abs(alignment)<=.55&&o.id<n.id&&ahead>0&&ahead<1.2&&Math.abs(side)<.65){
      factor=Math.min(factor,THREE.MathUtils.clamp((ahead-.50)/.70,0,1));
    }
  }
  n.passHold=oncoming?NPC_PASS_HOLD:Math.max(0,n.passHold-dt);
  // Settle into two opposing .34m lanes before reaching the narrow deck.
  // Their 0.68m separation is greater than NPC_GAP (0.50m), so neither
  // pedestrian has to make a wider evasive move toward the curb.
  const bridge=!!npcBridgeStrip(n.center)||(n.center.x>=NPC_BRIDGE.minX-2&&n.center.x<=NPC_BRIDGE.maxX+2&&Math.abs(n.center.z+124.5)<6&&!!npcBridgeStrip(routePoint(npcAdvance(n,1.25),npcProbeCenter)));
  npcUpdateOvertake(n,dt,near,h,fx,fz,neighbors,leader,bridge,oncoming,pace);
  const preferred=bridge?NPC_BRIDGE.lane:n.passHold>0?NPC_PASS:n.overtake?n.overtake.lane:npcPersonalLane(n);
  if(bridge&&n.laneTarget!==NPC_BRIDGE.lane){n.laneTarget=NPC_BRIDGE.lane;n.laneHold=0;}
  const aheadDistance=n.dir>0?n.edge.length-n.s:n.s;
  // Start easing toward a valid lane BEFORE the direction changes at the vertex.
  if(aheadDistance<1.45){
    const next=npcAdvance(n,aheadDistance+.30);
    if(Math.abs(wrapAngle(routeHeading(next)-h))>.75){
      factor=Math.min(factor,.70);
      if(n.laneTarget!==0&&!npcLaneAvailable(n,n.laneTarget,near)){
        n.laneTarget=0;n.laneHold=Math.max(n.laneHold,.75);
      }
    }
  }
  if(n.laneHold<=0){
    // Keep the same side through the encounter. If the sidewalk narrows,
    // choose the nearest permitted offset and retain it until the next check.
    const choices=bridge?[NPC_BRIDGE.lane,.30,.27,0]:n.escapeRemaining>0?[NPC_LANE,.16,0]:[preferred,NPC_LANE,.16,0];
    const chosen=choices.find(l=>npcLaneAvailable(n,l,near));
    if(n.overtake&&chosen!==n.overtake.lane)npcClearOvertake(n);
    n.laneTarget=chosen??0;n.laneHold=NPC_LANE_HOLD;
  }
  // Turn on a bounded angular rate. At sharp corners and rare dead-end
  // reversals, turn the body before walking rather than snapping 180 degrees.
  const angle=wrapAngle(h-n.heading);
  if(Math.abs(angle)>1.15)n.turning=true;
  if(n.turning&&Math.abs(angle)<.35)n.turning=false;
  if(n.turning)factor=0;
  else if(Math.abs(angle)>.45)factor=Math.min(factor,.55);
  n.forwardSpeed=npcApproach(n.forwardSpeed,pace*factor,(factor*pace<n.forwardSpeed?1.8:1.05)*dt);
  if(n.turning)n.forwardSpeed=0;
  else if(n.blocked>.35)n.forwardSpeed=Math.max(n.forwardSpeed,.16);
  const oldX=n.pos.x,oldZ=n.pos.z,oldEdge=n.edge,oldS=n.s;
  const advance=npcAdvance(n,n.forwardSpeed*dt),stay=npcAdvance(n,0);
  let result=n.turning?'turning':npcTry(n,advance,dt,near,neighbors);
  // Only geometry can modify the chosen lane. Do not zigzag between several
  // different offsets in reaction to nearby people on every 50ms tick.
  if(result==='geometry'&&n.laneTarget!==0&&!npcLaneAvailable(n,n.laneTarget,near)){
    npcClearOvertake(n);n.laneTarget=0;n.laneHold=NPC_LANE_HOLD;
    result=npcTry(n,advance,dt,near,neighbors);
  }
  if(result==='geometry'&&!n.turning){
    npcClearOvertake(n);n.laneTarget=0;n.laneHold=NPC_LANE_HOLD;
    result=npcRecenter(n,advance,dt,near,neighbors);
    if(result!=='ok')result=npcRecenter(n,stay,dt,near,neighbors);
  }
  if(result!=='ok'&&!n.turning&&n.forwardSpeed>.01){
    result=npcTry(n,npcAdvance(n,n.forwardSpeed*dt*.45),dt,near,neighbors);
  }
  if(result!=='ok'&&!n.turning)result=npcTry(n,stay,dt,near,neighbors);
  if(result!=='ok'){
    n.rawMoveRate=0;n.sideVX*=Math.exp(-dt*5);n.sideVZ*=Math.exp(-dt*5);
    n.forwardSpeed=npcApproach(n.forwardSpeed,0,2.2*dt);
  }
  const moved=Math.hypot(n.pos.x-oldX,n.pos.z-oldZ);
  const forwardHeading=routeHeading(n);
  // Orient toward the intended path, with only a small lean toward sidesteps.
  const lateral=-Math.cos(forwardHeading)*n.sideVX+Math.sin(forwardHeading)*n.sideVZ;
  const desired=forwardHeading+THREE.MathUtils.clamp(Math.atan2(-lateral,Math.max(.65,n.forwardSpeed)),-.30,.30);
  n.heading+=THREE.MathUtils.clamp(wrapAngle(desired-n.heading),-NPC_TURN_SPEED*dt,NPC_TURN_SPEED*dt);
  n.moveRate+=(n.rawMoveRate-n.moveRate)*(1-Math.exp(-dt*6));
  if(n.moveRate<.015)n.moveRate=0;
  // Stay in the standing pose during the return turn. Blend back only as steps resume.
  if(n.spitRecovering&&n.moveRate>.05){
    n.idleBlend=Math.max(0,(n.idleBlend??0)-dt/SPIT_REACTION.blendSeconds);
    if(n.idleBlend===0)n.spitRecovering=false;
  }
  n.escapeTime=Math.max(0,(n.escapeTime??0)-dt);
  n.escapeRemaining=n.escapeTime>0?Math.max(0,(n.escapeRemaining??0)-moved):0;
  const progressed=oldEdge!==n.edge||Math.abs(n.s-oldS)>Math.max(.012,n.speed*dt*.30);
  n.blocked=n.turning?0:!progressed?n.blocked+dt:Math.max(0,n.blocked-dt*3);
  // Try walking around an obstruction before the existing reversal/queue
  // escape. Stagger attempts and retain a hard budget across all 1300 walkers.
  if(n.blocked>=NPC_DETOUR.after&&!n.turning&&n.detourRetry<=0&&npcDetourBudget>0){
    npcDetourBudget--;n.detourRetry=NPC_DETOUR.retry+(n.id%7)*.09;
    const detour=npcPlanDetour(n);
    if(detour){n.detour=detour;n.forwardSpeed=0;n.sideVX=0;n.sideVZ=0;return;}
  }
  npcResolveCorner(n,neighbors);
}
function makeNPCReactionIdle(clip){
  const tracks=clip.tracks.map(track=>{
    const stride=track.getValueSize(),values=track.values,keys=track.times.length;
    const sum=new Array(stride).fill(0);
    const quat=track.name.endsWith('.quaternion')&&stride===4;
    for(let i=0;i<keys;i++){
      const k=i*stride;
      let sign=1;
      if(quat&&values[0]*values[k]+values[1]*values[k+1]+values[2]*values[k+2]+values[3]*values[k+3]<0)sign=-1;
      for(let c=0;c<stride;c++)sum[c]+=sign*values[k+c];
    }
    const norm=quat?Math.hypot(...sum):keys;
    const pose=norm>1e-8?sum.map(v=>v/norm):Array.from(values.slice(0,stride));
    const t=track.clone();t.times=new Float32Array([0,1]);t.values=new Float32Array([...pose,...pose]);return t;
  });
  return new THREE.AnimationClip('SpitReactionIdle',1,tracks);
}
function clearCrowd(){npcVoices.clear();for(const n of npcs){n.mixer.stopAllAction();n.mixer.uncacheRoot(n.root.children[0]);npcGroup.remove(n.root);}npcs.length=0;npcClearGrid();npcClock=0;npcTickIndex=0;}
function placeCitywideCrowd(){
  clearCrowd();if(!routeEdges.length||!npcAssets.length)return;
  const total=routeEdges.reduce((s,e)=>s+e.length,0);
  const count=Math.min(NPC_COUNT,Math.max(1,Math.floor(total/3)));
  // Spatial order distributes population across the city rather than near the player.
  const edges=[...routeEdges].sort((a,b)=>a.a.p.x-b.a.p.x||a.a.p.z-b.a.p.z);
  let edgeIdx=0,offset=0;
  for(let i=0;i<count;i++){
    const d=(i+randRange(.15,.85))*total/count;
    while(edgeIdx<edges.length-1&&d>offset+edges[edgeIdx].length){offset+=edges[edgeIdx].length;edgeIdx++;}
    const edge=edges[edgeIdx],asset=npcAssets[i%npcAssets.length];
    const model=cloneSkeleton(asset.scene),root=new THREE.Group();root.add(model);npcGroup.add(root);
    const mixer=new THREE.AnimationMixer(model),action=mixer.clipAction(asset.clip);action.play();action.time=Math.random()*asset.clip.duration;
    const slow=/^(13|14|43)_/.test(asset.file),speed=slow?randRange(.80,1.05):randRange(.98,1.55);
    action.setEffectiveTimeScale(speed/1.28);
    const n={id:i,voiceId:asset.file.split('_')[0],center:new THREE.Vector3(),passHold:0,blocked:0,moveRate:1,root,mixer,action,idleClip:asset.idleClip,idleBlend:0,speed,edge,s:THREE.MathUtils.clamp(d-offset,0,edge.length),dir:i%2?1:-1,pos:new THREE.Vector3(),heading:0,animTime:0,animElapsed:0,renderAttached:true};
    // Avoid overlapping even on the very first frame. Search a few nearby
    // positions on this same edge before giving up on a crowded spawn point.
    const spawnS=n.s;let placed=false;
    for(const delta of [0,.65,-.65,1.3,-1.3,2,-2,3,-3]){
      n.s=THREE.MathUtils.clamp(spawnS+delta,0,edge.length);
      routePoint(n);n.center.copy(n.pos);n.heading=routeHeading(n);
      const near=n.pos.distanceToSquared(camera.position)<NPC_AVOID_RANGE**2;
      const neighbors=npcNeighbors(n);
      for(const lane of [npcPersonalLane(n),NPC_LANE,0,-NPC_LANE]){
        const x=n.center.x-Math.cos(n.heading)*lane,z=n.center.z+Math.sin(n.heading)*lane;
        const y=npcSafeOffset(n.center,x,z,near);
        if(y===null||neighbors.some(o=>Math.abs(o.pos.y-y)<.65&&(o.pos.x-x)**2+(o.pos.z-z)**2<NPC_GAP**2))continue;
        n.pos.set(x,y,z);placed=true;break;
      }
      if(placed)break;
    }
    if(!placed){mixer.stopAllAction();mixer.uncacheRoot(model);npcGroup.remove(root);continue;}
    root.position.copy(n.pos);root.rotation.y=n.heading;n.prevPos=n.pos.clone();n.prevHeading=n.heading;mixer.update(0);npcs.push(n);
    const key=npcGridKey(Math.floor(n.pos.x/NPC_GRID_SIZE),Math.floor(n.pos.z/NPC_GRID_SIZE));
    npcBucket(key).push(n);
  }
  console.log('Persistent pedestrians:',npcs.length,'; route length:',Math.round(total),'m; no distance respawns');
}
// Static geometry occlusion: a finite, two-sided line test through the existing city octree.
// Only the nearby audio voices ask for this; never cast against all 1,300 NPCs.
const audioRay=new THREE.Ray(),audioProbe=new Capsule(new THREE.Vector3(),new THREE.Vector3(),.025),audioHit=new THREE.Vector3(),audioTriangles=[],audioOcclusionCache=new Map();
function getOcclusion(p){
 if(!cityCollision)return 0;
 audioRay.origin.copy(camera.position);audioRay.direction.set(p.x-camera.position.x,p.y-camera.position.y,p.z-camera.position.z);
 const length=audioRay.direction.length();if(length<.65||length>80)return 0;audioRay.direction.divideScalar(length);
 const key=[camera.position.x,camera.position.y,camera.position.z,p.x,p.y,p.z].map(v=>Math.round(v/.85)).join(','),now=performance.now(),cached=audioOcclusionCache.get(key);
 if(cached&&now-cached.time<240)return cached.value;
 if(audioOcclusionCache.size>512)audioOcclusionCache.clear();
 audioProbe.start.copy(audioRay.origin).addScaledVector(audioRay.direction,.20);audioProbe.end.copy(audioRay.origin).addScaledVector(audioRay.direction,length-.18);
 audioTriangles.length=0;cityCollision.getCapsuleTriangles(audioProbe,audioTriangles);
 for(const tri of audioTriangles){if(audioRay.intersectTriangle(tri.a,tri.b,tri.c,false,audioHit)){const d=audioHit.distanceTo(audioRay.origin);if(d>.20&&d<length-.18){audioOcclusionCache.set(key,{time:now,value:1});return 1;}}}
 audioOcclusionCache.set(key,{time:now,value:0});return 0;
}
const traffic=createTraffic({scene,camera,renderer,getPedestrians:()=>npcs,getPlayerFeet:()=>feet,isOverview:()=>overview,getOcclusion});
const cityAudio=createCityAudio({camera,canvas:renderer.domElement,getPedestrians:()=>npcs,getCars:()=>traffic.cars,isActive:()=>ready&&!overview,getOcclusion});
const jumpSfx=createJumpAudio({canvas:renderer.domElement,isActive:()=>ready&&!overview&&!routeEditing});
const npcVoices=createNPCVoices({camera,canvas:renderer.domElement,isActive:()=>ready&&!overview,getOcclusion});
// Only consider pedestrians actually in front of the camera and on its street level.
// Test closest candidates first, so a wall-hidden person cannot steal the reaction.
const reactionPoint=new THREE.Vector3(),reactionNDC=new THREE.Vector3(),reactionView=new THREE.Vector3();
function reactToSpit(){
  if(!ready||overview)return;
  camera.updateMatrixWorld(true);camera.getWorldDirection(reactionView);
  const candidates=[];
  for(const n of npcs){
    if(Math.abs(n.pos.y-feet.y)>1.3)continue;
    reactionPoint.copy(n.pos);reactionPoint.y+=1.35;
    const dx=reactionPoint.x-camera.position.x,dy=reactionPoint.y-camera.position.y,dz=reactionPoint.z-camera.position.z;
    const d2=dx*dx+dy*dy+dz*dz;
    if(d2<.36||d2>SPIT_REACTION.range**2||dx*reactionView.x+dy*reactionView.y+dz*reactionView.z<=0)continue;
    reactionNDC.copy(reactionPoint).project(camera);
    if(Math.abs(reactionNDC.x)>.95||Math.abs(reactionNDC.y)>.95||reactionNDC.z<-1||reactionNDC.z>1)continue;
    candidates.push({n,d2});
  }
  candidates.sort((a,b)=>a.d2-b.d2);
  for(const {n} of candidates){
    reactionPoint.copy(n.pos);reactionPoint.y+=1.35;
    if(getOcclusion(reactionPoint)>0)continue;
    n.spitReaction={remaining:SPIT_REACTION.lookSeconds,turnElapsed:0,facing:false};n.spitRecovering=false;
    n.blocked=0;n.escapeRemaining=0;n.escapeTime=0;
    npcVoices.react(n);
    return;
  }
}
const gumAudio=createGumAudio({camera,canvas:renderer.domElement,isActive:()=>ready&&!overview,getOcclusion});
const spit=createSpit({scene,camera,getCollision:()=>cityCollision,getMapBottom:()=>mapBottomY,onRefill:()=>gum.reset({side:1,tooth:0,angle:0}),onSpit:()=>{gumAudio.spit();reactToSpit();},onLand:p=>gumAudio.land(p)});
const refill=createRefill(renderer,()=>spit.refill());
let refillPending=false,refillPreparationScheduled=false,leftPressInPlay=false,firstWorldFrameLogged=false;
function scheduleRefillPreparation(){
  if(refillPreparationScheduled)return;
  refillPreparationScheduled=true;
  // Collision build is complete; overlap with remaining asset initialization.
  setTimeout(()=>refill.prepare(),0);
}
function clearPendingRefill(){refillPending=false;}
function canStartPendingRefill(){
  return ready&&!overview&&!routeEditing&&!playMapOverlayOpen&&!startupTitle.blocksInput()&&
    !document.hidden&&document.pointerLockElement===renderer.domElement&&
    spit.sample().mode==='empty'&&!bubble.sample().active&&!refill.sample().active;
}
function requestRefill(){
  if(!canStartPendingRefill())return;
  if(refill.ready){refill.start();return;}
  if(refill.failed){console.warn('Refill video unavailable: check refill.webm and refill_masks folder.');return;}
  if(!refillPending)console.info('[GUM] Refill requested while preparing; will start when ready.');
  refillPending=true;
}
function servicePendingRefill(){
  if(!refillPending)return;
  if(!canStartPendingRefill()||refill.failed){clearPendingRefill();return;}
  if(refill.ready){clearPendingRefill();refill.start();}
}
document.addEventListener('pointerlockchange',()=>{
  if(document.pointerLockElement!==renderer.domElement){clearPendingRefill();leftPressInPlay=false;}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearPendingRefill();leftPressInPlay=false;}});
window.addEventListener('blur',()=>{clearPendingRefill();leftPressInPlay=false;});
const bubble=createBubble(renderer,cityTarget);
let npcAssetPromise=null;
function prepareNPCAssets(){
  if(!npcAssetPromise)npcAssetPromise=(async()=>{
  const npcLoader=new GLTFLoader();
  for(let i=0;i<npcFiles.length;i+=3){
    await Promise.all(npcFiles.slice(i,i+3).map(async file=>{
      try{
        const g=await npcLoader.loadAsync('./npcs/'+file),clip=g.animations.find(a=>a.name==='Walking');
        if(!clip)throw new Error('Missing Walking clip');
        balanceCityTextures(g.scene);
        g.scene.traverse(o=>{if(o.isSkinnedMesh)o.frustumCulled=false;if(o.isMesh)for(const m of (Array.isArray(o.material)?o.material:[o.material]))if(m?.isMeshStandardMaterial){m.metalness=0;m.roughness=1;}});
        npcAssets.push({file,scene:g.scene,clip,idleClip:makeNPCReactionIdle(clip)});
      }catch(err){console.warn('NPC model unavailable:',file,err);}
    }));
  }
  startupLog('NPC models ready');
  })();
  return npcAssetPromise;
}
async function initNPCs(){
  if(npcStarted||!cityCollision)return;npcStarted=true;
  const models=prepareNPCAssets();
  authoredRoutes=await readRoutes();
  if(authoredRoutes.length)await buildInitialAuthoredGraph();else await buildTaggedGraph();
  startupLog('Pedestrian routes ready');
  await models;
  npcAssets.sort((a,b)=>a.file.localeCompare(b.file));placeCitywideCrowd();
  startupLog('Pedestrian crowd ready');
  if(!routeEdges.length)console.warn('No identifiable pedestrian routes. Press N to author routes; random road spawning is disabled.');
}
function updateNPCs(dt){
  npcGroup.visible=!overview;
  if(!cityCollision||!npcs.length)return;
  npcClock=Math.min(npcClock+dt,.15);
  while(npcClock>=NPC_TICK){
    npcClock-=NPC_TICK;
    rebuildNPCGrid();
    for(const n of npcs){n.prevPos.copy(n.pos);n.prevHeading=n.heading;}
    // Alternate order to avoid giving one ID permanent priority at crossings.
    npcDetourBudget=NPC_DETOUR.plansPerTick;
    const stepOne=n=>{
      const key=npcGridKey(Math.floor(n.pos.x/NPC_GRID_SIZE),Math.floor(n.pos.z/NPC_GRID_SIZE));
      npcStep(n,NPC_TICK);npcUpdateGridCell(n,key);
    };
    if(npcTickIndex++%2===0){for(const n of npcs)stepOne(n);}
    else {for(let i=npcs.length-1;i>=0;i--)stepOne(npcs[i]);}
  }
  // The player camera is changed by input before this function. Refresh its view
  // matrix so the conservative visibility test follows even quick turns.
  if(!overview){
    camera.updateMatrixWorld(true);
    npcViewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    npcFrustum.setFromProjectionMatrix(npcViewProjection);
  }
  const blend=THREE.MathUtils.clamp(npcClock/NPC_TICK,0,1);
  for(const n of npcs){
    n.animTime+=dt*n.moveRate;n.animElapsed+=dt;
    npcBounds.center.copy(n.pos);npcBounds.center.y+=.9;
    const visible=!overview&&npcFrustum.intersectsSphere(npcBounds);
    if(!visible){
      // Detach only the visual object. The NPC's path, position, ID and motion
      // phase are retained and advance even outside the view or far away.
      if(n.renderAttached){npcGroup.remove(n.root);n.renderAttached=false;}
      continue;
    }
    const distanceSq=n.pos.distanceToSquared(camera.position);
    const appeared=!n.renderAttached;
    if(appeared){
      n.root.position.copy(n.prevPos).lerp(n.pos,blend);n.root.rotation.y=n.prevHeading+wrapAngle(n.heading-n.prevHeading)*blend;
      npcGroup.add(n.root);n.renderAttached=true;
    }else{
      n.root.position.copy(n.prevPos).lerp(n.pos,blend);
      n.root.rotation.y=n.prevHeading+wrapAngle(n.heading-n.prevHeading)*blend;
    }
    if(appeared||n.animElapsed+1e-6>=npcAdvanceDelay(distanceSq)){
      // Only the reacting NPC allocates/uses an idle action. No extra mixers for the crowd.
      const w=n.idleBlend??0;
      if(w>0&&!n.idleAction){n.idleAction=n.mixer.clipAction(n.idleClip);n.idleAction.reset().play();}
      if(n.idleAction){
        n.action.setEffectiveWeight(1-w);n.idleAction.setEffectiveWeight(w);
        if(w<=0){n.idleAction.stop();n.mixer.uncacheAction(n.idleClip);n.idleAction=null;}
      }
      // Catch up to the continuous walk phase before displaying the body again.
      n.mixer.update(n.animTime);n.animTime=0;n.animElapsed=0;
    }
  }
}
function drawRoutes(){
  for(const o of [...routeGroup.children]){routeGroup.remove(o);o.geometry.dispose();o.material.dispose();}
  function line(points,color){if(points.length<2)return;const g=new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(p[0],p[1]+.16,p[2])));const m=new THREE.LineBasicMaterial({color,depthTest:false});const l=new THREE.Line(g,m);l.renderOrder=50;routeGroup.add(l);}
  if(authoredRoutes.length)for(const route of authoredRoutes)line(route,0x23e9a1);
  else if(routeSource==='tagged'){
    const coords=[];for(const e of routeEdges)coords.push(e.a.p.x,e.a.p.y+.16,e.a.p.z,e.b.p.x,e.b.p.y+.16,e.b.p.z);
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));const l=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0x23e9a1,depthTest:false}));l.renderOrder=50;routeGroup.add(l);
  }
  line(routeDraft,0xffd24a);
  if(routeDraft.length){const p=routeDraft.at(-1);const g=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(p[0],p[1]+.20,p[2])]);const l=new THREE.Points(g,new THREE.PointsMaterial({color:0xffd24a,size:5,sizeAttenuation:false,depthTest:false}));l.renderOrder=51;routeGroup.add(l);}
}
function routeHelp(message=''){
  status.textContent=message||`보행 경로 편집 · 저장 경로 ${authoredRoutes.length}개 · 초록: 저장 / 노랑: 작성 중`;
  hint.textContent='좌클릭: 인도·횡단보도 경로 점 추가 · Enter: 경로 저장 · Backspace: 마지막 점 취소 · E: JSON 내보내기 · Shift+Delete: 전체 삭제 · N/Esc: 종료 · 휠/우클릭: 지도 조작';
}
function openRouteEditor(){
  if(!ready)return;routeEditing=true;openOverview(true);routeDraft=[];routeGroup.visible=true;resizeRouteView();drawRoutes();routeHelp();
}
function resizeRouteView(){
  const h=Math.max(1,Math.min(900,innerHeight)),w=Math.max(1,Math.round(h*innerWidth/Math.max(1,innerHeight)));
  resizeOutput();cityTarget.setSize(w,h);tongueTarget.setSize(Math.max(1,innerWidth),Math.max(1,innerHeight));
}
function closeRouteEditor(){routeEditing=false;routeDraft=[];routeGroup.visible=false;resizePixelView();leaveOverview();}
function routeClick(e){
  const rect=renderer.domElement.getBoundingClientRect();mapMouse.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);mapRay.setFromCamera(mapMouse,mapCamera);
  const hit=mapRay.intersectObject(city,true)[0];
  if(!hit?.face){routeHelp('지면을 찾지 못했어요. 다른 곳을 선택하세요.');return;}
  worldNormal.copy(hit.face.normal).applyNormalMatrix(normalMatrix.getNormalMatrix(hit.object.matrixWorld));
  if(Math.abs(worldNormal.y)<FLOOR_NORMAL||!npcClear(hit.point.x,hit.point.y,hit.point.z)){routeHelp('벽 또는 보행 불가 지점입니다. 인도 위를 클릭하세요.');return;}
  let point=hit.point.clone();
  // Snap to existing route points to make connected intersections.
  for(const r of authoredRoutes)for(const p of r){const q=new THREE.Vector3(...p);if(q.distanceTo(point)<.45)point.copy(q);}
  if(routeDraft.length&&!routeSample(new THREE.Vector3(...routeDraft.at(-1)),point)){routeHelp('이 구간에 벽, 높은 턱 또는 빈 공간이 있습니다. 중간점을 추가해 우회하세요.');return;}
  routeDraft.push(point.toArray());drawRoutes();routeHelp(`경로 점 ${routeDraft.length}개 · 다음 인도/횡단보도 지점을 클릭하세요.`);
}
function storeRoutes(){try{localStorage.setItem(ROUTE_KEY,JSON.stringify({routes:authoredRoutes}));}catch(e){console.warn('Route storage:',e);}}
function finishRoute(){
  if(routeDraft.length<2){routeHelp('경로는 최소 두 지점이 필요합니다.');return;}
  if(routeSource==='tagged'&&!authoredRoutes.length&&!confirm('자동 인식 경로를 직접 지정한 경로로 교체할까요?'))return;
  authoredRoutes.push(routeDraft);routeDraft=[];storeRoutes();buildAuthoredGraph();placeCitywideCrowd();drawRoutes();routeHelp('경로 저장 완료. 다른 경로를 추가하거나 N으로 돌아가세요.');
}
function exportRoutes(){
  if(!authoredRoutes.length){routeHelp('내보낼 사용자 경로가 없습니다.');return;}
  const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,routes:authoredRoutes},null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='npc_routes.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);routeHelp('npc_routes.json을 프로젝트 폴더에 넣으면 다른 브라우저에서도 동일한 경로를 사용합니다.');
}

function resetSpawn(){
  if(!spawn)return;
  jumpSfx.stop();
  clearPendingRefill();refill.cancel();bubble.cancel();
  tongue.reset();
  curbSupport=null;
  keys.clear();walkPhase=0;bobBlend=0;walkRoll=0;
  jumpOffset=0;jumpVelocity=0;airborne=false;sprintBlend=0;
  jumpStage='idle';jumpTime=0;jumpClipTime=0;jumpCameraDip=0;
  bodyBack=.20;bodySide=0;bodyEye=eye/unit;
  camera.fov=WALK_FOV;camera.updateProjectionMatrix();
  camera.up.set(0,1,0);
  placeCollider(spawn.point);resolveCity();
  const initialContact=moveCollider(0,-.025*unit,0);
  grounded=initialContact.floor;syncFeet();
  lastSupportedFootY=grounded?feet.y:null;
  camera.position.copy(feet);camera.position.y+=eye;
  baseEyeY=camera.position.y;yaw=spawn.yaw;pitch=spawn.pitch??0;camera.rotation.set(pitch,yaw,0,'YXZ');
  if(characterMixer){characterMixer.stopAllAction();activeAction=null;activeName='';}
  updatePlayerBody();
  const locked=document.pointerLockElement===renderer.domElement;
  status.textContent=locked?'WASD 이동 · Shift 달리기 · Space 점프 · ESC 해제 · 좌클릭: 뱉기/리필 · 우클릭 유지: 풍선껌':'WASD 바로 이동 · 마우스 시점: 이동 키 또는 화면 클릭';
  hint.textContent='P: 시작 위치 저장 · E: 지도 · N: 보행 경로 · R: 복귀 · Shift+P: 기본 위치';
  const speedLabel=document.querySelector('#speedLabel');
  if(speedLabel)speedLabel.textContent='걷기 2.5 / 달리기 7.5';
  
}
const urbanPropsPromise=loadUrbanProps().then(props=>{startupLog('Urban props loaded');return {props};},error=>({error}));
const cityPreparation=prepareCity(loader);
function cityLoadError(err){console.error(err);status.textContent='city.glb를 불러오지 못했습니다. 파일 이름과 폴더 위치를 확인하세요.';hint.textContent='F12 → Console 화면을 보내주면 오류를 확인할 수 있습니다.';}
cityPreparation.geometry.then(g=>{
  city=g.scene;scene.add(city);city.updateMatrixWorld(true);
  const cityTextureResult=applyCityTextures(city,cityPreparation.textures).then(()=>({ok:true}),error=>({error}));
  const box=new THREE.Box3().setFromObject(city);
  if(box.isEmpty()){status.textContent='모델에 표시 가능한 메시가 없습니다.';return;}
  box.getCenter(center);box.getSize(size);unit=1;eye=1.65*unit;
  camera.far=Math.max(10000,Math.max(size.x,size.y,size.z)*5);camera.updateProjectionMatrix();
  mapBottomY=box.min.y;
  status.textContent='시작 지점 찾는 중…';
  // Yield once so the status can be painted before raycasts.
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    defaultSpawn=chooseSpawn(box);
    spawn=decodeSpawn(FIXED_SPAWN,box)??readSavedSpawn(box)??defaultSpawn;
    status.textContent='도시 충돌 데이터 만드는 중…';
    requestAnimationFrame(()=>requestAnimationFrame(async()=>{
      let props=null;
      status.textContent='도시 프랍 불러오는 중…';
      try{
        const prepared=await urbanPropsPromise;
        if(prepared.error)throw prepared.error;
        props=prepared.props;
        balanceCityTextures(props.visual);
        scene.add(props.visual);
        // Add collision-only meshes to the static octree, then detach them so the
        // original city mesh remains the sole target of spawn/map surface raycasts.
        city.add(props.collision);
      }catch(error){console.warn('Urban props unavailable; continuing with base city:',error);}
      status.textContent='도시 충돌 데이터 만드는 중…';
      try{cityCollision=new Octree().fromGraphNode(city);}
      catch(error){console.error('Collision index failed:',error);status.textContent='도시 충돌 데이터 생성 실패';hint.textContent='Console 오류를 확인해 주세요.';return;}
      finally{
        if(props){
          // The base mask predates the new urban props. Keep a small separate
          // index so offscreen NPCs cannot sidestep through parked/static props.
          try{if(props.collision.children.length)npcPropCollision=new Octree().fromGraphNode(props.collision);}
          catch(error){console.warn('NPC prop-only index unavailable:',error);}
          city.remove(props.collision);
        }
      }
      startupLog('Collision indices ready');
      scheduleRefillPreparation();
      status.textContent='보행 경로 및 캐릭터 준비 중…';
      initNPCs().catch(error=>console.error('Pedestrian initialization:',error)).then(()=>{status.textContent='자동차 준비 중…';return traffic.init().then(()=>startupLog('Traffic ready')).catch(error=>console.error('Traffic initialization:',error));}).finally(async()=>{
        // Do not expose a frame until the original city textures are all present.
        status.textContent='도시 텍스처 준비 중…';
        const textures=await cityTextureResult;
        if(textures.error){cityLoadError(textures.error);return;}
        balanceCityTextures(city);
        await skyReady;
        startupLog('World initialization ready');
        ready=true;reset.disabled=false;if(spawn)resetSpawn();else openOverview();
        if(!routeEdges.length)hint.textContent='인도 경로 정보 없음 · N: 보행 경로 지정 · E: 지도';
      });
    }));
    console.log('City dimensions:',size.toArray());
    if(spawn)console.log('Previous spawn (ground):', {x:spawn.point.x,y:spawn.point.y,z:spawn.point.z,yaw:spawn.yaw});
  }));
}).catch(cityLoadError);
// Overlap independent model downloads with the city load, but keep the original spawn sequence.
prepareNPCAssets().catch(error=>console.warn('NPC preload:',error));
traffic.prepare().then(()=>startupLog('Traffic models ready')).catch(error=>console.warn('Traffic preload:',error));
// Left click: enter the world first; once locked, spit or refill according to mouth state.
renderer.domElement.addEventListener('click',e=>{
  const freshPress=leftPressInPlay;leftPressInPlay=false;
  if(startupTitle.blocksInput()||!freshPress||!ready||playMapOverlayOpen||e.button!==0)return;
  if(routeEditing){routeClick(e);return;}
  if(overview){
    if(mapClick(e)&&!document.pointerLockElement)renderer.domElement.requestPointerLock();
    return;
  }
  if(document.pointerLockElement!==renderer.domElement){
    if(!document.pointerLockElement)renderer.domElement.requestPointerLock();
    return;
  }
  if(refill.sample().active||bubble.sample().active)return;
  const mode=spit.sample().mode;
  if(mode==='chew'){if(spit.request())controlHints.mark('spit');}
  else if(mode==='empty'){
    requestRefill();
  }
});
// Hold the right mouse button to inflate; releasing it keeps the existing deflate/return motion.
renderer.domElement.addEventListener('mousedown',e=>{
  if(e.button===0){leftPressInPlay=!startupTitle.blocksInput()&&ready;return;}
  if(startupTitle.blocksInput()||e.button!==2||!ready||overview||playMapOverlayOpen||routeEditing||document.pointerLockElement!==renderer.domElement)return;
  e.preventDefault();
  if(!keys.has('MouseRight')&&!refill.sample().active&&spit.sample().mode==='chew'&&bubble.start()){keys.add('MouseRight');controlHints.mark('bubble');}
});
// Mouseup fires for each individual button, even when another button is held.
document.addEventListener('mouseup',e=>{if(e.button===2)keys.delete('MouseRight');});
renderer.domElement.addEventListener('pointercancel',()=>{keys.delete('MouseRight');leftPressInPlay=false;});

renderer.domElement.addEventListener('wheel',e=>{
  if(startupTitle.blocksInput()||!overview)return;e.preventDefault();
  if(!playMapContainsClick(e))return;
  const rect=routeEditing?renderer.domElement.getBoundingClientRect():mapFrame.getBoundingClientRect();
  const fx=(e.clientX-rect.left)/rect.width-.5,fz=(e.clientY-rect.top)/rect.height-.5;
  const oldHeight=mapHeight;
  const maxHeight=routeEditing?Math.max(size.x,size.z,10)*5:PLAY_MAP_SIZE;
  mapHeight=THREE.MathUtils.clamp(mapHeight*Math.exp(e.deltaY*.001),Math.min(8,maxHeight),maxHeight);
  const aspect=routeEditing?innerWidth/Math.max(1,innerHeight):1;
  mapFocus.x+=fx*(oldHeight-mapHeight)*aspect;
  mapFocus.z+=fz*(oldHeight-mapHeight);
  fitMapCamera();
},{passive:false});
renderer.domElement.addEventListener('contextmenu',e=>{if(overview||document.pointerLockElement===renderer.domElement)e.preventDefault();});
renderer.domElement.addEventListener('pointerdown',e=>{
  if(startupTitle.blocksInput()||!overview||![1,2].includes(e.button)||!playMapContainsClick(e))return;
  e.preventDefault();mapDrag={x:e.clientX,y:e.clientY,id:e.pointerId};
  renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener('pointermove',e=>{
  if(startupTitle.blocksInput()||!overview||!mapDrag||mapDrag.id!==e.pointerId)return;
  const scale=mapHeight/(routeEditing?Math.max(1,renderer.domElement.clientHeight):playMapPixels());
  mapFocus.x-=(e.clientX-mapDrag.x)*scale;mapFocus.z-=(e.clientY-mapDrag.y)*scale;
  mapDrag.x=e.clientX;mapDrag.y=e.clientY;fitMapCamera();
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])renderer.domElement.addEventListener(event,()=>{mapDrag=null;});
document.addEventListener('pointerlockchange',()=>{if(playMapOverlayOpen){keys.delete('MouseRight');updatePlayOverlayInputStatus();return;}if(overview){keys.clear();return;}const locked=document.pointerLockElement===renderer.domElement;if(!locked){keys.clear();if(ready)status.textContent='WASD 이동 · 마우스 시점: 이동 키 또는 화면 클릭 · R: 시작 위치로 돌아가기';}else status.textContent='WASD 이동 · Shift 달리기 · Space 점프 · ESC 해제 · 좌클릭: 뱉기/리필 · 우클릭 유지: 풍선껌';});
document.addEventListener('pointerlockerror',()=>{if(ready&&!overview)status.textContent='WASD 이동 가능 · 마우스 시점: 화면 클릭';});
document.addEventListener('mousemove',e=>{if(startupTitle.blocksInput()||document.pointerLockElement!==renderer.domElement||!ready||overview)return;yaw-=e.movementX*.002;pitch=THREE.MathUtils.clamp(pitch-e.movementY*.002,-1.53,1.53);camera.rotation.set(pitch,yaw,walkRoll,'YXZ');});
document.addEventListener('keydown',e=>{
  if(startupTitle.blocksInput())return;
  // A key held through the title must be released and pressed again.
  if(e.repeat&&['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','Space'].includes(e.code)&&!keys.has(e.code))return;
  if(ready&&e.code==='KeyV'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey)controlHints.mark('sound');
  if(playMapOverlayOpen){
    if(e.code==='KeyE'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();closePlayMapOverlay();}
    else if(e.code==='Escape'&&!e.repeat){e.preventDefault();closePlayMapOverlay(false);}
    else if(e.code==='Tab'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();togglePlayOverlayLook();}
    else if(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight'].includes(e.code)){if(!e.ctrlKey&&!e.metaKey&&!e.altKey){keys.add(e.code);e.preventDefault();}}
    else if(e.code==='Space'){
      e.preventDefault();
      if(!e.repeat&&jumpStage==='idle'&&grounded){jumpStage='prepare';jumpTime=0;jumpClipTime=0;jumpCameraDip=0;jumpVelocity=0;jumpOffset=0;airborne=false;}
    }else if(['KeyR','KeyP','KeyN','Tab'].includes(e.code))e.preventDefault();
    return;
  }
  if(ready&&e.code==='KeyN'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();if(routeEditing)closeRouteEditor();else openRouteEditor();return;}
  if(routeEditing){
    if(e.code==='Escape'){e.preventDefault();closeRouteEditor();}
    else if(e.code==='Enter'&&!e.repeat){e.preventDefault();finishRoute();}
    else if(e.code==='Backspace'){e.preventDefault();routeDraft.pop();drawRoutes();routeHelp();}
    else if(e.code==='KeyE'&&!e.repeat){e.preventDefault();exportRoutes();}
    else if(e.code==='Delete'&&e.shiftKey&&!e.repeat){e.preventDefault();if(confirm('저장한 모든 보행 경로를 삭제할까요?')){authoredRoutes=[];routeDraft=[];storeRoutes();clearGraph();clearCrowd();drawRoutes();routeHelp();}}
    return;
  }
  if(ready&&e.code==='KeyE'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();if(overview)leaveOverview(false);else openPlayMapOverlay();return;}
  if(overview){
    if((e.code==='Enter'||e.code==='Escape')&&spawn){e.preventDefault();leaveOverview(false);}
    return;
  }
  if(e.code==='KeyR'&&!e.repeat){resetSpawn();return;}
  if(e.code==='KeyP'&&!e.repeat&&ready&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    e.preventDefault();if(e.shiftKey)clearSavedSpawn();else saveCurrentSpawn();return;
  }
  if(!ready||e.ctrlKey||e.metaKey||e.altKey)return;
  // No click is required to walk. A real movement key also requests mouse look.
  // Browser policy may reject pointer lock; keyboard controls still work.
  if(!e.repeat&&['KeyW','KeyA','KeyS','KeyD','Space'].includes(e.code)&&!document.pointerLockElement){
    try{const p=renderer.domElement.requestPointerLock();p?.catch?.(()=>{});}catch{}
  }
  if(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight'].includes(e.code)){
    keys.add(e.code);e.preventDefault();
  }else if(e.code==='Space'){
    e.preventDefault();
    if(!e.repeat&&jumpStage==='idle'&&grounded){
      jumpStage='prepare';jumpTime=0;jumpClipTime=0;jumpCameraDip=0;
      jumpVelocity=0;jumpOffset=0;airborne=false;
    }
  }
});
document.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>keys.clear()); reset.addEventListener('click',()=>{if(startupTitle.blocksInput())return;if(routeEditing){closeRouteEditor();}else if(overview){if(spawn)leaveOverview();}else resetSpawn();});
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();if(routeEditing)resizeRouteView();else resizePixelView();if(overview)fitMapCamera();});
renderer.setAnimationLoop(now=>{
  const dt=Math.min(.05,Math.max(0,(now-last)/1000));
  last=now;
  // Keep the first rendered frame behind the menu; resume without a large dt.
  if(startupTitle.waitingForStart())return;
  if(ready&&!overview){
    const forward=Number(keys.has('KeyW'))-Number(keys.has('KeyS'));
    const side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
    move.set(side,0,-forward);
    const walking=move.lengthSq()>0;
    if(playMapOverlayOpen&&walking&&!playOverlayDrag)playOverlayFollow=true;
    const sprinting=walking&&(keys.has('ShiftLeft')||keys.has('ShiftRight'));
    sprintBlend=THREE.MathUtils.damp(sprintBlend,sprinting?1:0,FOV_RESPONSE,dt);
    const fov=THREE.MathUtils.lerp(WALK_FOV,SPRINT_FOV,sprintBlend);
    if(Math.abs(camera.fov-fov)>0.001){camera.fov=fov;camera.updateProjectionMatrix();}
    if(walking)move.normalize().applyAxisAngle(upAxis,yaw);
    const lastX=feet.x,lastZ=feet.z;
    advancePhysics(dt,move,walking?(sprinting?SPRINT_SPEED:WALK_SPEED):0);
    const distance=Math.hypot(feet.x-lastX,feet.z-lastZ);
    controlHints.movement(distance,sprinting,startupTitle.canShowHints()&&!playMapOverlayOpen&&!routeEditing&&!document.hidden);
    cityAudio.playerStep(distance,grounded&&jumpStage==='idle'&&walking,sprinting);
    if(walking&&grounded&&jumpStage==='idle'){
      const stepLength=THREE.MathUtils.lerp(STEP_LENGTH,SPRINT_STEP_LENGTH,sprintBlend);
      walkPhase=(walkPhase+distance/(stepLength*unit)*Math.PI*2)%(Math.PI*4);
    }
    // Camera is stabilized independently of the full-body animation.
    const stepping=walking&&grounded&&distance>1e-5&&jumpStage==='idle';
    bobBlend=THREE.MathUtils.damp(bobBlend,stepping?1:0,12,dt);
    if(!stepping && bobBlend<0.001){bobBlend=0;walkPhase=0;}
    const bobHeight=BOB_HEIGHT*(1-.20*sprintBlend);
    camera.position.y=baseEyeY-RUN_EYE_DROP*unit*sprintBlend+jumpOffset+jumpCameraDip+Math.sin(walkPhase)*bobHeight*unit*bobBlend;
    walkRoll=Math.sin(walkPhase*.5)*SWAY_ANGLE*(1+0.3*sprintBlend)*bobBlend;
    camera.rotation.set(pitch,yaw,walkRoll,'YXZ');
    updatePlayerBody(distance>1e-5?forward:0,distance>1e-5?side:0,dt);
  }
  const mouthSprinting=ready&&!overview&&(keys.has('ShiftLeft')||keys.has('ShiftRight'));
  spit.update(dt,ready&&!overview);
  servicePendingRefill();
  refill.update(dt,ready&&!overview);
  const refillPose=refill.sample();
  const spitPose=spit.sample();
  bubble.update(dt,{held:keys.has('MouseRight'),active:ready&&!overview&&document.pointerLockElement===renderer.domElement&&spitPose.mode==='chew'&&!refillPose.active});
  const bubblePose=bubble.sample(),holdOpen=mouthSprinting||spitPose.forceOpen||refillPose.active||bubblePose.active;
  if(refillPose.active)controlHints.mark('refill');
  controlHints.update(dt,{active:ready&&startupTitle.canShowHints()&&!overview&&!routeEditing&&!playMapOverlayOpen,mapOpen:playMapOverlayOpen,chewing:spitPose.mode==='chew'&&!refillPose.active&&!bubblePose.active&&!spitPose.preparing,refilling:refillPose.active,empty:spitPose.mode==='empty'&&!refillPose.active});
  tongue.update(dt,{feet,yaw,pitch,grounded,walkPhase,bobBlend,sprintBlend,sprinting:holdOpen,spitPush:Math.max(spitPose.tonguePush,refillPose.tonguePush,bubblePose.tonguePush),active:ready&&!overview});
  gum.update(dt,{active:ready&&!overview,sprinting:holdOpen,spitPose,refillPose,bubblePose});
  gumAudio.update(dt,sampleChew(),{active:ready&&!overview,chewing:CHEW.enabled&&!holdOpen&&spitPose.mode==='chew',biteDepth:CHEW.biteDepth});
  if(!ready)return;
  if(playMapOverlayOpen)layoutPlayOverlay();
  updateNPCs(dt);
  traffic.update(dt);
  cityAudio.update(dt);
  npcVoices.update(dt);
  // Physics, camera and Mixamo updates above still run at the original rate.
  // Only present a new image approximately every 33.33 ms, retaining the previous canvas frame.
  // Re-anchor after a long pause; allow the map editor to stay responsive.
  if(overview || lastRenderOverview !== overview || nextRenderAt === null){
    nextRenderAt = now + FRAME_INTERVAL;
  }else{
    if(now + 0.05 < nextRenderAt)return;
    if(now - nextRenderAt > 250)nextRenderAt = now + FRAME_INTERVAL;
    else nextRenderAt += FRAME_INTERVAL * Math.max(1, Math.floor((now - nextRenderAt + 0.05) / FRAME_INTERVAL) + 1);
  }
  lastRenderOverview=overview;
  renderer.setRenderTarget(cityTarget);
  if(overview){
    // No distance haze or player body in the overhead selection view.
    const fog=scene.fog;scene.fog=null;
    renderer.render(scene,mapCamera);scene.fog=fog;
  }else{
    renderer.render(scene,camera);
    renderer.setRenderTarget(tongueTarget);
    renderer.getClearColor(tongueClearColor);
    const savedClearAlpha=renderer.getClearAlpha();
    renderer.setClearColor(0x000000,0);
    renderer.clear(true,true,true);
    renderer.setClearColor(tongueClearColor,savedClearAlpha);
    tongue.render(renderer,cityTarget.width/cityTarget.height);
  }
  renderer.setRenderTarget(null);
  renderer.render(postScene,postCamera);
  if(!overview){
    // External hand is outside the mouth: in front of the city, behind all mouth layers.
    refill.render();
    bubble.render();
    mouth.render(renderer);
    if(!spitPose.preparing&&!refillPose.active&&!bubblePose.active)gum.render(renderer);
    const oldAutoClear=renderer.autoClear;
    try{renderer.autoClear=false;renderer.render(tonguePostScene,postCamera);}
    finally{renderer.autoClear=oldAutoClear;}
    if(spitPose.preparing||refillPose.active||bubblePose.active)gum.render(renderer);
    mouth.renderVignette(renderer);
  }
  // The first complete world frame no longer waits for the refill video.
  startupTitle.revealAfterFirstFrame();
  if(!firstWorldFrameLogged){
    firstWorldFrameLogged=true;
    startupLog('First world frame ready');
    // Safety net if a future startup path bypasses the collision milestone.
    scheduleRefillPreparation();
  }
});
