import * as THREE from 'three';
// Rotate hue in display-referred RGB, preserving per-pixel chroma, min/max,
// HSL lightness/saturation and HSV value/saturation. No tint multiplication.
export const HUE_GLSL=`
vec3 chewHue(vec3 c,float shift){
  if(abs(shift)<0.000001)return c;
  float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b));
  float d=hi-lo;
  if(shift<0.0)return vec3((hi+lo)*0.5);
  if(d<0.000001)return c;
  float h;
  if(hi==c.r)h=(c.g-c.b)/d;
  else if(hi==c.g)h=(c.b-c.r)/d+2.0;
  else h=(c.r-c.g)/d+4.0;
  h=fract(h/6.0+shift);
  vec3 wheel=clamp(abs(fract(h+vec3(0.0,0.666666667,0.333333333))*6.0-3.0)-1.0,0.0,1.0);
  return lo+d*wheel;
}
vec3 chewToSRGB(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(0.0)),vec3(1.0/2.4))-0.055,step(vec3(0.0031308),c));}
vec3 chewToLinear(vec3 c){return mix(c/12.92,pow(max((c+0.055)/1.055,vec3(0.0)),vec3(2.4)),step(vec3(0.04045),c));}
vec3 chewGrade(vec3 c,float shift,vec3 grade){
  c=chewHue(c,shift);
  if(abs(grade.x-1.0)<0.000001 && abs(grade.y-1.0)<0.000001 && abs(grade.z)<0.000001)return c;
  float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b));
  float d=hi-lo,L=(hi+lo)*0.5;
  float sat=d/max(1.0-abs(2.0*L-1.0),0.000001);
  float newL=clamp((L-0.5)*grade.y+0.5+grade.z,0.0,1.0);
  float newD=clamp(sat*grade.x,0.0,1.0)*(1.0-abs(2.0*newL-1.0));
  if(d<0.000001)return vec3(newL);
  return clamp(vec3(newL)+((c-vec3(lo))/d-0.5)*newD,0.0,1.0);
}
// Reference-specific base grades fitted from the original PNG pixel pairs.
vec3 chewReference(vec3 c,float ref){
  if(ref<0.5)return c;
  float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b));
  float L=(hi+lo)*0.5-0.5, D=hi-lo-0.3;
  if(ref < 1.5) return clamp(chewGrade(c,0.1498476,vec3(0.9925037,0.9820813,-0.1174229))+clamp(vec3(0.0227928,-0.0006750,-0.0993092)*(1.0)+vec3(-0.2645212,-0.0481705,0.3347530)*(L)+vec3(0.0713936,0.1167533,0.0739964)*(D)+vec3(0.2511517,0.0890311,0.3432181)*(L*L)+vec3(-0.7604440,-0.4371125,0.0660014)*(L*D)+vec3(0.4527162,0.2865004,-0.0862879)*(D*D),vec3(-0.18),vec3(0.18)),0.0,1.0);
  if(ref < 2.5) return clamp(chewGrade(c,0.4286043,vec3(0.6740277,1.1007619,-0.1292970))+clamp(vec3(-0.0601411,0.0418357,-0.0096744)*(1.0)+vec3(0.3416359,-0.3586018,0.0161241)*(L)+vec3(-0.0497974,0.0502673,0.0495844)*(D)+vec3(-0.2508377,0.4025473,0.1031714)*(L*L)+vec3(0.3374917,-0.6186107,-0.1021083)*(L*D)+vec3(-0.3142646,0.2751897,-0.0260220)*(D*D),vec3(-0.18),vec3(0.18)),0.0,1.0);
  if(ref < 3.5) return clamp(chewGrade(c,0.6221925,vec3(1.0814986,1.2216817,-0.1219285))+clamp(vec3(-0.0700424,-0.0236409,0.0374817)*(1.0)+vec3(0.3888279,0.1987939,-0.4007638)*(L)+vec3(-0.0278858,-0.0466123,0.0758444)*(D)+vec3(-0.3568204,-0.3156549,0.5305231)*(L*L)+vec3(0.3458647,0.0619971,-0.9060323)*(L*D)+vec3(-0.2219885,0.0073280,0.2518840)*(D*D),vec3(-0.18),vec3(0.18)),0.0,1.0);
  if(ref < 4.5) return clamp(chewGrade(c,0.8163610,vec3(1.0392346,1.0792422,-0.0536148))+clamp(vec3(0.0061110,-0.0426053,0.0144693)*(1.0)+vec3(-0.0561470,0.2399893,-0.1241701)*(L)+vec3(0.0428450,-0.0359923,0.0056053)*(D)+vec3(0.0537263,-0.1849960,0.0521428)*(L*L)+vec3(-0.2863888,0.3259692,-0.5101409)*(L*D)+vec3(0.0519137,-0.0022800,0.0702246)*(D*D),vec3(-0.18),vec3(0.18)),0.0,1.0);
  return c;
}
vec3 chewMatched(vec3 c,float shift,vec3 grade,float ref){
  // Rainbow uses one time-driven hue for the entire gum. Preserve its texture.
  if(ref>4.5)return chewGrade(c,shift,grade);
  return chewGrade(chewReference(c,ref),shift,grade);
}
vec3 chewHueLinear(vec3 c,float shift,vec3 grade,float ref){
  if(ref<0.5 && abs(shift)<0.000001 && abs(grade.x-1.0)<0.000001 && abs(grade.y-1.0)<0.000001 && abs(grade.z)<0.000001)return c;
  return chewToLinear(chewMatched(chewToSRGB(c),shift,grade,ref));
}
`;
// Keep the original Three.js map sampling, UV transforms and color management.
export function installGumHue(material,hue,mask=null,hasMask=null,grade={value:new THREE.Vector3(1,1,0)},reference={value:0}){
  const oldCompile=material.onBeforeCompile;
  const oldKey=material.customProgramCacheKey();
  material.onBeforeCompile=function(shader,renderer){
    oldCompile.call(this,shader,renderer);
    shader.uniforms.chewHueShift=hue;
    shader.uniforms.chewGradeSettings=grade;
    shader.uniforms.chewReferenceIndex=reference;
    if(mask){shader.uniforms.chewMask=mask;shader.uniforms.chewHasMask=hasMask;}
    const declarations='uniform float chewHueShift; uniform vec3 chewGradeSettings; uniform float chewReferenceIndex;\n'+(mask?'uniform sampler2D chewMask; uniform float chewHasMask;\n':'');
    const operation=mask?`if(chewHasMask>0.5){
      float m=texture2D(chewMask,vMapUv).r;
      if(m>0.0 && (chewReferenceIndex>0.5 || abs(chewHueShift)>0.000001 || abs(chewGradeSettings.x-1.0)>0.000001 || abs(chewGradeSettings.y-1.0)>0.000001 || abs(chewGradeSettings.z)>0.000001)){
        vec3 sr=chewToSRGB(diffuseColor.rgb);
        diffuseColor.rgb=chewToLinear(mix(sr,chewMatched(sr,chewHueShift,chewGradeSettings,chewReferenceIndex),m));
      }
    }`:`diffuseColor.rgb=chewHueLinear(diffuseColor.rgb,chewHueShift,chewGradeSettings,chewReferenceIndex);`;
    shader.fragmentShader=declarations+HUE_GLSL+shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n'+(mask?'#ifdef USE_MAP\n'+operation+'\n#endif':operation));
  };
  material.customProgramCacheKey=()=>oldKey+'|chew-reference-rainbow-solid-v8-'+(mask?'mask':'all');
  material.needsUpdate=true;
  return material;
}

// Only the ejected 3D gum uses fixed rainbow bands, in local object coordinates.
// Keep the underlying texture and normal world lighting. No time uniform.
export function installSpatRainbow(material,minX,maxX){
  const oldCompile=material.onBeforeCompile;
  const oldKey=material.customProgramCacheKey();
  const range=Math.max(.0001,maxX-minX);
  material.onBeforeCompile=function(shader,renderer){
    oldCompile.call(this,shader,renderer);
    shader.uniforms.chewSpatBounds={value:new THREE.Vector2(minX,range)};
    shader.vertexShader='varying float vChewSpatBand;\nuniform vec2 chewSpatBounds;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvChewSpatBand=(position.x-chewSpatBounds.x)/chewSpatBounds.y;');
    shader.fragmentShader='varying float vChewSpatBand;\n'+HUE_GLSL+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec3 spatOriginal=chewToSRGB(diffuseColor.rgb);
      float band=clamp(vChewSpatBand,0.0,0.99999)*6.0;
      float hue=(floor(band)+smoothstep(0.80,1.0,fract(band)))/6.0;
      vec3 wheel=clamp(abs(fract(hue+vec3(0.0,0.666666667,0.333333333))*6.0-3.0)-1.0,0.0,1.0);
      float lum=dot(spatOriginal,vec3(0.2126,0.7152,0.0722));
      float light=clamp(lum*0.74+0.14,0.0,1.0);
      float chroma=0.82*(1.0-abs(2.0*light-1.0));
      diffuseColor.rgb=chewToLinear(clamp(vec3(light)+(wheel-0.5)*chroma,0.0,1.0));
    `);
  };
  material.customProgramCacheKey=()=>oldKey+'|chew-spat-fixed-six-bands-v1';
  material.needsUpdate=true;
  return material;
}
