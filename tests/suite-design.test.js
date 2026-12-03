import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { before, test } from 'node:test';
import { Group, Raycaster, Vector3 } from 'three';
import { actorElevation, groundHeight } from '../src/actor-floor.js';
import { loadModels, makeModel, poseModel, releaseModel } from '../src/assets.js';
import { rooms, stations } from '../src/layout.js';
import { dishModels } from '../src/dining-menu.js';
import { getSuiteLayout, suiteDesigns } from '../src/suite-design.js';
import { createArchitecture, furnishings } from '../src/world-architecture.js';

const furniture=furnishings(), down=new Vector3(0,-1,0);
const guests=['summer-resort-vacationer','business-flyer','formal-evening-gala-guest','luxury-first-class-guest','backpacker-traveller'];
const vaseTable='travertine-coffee-table', desk='modern-writing-desk';
const probe=(object,x,z,y)=>new Raycaster(new Vector3(x,y,z),down).intersectObject(object)[0]?.point.y;
const near=(a,b,tol,what)=>assert.ok(Math.abs(a-b)<=tol,what+' ('+a+' vs '+b+')');

async function catalogAssets(ids){
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async path=>new Response(await readFile(new URL('../public/'+path.slice(2),import.meta.url)));
  try { await loadModels(ids); }
  finally {globalThis.fetch=originalFetch;}
}
before(()=>catalogAssets([...new Set(furniture.filter(p=>p.suite).map(p=>p.id)),...guests]));

function place(p){
  const mesh=makeModel(p.id,p);
  mesh.position.set(p.x,p.y||.032,p.z);mesh.rotation.y=p.ry;mesh.updateMatrixWorld(true);
  return mesh;
}

test('each suite has a distinct arrangement of original furniture and the rooms offer different supported layouts',()=>{
  const sets=rooms.map(room=>furniture.filter(p=>p.suite===room.id));
  const bedIds=new Set(),bedSides=new Set(),nooks=new Set(),carpetSizes=new Set();
  for(const [i,props] of sets.entries()){
    const room=rooms[i],bed=props.find(p=>p.id.endsWith('-bed'));
    bedIds.add(bed.id);bedSides.add(Math.sign(bed.x-room.x));
    const chair=props.find(p=>p.id==='folding-teak-bistro-chair'),table=props.find(p=>p.id===desk||p.id===vaseTable);
    nooks.add([table.id,chair.ry].join());
    const {rug}=getSuiteLayout(room);carpetSizes.add([rug.width,rug.length].join());
    const mattress=place(bed),fabric=mattress.getObjectByProperty('isMesh',true);
    assert(fabric.material.map?.isDataTexture && fabric.geometry.hasAttribute('uv'),room.id+' dressed catalog bed');
  }
  assert.equal(new Set(sets.map(set=>set.map(p=>p.id).sort().join())).size,rooms.length);
  assert.equal(new Set(Object.values(suiteDesigns).map(d=>d.name)).size,rooms.length);
  assert.ok(bedIds.size>=3 && bedSides.size===2 && nooks.size>=3 && carpetSizes.size>=3);
  assert.ok(sets.some(ps=>ps.some(p=>p.id==='freestanding-soaking-tub')) && sets.some(ps=>ps.some(p=>p.id==='walk-in-rain-shower')));
});

test('rear windows are actual openings and simulated floor heights follow the placed rugs',t=>{
  globalThis.document={createElement:()=>({getContext:()=>({})})};
  t.after(()=>{delete globalThis.document;});
  const shell=createArchitecture(new Group());shell.updateMatrixWorld(true);
  const back=new Vector3(0,0,-1);
  for(const room of rooms){
    const d=suiteDesigns[room.id],cx=room.x+d.side*(d.window==='arched'?.64:.41);
    function castAt(x){return new Raycaster(new Vector3(x,1.88,-11.59),back,.04,.65).intersectObject(shell);}
    assert.equal(castAt(cx+.19).length,0,room.id+' window must see through to landscape');
    assert.ok(castAt(room.x+1.79).length>0,room.id+' wall next to window');
    const {rug}=getSuiteLayout(room);
    for(const [dx,dz] of [[0,0],[rug.width/2-.16,.13],[.10,rug.length/2-.084],[.10,-rug.length/2+.038]]) {
      const x=rug.x+dx,z=rug.z+dz;
      near(probe(shell,x,z,.11),groundHeight(x,z),.001,room.id+' rug surface '+dx+','+dz);
    }
  }
});

test('sleeping guests rest their backs on the duvet and heads on the pillow in each bed style',()=>{
  for(const [i,room] of rooms.entries()){
    const spec=furniture.find(p=>p.suite===room.id&&p.id.endsWith('-bed'));
    const bed=place(spec),station='room'+room.id+'Bed',marker=stations[station];
    const ctx={pose:'sleep',state:'sleep',station,y:marker.y};
    // Exercise the shared body and different hairstyles on all three beds,
    // then one guest in each remaining room, including the mirrored layouts.
    for(const id of i<3?guests:[guests[i%guests.length]])for(const height of i<3?[1.66,1.729]:[1.66+(i%4)*.023]){
      const guest=makeModel(id,{height});
      guest.position.set(marker.sleepAt.x,actorElevation(ctx),marker.sleepAt.z);
      poseModel(guest,'sleep',0,ctx);guest.updateMatrixWorld(true);
      const skin=guest.getObjectByProperty('isSkinnedMesh',true),v=new Vector3(),a=skin.geometry.attributes;
      let headGap=Infinity,backGap=Infinity;
      for(let j=0;j<a.position.count;j++){
        const name=skin.skeleton.bones[a.skinIndex.getX(j)].name;
        if(!['Head','Spine','Chest'].includes(name))continue;
        skin.getVertexPosition(j,v).applyMatrix4(skin.matrixWorld);
        const gap=v.y-probe(bed,v.x,v.z,1.07);
        if(name==='Head')headGap=Math.min(headGap,gap);else backGap=Math.min(backGap,gap);
      }
      near(headGap,0,.040,room.id+' '+id+' head on pillow');
      near(backGap,0,.025,room.id+' '+id+' torso on duvet');
      releaseModel(guest);
    }
  }
});

test('every room meal clears the desk furnishings and is supported out to the edge of its plate and glass',async()=>{
  await catalogAssets(dishModels);
  for(const room of rooms){
    const props=furniture.filter(p=>p.suite===room.id);
    const table=place(props.find(p=>p.id===desk||p.id===vaseTable));
    const station='room'+room.id+'Chair',chair=stations[station];
    const person=makeModel('summer-resort-vacationer',{height:1.706});
    const ctx={...chair,room:room.id,station,pose:'sit',state:'eating',meal:{kind:'Room service',dish:'roast',progress:.35}};
    person.position.set(chair.x,actorElevation(ctx),chair.z);person.rotation.y=chair.facing;
    let glass;
    for(let second=0;second<24;second++){
      poseModel(person,'sit',second,ctx);
      glass=person.getObjectByName('stemmed-flute');
      if(glass.rotation.x===0)break;
    }
    assert.ok(glass.rotation.x===0,'the glass returns to its place');
    person.updateMatrixWorld(true);
    for(const [vessel,radius] of [[glass,table.name===desk?.05:.074],[person.getObjectByName('silver-room-service-cloche'),.17]]){
      const center=vessel.getWorldPosition(new Vector3());
      for(let j=0;j<=2;j++)for(let i=0;i<20;i++){
        const t=i*Math.PI/10;
        const top=probe(table,center.x+radius*j/2*Math.cos(t),center.z+radius*j/2*Math.sin(t),1.19);
        near(center.y,top,.002,room.id+' support under '+vessel.name);
      }
    }
    releaseModel(person);
  }
});
