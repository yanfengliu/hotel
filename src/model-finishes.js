import { Color, Float32BufferAttribute, Vector3 } from 'three';

const vehicles=new Set(['executive-shuttle-minibus','parcel-delivery-van','vintage-roadster-coupe']);
const tyres=new Set(['23272c','25282a']);
const brightwork=new Set(['a4abb1','9aaba9','59676a']);
const glass=new Set(['333f49','323f4a','323e4a','3e878e']);

// The Foundry exports use a single flat finish per object. Recover the
// different surfaces from their vertex palettes without splitting the draw.
function coachwork(id,mesh){
  const geometry=mesh.geometry;
  const {color}=geometry.attributes;
  const attributes=new Float32Array(color.count*2);
  const tint=new Color();
  for(let i=0;i<color.count;i++){
    const hex=tint.fromBufferAttribute(color,i).getHexString();
    let roughness=.29,metalness=.32;
    if(tyres.has(hex)){roughness=.82;metalness=0;tint.multiplyScalar(.5);}
    else if(brightwork.has(hex)){roughness=.19;metalness=.86;}
    else if(glass.has(hex)){roughness=.095;metalness=.28;tint.set('#566569');}
    else if(id==='executive-shuttle-minibus' && tint.r>tint.b*1.5){
      roughness=.24;metalness=.72;
    } else if(id==='executive-shuttle-minibus'){
      tint.multiplyScalar(.68);
    } else if(id==='parcel-delivery-van' && hex==='dce4eb'){
      tint.set('#ccd2cf');roughness=.39;metalness=.09;
    }
    color.setXYZ(i,tint.r,tint.g,tint.b);
    attributes[2*i]=roughness;
    attributes[2*i+1]=metalness;
  }
  geometry.setAttribute('surfaceFinish',new Float32BufferAttribute(attributes,2));
  mesh.material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 surfaceFinish; varying vec2 vFinish;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vFinish=surfaceFinish;');
    shader.fragmentShader='varying vec2 vFinish;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=vFinish.x;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=vFinish.y;');
  };
  mesh.material.customProgramCacheKey=()=>'juniper-coachwork';
}

// The exported clothing, hair and coachwork have separate vertices at
// each hard seam. Blend only coincident normals on the same painted part.
// This softens small facets without changing silhouettes, skinning or contacts.
function soften(mesh,amount){
  const {position,normal,color,skinIndex}=mesh.geometry.attributes;
  if(!normal || !color)return;
  const sums=new Map(),groups=[],n=new Vector3();
  for(let i=0;i<position.count;i++){
    const key=[position.getX(i),position.getY(i),position.getZ(i),
      color.getX(i),color.getY(i),color.getZ(i),skinIndex?.getX(i)].join('/');
    if(!sums.has(key))sums.set(key,new Vector3());
    groups.push(sums.get(key).add(n.fromBufferAttribute(normal,i)));
  }
  for(const v of sums.values())v.normalize();
  for(let i=0;i<normal.count;i++){
    n.fromBufferAttribute(normal,i);
    if(n.dot(groups[i])>.32){
      n.lerp(groups[i],amount).normalize();
      normal.setXYZ(i,n.x,n.y,n.z);
    }
  }
}

export function finishModel(id,mesh) {
  if(!mesh.geometry.attributes.color)return;
  if(vehicles.has(id)){
    soften(mesh,.16);
    coachwork(id,mesh);
  }else if(mesh.isSkinnedMesh && mesh.material.name==='Matte cloth and skin'){
    soften(mesh,.55);
    mesh.material.roughness=.73;
  }
}
