import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Color, Matrix4, Raycaster, Scene, Vector3 } from 'three';
import { createArchitecture } from '../src/world-architecture.js';
import { makeGuestDoors } from '../src/world-doors.js';
import { rooms, stations } from '../src/layout.js';
import { groundHeight } from '../src/actor-floor.js';
import { getSuiteLayout } from '../src/suite-design.js';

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

function solidBoxes(house){
  const boxes=[],matrix=new Matrix4(),color=new Color();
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
      assert.ok(box.max.y-box.min.y>tolerance,'zero-height solid at '+box.min.toArray());
      if(mesh.instanceColor)mesh.getColorAt(i,color);else color.copy(mesh.material.color);
      box.name='#'+color.getHexString()+' '+box.min.toArray().map(x=>x.toFixed(2)).join(',');
      boxes.push(box);
    }
  }
  return boxes;
}

function checkJoints(boxes){
  const hits=axes.flatMap(axis=>[...conflicts(boxes,axis,'min'),...conflicts(boxes,axis,'max')]);
  assert.equal(hits.length,0,hits.slice(0,6).join('\n'));
}

test('architectural finishes meet without competing faces at exposed ends and corners',t=>{
  const house=buildHouse(t),boxes=solidBoxes(house);
  const ends=[[-12.02,.58],[-10.6,.58],...rooms.flatMap(r=>[[r.x-1.36,-5.15],[r.x-.06,-5.15]])];
  for(const [x,z] of ends){
    for(const y of [.04,.11,.20,.25,.36,.58,.952,1.01]){
      const point=new Vector3(x,y,z);
      const faces=boxes.filter(b=>b.distanceToPoint(point)<tolerance);
      assert.equal(faces.length,1,'finish at '+point.toArray()+' '+faces.map(b=>b.name));
    }
  }
  checkJoints(boxes);
  const doors=makeGuestDoors(house);
  checkJoints(solidBoxes(house));
  const marks=['entry','hallDoor','serviceDoor','laundryDoor','kitchenExit',...rooms.map(r=>'room'+r.id+'Door')];
  doors(marks.map(id=>stations[id]),0,true);
  checkJoints(solidBoxes(house));
});

test('each wall end meets the actual profile across a change of height, including the cornice',t=>{
  const boxes=solidBoxes(buildHouse(t));
  // Trace both halves of each incoming wall from the crossing to its core.
  // Each change of material on either wall starts a new test interval.
  const joints=[
    [-10.25,.58,-1,0,1.06],[-16,.58,1,0,.72],[-10.25,-2.55,0,1,.97],
    [-16,-2.55,1,0,.97],[16,-2.55,-1,0,.76],[-4.1,-2.55,0,1,.57],
    [8.4,-2.55,0,1,1.05],[8.4,.81,1,0,1.05],[16,.81,-1,0,.76],
    [-16,-5.15,1,0,1.06],[16,-5.15,-1,0,1.06],
    ...rooms.flatMap(r=>[
      [r.x+.96,-5.15,0,-1,1.06],[r.x+.96,-9.1,1,0,1.06],[r.x+2,-9.1,-1,0,1.06],
      ...(r.id==='101'?[]:[[r.x-2,-5.15,0,-1,1.06]]),
    ]),
  ];
  for(const [x,z,dx,dz,h] of joints){
    const near=boxes.filter(b=>b.min.x<x+.16 && b.max.x>x-.16 && b.min.z<z+.16 && b.max.z>z-.16);
    const levels=[.03,h,...near.flatMap(b=>[b.min.y,b.max.y]).filter(y=>y>.03 && y<h)].sort((a,b)=>a-b);
    for(let i=1;i<levels.length;i++){
      if(levels[i]-levels[i-1]<tolerance)continue;
      const y=(levels[i]+levels[i-1])/2;
      for(const side of [-.05,.05]){
        const origin=new Vector3(x+side*dz,y,z+side*dx);
        const along=dx?'x':'z',across=dx?'z':'x';
        const pieces=near.filter(b=>b.min.y<y && b.max.y>y && b.min[across]<origin[across] && b.max[across]>origin[across])
          .map(b=>[b.min[along],b.max[along]].map(edge=>(edge-origin[along])*(dx||dz)).sort((a,b)=>a-b))
          .filter(([a,b])=>b>tolerance && a<.14).sort(([a],[b])=>a-b);
        let end=0;
        for(const [a,b] of pieces){
          if(end>0)assert.ok(Math.abs(a-end)<tolerance,'joint at '+origin.toArray()+' misses by '+(a-end));
          else assert.ok(a<tolerance,'open corner at '+origin.toArray());
          end=b;
        }
        assert.ok(end>=.14,'missing wall at '+origin.toArray());
      }
    }
  }
});

test('the lobby sill supports the full depth of both jambs and matches footsteps through the entrance',t=>{
  const house=buildHouse(t),frames=new Scene();
  makeGuestDoors(frames);
  const uprights=solidBoxes(frames).filter(b=>b.max.y>2 && b.min.y<.2 && b.min.z>7.4 && b.max.z<7.7);
  const jambs=uprights.filter(b=>Math.abs(b.min.x+b.max.x)/2>.85);
  const stiles=uprights.filter(b=>!jambs.includes(b));
  assert.equal(jambs.length,8);
  assert.equal(stiles.length,4);
  const down=new Vector3(0,-1,0);
  function surface(x,z,objects=house.children){
    const ray=new Raycaster(new Vector3(x,.16,z),down);
    return ray.intersectObjects(objects).find(hit=>hit.object.material.colorWrite)?.point.y;
  }
  for(const b of jambs){
    for(const x of [b.min.x+.001,(b.min.x+b.max.x)/2,b.max.x-.001]){
      for(const z of [b.min.z+.001,b.max.z-.001]){
        const gap=b.min.y-surface(x,z);
        assert.ok(Math.abs(gap)<tolerance,'unsupported jamb at '+[x,z]+' by '+gap);
      }
    }
  }
  for(const b of stiles){
    const clearance=b.min.y-surface((b.min.x+b.max.x)/2,7.55);
    assert.ok(clearance>.005 && clearance<.02,'door should clear the sill by a small margin');
  }
  for(const x of [-.72,0,.72]){
    for(const z of [7.689,7.69,7.691]){
      assert.ok(Math.abs(surface(x,z)-.027)<tolerance && Math.abs(groundHeight(x,z)-.027)<tolerance,'gap at sill to apron seam '+z);
    }
    for(let i=0;i<=180;i++){
      const z=7.381+i*.01;
      assert.ok(Math.abs(groundHeight(x,z)-surface(x,z))<.0005,'feet at '+[x,z]);
    }
  }
  // The centre grout line runs directly under the street edge of the mat.
  for(const x of [-1.305,-1.26,-.72,0,.72,1.26,1.305]){
    for(const z of [7.86,8.16,8.48,9.04,9.08,9.10,9.11,9.5]){
      assert.ok(Math.abs(groundHeight(x,z)-surface(x,z))<.0005,'mat at '+[x,z]);
    }
  }
  // The first row includes a planted tree pit. Measure the stone beneath
  // its rim there, then the complete scene along the public walking route.
  const paving=house.children.filter(o=>o.name!=='Grounds · disk');
  for(let x=-16;x<=16;x+=2){
    assert.ok(Math.abs(surface(x,9.4,paving)-groundHeight(x,9.4))<tolerance,'paver above grade at '+x);
    assert.ok(Math.abs(surface(x,10.85)-groundHeight(x,10.85))<tolerance,'public walk at '+x);
    assert.ok(Math.abs(surface(x,17.58)+.04965)<tolerance,'opposite paving at '+x);
  }
});

test('the bedroom carpets clear both the en-suite walls and the pocket door frames',t=>{
  const house=buildHouse(t);
  makeGuestDoors(house);
  const boxes=solidBoxes(house);
  for(const r of rooms){
    const {x,z,width,length}=getSuiteLayout(r).rug;
    const rug=new Box3(new Vector3(x-width/2,.04,z-length/2),new Vector3(x+width/2,.05,z+length/2));
    const obstacles=boxes.filter(b=>b.max.y>.06 && b.intersectsBox(rug));
    assert.equal(obstacles.length,0,r.id+' carpet crosses '+obstacles.map(b=>b.name));
  }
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
  const marks=['hallDoor','serviceDoor','laundryDoor','kitchenPass',...rooms.flatMap(r=>['room'+r.id+'Door','room'+r.id+'Bath'])]
    .map(id=>({id,...stations[id]}));
  for(const r of rooms){
    marks.push({id:r.id+' sill',x:r.x-.71,z:-5.15});
    marks.push({id:r.id+' pocket',x:r.x+.96,z:-6.84,vertical:true});
  }
  for(const {x,z,id,vertical} of marks){
    for(const offset of [-.04,-.01,.01,.04]){
      const u=vertical?x+offset:x,v=vertical?z:z+offset;
      const hit=new Raycaster(new Vector3(u,.15,v),down).intersectObjects(floors)[0];
      assert.ok(hit && Math.abs(hit.point.y-groundHeight(u,v))<.0001,id+' feet at '+[u,v]);
    }
  }
});
