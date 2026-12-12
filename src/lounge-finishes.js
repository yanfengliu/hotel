import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const finishes = new WeakMap();

// The Foundry bakes these three models down to a single vertex-colored mesh
// each. Restore metal/cloth/stone response without splitting the draw calls.
const surfaces = {
  cloth: [0.91,0], lacquer: [0.27,0.12], brass: [0.25,0.73], stone: [0.21,0.06],
  leaf: [0.52,0], wood: [0.56,0.02],
};
const channels = Object.keys(surfaces);
const response = new T.DataTexture(new Uint8Array(Object.values(surfaces)
  .flatMap(([rough,metal]) => [0,255*rough,255*metal,255])),channels.length,1);
response.needsUpdate=true;
response.userData.cached=true;

function desk(c,x,y,z) {
  if(c.r>.46 && c.r>c.g) {
    c.set('#f5e9d6').multiplyScalar(.96+.04*Math.sin(16*x+11*z));
    return 'stone';
  }
  if(c.r>.30 && c.b<.14) {c.set('#e7bd69');return 'brass';}
  if(c.r>c.g && c.g>c.b && y<.95) {
    const value=c.r;
    c.set('#12473b').multiplyScalar(.54+value*5.5);
    return 'lacquer';
  }
  return 'wood';
}
function planter(c,x,y,z) {
  if(y<.75 && c.r>.4) {
    c.set(c.g>.52?'#d8b16d':'#f9d282');
    return 'brass';
  }
  if(c.g>c.r){
    c.set('#597838').multiplyScalar(.57+.92*(y-1.1)+.15*Math.sin(x*22+z*15));
    return 'leaf';
  }
  return 'wood';
}
function sofa(c,x,y,z) {
  if(c.r>.4 && c.b<.2) return 'brass';
  if(c.g>c.r){
    c.set('#175544').multiplyScalar(.60+.41*y+.13*Math.cos(27*x+4*z));
  }
  if(c.b>.38 && y<.62)c.set('#f1dfb7');
  return 'cloth';
}
const treatments = {
  'curved-reception-desk':desk, 'fluted-palm-planter':planter, 'curved-velvet-sofa':sofa,
};

// Reuse the Kentia's three canes and leaves as a second, shorter planting
// in the same fluted pot. Both crowns root a few centimetres below the soil.
function pairedPalms(geometry) {
  const p=geometry.attributes.position;
  const crown=geometry.clone(), indices=[];
  for(let i=0;i<geometry.index.count;i+=3){
    const a=geometry.index.getX(i),b=geometry.index.getX(i+1),c=geometry.index.getX(i+2);
    if(Math.max(p.getY(a),p.getY(b),p.getY(c))>.75)indices.push(a,b,c);
  }
  crown.setIndex(indices);
  crown.scale(.90,.77,.90).rotateY(1.55).translate(0,.16,0);
  return mergeGeometries([geometry,crown]);
}

export function finishLounge(object) {
  const paint=treatments[object.name];
  if (!paint) return;
  object.traverse(mesh=>{
    if(!mesh.isMesh)return;
    let finish=finishes.get(mesh.geometry);
    if(!finish){
      const geometry=mesh.geometry.clone();
      const {position:p,color:c}=geometry.attributes;
      const uv=new Float32Array(p.count*2), color=new T.Color();
      for(let i=0;i<p.count;i++){
        color.fromBufferAttribute(c,i);
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const surface=paint(color,x,y,z);
        c.setXYZ(i,color.r,color.g,color.b);
        uv[i*2]=(channels.indexOf(surface)+.5)/channels.length;
        uv[i*2+1]=.5;
        // Turn up the champagne bolsters against the back of the sofa.
        if(paint===sofa && y>.42 && y<.61 && z<.1 && (surface==='brass' || color.b>.38)){
          p.setY(i,.435+(y-.435)*2.19);
        }
        if(paint===planter && y<.75)p.setXYZ(i,x*.74,y,z*.74);
      }
      geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
      if(paint===sofa || paint===planter)geometry.computeVertexNormals();
      const material=mesh.material.clone();
      material.roughnessMap=material.metalnessMap=response;
      material.roughness=material.metalness=1;
      finish={geometry:paint===planter?pairedPalms(geometry):geometry,material};
      finishes.set(mesh.geometry,finish);
    }
    mesh.geometry=finish.geometry;mesh.material=finish.material;
  });
}
