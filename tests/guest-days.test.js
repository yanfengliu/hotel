import assert from 'node:assert/strict';
import test from 'node:test';
import { createSimulation } from '../src/sim.js';
import { stations } from '../src/layout.js';
import { updateDay } from '../src/sim-itinerary.js';

const start=390;
const roomFor=(snapshot,id)=>snapshot.rooms.find(room=>room.guestId===id);
const personFor=(snapshot,id)=>snapshot.agents.find(person=>person.id===id);
const advanceTo=(sim,t)=>{sim.advance(t-sim.snapshot().minute);return sim.snapshot();};

test('residents spend a substantial part of their day in town under the same room booking',()=>{
  const sim=createSimulation(147,{startMinute:start}), trips=new Map();
  for (let minute=start;minute<1320;minute+=.5) {
    const snapshot=advanceTo(sim,minute);
    for (const room of snapshot.rooms.filter(r=>r.routine)) {
      const {phase,purpose,destination,departAt,returnAt}=room.routine;
      const person=personFor(snapshot,room.guestId);
      if (phase==='away') {
        assert.equal(person,undefined,'A guest in town must leave the rendered property');
        assert.equal(room.status,'occupied');
        assert.ok(!snapshot.service.orders.some(o=>o.room===room.id),'No open ticket for an absent guest');
      } else assert.ok(person,'An on-site resident must be visible');
      if (phase==='outbound' && !trips.has(room.guestId)) {
        trips.set(room.guestId,{id:room.guestId,room:room.id,purpose,destination,departAt,returnAt,
          folio:room.folio,activities:new Set(),phases:[],minutesAway:0});
      }
      const trip=trips.get(room.guestId);
      if (!trip || trip.phases.at(-1)==='complete') continue;
      assert.equal(room.id,trip.room);
      if (trip.phases.at(-1)!==phase) trip.phases.push(phase);
      if (phase==='away') { trip.minutesAway+=.5;trip.activities.add(room.activity);assert.equal(room.folio,trip.folio); }
      if (phase==='complete') assert.ok(Math.abs(minute-trip.returnAt)<1,'Return estimate reaches the lobby');
    }
  }
  assert.ok(trips.size>=5);
  assert.deepEqual(new Set([...trips.values()].map(t=>t.purpose)),new Set(['Business','Leisure']));
  assert.ok(new Set([...trips.values()].map(t=>t.destination)).size>=4);
  for (const trip of trips.values()) {
    assert.deepEqual(trip.phases,['outbound','away','returning','complete'],trip.id);
    assert.ok(trip.minutesAway>=45 && trip.activities.size>=2,trip.id+' spent time doing different things in town');
  }
  assert.ok([...trips.values()].filter(t=>t.minutesAway>=180).length>=4);
});

test('a guest walks to the edge of town and back through the entrance with no offsite avatar or reception queue',()=>{
  const sim=createSimulation(147,{startMinute:490});
  const guest=sim.snapshot().rooms.find(r=>r.routine?.phase==='planned' && r.routine?.purpose==='Business' && r.routine.departAt<600);
  const {guestId}=guest;
  advanceTo(sim,guest.routine.departAt-1);
  const frontage={outbound:[],returning:[]};
  let lastPoint,firstReturn,previous,trip,folioAtDeparture;
  for(let s=sim.snapshot();s.minute<=guest.routine.returnAt+1;s=sim.snapshot()){
    const r=roomFor(s,guestId), p=personFor(s,guestId);
    const phase=r.routine.phase;
    if(phase==='outbound')folioAtDeparture??=r.folio;
    if(phase==='away' && previous==='outbound') {
      assert.ok(Math.abs(lastPoint.x)>148);
      assert.equal(p,undefined);
      trip=r.routine;advanceTo(sim,trip.returnAt-8);previous='away';continue;
    }
    if(phase==='returning' && previous==='away')firstReturn=p;
    if(phase==='complete')break;
    if(frontage[phase] && p){frontage[phase].push(p);lastPoint=p;}
    previous=phase;sim.advance(.05);
  }
  assert.ok(Math.abs(firstReturn.x)>148 && Math.sign(firstReturn.x)===Math.sign(stations.townEast.x));
  for(const samples of Object.values(frontage)) {
    for(const place of ['lobby','entry'])assert.ok(samples.some(p=>Math.hypot(p.x-stations[place].x,p.z-stations[place].z)<2.1),place);
  }
  const end=sim.snapshot(),room=roomFor(end,guestId);
  assert.equal(room.routine.phase,'complete');assert.equal(room.folio,folioAtDeparture);assert.ok(!end.reservationQueue.includes(guest.guest));
  const entries=end.events.filter(e=>e.type==='guest' && e.text.startsWith(guest.guest+' '));
  assert.equal(entries.filter(e=>e.text.includes('returned')).length,1);
});

test('plans follow the length of a stay, vary by day and leave time for check-in and checkout',()=>{
  const g={number:2,preferred:.4,room:'101',departAt:3*1440+590,checkedInAt:960};
  updateDay(g,960);
  assert.ok(g.routine.departAt>=g.checkedInAt+28);
  assert.equal(g.routine.destination,'Old Town');
  updateDay(g,1440+420);const second={...g.routine};
  updateDay(g,2*1440+420);
  assert.equal(g.routine.purpose,second.purpose);
  assert.notEqual(g.routine.destination,second.destination);
  assert.notEqual(g.routine.departAt%1440,second.departAt%1440);
  updateDay(g,g.departAt-80);assert.equal(g.routine.phase,'checkout');assert.equal(g.routine.destination,null);
  const late={...g,checkedInAt:1270,routine:null};
  updateDay(late,1270);assert.equal(late.routine.phase,'settling');
});

test('fixed-step replay reproduces a stay when advancing straight through an outing',()=>{
  const a=createSimulation(202),b=createSimulation(202);
  for(let step=0;step<53;step++)a.advance(41.3);
  b.advance(53*41.3);
  const sa=a.snapshot(),sb=b.snapshot();
  assert.deepEqual(sa.rooms,sb.rooms);
  assert.deepEqual(sa.ledger,sb.ledger);
  assert.deepEqual(sa.events,sb.events);
  assert.deepEqual(sa.agents.map(p=>[p.id,p.station,p.activity]),sb.agents.map(p=>[p.id,p.station,p.activity]));
});
