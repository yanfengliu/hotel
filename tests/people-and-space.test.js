import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Group, Vector3 } from 'three';
import { loadModels, makeModel, poseModel, releaseModel } from '../src/assets.js';
import { groundHeight } from '../src/actor-floor.js';
import { caseLocation } from '../src/baggage.js';
import { placeBicycle } from '../src/commuter-bikes.js';
import { route, stations } from '../src/layout.js';
import { createSimulation } from '../src/sim.js';
import { advancePath, person, renderPerson, send } from '../src/sim-motion.js';
import { advanceCook } from '../src/sim-kitchen-work.js';
import { applyPersonalSpace, computeSocialGaze } from '../src/sim-spatial.js';

test('people who leave can finish the day without charging the hotel or losing their diary',()=>{
  const sim=createSimulation(147,{startMinute:390});
  let firstDriver;
  for(let i=0;i<1100;i++,sim.advance(.1)){
    const d=sim.snapshot();
    firstDriver??=d.drivers.find(p=>p.role==='Motorist');
    if(firstDriver && d.departed.some(a=>a.id==='g7'))break;
  }
  assert.ok(firstDriver);
  assert.equal(sim.away('g7').location,'Hotel shuttle');
  assert.equal(sim.away('g7').name,'Alex Lin');
  assert.equal(sim.away(firstDriver.id).name,firstDriver.name);
  const copy=sim.away('g7');copy.needs.hunger=123;
  assert.notEqual(sim.away('g7').needs.hunger,123);
  const now=sim.snapshot().minute;
  const account=sim.snapshot().ledger.filter(e=>e.label.includes('Alex Lin'));
  assert.deepEqual(account.map(e=>[e.kind,e.cashChange]),[['payment',162]]);
  sim.advance(1440-now);
  const snap=sim.snapshot();
  assert.ok(!snap.rooms.some(r=>r.guestId==='g7'));
  assert.ok(!snap.agents.some(a=>a.id==='g7'));
  const history=sim.life('g7',Infinity);
  assert.ok(history.some(e=>e.activity.includes('train')));
  assert.ok(history.some(e=>e.activity==='Boarding the shuttle'));
  for(const id of [firstDriver.id,'g7']){
    const person=sim.away(id);
    assert.equal(person.phase,'Sleeping');
    assert.equal(sim.life(id)[0].activity,person.activity);
    for(const meal of ['lunch','dinner'])assert.equal(sim.life(id,Infinity).filter(e=>e.activity.includes(meal)).length,1);
    for(const key of ['hunger','thirst','fatigue','hygiene','social'])assert.ok(Number.isFinite(person.needs[key]));
  }
  assert.deepEqual(snap.ledger.filter(e=>e.label.includes('Alex Lin')),account);
  sim.advance(520);
  assert.equal(sim.away(firstDriver.id),null);
  assert.equal(sim.away('g7'),null);
  assert.equal(sim.life('g7',Infinity).length,0);
});

test('employees reserve shared workspaces on approach, including when two shifts want to tidy the lounge',()=>{
  const sim=createSimulation(429,{startMinute:2180});
  let workSeen=false;
  for(let tick=0;tick<400;tick++,sim.advance(.1)){
    const {agents,minute}=sim.snapshot({renderOnly:true});
    const reserved=new Set();
    for(const a of agents){
      if(!['toDuty','onDutyTask'].includes(a.state))continue;
      const place=a.moving?a.destination:a.station;
      assert.ok(place,a.name+' duty destination');
      assert.ok(!reserved.has(place),place+' double-booked at '+minute);
      reserved.add(place);
      if(place==='loungeAisle')workSeen=true;
    }
  }
  assert.ok(workSeen);
});

test('a porter going either way passes behind the cook without crossing the prep bench or a counter',()=>{
  for(const [from,to] of [['dining','receiving'],['receiving','dining']]){
    const routePoints=route(from,to);
    assert.ok(routePoints.some(p=>p.x===stations.kitchenLane.x && p.z===stations.kitchenLane.z));
    for(const station of ['kitchen','prepBench','dryStore','coldStore']){
      const cook=person('chef','Leo','Chef','artisan-chef',station);
      const porter=person('porter','Finn','Porter','hotel-bellhop-porter',from);
      send(porter,to,'returnStaff','Walking');
      let minimum=Infinity;
      while(porter.moving){
        advancePath(porter,.025);
        const frame=renderPerson(porter,0);
        applyPersonalSpace([cook,frame]);
        minimum=Math.min(minimum,Math.hypot(cook.x-frame.x,cook.z-frame.z));
        if(frame.x>-15.5 && frame.x<-11.7)assert.ok(frame.z>=-1.29 && frame.z<=-.25);
      }
      assert.ok(minimum>=.49,station+' clearance '+minimum);
      assert.equal(cook.x,stations[station].x);
      assert.equal(cook.z,stations[station].z);
    }
  }
});

test('opposing paths can share a doorway and private walls interrupt ambient gaze',()=>{
  for(const door of ['hallDoor','entry','kitchenPass','laundryDoor','serviceDoor']) {
    const walkers=[0,Math.PI].map((facing,id)=>({...stations[door],facing,id,moving:true}));
    applyPersonalSpace(walkers);
    assert.ok(Math.abs(walkers[0].x-walkers[1].x)>.5);
    for(const p of walkers)assert.ok(Math.abs(p.x-stations[door].x)<=.31);
  }
  const clerk=person('clerk','Avery','Receptionist','front-desk-receptionist','reception');
  const resident=person('r','Jules','Guest','backpacker-traveller','room105Hall');
  computeSocialGaze([clerk,resident]);
  assert.equal(clerk.gazeAt,undefined);
  Object.assign(resident,stations.desk);
  computeSocialGaze([clerk,resident]);
  assert.equal(clerk.gazeAt.x,resident.x);
});

test('a reserved ticket waits at the bar for an occupied shelf, then resumes without a duplicate pick',()=>{
  const bar=person('bar','Rafael','Bartender','lounge-mixologist-bartender','bar');
  const chef=person('chef','Priya','Chef','artisan-chef','dryStore');
  Object.assign(chef,{onSite:true,state:'stockShelves'});
  const order={id:7,dish:'fizz',kind:'Bar',status:'Mixing',reservation:[{store:'dry',picked:false}]};
  const s={employees:[bar,chef],orders:[order]};
  Object.assign(bar,{state:'gatherIngredient',task:7,remaining:0});
  advanceCook(s,bar,true);
  assert.equal(bar.state,'waitForStore');
  assert.equal(bar.station,'bar');
  assert.equal(order.reservation[0].picked,false);
  send(chef,'kitchen','returnStaff','Returning to the stove');
  advanceCook(s,bar,true);
  assert.equal(bar.dest,'dryStore');
  assert.equal(bar.state,'fetchIngredient');
  assert.equal(bar.task,7);
});

test('at each cleaning stop the worker reaches the work pose between ticks without advancing the job',()=>{
  for(const [state,place] of [['toMakeBed','Bed'],['toInspectRoom',''],['toCleanBath','Bath']]){
    const worker=person('a','Emilia','Housekeeper','housekeeping-attendant','room107Aisle');
    send(worker,'room107'+place,state,'Walking');
    const frame=renderPerson(worker,.09);
    assert.equal(frame.moving,false);
    assert.equal(frame.pose,'work');
    assert.equal(frame.facing,stations['room107'+place].facing);
    assert.equal(worker.moving,true);
  }
});

test('one case per occupied room, every worker can look back to handover after a busy shift',()=>{
  const sim=createSimulation(147,{startMinute:390});
  const custodians=new Set();
  for(let i=0;i<5000;i++,sim.advance(.1)){
    const d=sim.snapshot({renderOnly:true});
    const owner=d.agents.find(a=>a.bellCart==='loaded')?.luggageFor;
    for(const room of d.rooms.filter(r=>r.guestId)){
      const g=d.agents.find(a=>a.id===room.guestId);
      const place=caseLocation(g,owner);
      if(g?.state==='queue' && g.luggage!=='self')assert.equal(place,'guest');
      if(room.guestId===owner)assert.equal(place,'cart');
      custodians.add(place);
    }
  }
  assert.deepEqual(custodians,new Set(['desk','cart','guest','suite']));
  for(const worker of sim.snapshot().staff)assert.equal(sim.life(worker.id,Infinity).at(-1).minute,390);
  assert.ok(sim.life('server',Infinity).length>400);
});

test('all three commuters walk their bicycles by the near handlebar with tyres at pavement level',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(new URL('../public/'+url.slice(2),import.meta.url))));
  const models=['artisan-chef','hotel-bellhop-porter','formal-dining-waiter'];
  await loadModels([...models,'city-bicycle-5b67d1']);
  const bike=new Group();
  for(const id of models){
    const actor=makeModel(id,{height:1.70});
    const context={walkingBike:true,x:-32,z:10.7,facing:Math.PI/2,state:'arrivingStaff',moving:true};
    actor.position.set(context.x,groundHeight(context.x,context.z),context.z);
    actor.rotation.y=context.facing;
    placeBicycle(bike,0,context);
    assert.ok(bike.visible);
    assert.equal(bike.position.y,groundHeight(bike.position.x,bike.position.z));
    const grip=bike.localToWorld(new Vector3(.282,.994,.265));
    for(let t=0;t<1;t+=.05){
      poseModel(actor,'walk',t,context);
      const palm=actor.getObjectByName('RightHand').localToWorld(new Vector3(0,-.065,.007));
      assert.ok(palm.distanceTo(grip)<.045,id+' misses handlebar by '+palm.distanceTo(grip));
    }
    placeBicycle(bike,1,{bikeParked:true});
    assert.ok(bike.visible && bike.position.x===-17.12);
    releaseModel(actor);
  }
});
