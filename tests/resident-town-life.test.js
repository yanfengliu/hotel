import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulation } from '../src/sim.js';
import { updateDay } from '../src/sim-itinerary.js';
import { townDay } from '../src/town-day.js';

test('business, museum and arrival-day visits advance through distinct activities in each resident’s room and history',()=>{
  const sim=createSimulation();
  const visits=new Map();
  for(let minutes=0;minutes<760;minutes+=2) {
    const snapshot=sim.snapshot();
    for(const room of snapshot.rooms.filter(r=>r.routine?.phase==='away')) {
      const visit=visits.get(room.guestId)??{destination:room.routine.destination,activities:[],folio:room.folio};
      const history=sim.life(room.guestId);
      assert.equal(history[0].activity,room.activity);
      if(visit.activities.at(-1)?.activity!==room.activity)visit.activities.push(history[0]);
      assert.equal(room.status,'occupied');
      assert.equal(room.folio,visit.folio);
      assert(!snapshot.agents.some(a=>a.id===room.guestId));
      visits.set(room.guestId,visit);
    }
    sim.advance(2);
  }
  const at=destination=>[...visits.values()].find(v=>v.destination===destination).activities;
  const client=at('Merchant Exchange'),museum=at('Museum Quarter'),evening=at('Old Town');
  const businessActivities=client.map(e=>e.activity);
  assert.deepEqual(businessActivities,[
    'Walking to the client’s office at the Exchange','Meeting a client at the Exchange','Having lunch with a client',
    'Reviewing proposals at the Exchange','Sending follow-up notes to the client','Walking back through Merchant Exchange toward the hotel',
  ]);
  assert(museum.some(e=>e.activity.includes('museum café')));
  assert(museum.some(e=>e.activity.includes('sculpture galleries')));
  assert.notEqual(client.find(e=>e.activity.includes('lunch')).minute,museum.find(e=>e.activity.includes('lunch')).minute);
  assert(evening.length>=3 && evening.length<client.length);
  assert(evening.some(e=>e.activity.includes('town square')));
  assert(!evening.some(e=>e.activity.includes('lunch')));
});

test('a delayed conference visit uses the remaining time and a lunch already eaten at the hotel',()=>{
  const guest={number:1,speed:60,preferred:.12,room:'103',departAt:2000,meals:new Set()};
  updateDay(guest,500);
  assert.equal(guest.routine.destination,'Convention Hall');
  const full=townDay(guest,520,1005);
  const short=townDay(guest,815,860);
  for(const [agenda,start,end] of [[full,520,1005],[short,815,860]]) {
    assert.equal(agenda[0].at,start);
    assert(agenda.at(-1).at<end);
    for(let i=1;i<agenda.length;i++)assert(agenda[i-1].at<agenda[i].at);
  }
  assert(full.some(e=>e.meal));
  assert(!short.some(e=>e.meal));
  assert(short.some(e=>e.activity.includes('afternoon workshops')));
  assert(!short.some(e=>e.activity.includes('morning conference')));
  guest.meals.add('Lunch0');
  assert(!townDay(guest,740,1005).some(e=>e.meal));
});
