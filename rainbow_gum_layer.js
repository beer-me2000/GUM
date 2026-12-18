import * as THREE from 'three';
// Independent gum-only color pass. The tongue's already rendered alpha is
// used as an occluder; no color from the final gameplay canvas is copied.
let tongueTarget=null,tongueRenderer=null;
let owner=null,raw=null,output=null,pass=null,layer=null;
let logged=false,allocW=0,allocH=0,canvasW=0,canvasH=0;
export function setRainbowTongueTarget(renderer){
  tongueRenderer=renderer;tongueTarget=renderer.getRenderTarget();
}
export function clearRainbowGumLayer(){layer=null;}
export function getRainbowGumLayer(anchor){return layer?.anchor===anchor?layer:null;}
function init(renderer){
  if(owner===renderer&&raw)return;
  raw?.dispose();output?.dispose();pass?.mesh.geometry.dispose();pass?.mesh.material.dispose();
  owner=renderer;allocW=allocH=canvasW=canvasH=0;
  const options={depthBuffer:false,stencilBuffer:false,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,generateMipmaps:false,type:THREE.UnsignedByteType};
  raw=new THREE.WebGLRenderTarget(1,1,options);output=new THREE.WebGLRenderTarget(1,1,options);
  const uniforms={gum:{value:raw.texture},tongue:{value:raw.texture},useTongue:{value:0},region:{value:new THREE.Vector4()},protection:{value:1},vignette:{value:new THREE.Vector3()},vignetteTint:{value:new THREE.Vector3()}};
  const material=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,toneMapped:false,blending:THREE.NoBlending,
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`varying vec2 vUv;uniform sampler2D gum,tongue;uniform float useTongue,protection;uniform vec4 region;uniform vec3 vignette,vignetteTint;
    vec3 toSRGB(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c));}
    void main(){vec4 src=texture2D(gum,vUv);vec2 uv=region.xy+vUv*region.zw;
      float cover=useTongue>.5?texture2D(tongue,uv).a:0.;
      float a=src.a*(1.-cover);if(a<.001){gl_FragColor=vec4(0.);return;}
      vec3 rgb=toSRGB(src.rgb/max(src.a,.001));
      float shadow=smoothstep(vignette.y,vignette.z,length((uv*2.-1.)*vec2(1.,1.08)))*vignette.x;
      rgb=mix(rgb,vignetteTint,shadow);
      gl_FragColor=vec4(rgb,a*protection);
    }`});
  const scene=new THREE.Scene(),mesh=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);mesh.frustumCulled=false;scene.add(mesh);
  pass={scene,mesh,uniforms,camera:new THREE.OrthographicCamera(-1,1,1,-1,0,1),gumCamera:new THREE.OrthographicCamera()};
}
export function captureRainbowGum(renderer,scene,camera,a,behindTongue,protection,vignette){
  layer=null;if(!a||!a.visible||!a.image||!(protection>0))return;
  // If the main render order differs or no tongue render target is available,
  // don't show an unoccluded protected copy over the tongue.
  if(behindTongue&&(tongueRenderer!==renderer||!tongueTarget?.texture))return;
  const canvas=renderer.domElement,rect=canvas.getBoundingClientRect(),W=canvas.width,H=canvas.height;
  if(!(rect.width>0&&rect.height>0&&W>0&&H>0))return;
  const c=Math.cos(a.rotation||0),s=Math.sin(a.rotation||0),dw=a.drawWidth||a.width,dh=a.drawHeight||a.height;
  const hx=Math.abs(a.scaleX||1)*(Math.abs(c)*dw+Math.abs(s)*dh)/2,hy=Math.abs(a.scaleY||1)*(Math.abs(s)*dw+Math.abs(c)*dh)/2;
  const px=W/rect.width,py=H/rect.height,cx=a.x-rect.left,cy=a.y-rect.top;
  // Quantize the crop to avoid reallocating GPU targets for every 1px of motion.
  const block=32;
  let x=Math.max(0,Math.floor(((cx-hx)*px-2)/block)*block),y=Math.max(0,Math.floor(((cy-hy)*py-2)/block)*block);
  const needW=Math.min(W,Math.ceil(((cx+hx)*px+2)/block)*block)-x,needH=Math.min(H,Math.ceil(((cy+hy)*py+2)/block)*block)-y;
  if(needW<=0||needH<=0)return;
  const target=renderer.getRenderTarget(),oldAuto=renderer.autoClear,oldColor=renderer.getClearColor(new THREE.Color()),oldAlpha=renderer.getClearAlpha();
  try{
    init(renderer);
    if(canvasW!==W||canvasH!==H){allocW=allocH=0;canvasW=W;canvasH=H;}
    // Keep a reusable allocation for the largest visible gum footprint seen at this viewport.
    // The crop can move without recreating render targets on every bite.
    const w=Math.min(W,Math.max(allocW,Math.ceil(needW/128)*128)),h=Math.min(H,Math.max(allocH,Math.ceil(needH/128)*128));
    if(w*h>4194304)return;
    x=Math.min(x,W-w);y=Math.min(y,H-h);
    if(w!==allocW||h!==allocH){raw.setSize(w,h);output.setSize(w,h);allocW=w;allocH=h;}
    // Reuse exactly the scene, texture, atlas UV, pose, shader and compression
    // from the ordinary gum draw, but render to a cropped transparent target.
    const local=pass.gumCamera;local.copy(camera);local.setViewOffset(W,H,x,y,w,h);local.updateMatrixWorld(true);
    renderer.autoClear=false;renderer.setRenderTarget(raw);renderer.setClearColor(0,0);renderer.clear(true,false,false);renderer.render(scene,local);
    const u=pass.uniforms;u.gum.value=raw.texture;u.tongue.value=behindTongue?tongueTarget.texture:raw.texture;u.useTongue.value=behindTongue?1:0;
    u.region.value.set(x/W,(H-y-h)/H,w/W,h/H);u.protection.value=Math.max(0,Math.min(1,protection));
    u.vignette.value.set(vignette.strength,vignette.inner,vignette.outer);u.vignetteTint.value.set(...vignette.tint);
    renderer.setRenderTarget(output);renderer.render(pass.scene,pass.camera);
    // Keep the texture on this renderer's GPU; the final post pass samples it directly.
    layer={anchor:a,texture:output.texture,region:new THREE.Vector4(x/W,(H-y-h)/H,w/W,h/H),x:rect.left+x/px,y:rect.top+y/py,width:w/px,height:h/py};
  }catch(e){if(!logged){logged=true;console.warn('CHEW independent gum layer unavailable:',e);}}
  finally{renderer.setRenderTarget(target);renderer.setClearColor(oldColor,oldAlpha);renderer.autoClear=oldAuto;}
}
