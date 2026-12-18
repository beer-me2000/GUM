import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// CHEW city dressing: static, deterministic layout, separate from routes and mouth UI.
// Each source GLB contains its texture images. Library display offsets are removed.
export const URBAN_PROPS_ENABLED = true;
const base = new URL('./urban_props/', import.meta.url);
const proxyMaterial = new THREE.MeshBasicMaterial();
const cube = new THREE.BoxGeometry(1,1,1);
const temp = new THREE.Matrix4();
const euler = new THREE.Euler();
const q = new THREE.Quaternion();

function preparedModel(gltf, spec) {
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const dims = box.getSize(new THREE.Vector3());
  if (box.isEmpty() || !Number.isFinite(dims.y) || dims.y <= 0) throw new Error('Invalid prop bounds');
  const center = box.getCenter(new THREE.Vector3());
  const s = spec.height / dims.y;
  // Center the footprint and seat its bottom on the given sidewalk height.
  const normalize = new THREE.Matrix4().makeScale(s,s,s).multiply(
    new THREE.Matrix4().makeTranslation(-center.x,-box.min.y,-center.z));
  const parts=[];
  const foot=new THREE.Box3();
  const v=new THREE.Vector3();
  root.traverse(o=>{
    if(!o.isMesh || !o.geometry?.attributes?.position) return;
    const local=normalize.clone().multiply(o.matrixWorld);
    parts.push({geometry:o.geometry,material:o.material,matrix:local});
    // Pole bases need a small collision proxy, not a box enclosing the overhead arm.
    if(spec.kind==='lamp'){
      const pos=o.geometry.attributes.position;
      for(let i=0;i<pos.count;i++){
        v.fromBufferAttribute(pos,i).applyMatrix4(local);
        if(v.y<.65)foot.expandByPoint(v);
      }
    }
  });
  if(!parts.length)throw new Error('Empty prop model');
  return {parts,foot,dims:dims.multiplyScalar(s)};
}
function addBox(group,matrix,cx,cy,cz,w,h,d){
  if(w<=0||h<=0||d<=0)return;
  const mesh=new THREE.Mesh(cube,proxyMaterial);
  mesh.matrixAutoUpdate=false;
  mesh.matrix.copy(matrix)
    .multiply(new THREE.Matrix4().makeTranslation(cx,cy,cz))
    .multiply(new THREE.Matrix4().makeScale(w,h,d));
  group.add(mesh);
}
function addCollision(group,model,spec,matrix){
  // Small loose litter is visual only. Larger street furniture blocks the player.
  if(spec.kind==='litter')return;
  const {dims,foot,parts}=model;
  if(spec.kind==='lamp'){
    if(!foot.isEmpty()){
      const c=foot.getCenter(new THREE.Vector3()),d=foot.getSize(new THREE.Vector3());
      addBox(group,matrix,c.x,1.45,c.z,Math.max(.15,d.x),2.9,Math.max(.15,d.z));
    }
    return;
  }
  if(spec.kind==='parked_car'){
    addBox(group,matrix,0,dims.y*.42,0,Math.max(1.65,dims.x*.92),Math.max(1.1,dims.y*.82),Math.max(3.2,dims.z*.92));
    return;
  }
  // Preserve the open seating area of bus shelters/benches using actual geometry.
  if(spec.kind==='shelter'||spec.kind==='bench'){
    for(const part of parts){
      const mesh=new THREE.Mesh(part.geometry,proxyMaterial);
      mesh.matrixAutoUpdate=false;
      mesh.matrix.multiplyMatrices(matrix,part.matrix);
      group.add(mesh);
    }
    return;
  }
  addBox(group,matrix,0,dims.y/2,0,dims.x,dims.y,dims.z);
}

function resolveAssetURL(name,spec){
  const folder = spec?.source==='cars' ? new URL('../cars/', base) : base;
  const file = spec?.file ?? `${name}.glb`;
  return new URL(file, folder).href;
}
function instanceMatrix(p){
  const scale=Number.isFinite(p.scale)&&p.scale>0?p.scale:1;
  euler.set(p.pitch??0,p.yaw??0,p.roll??0,'YXZ');
  q.setFromEuler(euler);
  return new THREE.Matrix4().compose(
    new THREE.Vector3(p.x,p.y+.005,p.z),
    q,
    new THREE.Vector3(scale,scale,scale)
  );
}

function addUtilityNetwork(manifest, visual, collision){
  const poles = Array.isArray(manifest.utilityPoles) ? manifest.utilityPoles : [];
  const runs = Array.isArray(manifest.wireRuns) ? manifest.wireRuns : [];
  if(!poles.length)return {poleCount:0, wireCount:0};

  const poleGroup = new THREE.Group();
  poleGroup.name='CHEW Utility Poles';
  const wireGroup = new THREE.Group();
  wireGroup.name='CHEW Utility Wires';

  const trunkGeo = new THREE.CylinderGeometry(.09,.11,1,7,1,false);
  const armGeo = new THREE.BoxGeometry(1.0,.08,.08);
  const insGeo = new THREE.BoxGeometry(.08,.14,.08);
  const poleMat = new THREE.MeshBasicMaterial({color:0x4f463e});
  const armMat = new THREE.MeshBasicMaterial({color:0x6d6258});
  const insMat = new THREE.MeshBasicMaterial({color:0x81776f});

  for(const p of poles){
    const h=Number.isFinite(p.height)?p.height:7.2;
    const root=new THREE.Group();
    root.position.set(p.x,p.y,p.z);
    root.rotation.y=p.yaw??0;

    const trunk=new THREE.Mesh(trunkGeo,poleMat);
    trunk.position.y=h*.5;
    trunk.scale.y=h;
    root.add(trunk);

    const arm=new THREE.Mesh(armGeo,armMat);
    arm.position.y=h-.95;
    root.add(arm);

    for(const sx of [-.34,0,.34]){
      const ins=new THREE.Mesh(insGeo,insMat);
      ins.position.set(sx,h-.98,0);
      root.add(ins);
    }

    poleGroup.add(root);

    // Slim collision proxy at base so the player can't walk through the pole.
    const m=new THREE.Matrix4().makeTranslation(p.x,p.y+.005,p.z);
    addBox(collision,m,0,1.2,0,.22,2.4,.22);
  }

  let wireCount=0;
  const wireMat = new THREE.LineBasicMaterial({color:0x262626, transparent:true, opacity:.9});
  for(const run of runs){
    const indices = Array.isArray(run.indices) ? run.indices : [];
    if(indices.length<2)continue;
    const heights = Array.isArray(run.heights)&&run.heights.length ? run.heights : [6.1,6.45,6.8];
    const sag = Number.isFinite(run.sag) ? run.sag : .4;
    for(const [wireIndex,yOff] of heights.entries()){
      const pts=[];
      for(let i=0;i<indices.length-1;i++){
        const a=poles[indices[i]], b=poles[indices[i+1]];
        if(!a||!b)continue;
        const offset=[-.34,0,.34][wireIndex]??0;
        const pa=new THREE.Vector3(a.x+Math.cos(a.yaw)*offset,a.y+yOff,a.z-Math.sin(a.yaw)*offset);
        const pb=new THREE.Vector3(b.x+Math.cos(b.yaw)*offset,b.y+yOff,b.z-Math.sin(b.yaw)*offset);
        const mid=pa.clone().lerp(pb,.5);
        const span=pa.distanceTo(pb);
        mid.y -= sag * THREE.MathUtils.clamp(span/28,.75,1.5);
        const curve = new THREE.QuadraticBezierCurve3(pa,mid,pb);
        const sampled = curve.getPoints(10);
        if(i>0 && sampled.length)sampled.shift();
        pts.push(...sampled);
      }
      if(pts.length>=2){
        const geom=new THREE.BufferGeometry().setFromPoints(pts);
        const line=new THREE.Line(geom,wireMat);
        wireGroup.add(line);
        wireCount++;
      }
    }
  }

  visual.add(poleGroup);
  visual.add(wireGroup);
  return {poleCount:poles.length, wireCount};
}

export async function loadUrbanProps(){
  const visual=new THREE.Group(), collision=new THREE.Group();
  visual.name='CHEW Urban Props';collision.name='CHEW Prop Collision (build only)';
  if(!URBAN_PROPS_ENABLED)return {visual,collision,count:0};
  const response=await fetch(new URL('layout.json',base));
  if(!response.ok)throw new Error(`Urban layout HTTP ${response.status}`);
  const manifest=await response.json();
  if((manifest.version!==1 && manifest.version!==2)||!Array.isArray(manifest.placements))throw new Error('Invalid urban layout');
  const loader=new GLTFLoader();
  let count=0;
  // One GPU instance batch per source mesh, per district, rather than hundreds of individual draws.
  await Promise.all(Object.entries(manifest.assets).map(async ([name,spec])=>{
    try{
      const gltf=await loader.loadAsync(resolveAssetURL(name,spec));
      const model=preparedModel(gltf,spec);
      const cells=new Map();
      for(const p of manifest.placements){
        if(p.model!==name)continue;
        const key=`${Math.floor(p.x/100)},${Math.floor(p.z/100)}`;
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(p);
      }
      for(const ps of cells.values()){
        const matrices=ps.map(instanceMatrix);
        for(const part of model.parts){
          const mesh=new THREE.InstancedMesh(part.geometry,part.material,ps.length);
          mesh.name=name;
          for(let i=0;i<ps.length;i++)mesh.setMatrixAt(i,temp.multiplyMatrices(matrices[i],part.matrix));
          mesh.instanceMatrix.needsUpdate=true;
          mesh.computeBoundingBox();mesh.computeBoundingSphere();
          visual.add(mesh);
        }
        for(const matrix of matrices)addCollision(collision,model,spec,matrix);
        count+=ps.length;
      }
    }catch(error){console.warn('CHEW urban prop skipped:',name,error);}
  }));

  const utility=addUtilityNetwork(manifest,visual,collision);
  console.log(`CHEW street dressing: ${count}/${manifest.placements.length} props; ${utility.poleCount} utility poles; ${utility.wireCount} wire runs; ${visual.children.length} visual batches/groups; ${collision.children.length} collision meshes`);
  return {visual,collision,count:count+utility.poleCount};
}
