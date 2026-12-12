import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Color, Matrix4, Raycaster, Scene, Vector3 } from 'three';
import { createArchitecture } from '../src/world-architecture.js';
import { rooms, stations } from '../src/layout.js';
import { groundHeight } from '../src/actor-floor.js';

function buildHouse(t) {
  globalThis.document={createElement:()=>({getContext:()=>({})})};
  t.after(()=>{delete globalThis.document;});
  const house=createArchitecture(new Scene());
  house.updateMatrixWorld(true);
  return house;
}

// Compare the actual GPU instance transforms. Touching edges and opposing
// faces which meet inside a joint do not compete for a visible pixel.
const axes=['x','y','z'];
const tolerance=.00005;
function conflicts(boxes,normal,side){
  const others=axes.filter(axis=>axis!==normal);
  const hits=[];
  boxes.sort((a,b)=>a[side][normal]-b[side][normal]);
  for(let i=0;i<boxes.length;i++){
    const a=boxes[i],depth=a[side][normal];
    for(let j=i+1;j<boxes.length && boxes[j][side][normal]-depth<tolerance;j++){
      const b=boxes[j];
      if(!others.every(axis=>Math.min(a.max[axis],b.max[axis])-Math.max(a.min[axis],b.min[axis])>tolerance))continue;
      hits.push(a.name+' and '+b.name+' at '+normal+'='+depth.toFixed(4));
    }
  }
  return hits;
}

test('architectural finishes meet without competing faces at exposed ends and corners',t=>{
  const house=buildHouse(t),boxes=[],matrix=new Matrix4(),color=new Color();
  for(const mesh of house.children){
    if(!mesh.isInstancedMesh || mesh.geometry.type!=='BoxGeometry' || !mesh.material.isMeshStandardMaterial)continue;
    if(!mesh.material.colorWrite || !mesh.material.depthWrite)continue;
    mesh.geometry.computeBoundingBox();
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);
      // The arched window mouldings are not rectangular in world space.
      if(matrix.elements.slice(0,3).filter(n=>Math.abs(n)>.000001).length!==1)continue;
      const box=mesh.geometry.boundingBox.clone().applyMatrix4(matrix);
      if(box.max.y<=.014 || box.min.z>9.5)continue;
      if(mesh.instanceColor)mesh.getColorAt(i,color);else color.copy(mesh.material.color);
      box.name='#'+color.getHexString()+' '+box.min.toArray().map(x=>x.toFixed(2)).join(',');
      boxes.push(box);
    }
  }
  const ends=[[-12.02,.58],[-10.6,.58],...rooms.flatMap(r=>[[r.x-1.36,-5.15],[r.x-.06,-5.15]])];
  for(const [x,z] of ends){
    for(const y of [.04,.11,.20,.25,.36,.58]){
      const point=new Vector3(x,y,z);
      const faces=boxes.filter(b=>b.distanceToPoint(point)<tolerance);
      assert.equal(faces.length,1,'finish at '+point.toArray()+' '+faces.map(b=>b.name));
    }
  }
  const hits=axes.flatMap(axis=>[...conflicts(boxes,axis,'min'),...conflicts(boxes,axis,'max')]);
  assert.equal(hits.length,0,hits.slice(0,6).join('\n'));
});

test('floors give every doorway a continuous surface without coplanar material overlap',t=>{
  const house=buildHouse(t),quads=[];
  const floors=house.children.filter(o=>o.name.startsWith('Floor · '));
  const point=new Vector3();
  for(const mesh of floors){
    const position=mesh.geometry.getAttribute('position');
    for(let i=0;i<position.count;i+=4){
      const box=new Box3();
      for(let j=0;j<4;j++)box.expandByPoint(point.fromBufferAttribute(position,i+j));
      box.name=mesh.name;
      quads.push(box);
    }
  }
  const hits=conflicts(quads,'y','max');
  assert.equal(hits.length,0,hits.slice(0,6).join('\n'));
  const down=new Vector3(0,-1,0);
  const marks=['hallDoor','serviceDoor','laundryDoor','kitchenPass',...rooms.flatMap(r=>['room'+r.id+'Door','room'+r.id+'Bath'])];
  for(const id of marks){
    const {x,z}=stations[id];
    for(const offset of [-.04,-.01,.01,.04]){
      const hit=new Raycaster(new Vector3(x,.15,z+offset),down).intersectObjects(floors)[0];
      assert.ok(hit && Math.abs(hit.point.y-groundHeight(x,z+offset))<.0001,id+' feet at '+(z+offset));
    }
  }
});
