import assert from 'node:assert/strict';
import * as T from 'three';
import { otherPublisherCast } from './polyfork-hotel-roles.mjs';
import { readPolyforkModel } from './polyfork-source.mjs';

const adaptation = 'Original vertex-colored body and wardrobe rebound to the Juniper House work rig, with hotel Idle and Walk clips';
export const publisherCast = {
  ...otherPublisherCast,
  'hotel-bellhop-porter': { id:'bellhop-053c4d', title:'Bellhop', sha256:'eb3c2fc7f103a6e0bf90e52afb44f8ef33ce28f94641f2675cac7cb85d218d22', modifications:adaptation,
    wardrobe:'staff service lobby porter bellhop jacket epaulettes gloves uniform' },
  'formal-dining-waiter': { id:'waiter-73dab1', title:'Waiter', sha256:'fb2b3ab4a78c2597433b68a7f914aae1d18e6f4690ee0bc5e9e3f889aaa31b24', omit:['attach-righthand-mesh'], modifications:adaptation+'; order pad replaced by the hotel serving tray',
    wardrobe:'staff service restaurant dining waiter apron serving-tray cloche uniform' },
  'lounge-mixologist-bartender': { id:'lounge-bartender-9d425a', title:'Lounge Bartender', sha256:'307e5bbe6e210573debc1907b4bc28e128a485f135c8c07edd214f8921f6b3ee', modifications:adaptation,
    wardrobe:'staff service restaurant bar bartender apron waistcoat bow-tie uniform' },
  'artisan-chef': { id:'carving-chef-102bf5', title:'Carving Chef', sha256:'c7e451105bba6d768d3b09a511950aa67f2e54b3eb7b6cb2394c218c82f216b2', omit:['attach-righthand-mesh'], modifications:adaptation+'; the handheld carving knife is omitted for stove work',
    wardrobe:'staff service restaurant kitchen chef culinary jacket neckerchief toque uniform' },
  'luxury-first-class-guest': { id:'arriving-hotel-guest-b03353', title:'Arriving Hotel Guest', sha256:'0d7df08b4791efa264b212e066f0c6a4327324e284002ba6344b2c5499d22a09', modifications:adaptation,
    wardrobe:'guest leisure lounge jacket' },
};

function targetName(name) {
  if (name.startsWith('Face_')) return 'Head';
  if (name.endsWith('ToeBase')) return name.replace('ToeBase','Foot');
  if (name==='Spine1') return 'Spine';
  if (name==='Spine2') return 'Chest';
  return name;
}

// Lower the original T-pose to the hotel rig’s neutral bind. The
// glove, cuff, sleeve and epaulette therefore move as one authored outfit.
// This height warp aligns the four long vertical segments without changing
// horizontal planes, vertex colors, or the triangle order of the source.
function rigCrown(skin) {
  const g=skin.geometry, vertex=new T.Vector3();
  let highest=-Infinity;
  for(const group of g.groups) {
    if(skin.material[group.materialIndex]?.name!=='Skin') continue;
    for(let i=group.start;i<group.start+group.count;i++) {
      const index=g.index?.getX(i)??i;
      vertex.fromBufferAttribute(g.attributes.position,index).applyMatrix4(skin.matrixWorld);
      highest=Math.max(highest,vertex.y);
    }
  }
  assert.ok(Number.isFinite(highest),'Missing hotel rig crown');
  return highest;
}

function heightMap(source, actor, crown, targetCrown) {
  const at=(name,root)=>root.getObjectByName(name).getWorldPosition(new T.Vector3()).y;
  const floor=new T.Box3().setFromObject(source,true).min.y;
  const landmarks=[[floor,0],['LeftFoot','LeftFoot'],['Hips','Hips'],['LeftArm','LeftArm'],
    ['Head','Head'],[crown,targetCrown]].map(([a,b])=>typeof a==='number'?[a,b]:[at(a,source),at(b,actor)]);
  return value=>{
    const high=landmarks.findIndex(([y])=>value<y);
    if(high<=0) return high===0?value-floor:landmarks.at(-1)[1]+value-crown;
    const [a,b]=landmarks[high-1],[c,d]=landmarks[high];
    return b+(value-a)*(d-b)/(c-a);
  };
}

// Full-length garments can conceal the publisher's underlying skin in rest
// but expose it through the cloth once seated. Keep mixed-boundary faces.
export function coveredBodyFace(piece, first, jointNames) {
  if(piece.name!=='body' || !jointNames?.length) return false;
  const {index,attributes:{skinWeight,skinIndex}}=piece.geometry;
  for(let k=0;k<3;k++) {
    const i=index?.getX(first+k)??first+k;
    let lane=0;
    for(let j=1;j<4;j++) if(skinWeight.getComponent(i,j)>skinWeight.getComponent(i,lane)) lane=j;
    const name=piece.skeleton.bones[skinIndex.getComponent(i,lane)].name;
    if(!jointNames.includes(name)) return false;
  }
  return true;
}

export async function dressWithPublisherModel(actor,spec) {
  const {scene:source}=await readPolyforkModel(spec);
  actor.updateMatrixWorld(true);source.updateMatrixWorld(true);
  const skin=actor.getObjectByProperty('isSkinnedMesh',true);
  const targetBones=skin.skeleton.bones;
  for(const [side,sign] of [['Left',1],['Right',-1]]) {
    source.getObjectByName(side+'Arm').rotation.z=-sign*(Math.PI/2-.07);
  }
  source.updateMatrixWorld(true);
  const body=source.getObjectByName('body'), pt=new T.Vector3();
  let crown=-Infinity;
  for(let i=0;i<body.geometry.attributes.position.count;i++) crown=Math.max(crown,body.getVertexPosition(i,pt).y);
  const height=heightMap(source,actor,crown,rigCrown(skin));
  // Keep the source neutral geometry together. Move the game's pivots to
  // the publisher's arm landmarks so hands, cuffs and sleeves rotate about
  // the same joints during the hotel's reach and carry poses.
  for(const side of ['Left','Right']) for(const segment of ['Arm','ForeArm','Hand']) {
    const name=side+segment, bone=actor.getObjectByName(name);
    const position=source.getObjectByName(name).getWorldPosition(new T.Vector3());
    position.y=height(position.y);
    if(segment==='Hand' && spec.handOffset){
      const [x,y,z]=spec.handOffset;
      position.add(new T.Vector3(side==='Left'?x:-x,y,z));
    }
    bone.position.copy(bone.parent.worldToLocal(position));
    bone.updateMatrixWorld(true);
  }
  skin.bind(new T.Skeleton(targetBones));
  const positions=[], colors=[], joints=[], weights=[], groups=[];
  const local=new T.Vector3();
  const inv=skin.matrixWorld.clone().invert();
  const wearables=new Map();
  for(const [name,nodes] of Object.entries(spec.wearables ?? {})) {
    let slot=actor.getObjectByName(name);
    if(!slot) {
      slot=new T.Group();
      slot.name=name;
      actor.getObjectByName(name==='ResortHat'?'Head':'Chest').add(slot);
    }
    slot.clear();
    slot.updateWorldMatrix(true,false);
    for(const node of nodes) wearables.set(node,slot);
  }
  for(const name of ['TravelPack','ResortHat']) {
    if(!spec.wearables?.[name]) actor.getObjectByName(name)?.removeFromParent();
  }
  source.traverse(piece=>{
    if (!piece.isSkinnedMesh || spec.omit?.includes(piece.name)) return;
    const g=piece.geometry, a=g.attributes;
    const mapped=piece.skeleton.bones.map(b=>targetBones.findIndex(t=>t.name===targetName(b.name)));
    assert.ok(mapped.every(i=>i>=0), 'Unmapped publisher joint');
    const slot=wearables.get(piece.name);
    const matrix=slot?slot.matrixWorld.clone().invert():inv;
    const vertex=slot?[]:positions, pigment=slot?[]:colors;
    const start=positions.length/3;
    const count=g.index?.count ?? a.position.count;
    for(let i=0;i<count;i++) {
      if(i%3===0 && coveredBodyFace(piece,i,spec.coveredBodyJoints)) {i+=2;continue;}
      const v=g.index?.getX(i) ?? i;
      piece.localToWorld(piece.getVertexPosition(v,local));
      local.y=height(local.y);
      local.applyMatrix4(matrix);
      vertex.push(local.x,local.y,local.z);
      pigment.push(a.color.getX(v),a.color.getY(v),a.color.getZ(v));
      if (!slot) for(let j=0;j<4;j++) {
        joints.push(mapped[a.skinIndex.getComponent(v,j)]);
        weights.push(a.skinWeight.getComponent(v,j));
      }
    }
    if(slot) {
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(vertex,3));
      geometry.setAttribute('color',new T.Float32BufferAttribute(pigment,3));
      geometry.computeVertexNormals();
      slot.add(new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.85,metalness:0})));
    } else groups.push({start,count:positions.length/3-start,material:piece.name==='body'?0:1});
  });
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  g.computeVertexNormals();
  for(const group of groups) g.addGroup(group.start,group.count,group.material);
  skin.geometry=g;
  skin.material=['Skin','Publisher wardrobe'].map(name=>new T.MeshStandardMaterial({name,vertexColors:true, roughness:.85,metalness:0}));
  for(const name of ['PocketClip','ChestPin']) actor.getObjectByName(name)?.removeFromParent();
  return actor;
}
