import * as THREE from 'three';
import { MOUTH, CHEW, VIGNETTE, sampleChew } from './mouth.js';
import { SPIT } from './spit.js';
import { REFILL, refillLayout } from './refill.js';
import { BUBBLE, bubbleSeat } from './bubble.js';
import { getGumHue, getGumGrade, getGumReference } from './gum_colors.js';
import { installGumHue } from './gum_hue_shader.js';
import { RAINBOW, setRainbowAnchor, getRainbowChewSpeed } from './rainbow.js';
import { captureRainbowGum } from './rainbow_gum_layer.js';

// All sizes refer to the VISIBLE gum, excluding transparent image padding.
export const GUM = {
  height: .28,             // uncompressed visible height / screen height
  molarX: .86,             // +/- .86 in normalized screen space = 7% and 93%
  openSquashY: .66,        // still flattened while the mouth is open
  closedSquashY: .40,      // extra compression during a bite
  openStretchX: 1.12,
  closedStretchX: 1.23,
  seatOverlap: .016,       // bottom overlaps lower teeth; never floats freely
  minBitesPerSide: 2,
  maxBitesPerSide: 5,
  toothSlots: [.64, .81, 1.0], // three separate seats on each side, inner to outer
  localMoveMin: .23,       // seconds; random timing between teeth on the same side
  localMoveMax: .43,
  transferMin: .72,        // seconds; random timing for crossing the mouth
  transferMax: .88,
  pushPauseMin: .08,      // fraction of crossing spent briefly catching/settling
  pushPauseMax: .15,
  biteTurnMin: .55,       // radians: about 32 degrees per bite
  biteTurnMax: 1.45,     // about 83 degrees; orientation accumulates
  localRollMin: .40,     // about 23 degrees between neighboring teeth
  localRollMax: 1.00,
  crossRollMin: 2.60,    // about 149 degrees while crossing
  crossRollMax: 5.10,    // about 292 degrees; never reset upright
  crossLiftMin: .018,     // fraction of screen height; small curved trajectory
  crossLiftMax: .042,
  crossWobble: .012,      // small non-straight variation
  maxWidth: .23,           // cap gum width on narrow/mobile screens
  seamFps: 12,            // texture changes at most 12 times per second
  seamStrength: 1.0,      // 0 = disabled, 1 = all eight precomputed seam stages
};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const ease=t=>{t=clamp(t,0,1);return t*t*t*(10+t*(-15+6*t));};
// Top opaque edge of the latest 1920x1080 lower-jaw artwork (3(2).webp),
// sampled across its width. Coordinates are fractions down from image top.
const TOOTH_EDGE=[.6389,.6389,.6389,.6176,.5778,.5722,.5731,.562,.5222,.5139,.5139,.5361,.5046,.4815,.4824,.4833,.4991,.5111,.488,.4898,.4917,.4935,.4954,.5028,.5028,.5028,.5028,.5019,.5019,.5083,.4907,.4972,.5056,.5139,.5213,.4944,.4815,.4815,.4815,.4815,.4907,.4722,.4556,.4602,.4759,.4824,.5009,.5157,.5009,.5019,.525,.5481,.5444,.537,.5389,.5593,.5843,.5824,.5806,.5796,.5713,.5546,.5426,.5352,.5278];
function toothEdge(u){
  const q=clamp(u,0,1)*(TOOTH_EDGE.length-1), i=Math.floor(q);
  return lerp(TOOTH_EDGE[i],TOOTH_EDGE[Math.min(i+1,TOOTH_EDGE.length-1)],ease(q-i));
}
// Smooth the contact surface over the footprint, not just a single tooth pixel.
function toothSeat(u){return .25*toothEdge(u-.018)+.50*toothEdge(u)+.25*toothEdge(u+.018);}

export function createGumMotion(random=Math.random){
  const s={side:1,tooth:0,sidePosition:1,bites:0,goal:2,latched:false,pending:null,transfer:null,active:false,angle:0,restAngle:0,roll:0,lift:0};
  const pick=n=>Math.min(n-1,Math.floor(clamp(random(),0,1)*n));
  const slots=()=>GUM.toothSlots;
  function nextGoal(){
    const lo=Math.max(1,Math.round(GUM.minBitesPerSide));
    const hi=Math.max(lo,Math.round(GUM.maxBitesPerSide));
    return lo+pick(hi-lo+1);
  }
  function reset(options={}){
    s.side=options.side===1||options.side===-1?options.side:(random()<.5?-1:1);
    s.tooth=Number.isInteger(options.tooth)?clamp(options.tooth,0,slots().length-1):pick(slots().length);s.sidePosition=s.side*slots()[s.tooth];
    s.bites=0;s.goal=nextGoal();s.latched=false;s.pending=null;s.transfer=null;s.active=false;
    s.angle=s.restAngle=Number.isFinite(options.angle)?options.angle:random()*Math.PI*2;s.roll=0;s.lift=0;
  }
  function planMove(){
    const cross=s.bites>=s.goal;
    const side=cross?-s.side:s.side;
    // On the same side, choose a different seat; adjacent teeth are preferred.
    const choices=slots().map((_,i)=>i).filter(i=>cross||i!==s.tooth);
    if(!cross){
      const neighbors=choices.filter(i=>Math.abs(i-s.tooth)===1);
      if(neighbors.length&&random()<.78)return {side,tooth:neighbors[pick(neighbors.length)],cross};
    }
    return {side,tooth:choices.length?choices[pick(choices.length)]:s.tooth,cross};
  }
  function turnAfterBite(){
    const delta=lerp(GUM.biteTurnMin,GUM.biteTurnMax,random());
    const sign=random()<.5?-1:1;
    s.restAngle+=sign*delta;
  }
  function startMove(plan){
    const min=plan.cross?GUM.transferMin:GUM.localMoveMin;
    const max=plan.cross?GUM.transferMax:GUM.localMoveMax;
    // Allow a slower cross-mouth transfer, finishing before the next tooth contact.
    const cycle=Math.max(.25,Number(CHEW.cycleSeconds)||1.4);
    const duration=Math.max(.07,Math.min(lerp(min,Math.max(min,max),random())*cycle/1.4,cycle*(plan.cross?.63:.41)));
    const to=plan.side*slots()[plan.tooth];
    const direction=Math.sign(to-s.sidePosition)||1;
    s.transfer={from:s.sidePosition,to,side:plan.side,tooth:plan.tooth,cross:plan.cross,elapsed:0,duration,
      roll:-direction*(plan.cross?lerp(GUM.crossRollMin,GUM.crossRollMax,random()):lerp(GUM.localRollMin,GUM.localRollMax,random())),
      lift:plan.cross?lerp(GUM.crossLiftMin,GUM.crossLiftMax,random()):lerp(.002,.006,random()),
      pushEnd:lerp(.30,.40,random()),pause:lerp(GUM.pushPauseMin,GUM.pushPauseMax,random()),
      pushDistance:lerp(.35,.44,random()),phase:random()*Math.PI*2,
      wobble:plan.cross?GUM.crossWobble*lerp(.4,1,random()):.002};
    s.pending=null;
  }
  reset();
  function update(dt,{active=true,sprinting=false,pose={upper:0,lower:0}}={}){
    s.active=!!active;
    if(!active){s.latched=false;return;}
    // Advance tooth transfers and accumulated roll with the same chewing clock.
    // A held-open jaw keeps its existing real-time motion.
    dt=clamp(Number(dt)||0,0,.05)*(sprinting?1:getRainbowChewSpeed());
    const upper=clamp(pose.upper||0,0,1), lower=clamp(pose.lower||0,0,1);
    const closure=Math.min(upper,lower), opening=Math.max(upper,lower);
    const biteDepth=clamp(Number(CHEW.biteDepth)||0,0,1);
    const threshold=Math.max(.08,biteDepth*.86);
    // Do not carry a queued move across a Shift hold into the next closing stroke.
    if(sprinting)s.pending=null;
    if(!sprinting&&biteDepth>.08&&!s.latched&&closure>=threshold){
      s.latched=true;
      // Complete one relocation per normal bite, not per animation frame.
      if(!s.pending&&!s.transfer){s.bites++;s.pending=planMove();}
    }
    if(opening<=Math.min(.42,threshold*.48)){
      if(s.latched&&!sprinting)turnAfterBite();
      s.latched=false;
      if(s.pending&&!s.transfer&&!sprinting)startMove(s.pending);
    }
    // A firmer bite turn, with a bounded angular speed rather than an endless soft drift.
    const angleStep=9*dt;
    s.angle+=clamp(s.restAngle-s.angle,-angleStep,angleStep);
    if(s.transfer){
      const t=s.transfer;t.elapsed+=dt;
      const p=clamp(t.elapsed/t.duration,0,1);
      // Two tongue pushes with a brief drag in between, not one silky glide.
      // Mostly linear progress with softened corners; no position discontinuities.
      const push=u=>{u=clamp(u,0,1);return .72*u+.28*u*u*(3-2*u);};
      const a=t.pushEnd,b=Math.min(.85,a+(t.cross?t.pause:t.pause*.65));
      const d=t.pushDistance, drift=t.cross?.025:.045;
      let along;
      if(p<a)along=d*push(p/a);
      else if(p<b)along=d+drift*push((p-a)/(b-a));
      else along=d+drift+(1-d-drift)*push((p-b)/(1-b));
      const q=along,envelope=Math.sin(Math.PI*q)**2;
      s.sidePosition=lerp(t.from,t.to,along);
      s.lift=Math.max(0,envelope*(t.lift+t.wobble*Math.sin(2*Math.PI*q+t.phase)));
      s.roll=t.roll*along;
      // A glide already underway finishes naturally; Shift starts no new one.
      if(p>=1){
        // Carry the final roll into the resting orientation without a visual jump.
        s.angle+=t.roll;s.restAngle+=t.roll;
        // Remove complete revolutions from both values together to avoid long-run drift.
        const turns=Math.round(s.angle/(2*Math.PI))*2*Math.PI;
        s.angle-=turns;s.restAngle-=turns;
        s.side=t.side;s.tooth=t.tooth;s.sidePosition=t.to;s.transfer=null;s.lift=0;s.roll=0;
        if(t.cross){s.bites=0;s.goal=nextGoal();}
      }
    }
  }
  return {state:s,update,reset};
}

// Derive the gum's contact position from the same cover transform used by mouth.js.
// The image remains attached to the lower teeth through the entire jaw cycle.
export function gumLayout(aspect,pose,sidePosition,angle=0,lift=0){
  aspect=Math.max(.1,aspect);
  const closure=clamp(Math.max(pose.upper||0,pose.lower||0),0,1);
  const lower=clamp(pose.lower||0,0,1);
  const sourceAspect=1920/1080;
  const sx=Math.max(1,sourceAspect/aspect)*MOUTH.width;
  const sy=Math.max(1,aspect/sourceAspect)*MOUTH.width;
  // This is the actual visible alpha rectangle of the 520x520 original gum.
  const gumAspect=328/332;
  const widthFactor=lerp(GUM.openStretchX,GUM.closedStretchX,closure);
  const heightFactor=lerp(GUM.openSquashY,GUM.closedSquashY,closure);
  const maxWidth=clamp(GUM.maxWidth,.06,.45);
  const h=Math.min(GUM.height,maxWidth*aspect/(Math.hypot(gumAspect,1)*Math.max(GUM.openStretchX,GUM.closedStretchX)));
  // Keep the original nominal gum size at normal desktop aspect ratios.
  // If a rotation makes its footprint wider, use the original width cap only
  // on narrow viewports, and reserve enough space at the edges.
  const baseH=Math.min(GUM.height,maxWidth*aspect/(Math.max(gumAspect,1)*Math.max(GUM.openStretchX,GUM.closedStretchX)));
  const size=aspect>=1.3?baseH:h;
  const w=size*gumAspect;
  const height=size;
  // Reserve the widest bite footprint at all times. This prevents the gum from
  // sliding sideways when it squashes and keeps the three tooth seats distinct.
  const halfX=size*Math.max(gumAspect,1)*Math.max(GUM.openStretchX,GUM.closedStretchX)/(2*aspect);
  const outer=Math.min(clamp(GUM.molarX,0,1)*.5,Math.max(0,.5-halfX-.008));
  // Reserve the rotated rectangle at the screen edges. Preserve the usual
  // tooth seat where possible, only shifting inward if rotation would clip it.
  const c=Math.abs(Math.cos(angle)), sn=Math.abs(Math.sin(angle));
  const rotatedHalfX=widthFactor*(w*c+height*sn)/(2*aspect);
  const centerX=clamp(.5+clamp(sidePosition,-1,1)*outer,rotatedHalfX+.004,1-rotatedHalfX-.004);
  const sourceU=.5+(centerX-.5)/sx;
  const surface=.5+(toothSeat(sourceU)-.5)*sy+MOUTH.lowerOpen*(1-lower)-(pose.runJawY||0);
  // Rounded gum footprint: account for the tilted contact point.
  const supportY=.5*heightFactor*Math.hypot(w*sn,height*c);
  const centerY=surface-supportY+GUM.seatOverlap-Math.max(0,lift)*(1-closure);
  return {x:(centerX*2-1)*aspect,y:1-2*centerY,width:2*w,height:2*height,scaleX:widthFactor,scaleY:heightFactor,centerX,centerY,surface};
}

export function createGum(){
  const scene=new THREE.Scene();
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,.01,10);
  camera.position.z=2;
  const material=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,depthTest:false,toneMapped:false});
  const hue={value:0}, grade={value:new THREE.Vector3(1,1,0)}, reference={value:0};
  installGumHue(material,hue,null,null,grade,reference);
  const gum=new THREE.Mesh(new THREE.PlaneGeometry(1,1),material);
  gum.frustumCulled=false;gum.visible=false;
  const compression=new THREE.Group();compression.add(gum);scene.add(compression);
  const loader=new THREE.TextureLoader();
  let originalTexture=null,seamAtlas=null;
  loader.load('./gum.webp',tex=>{
    tex.colorSpace=THREE.SRGBColorSpace;
    tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearFilter;tex.generateMipmaps=false;
    // Remove transparent padding by UV mapping only. The source file is unchanged.
    tex.offset.set(96/520,(520-426)/520);tex.repeat.set(328/520,332/520);
    originalTexture=tex;material.map=tex;material.needsUpdate=true;
  },undefined,e=>console.error('gum.webp could not load:',e));
  // Each atlas cell is an offline, alpha-aware horizontal seam-carved texture.
  // The eight orientation rows allow cutting approximately along the screen Y axis.
  const SEAM_STAGES=8, SEAM_ANGLES=8, TILE=320, PADDED_SOURCE=480;
  loader.load('./gum_seam_atlas.webp',tex=>{
    tex.colorSpace=THREE.SRGBColorSpace;
    tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearFilter;tex.generateMipmaps=false;
    tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping;
    seamAtlas=tex;
  },undefined,e=>console.warn('Seam atlas unavailable; normal gum remains enabled.',e));
  let stage=0,orientation=0,seamElapsed=0;
  function selectSeam(dt,closure,angle,enabled){
    const depth=clamp(Number(CHEW.biteDepth)||0,0,1);
    const pressure=depth>0?clamp(closure/depth,0,1):0;
    const strength=clamp(Number(GUM.seamStrength)||0,0,1);
    const target=enabled&&seamAtlas?Math.round(ease(pressure)*SEAM_STAGES*strength):0;
    seamElapsed+=clamp(dt,0,.05);
    // Return to the original image immediately for spit, refill, bubble or open mouth.
    if(target===0){stage=0;seamElapsed=0;return;}
    if(stage===0){
      const step=2*Math.PI/SEAM_ANGLES;
      orientation=((Math.round(angle/step)%SEAM_ANGLES)+SEAM_ANGLES)%SEAM_ANGLES;
    }
    // No time-driven change: at fixed pressure the selected texture is static.
    if(stage!==target&&(stage===0||pressure>=.999||seamElapsed>=1/Math.max(1,GUM.seamFps))){
      stage=target;seamElapsed=0;
    }
  }
  function setGumTexture(tex){
    if(material.map!==tex){material.map=tex;material.needsUpdate=true;}
  }
  const motion=createGumMotion();
  let spitPose=null,spitStart=null,refillPose=null,bubblePose=null;
  let chewPose={upper:0,lower:0};
  let bubbleStart=null;
  function update(dt,{active=true,sprinting=false,spitPose:spit=null,refillPose:refill=null,bubblePose:bubble=null}={}){
    if(bubble?.active&&!bubbleStart){
      bubbleStart={stage,orientation};
    }else if(!bubble?.active)bubbleStart=null;
    spitPose=spit;refillPose=refill;bubblePose=bubble;
    chewPose=sampleChew();
    if(spit?.preparing){
      if(!spitStart)spitStart={side:motion.state.sidePosition,angle:motion.state.angle+motion.state.roll,lift:motion.state.lift};
    }else{
      spitStart=null;
      if(bubble?.active)motion.state.pending=null;
      else if(spit?.present!==false)motion.update(dt,{active,sprinting,pose:chewPose});
    }
    selectSeam(dt,Math.max(chewPose.upper||0,chewPose.lower||0),motion.state.angle+motion.state.roll,
      active&&!sprinting&&!bubble?.active&&!spit?.preparing&&spit?.present!==false&&!refill?.active);
    gum.visible=active&&spit?.present!==false&&!!originalTexture;
    if(!gum.visible) setRainbowAnchor({visible:false});
  }
  const viewport=new THREE.Vector2();
  function updateRainbowAnchor(p,aspect,textureW,textureH,textureAngle,renderer){
    if(reference.value<4.5||material.opacity<=.001){setRainbowAnchor({visible:false});return null;}
    const rect=renderer.domElement.getBoundingClientRect();
    const tex=material.map,img=tex?.image;
    const w=img?.width||1,h=img?.height||1;
    const uv=tex?.offset,rep=tex?.repeat;
    return setRainbowAnchor({visible:true,kind:'gum',
      x:rect.left+(p.x/aspect+1)*.5*rect.width,y:rect.top+(1-p.y)*.5*rect.height,
      width:Math.max(1,p.width*p.scaleX*rect.width/(2*aspect)),
      height:Math.max(1,p.height*p.scaleY*rect.height/2),
      image:img,crop:uv&&rep?[uv.x*w,(1-uv.y-rep.y)*h,rep.x*w,rep.y*h]:null,
      drawWidth:textureW*rect.width/(2*aspect),drawHeight:textureH*rect.height/2,
      scaleX:p.scaleX,scaleY:p.scaleY,rotation:-textureAngle,opacity:material.opacity});
  }
  function render(renderer){
    if(!gum.visible||!originalTexture){ setRainbowAnchor({visible:false}); return; }
    renderer.getDrawingBufferSize(viewport);
    const aspect=viewport.x/Math.max(1,viewport.y);
    camera.left=-aspect;camera.right=aspect;camera.updateProjectionMatrix();
    let angle=motion.state.angle+motion.state.roll;
    let p=gumLayout(aspect,sampleChew(),motion.state.sidePosition,angle,motion.state.lift);
    if(spitPose?.preparing&&spitStart){
      const t=ease(spitPose.progress), side=spitStart.side*(1-t);
      angle=spitStart.angle+Math.sign(spitStart.side)*1.1*t;
      p=gumLayout(aspect,sampleChew(),side,angle,spitStart.lift*(1-t));
      // Start attached to the tooth; lift toward the launch point in the second half.
      const lift=ease((spitPose.progress-.30)/.70);
      p.x*=1-lift;p.y=lerp(p.y,SPIT.launchScreenY,lift);
      p.width=lerp(p.width,.20,lift);p.height=lerp(p.height,.20,lift);
      p.scaleX=lerp(p.scaleX,1,lift);p.scaleY=lerp(p.scaleY,1,lift);
    }
    if(refillPose?.active&&refillPose.committed){
      const fit=refillLayout(aspect), t=refillPose.handoff;
      const fromX=(2*(fit.x+fit.w*REFILL.dropX)-1)*aspect;
      const fromY=1-2*(fit.y+fit.h*REFILL.dropY);
      p.x=lerp(fromX,p.x,t);p.y=lerp(fromY,p.y,t);
      p.width=lerp(2*aspect*fit.w*REFILL.dropWidth,p.width*p.scaleX,t);
      p.height=lerp(2*fit.h*REFILL.dropHeight,p.height*p.scaleY,t);
      p.scaleX=1;p.scaleY=1;
    }
    hue.value=getGumHue(); getGumGrade(undefined,grade.value); reference.value=getGumReference();
    material.opacity=bubblePose?.active?bubblePose.gumOpacity:1;
    if(material.opacity<=0.001){setRainbowAnchor({visible:false});return;}
    let drawStage=stage,drawOrientation=orientation;
    if(bubblePose?.active){
      const t=bubblePose.travel,m=bubblePose.morph;
      // Move to the same tongue surface seat as the bubble. Rotation takes the shortest path.
      const aligned=angle-Math.round(angle/(2*Math.PI))*2*Math.PI;
      angle=lerp(aligned,0,t);
      const seat=bubbleSeat(aspect,m);
      p.x=lerp(p.x,seat.x,t);p.y=lerp(p.y,seat.y,t);
      p.width=lerp(p.width,lerp(.46,BUBBLE.shapeWidth,m),t);
      p.height=lerp(p.height,lerp(.46,BUBBLE.shapeHeight,m),t);
      p.scaleX=lerp(p.scaleX,1,t);p.scaleY=lerp(p.scaleY,1,t);
      // Reuse the existing content-aware seam-carved frames, not a second gum sprite.
      // While centered, use the zero-angle row so the compressed shape is stable.
      drawStage=Math.round((bubbleStart?.stage||0)*(1-t)+BUBBLE.shapeStage*m);
      drawStage=clamp(drawStage,0,SEAM_STAGES);
      drawOrientation=m>0?0:(bubbleStart?.orientation||0);
    }
    let textureAngle=angle,textureW=p.width,textureH=p.height;
    if(drawStage>0&&seamAtlas){
      // Inset half a texel to avoid sampling a neighboring atlas tile.
      seamAtlas.offset.set(((drawStage-1)*TILE+.5)/(TILE*SEAM_STAGES),((SEAM_ANGLES-1-drawOrientation)*TILE+.5)/(TILE*SEAM_ANGLES));
      seamAtlas.repeat.set((TILE-1)/(TILE*SEAM_STAGES),(TILE-1)/(TILE*SEAM_ANGLES));
      setGumTexture(seamAtlas);
      textureAngle=angle-drawOrientation*2*Math.PI/SEAM_ANGLES;
      textureW=p.width*PADDED_SOURCE/328;
      textureH=p.height*PADDED_SOURCE/332;
    }else setGumTexture(originalTexture);
    // Rotate the artwork first, then compress in the jaw/screen axes.
    compression.position.set(p.x,p.y,0);compression.scale.set(p.scaleX,p.scaleY,1);
    gum.scale.set(textureW,textureH,1);
    gum.rotation.z=textureAngle;
    const rainbowAnchor=updateRainbowAnchor(p,aspect,textureW,textureH,textureAngle,renderer);
    if(rainbowAnchor){
      const behindTongue=!spitPose?.preparing&&!refillPose?.active&&!bubblePose?.active;
      const pose=sampleChew(),inner=Math.max(0,VIGNETTE.innerRadius);
      const strength=VIGNETTE.enabled?clamp(VIGNETTE.minStrength+(clamp(VIGNETTE.strength,0,1)-VIGNETTE.minStrength)*clamp(pose.closure,0,1),0,1):0;
      captureRainbowGum(renderer,scene,camera,rainbowAnchor,behindTongue,RAINBOW.gumScreenProtection,{strength,inner,outer:Math.max(inner+.001,VIGNETTE.outerRadius),tint:VIGNETTE.tint});
    }
    const old=renderer.autoClear;
    try{renderer.autoClear=false;renderer.render(scene,camera);}
    finally{renderer.autoClear=old;}
  }
  function reset(options={}){stage=0;seamElapsed=0;bubbleStart=null;motion.reset(options);}
  return {update,render,reset};
}
