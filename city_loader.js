// GUM: lossless city geometry + distance-prioritized texture packs.
// All five packs must finish before the first playable frame.
const CITY_PACKS = [
  ['./city_textures/01_near.glb.gz','auto'],
  ['./city_textures/02_near.glb.gz','auto'],
  ['./city_textures/03_mid.glb.gz','low'],
  ['./city_textures/04_mid.glb.gz','low'],
  ['./city_textures/05_outer.glb.gz','low'],
];
const base = new URL('./',import.meta.url).href;
async function readPackedGLB(path,priority){
  const response=await fetch(new URL(path,base),{priority});
  if(!response.ok)throw new Error(`${path}: HTTP ${response.status}`);
  const packed=await response.arrayBuffer();
  const header=new Uint8Array(packed,0,Math.min(4,packed.byteLength));
  let raw=packed;
  // Also accept a server that has already unwrapped the gzip content.
  if(header[0]===0x1f&&header[1]===0x8b){
    if(typeof DecompressionStream==='function'){
      raw=await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    }else{
      const {gunzipSync}=await import('three/addons/libs/fflate.module.js');
      const decoded=gunzipSync(new Uint8Array(packed));
      raw=decoded.buffer.slice(decoded.byteOffset,decoded.byteOffset+decoded.byteLength);
    }
  }
  if(raw.byteLength<12||new DataView(raw).getUint32(0,true)!==0x46546c67)
    throw new Error(`${path}: invalid GLB`);
  return raw;
}
async function readTexturePack(loader,path,priority){
  const gltf=await loader.parseAsync(await readPackedGLB(path,priority),base);
  const parser=gltf.parser;
  const definitions=parser.json.materials;
  // Use the same pinned Three.js r170 GLTFLoader material/texture decoder as
  // the monolithic city, including color space, sampler and WebP extension.
  return Promise.all(definitions.map(async(def,index)=>{
    const material=await parser.getDependency('material',index);
    if(!material.map?.isTexture)throw new Error(`Missing texture: ${def.name}`);
    return [def.name,material.map];
  }));
}
export function prepareCity(loader){
  const geometry=readPackedGLB('./city_geometry.glb.gz','high')
    .then(raw=>loader.parseAsync(raw,base))
    .then(gltf=>{
      console.info(`[GUM] City geometry ready: ${(performance.now()/1000).toFixed(2)} s from navigation`);
      return gltf;
    });
  // Download packs concurrently while collision, NPC and traffic preparation run.
  // Keep the promise settled until the existing startup sequence reaches the barrier.
  const textures=Promise.all(CITY_PACKS.map(([path,priority])=>readTexturePack(loader,path,priority)))
    .then(groups=>({maps:new Map(groups.flat())}),error=>({error}));
  return {geometry,textures};
}
export async function applyCityTextures(root,texturePromise){
  const originalMeshes=[];
  root.traverse(obj=>{if(obj.isMesh)originalMeshes.push(obj);});
  const result=await texturePromise;
  if(result.error)throw result.error;
  const maps=result.maps;
  if(maps.size!==299)throw new Error(`City texture manifest incomplete: ${maps.size}/299`);
  const assignments=[];
  const seen=new Set();
  for(const obj of originalMeshes){
    const materials=Array.isArray(obj.material)?obj.material:[obj.material];
    for(const material of materials){
      if(!material)continue;
      const map=maps.get(material.name);
      if(!map)throw new Error(`Unknown city material: ${material.name}`);
      seen.add(material.name);assignments.push([material,map]);
    }
  }
  if(seen.size!==maps.size)throw new Error(`City material manifest incomplete: ${seen.size}/${maps.size}`);
  // Apply atomically, before gameplay is enabled. No placeholders are displayed.
  for(const [material,map] of assignments){material.map=map;material.needsUpdate=true;}
  console.info(`[GUM] City textures ready: ${(performance.now()/1000).toFixed(2)} s from navigation`);
}
