import * as T from 'three';
import { gardenPlants, gardenRandom } from './garden-botany.js';
import { gardenMaterial, landscapePaving, leafSprayTexture } from './garden-surfaces.js';

const lawn=-.19,extent=188;
const stream=x=>-26.2+3.9*Math.sin(x*.063+.48)+.83*Math.sin(x*.17);
const bankWidth=x=>2.62+.46*Math.sin(x*.14-.6)+.17*Math.sin(x*.51+.82);
const waterY=lawn-.415;
const bridgeX=9.5,bridgeZ=stream(bridgeX),bridgeHalf=bankWidth(bridgeX)+1.02;
// The published 10 m span has its end tread 1.695372 m above the foundation.
const bridgeSpan=bridgeHalf*2;
export const creekBridge={id:'moat-bridge-4fbcd9',x:bridgeX,z:bridgeZ,width:bridgeSpan,
  y:lawn+.015-1.695372*bridgeSpan/10,ry:Math.PI/2};

function heightAt(x,z) {
  const pastStream=T.MathUtils.smoothstep(stream(x)-z,3,24);
  const pasture=T.MathUtils.smoothstep(z,19,43);
  const waves=1.5+Math.sin(.087*x+.12*z)*.83+Math.cos(.14*x-.08*z)*.62;
  return lawn+pastStream*waves*1.4+pasture*waves*.43;
}

const landscapeColorCache = new Map();
function cachedColor(hex) {
  let c = landscapeColorCache.get(hex);
  if (!c) { c = new T.Color(hex); landscapeColorCache.set(hex, c); }
  return c;
}

function ribbon(name,material,rows,repeat) {
  const position=[],colors=[],uv=[],indices=[];
  for(let x=-extent;x<=extent;x+=2){
    const stops=rows(x),n=stops.length;
    for(const [z,y,color] of stops){
      const i=position.length/3;
      position.push(x,y,z);uv.push(x/repeat,z/repeat);
      const base=cachedColor(color);
      const s=1+.036*Math.sin(x*.18+z*.23)+.033*Math.cos(x*.23-z*.25);
      colors.push(base.r*s,base.g*s,base.b*s);
      if(i>=n && i%n)indices.push(i-n-1,i-n,i,i-n-1,i,i-1);
    }
  }
  const g=new T.BufferGeometry();g.setIndex(indices);
  g.setAttribute('position',new T.Float32BufferAttribute(position,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  const mesh=new T.Mesh(g,material);mesh.name=name;mesh.receiveShadow=true;
  return mesh;
}

export const landscapeUniforms = { uTime: { value: 0 } };

function grounds(group) {
  const sod=gardenMaterial('meadow',true),streambed=gardenMaterial('water',true,landscapeUniforms);
  const verge=(x,stops)=>stops.map(([z,tint,y=heightAt(x,z)])=>[z,y,tint]);
  const near=ribbon('Hotel meadow and near bank',sod,x=>{
    const e=stream(x)+bankWidth(x);
    return verge(x,[[e-.10,'#b9b197',waterY-.018],[e+.22,'#abac86',lawn-.08],[e+.72,'#7c946c'],
      [e+1.39,'#84916b'],[-17,'#99a178'],[-14.5,'#abb28a'],[-9,'#a5ad83'],[-2,'#9fac84'],
      [5,'#a5ad81'],[12,'#9ba982'],[18,'#a9ad7c'],[22,'#a4ae7b'],[28,'#a2ad78'],
      [33,'#b0af7c'],[43,'#9ea976'],[53,'#a9ad80'],[extent,'#92a079']]);
  },6.8);
  const far=ribbon('Far wooded bank',sod,x=>{
    const e=stream(x)-bankWidth(x);
    return verge(x,[[-extent,'#8c9b7e'],[-68,'#8e9f81'],[-52,'#8c9c79'],[-44,'#96a17c'],
      [-40,'#889976'],[e-4.4,'#89956b'],[e-2.1,'#839268'],[e-.65,'#81946c'],
      [e-.19,'#aaa986',lawn-.13],[e+.10,'#c1b598',waterY-.018]]);
  },6.8);
  const water=ribbon('Creek pools and shallows',streambed,x=>{
    const center=stream(x),w=bankWidth(x);
    return [[-w-.02,'#958260'],[-w+.37,'#555c44'],[-w+.93,'#516c5b'],
      [-w*.19,'#4a6460'],[w*.41,'#4a6460'],[w-.71,'#586d5d'],
      [w-.20,'#6b744f'],[w+.02,'#948360']].map(([offset,color])=>[center+offset,waterY,color]);
  },4.7);
  group.add(near,far,water);
  return [near,far];
}

let cachedShapes = null;

// Exact O(1) surface elevation matching the near and far bank ribbon cross-sections,
// avoiding hundreds of startup Raycaster triangle sweeps across the 188 m terrain.
function ribbonHeightAt(x, z) {
  const s = stream(x), bw = bankWidth(x);
  const nearEdge = s + bw;
  const farEdge = s - bw;
  if (z >= nearEdge - 0.10) {
    if (z <= nearEdge + 0.22) return T.MathUtils.lerp(waterY - 0.018, lawn - 0.08, (z - (nearEdge - 0.10)) / 0.32);
    if (z <= nearEdge + 0.72) return T.MathUtils.lerp(lawn - 0.08, heightAt(x, nearEdge + 0.72), (z - (nearEdge + 0.22)) / 0.50);
    return heightAt(x, z);
  }
  if (z <= farEdge + 0.10) {
    if (z >= farEdge - 0.19) return T.MathUtils.lerp(lawn - 0.13, waterY - 0.018, (z - (farEdge - 0.19)) / 0.29);
    if (z >= farEdge - 0.65) return T.MathUtils.lerp(heightAt(x, farEdge - 0.65), lawn - 0.13, (z - (farEdge - 0.65)) / 0.46);
    return heightAt(x, z);
  }
  return heightAt(x, z);
}

export function createLandscape(architecture) {
  grounds(architecture);
  landscapePaving(architecture);
  cachedShapes ??= {
    ...gardenPlants(),box:new T.BoxGeometry(),stone:new T.IcosahedronGeometry(.5,1),
    disk:new T.CylinderGeometry(.5,.49,1,18),
  };
  const shapes=cachedShapes;
  const batches=new Map();
  const object=new T.Object3D();
  const rng=gardenRandom(3573);
  function add(kind,x,y,z,w,h,d,color,yaw=0,tilt=0) {
    object.position.set(x,y,z);object.rotation.set(0,yaw,tilt);object.scale.set(w,h,d);object.updateMatrix();
    // Coarser 64 m spatial buckets for distant woodland keep frustum culling effective
    // while slashing landscape draw calls from 92 down to ~22.
    const wide = kind === 'copse' || kind === 'distantCedar';
    const key = wide ? kind + '/' + Math.floor(x / 64) + '/' + Math.floor(z / 64) : kind;
    if(!batches.has(key))batches.set(key,{kind,items:[],minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity});
    const b = batches.get(key);
    b.items.push([object.matrix.clone(), cachedColor(color)]);
    if (x < b.minX) b.minX = x; if (x > b.maxX) b.maxX = x;
    if (z < b.minZ) b.minZ = z; if (z > b.maxZ) b.maxZ = z;
  }
  const gravel=gardenMaterial('gravel');
  function path(points, name = 'Gravel creek walk') {
    const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)));
    const length=curve.getLength(),steps=Math.ceil(length/.34),position=[],uv=[],indices=[];
    for(let i=0;i<=steps;i++){
      const at=curve.getPointAt(i/steps),along=curve.getTangentAt(i/steps);
      for(const sign of [-1,1]){
        const side=sign*(.45+.07*Math.sin(i*.65+sign*2));
        const x=at.x+side*along.z,z=at.z-side*along.x;
        const surface=ribbonHeightAt(x,z);
        position.push(x,surface+.014,z);uv.push(x/2.3,z/2.3);
      }
      if(i){const j=i*2;indices.push(j-2,j,j-1,j,j+1,j-1);}
    }
    const g=new T.BufferGeometry();g.setIndex(indices);
    g.setAttribute('position',new T.Float32BufferAttribute(position,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();
    const footpath=new T.Mesh(g,gravel);footpath.name=name;footpath.receiveShadow=true;architecture.add(footpath);
  }
  path([[5,-14],[5,-15.8],[6.4,-17.15],[8.65,-17.8],[bridgeX,bridgeZ+bridgeHalf]]);
  path([[bridgeX,bridgeZ-bridgeHalf],[10,-27.5],[12.7,-30],[15,-32.1],[15.9,-35.7],[18,-40],[15,-44],[12,-47]]);
  path([[23.5,9.65],[24.15,8.8],[24.15,1.2],[23.8,-4.5],[20.9,-7.8],[20.5,-12.0],[17.6,-13.6],[15.2,-15.3],[11.6,-16.8],[8.65,-17.8]], 'Garden terrace walk');
  const locusts=['#fafbe6','#e6eddc','#eff2df','#e9edd1'],pines=['#f2f6e6','#dfeade','#f4eed5'];
  function tree(kind,x,z,h,spread=1,base=heightAt(x,z)) {
    const tones=kind.includes('Cedar')||kind==='cedar'?pines:locusts;
    add(kind,x,base,z,h*spread,h,h*spread*(.91+rng()*.15),tones[Math.floor(rng()*tones.length)],rng()*6.28);
  }
  // Keep the entry open; birches have slender lower trunks and the high maple
  // crowns hang over the garden edge, away from the work and dining stations.
  const streetTrees=[
    ['oak',-17.62,5.65,4.0,.85],['birch',-17.85,-6.65,4.6,.81],['oak',17.83,-9.65,4.75,.88],
    ['birch',17.74,-3.74,3.8,.86],['maple',17.37,6,3.92,.92],['birch',-12.2,-14.29,4.2,.88],
    ['oak',-.50,-14.25,3.8,.76],['birch',14.52,-14.15,4.38,.83],['birch',-13.74,10.0,3.85,.82],
    ['oak',13.25,10.16,3.55,.85],
  ];
  for(const [kind,x,z,h,spread] of streetTrees) {
    const y=z>8?.027:z< -13?.044:lawn;
    const yaw=rng()*.54;
    if(y>0){
      add('disk',x,y+.006,z,1.25,.021,1.25,'#433d31',yaw);
      add('disk',x,y+.003,z,1.35,.016,1.35,'#74674d',yaw);
    }
    tree(kind,x,z,h*1.12,spread,y);
  }
  // Groups feather into a clearing with a low edge and older trees at the centre.
  const groves=[[-28,-7,7,4],[-29,3,6,4],[-24,-19,5,4],[-16,-19,3,2.5],
    [22,-17,5,4],[28,-7,6,5],[34,2,6,5],[41,7,5,4],[-38,5,6,4],
    [-37,23,6,5],[-27,26,4,4],[-15,32,5,5],[12,34,5,5],[30,28,5,4],[43,24,5,4]];
  for(let x=-77;x<=81;x+=12)groves.push([x,stream(x)-7-rng()*5,5,4.8],[x+4,-47-rng()*6,6,4.6]);
  for(const [x,z,count,radius] of groves)for(let i=0;i<count;i++){
    const a=i*2.4+rng()*.56,r=radius*Math.sqrt(i/count);
    const tx=x+Math.cos(a)*r,tz=z+Math.sin(a)*r;
    if(Math.abs(tz-stream(tx))<bankWidth(tx)+1.1)continue;
    const conifer=rng()<.41,far=Math.abs(tx)>28||tz< -33||tz>27;
    const kind=conifer?(far?'distantCedar':'cedar'):(far?'copse':rng()<.48?'birch':'oak');
    tree(kind,tx,tz,3.25+rng()*(1.8+1.6*(1-i/count)),.78+rng()*.25);
  }
  for(const [x,offset,h] of [[-10,1.82,2.9],[-6.8,1.40,2.7],[15.8,-1.70,3.6],[18.2,-1.39,2.8],[-14.3,-1.55,3.8]]){
    const z=stream(x)+Math.sign(offset)*bankWidth(x)+offset;
    tree('birch',x,z,h,.78);
  }
  // Mature trees and low bankside shrubs sheltered from the footbridge trail.
  for(const [x,z,h] of [[-18,23,6.5],[-16.5,25.6,5.4],[-22,21,5.6],
    [-24.8,-2.7,7.1],[-25,7.7,6.7],[-8,-18.5,5.1],[2,-27.4,6.7],
    [6.3,-27.5,5.9],[21.2,-15.6,6.4],[24,-12,5.1],[30,5,5.8]]){
    tree('oak',x,z,h,.93);
  }
  for(let i=0;i<68;i++){
    const x=-13+rng()*38;
    const near=i%3===0;
    if(near ? x>2&&x<16 : x>8&&x<12.6)continue;
    const z=stream(x)+(near?1:-1)*(bankWidth(x)+.65+rng()*1.02);
    tree('copse',x,z,.68+rng()*1.18,1.55);
  }
  const col=(a)=>a[Math.floor(rng()*a.length)];
  // Tuck evergreen clumps into tree pits without infringing pedestrian clearance.
  for(const [,x,z] of streetTrees){
    const y=z>8?.04:z< -13?.06:lawn;
    for(let j=0;j<9;j++){
      const a=j*.698, r=.32+rng()*.10;
      add('grass',x+r*Math.sin(a),y,z+r*Math.cos(a),.36,.29+rng()*.24,.32,col(locusts),rng()*6.28);
    }
  }
  const stones=['#94927d','#a59a86','#7f897b','#bbb19b'];
  for(let i=0;i<128;i++){
    const x=rng()*137-68,sign=i%2?1:-1,z=stream(x)+sign*(bankWidth(x)-.33+rng()*.5);
    if(Math.abs(x-bridgeX)<1.25)continue;
    const s=.12+rng()*.64;
    add('stone',x,waterY+.020,z,s,.46*s,.69*s,col(stones),rng()*6.28);
    if(i%7===0){
      const at=z+sign*.63;
      for(let k=0;k<4;k++)add('grass',x+(rng()-.5)*.8,lawn-.075,at+(rng()-.5)*.42,.47,.42+rng()*.33,.53,'#e9e7bb',rng()*6.3);
    }
    if(i%3===0){
      const at=z+sign*.66;
      add('grass',x,lawn-.05,at,.45,.51+rng()*.36,.56,'#e0e7bf',rng()*6.3);
    }
  }
  // Linear beds at the building, looser drifts on the bank and sunny verge.
  function border(x,z,len,angle) {
    const alongX=Math.cos(angle),alongZ=Math.sin(angle);
    add('box',x,.116,z,Math.abs(alongX)>.5?len:.75,.28,Math.abs(alongX)>.5?.75:len,'#b39a7c');
    add('box',x,.259,z,Math.abs(alongX)>.5?len-.12:.65,.016,Math.abs(alongX)>.5?.65:len-.12,'#6f6750');
    const n=Math.ceil(len/.23);
    for(let j=0;j<n;j++){
      const u=(j+.5)*len/n-len/2, off=(rng()-.5)*.28;
      const xx=x+alongX*u-alongZ*off,zz=z+alongZ*u+alongX*off;
      const kind=j%3===0?'grass':j%9===7?'salvia':'hydrangea';
      const h=.42+rng()*.27+(kind==='hydrangea'?.10:0);
      add(kind,xx,.263,zz,h,h,h,col(locusts),rng()*6.28);
    }
  }
  border(-9.75,8.21,8.2,0);border(10.5,8.23,8.9,0);border(17,-.4,6,Math.PI/2);
  // Use the low bank foliage again under the sashes, below eye level and
  // entirely inside the planting strip between the facade and garden walk.
  add('box',0,.124,-13.02,31.7,.16,1.08,'#67593f');
  for(let i=0;i<52;i++){
    const x=(i-25.5)*.60;
    add('copse',x,.20,-13.02,1.28,1.06+rng()*.18,.98,col(locusts),rng()*6.28);
  }
  for(let i=0;i<92;i++){
    const x=rng()*54-27, atRear=i%2,z=atRear?-16.1-rng()*1.4:19.1+rng()*6.6;
    if(atRear&&x>3&&x<18)continue;
    for(let j=0;j<9;j++){
      const xx=x+(rng()-.5)*2.05,zz=z+(rng()-.5)*1.3;
      const h=.31+rng()*.34,kind=j<6?'grass':i%4===0?'salvia':'hydrangea';
      add(kind,xx,heightAt(xx,zz),zz,h*1.3,h,h*1.22,col(locusts),rng()*6.28);
    }
  }
  for(const [start,bays] of [[-37,6],[-14,5],[22,6]])for(let i=0;i<=bays;i++){
    const x=start+i*2.8,z=20+.056*i,y=heightAt(x,z);
    add('box',x,y+.35,z,.14,.79,.145,'#8d7e65',.09);
    if(i<bays)for(const h of [.31,.57])add('box',x+1.4,y+h,z+.027,2.87,.073,.092,'#a18e72',-.018);
  }
  // Older trees along the meadow cast long, broken shadows across the road
  // in the morning. Leave the gap opposite the entrance open.
  for(const [x,z,h] of [[-13.8,24.4,5.6],[-5.8,28.2,6.1],[3.6,29.4,6.8],[15,25.5,5.3]]){
    tree('oak',x,z,h,1.17);
  }
  const leafSpray=leafSprayTexture();
  const materials=new Map();
  // Reserve sun shadow casters for nearby trees and fences. Skip distant woods,
  // rocks and low planting to avoid processing them again for the shadow map.
  const noShadowKinds = new Set(['grass', 'stone', 'disk', 'hydrangea', 'salvia', 'copse', 'distantCedar']);
  for(const {kind,items,minX,maxX,minZ,maxZ} of batches.values()){
    const g=shapes[kind],plant=!!g.getAttribute('color');
    const hasSprays=!!g.getAttribute('uv') && plant;
    if(!materials.has(kind)) {
      const mat = new T.MeshLambertMaterial({vertexColors:plant,
        side:plant?T.DoubleSide:T.FrontSide,...(hasSprays?{map:leafSpray,alphaTest:.39}:{})});
      if (plant) {
        const amp = { value: kind === 'grass' ? 0.045 : (kind === 'hydrangea' || kind === 'salvia') ? 0.028 : 0.022 };
        mat.onBeforeCompile = shader => {
          shader.uniforms.uTime = landscapeUniforms.uTime;
          shader.uniforms.uWindAmp = amp;
          // A two-sided spray represents many leaves at different angles.
          // Keep its crown normal even when the viewer sees the reverse side.
          if(hasSprays)shader.fragmentShader=shader.fragmentShader.replace(
            '#include <normal_fragment_begin>',
            '#include <normal_fragment_begin>\nif (vMapUv.x > .05) normal = normalize(vNormal);'
          );
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWindAmp;')
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
               float swayWeight = max(0.0, position.y - 0.16);
               vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
               float gust = sin(uTime * 1.15 + instOrigin.x * 0.19 + instOrigin.z * 0.14 + position.y * 1.4);
               float flutter = cos(uTime * 2.1 + instOrigin.x * 0.37 - instOrigin.z * 0.29) * 0.35;
               transformed.x += (gust + flutter) * uWindAmp * swayWeight;
               transformed.z += (gust * 0.65 - flutter) * (uWindAmp * 0.8) * swayWeight;`
            );
        };
        // Share just 2 compiled WebGL shader programs across all 9 foliage species.
        mat.customProgramCacheKey = () => hasSprays ? 'juniper-wind-spray' : 'juniper-wind-solid';
      }
      materials.set(kind, mat);
    }
    const mesh=new T.InstancedMesh(g,materials.get(kind),items.length);mesh.name='Grounds · '+kind;
    const inShadowFrustum = maxX >= -36 && minX <= 36 && maxZ >= -34 && minZ <= 34;
    mesh.castShadow = !noShadowKinds.has(kind) && inShadowFrustum;
    mesh.receiveShadow = true;
    items.forEach(([m,color],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,color);});
    architecture.add(mesh);
  }
}
