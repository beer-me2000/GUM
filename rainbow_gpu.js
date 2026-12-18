import * as THREE from 'three';
// All source copies and intermediate passes stay in the original WebGL context.
// FramebufferTexture holds display RGB, not a linear-light render target.
const vertex=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const grading=`uniform float sat,brightness,contrast,gamma;uniform vec3 row0,row1,row2;
vec3 basicGrade(vec3 c){float l=dot(c,vec3(.213,.715,.072));c=clamp(mix(vec3(l),c,sat),0.,1.);c=clamp(c*brightness,0.,1.);return clamp((c-.5)*contrast+.5,0.,1.);}
vec3 grade(vec3 c){c=basicGrade(c);c=clamp(vec3(dot(row0,c),dot(row1,c),dot(row2,c)),0.,1.);return pow(c,vec3(gamma));}`;
const mask=`uniform sampler2D gum;uniform vec4 region;uniform float hasGum;
vec4 sampleGum(vec2 uv){vec2 p=(uv-region.xy)/max(region.zw,vec2(.000001));if(hasGum<.5||min(p.x,p.y)<0.||max(p.x,p.y)>1.)return vec4(0.);return texture2D(gum,p);}`;
const brightShader=`varying vec2 vUv;uniform sampler2D frame;uniform vec2 sourceStep;uniform float threshold;${grading}
vec4 bright(vec2 uv){vec3 c=grade(texture2D(frame,uv).rgb);float a=clamp((dot(c,vec3(.2126,.7152,.0722))-threshold)*2.8,0.,1.);return vec4(c*a,a);}
void main(){vec2 d=sourceStep*.25;gl_FragColor=.25*(bright(vUv+vec2(d.x,d.y))+bright(vUv+vec2(-d.x,d.y))+bright(vUv+vec2(d.x,-d.y))+bright(vUv-d));}`;
const spreadShader=`varying vec2 vUv;uniform sampler2D src;uniform vec2 stepUV;
void main(){vec4 c=texture2D(src,vUv);for(int x=-1;x<=1;x++){for(int y=-1;y<=1;y++){c=max(c,texture2D(src,vUv+vec2(float(x),float(y))*stepUV));}}gl_FragColor=c;}`;
// 9 samples at half-sigma intervals, normalized; low-res targets are bilinear.
const blurShader=`varying vec2 vUv;uniform sampler2D src;uniform vec2 delta;
void main(){vec4 c=texture2D(src,vUv)*.204164;
 c+=(texture2D(src,vUv+delta)+texture2D(src,vUv-delta))*.180174;
 c+=(texture2D(src,vUv+2.*delta)+texture2D(src,vUv-2.*delta))*.123832;
 c+=(texture2D(src,vUv+3.*delta)+texture2D(src,vUv-3.*delta))*.066282;
 c+=(texture2D(src,vUv+4.*delta)+texture2D(src,vUv-4.*delta))*.027630;
 gl_FragColor=c;}`;
const gumMaskShader=`varying vec2 vUv;${mask} uniform float protection;void main(){float a=sampleGum(vUv).a/max(protection,.001);gl_FragColor=vec4(clamp(a,0.,1.));}`;
const haloBlurShader=`varying vec2 vUv;uniform sampler2D src;uniform vec2 nearDelta,farDelta;
void main(){vec2 c=texture2D(src,vUv).rg*.204164;
 for(int i=1;i<=4;i++){float k=float(i);float w=i==1?.180174:i==2?.123832:i==3?.066282:.027630;
 c.x+=w*(texture2D(src,vUv+k*nearDelta).r+texture2D(src,vUv-k*nearDelta).r);
 c.y+=w*(texture2D(src,vUv+k*farDelta).g+texture2D(src,vUv-k*farDelta).g);}
 gl_FragColor=vec4(c,0.,1.);}`;
const finalShader=`varying vec2 vUv;uniform sampler2D frame,nearLight,farLight,halo;uniform float strength,gumBloom,protection;uniform vec2 lightGrid;uniform vec3 haloColor;${grading}${mask}
vec3 light(vec4 c,float s){return c.rgb*min(s,1./max(c.a,.00001));}
void main(){vec3 c=grade(texture2D(frame,vUv).rgb);
 c=1.-(1.-c)*(1.-clamp(light(texture2D(nearLight,(floor(vUv*lightGrid)+.5)/lightGrid),strength),0.,1.));
 c=1.-(1.-c)*(1.-clamp(light(texture2D(farLight,vUv),strength*.72),0.,1.));
 vec4 g=sampleGum(vUv);c=mix(c,basicGrade(g.rgb),g.a);
 vec2 b=texture2D(halo,vUv).rg;float gumAlpha=clamp(g.a/max(protection,.001),0.,1.);
 float h=(1.-(1.-b.r*.44*gumBloom)*(1.-b.g*.36*gumBloom))*(1.-gumAlpha)*hasGum;
 c=1.-(1.-c)*(1.-haloColor*h);gl_FragColor=vec4(clamp(c,0.,1.),1.);}`;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const u=v=>({value:v});
let state=null;
function makeTarget(){return new THREE.WebGLRenderTarget(1,1,{depthBuffer:false,stencilBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:false,type:THREE.UnsignedByteType});}
function makePass(fragment,uniforms){const material=new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,depthTest:false,depthWrite:false,toneMapped:false,blending:THREE.NoBlending});return material;}
function dispose(s){s.frame?.dispose();for(const t of s.targets)t.dispose();for(const m of s.materials)m.dispose();s.mesh.geometry.dispose();}
function init(renderer){if(state?.renderer===renderer)return state;if(state)dispose(state);
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1),mesh=new THREE.Mesh(new THREE.PlaneGeometry(2,2));mesh.frustumCulled=false;scene.add(mesh);
 const [bright,nearTmp,near,farTmp,far,haloMask,haloTmp,halo]=Array.from({length:8},makeTarget);
 const frame=u(null),src=u(null),delta=u(new THREE.Vector2()),gum=u(null),region=u(new THREE.Vector4(0,0,1,1)),hasGum=u(0),protection=u(1);
 const grade={sat:u(1),brightness:u(1),contrast:u(1),gamma:u(1),row0:u(new THREE.Vector3()),row1:u(new THREE.Vector3()),row2:u(new THREE.Vector3())};
 const mBright=makePass(brightShader,{...grade,frame,sourceStep:u(new THREE.Vector2()),threshold:u(.46)});
 const mSpread=makePass(spreadShader,{src,stepUV:u(new THREE.Vector2())});
 const mBlur=makePass(blurShader,{src,delta});
 const mMask=makePass(gumMaskShader,{gum,region,hasGum,protection});
 const mHalo=makePass(haloBlurShader,{src,nearDelta:u(new THREE.Vector2()),farDelta:u(new THREE.Vector2())});
 const mFinal=makePass(finalShader,{...grade,frame,gum,region,hasGum,protection,nearLight:u(near.texture),farLight:u(far.texture),halo:u(halo.texture),lightGrid:u(new THREE.Vector2(1,1)),strength:u(1.18),gumBloom:u(.72),haloColor:u(new THREE.Vector3())});
 state={renderer,scene,camera,mesh,targets:[bright,nearTmp,near,farTmp,far,haloMask,haloTmp,halo],materials:[mBright,mSpread,mBlur,mMask,mHalo,mFinal],bright,nearTmp,near,farTmp,far,haloMask,haloTmp,halo,mBright,mSpread,mBlur,mMask,mHalo,mFinal,grade,frameUniform:frame,src,delta,gum,region,hasGum,protection,frame:null,w:0,h:0,bh:0};return state;
}
function draw(s,mat,target){s.mesh.material=mat;s.renderer.setRenderTarget(target);s.renderer.render(s.scene,s.camera);}
function blur(s,input,output,x,y){s.src.value=input.texture;s.delta.value.set(x,y);draw(s,s.mBlur,output);}
function haloBlur(s,input,output,x,y,unit){s.src.value=input.texture;const u=s.mHalo.uniforms;u.nearDelta.value.set(x*3*unit,y*3*unit);u.farDelta.value.set(x*9*unit,y*9*unit);draw(s,s.mHalo,output);}
export function renderRainbowGPU(renderer,settings,gradeString,layer,haloColor){
 if(!renderer||renderer.getRenderTarget()!==null)return false;
 const W=renderer.domElement.width,H=renderer.domElement.height;if(!W||!H)return false;
 const s=init(renderer),old=renderer.autoClear;
 try{
  const bh=Math.max(64,Math.min(H,Math.round(Number(settings.bloomHeight)||270)));
  if(s.w!==W||s.h!==H||s.bh!==bh){s.frame?.dispose();s.frame=new THREE.FramebufferTexture(W,H);s.frame.minFilter=s.frame.magFilter=THREE.NearestFilter;s.frame.generateMipmaps=false;s.frameUniform.value=s.frame;
   const hh=bh,hw=Math.max(1,Math.round(W*bh/H)),qh=Math.max(1,Math.ceil(bh/2)),qw=Math.max(1,Math.round(W*qh/H));
   for(const t of [s.bright,s.nearTmp,s.near,s.haloMask,s.haloTmp,s.halo])t.setSize(hw,hh);for(const t of [s.farTmp,s.far])t.setSize(qw,qh);s.w=W;s.h=H;s.bh=bh;s.mFinal.uniforms.lightGrid.value.set(hw,hh);
  }
  // r170 signature: texture first; GPU framebuffer copy, no synchronous CPU download.
  renderer.copyFramebufferToTexture(s.frame);
  renderer.autoClear=false;
  const g=s.grade,values=gradeString.split(' ').map(Number);
  g.row0.value.set(...values.slice(0,3));g.row1.value.set(...values.slice(5,8));g.row2.value.set(...values.slice(10,13));
  g.sat.value=settings.saturate;g.brightness.value=settings.brightness;g.contrast.value=settings.contrast;g.gamma.value=clamp(settings.screenGamma,.55,1.5);
  const unit=clamp(H/1080,.5,2),r=clamp(settings.bloomRadius,1,40)*unit;
  s.mBright.uniforms.sourceStep.value.set(1/s.bright.width,1/s.bright.height);s.mBright.uniforms.threshold.value=clamp(settings.bloomThreshold,0,.98);
  draw(s,s.mBright,s.bright);
  // Preserve the near pixel spread and separate long soft bloom.
  s.src.value=s.bright.texture;s.mSpread.uniforms.stepUV.value.set(Math.max(settings.pixelSpread*unit/W,.75/s.bright.width),Math.max(settings.pixelSpread*unit/H,.75/s.bright.height));draw(s,s.mSpread,s.near);
  blur(s,s.near,s.nearTmp,r*.18*.5/W,0);blur(s,s.nearTmp,s.near,0,r*.18*.5/H);
  blur(s,s.bright,s.farTmp,r*.5/W,0);blur(s,s.farTmp,s.far,0,r*.5/H);
  s.hasGum.value=layer?1:0;s.gum.value=layer?.texture||s.frame;s.protection.value=clamp(settings.gumScreenProtection,0,1);
  if(layer){s.region.value.copy(layer.region);draw(s,s.mMask,s.haloMask);haloBlur(s,s.haloMask,s.haloTmp,1/W,0,unit);haloBlur(s,s.haloTmp,s.halo,0,1/H,unit);}
  const f=s.mFinal.uniforms;f.strength.value=clamp(settings.bloomStrength,0,1.5);f.gumBloom.value=clamp(settings.gumBloom,0,1);f.haloColor.value.set(...haloColor);
  // The ordinary canvas already contains city, jaw, tongue, and vignette. Restore
  // only the separately rendered, tongue-occluded gum color on the GPU.
  draw(s,s.mFinal,null);return true;
 }finally{renderer.setRenderTarget(null);renderer.autoClear=old;}
}
