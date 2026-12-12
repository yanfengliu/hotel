import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { actorPose, loadModels, makeModel, poseModel, releaseModel } from '../src/assets.js';
import { rooms, stations } from '../src/layout.js';
import { makeGuestDoors } from '../src/world-doors.js';
import { createSimulation } from '../src/sim.js';

function doors(){
  const house=new Group(),animate=makeGuestDoors(house);
  function update(people,dt=0){
    animate(people,dt,!dt);
    house.updateMatrixWorld(true);
    return animate.state();
  }
  // Only actual visible frames, leaves and glazing can block a line of sight.
  // Sun-only geometry used to make a one-metre door pass head-height checks.
  function probe(mark,height,offset=0,from=1,distance=.28){
    const {x,z,vertical}=mark;
    const normal=vertical?new Vector3(1,0,0):new Vector3(0,0,1);
    const start=new Vector3(x+(vertical?0:offset),height,z+(vertical?offset:0));
    start.addScaledVector(normal,distance*from);
    return new Raycaster(start,normal.multiplyScalar(-from),.001,2*distance)
      .intersectObject(house).filter(h=>h.object.visible && h.object.material.visible && h.object.material.colorWrite && h.object.material.opacity>0);
  }
  return {probe,update};
}

const suites=rooms.map(r=>({id:r.id,x:r.x-.71,z:-5.15,half:.65}));
const pockets=rooms.map(r=>({id:r.id+' bathroom',x:r.x+.96,z:-6.84,vertical:true,half:.47}));
const main=[
  {id:'front entrance',x:0,z:7.55,half:.93},
  {id:'hall',x:0,z:-2.55,half:.78},
  {id:'service',x:-11.3,z:-2.55,half:.75},
  {id:'laundry',x:9.26,z:-2.55,half:.78},
  {id:'receiving',x:-16,z:-1.215,vertical:true,half:.725},
];
const washing=(r)=>({...stations['room'+r.id+'Bath'],station:'room'+r.id+'Bath',state:'washingUp',role:'Guest'});

test('all doors have visible head-height leaves, jambs and a lintel on both sides',()=>{
  const {probe,update}=doors();
  update(rooms.map(washing));
  for(const mark of [...suites,...main,...pockets]){
    for(const side of [-1,1]){
      for(const h of [.16,.92,1.65,2.07]){
        for(const u of [-.24,.24])assert.ok(probe(mark,h,u,side).length,mark.id+' missing leaf at '+h);
      }
      assert.ok(probe(mark,1.87,side*(mark.half-.02),side).length,mark.id+' jamb');
      assert.ok(probe(mark,mark.id==='front entrance'?2.24:2.14,.04,side).length,mark.id+' lintel');
    }
  }
});

test('the whole body and carried load fit through open doors and a pocket door retracts flush',()=>{
  const {probe,update}=doors();
  for(const mark of [...suites,...main,...pockets]){
    update([{x:mark.x,z:mark.z,moving:true}]);
    for(const h of [.18,.96,1.05,1.55,2.03]){
      for(const u of [-.36,0,.36]){
        const hits=probe(mark,h,u,1,.81);
        assert.equal(hits.length,0,mark.id+' blocked by '+hits[0]?.object.name+' at '+[h,u]);
      }
    }
  }
  update([]);
  for(const b of pockets)assert.equal(probe(b,1.2,.41).length,0,b.id+' stored leaf');
});

test('a server waits clear of the closed door until the resident answers, then completes the exchange',async t=>{
  const sim=createSimulation(),{update}=doors();
  assert.ok(sim.requestRoomService().ok);
  const door=suites[0],seen=new Set();
  let waiting;
  for(let i=0;i<34*10;i++){
    sim.advance(.1);
    const {agents,service}=sim.snapshot();
    const worker=agents.find(a=>a.id==='server');
    const guest=agents.find(a=>a.room==='101' && a.role==='Guest');
    const swing=update(agents).guest[0];
    if(worker.state==='serve' && !worker.moving && guest?.state==='answerDoor' && guest.moving){
      seen.add('knock');
      waiting??={...worker,serviceOrder:service.orders.find(o=>o.id===worker.ticket)};
      assert.ok(worker.z-door.z>=.70,'tray must clear the closed door');
      assert.equal(swing,0);
    }
    if(worker.state==='handoff' && worker.station==='room101Door'){
      seen.add('receive');
      assert.equal(guest.state,'receivingTray');
      assert.ok(swing>1.4);
    }
    if(seen.has('receive') && worker.z>door.z+1.3 && guest.state==='eating'){
      assert.equal(swing,0);
      seen.add('closed');break;
    }
  }
  assert.deepEqual([...seen],['knock','receive','closed']);

  // The covered tray extends beyond the walker's collision volume.
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(new URL('../public/'+url.slice(2),import.meta.url))));
  await loadModels([waiting.model]);
  const server=makeModel(waiting.model,{height:1.706});
  server.position.set(waiting.x,.014,waiting.z);
  server.rotation.y=waiting.facing;
  for(const phase of [0,.25,.5,.75]){
    poseModel(server,actorPose(waiting),phase,waiting);
    server.updateMatrixWorld(true);
    assert.equal(server.getObjectByName('ServingTray').scale.x,1);
    assert.ok(new Box3().setFromObject(server,true).min.z>door.z+.11,'covered tray clips the door or handle');
  }
  releaseModel(server);
});
