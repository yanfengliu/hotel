import assert from 'node:assert/strict';
import test from 'node:test';
import { createSimulation } from '../src/sim.js';
import { advanceLocals, localAppointment, localVisit, localsSnapshot } from '../src/local-life.js';
import { rememberVisit, startGuestNeeds } from '../src/guest-needs.js';

test('each neighbour lives a full day and shares one identity and diary with each visible visit',()=>{
  const sim=createSimulation(147,{startMinute:390});
  const seen=new Map(), arrivals=[], names=new Set();
  let prior;
  for(let minute=390;minute<1830;minute++){
    const {locals,agents}=sim.snapshot();
    assert.equal(locals.length,20);
    const visitors=agents.filter(a=>a.role==='Diner');
    assert.equal(locals.filter(l=>l.onSite).length,visitors.length);
    for (const l of locals) {
      const {id,name,activity,phase,needs}=l;
      const life=seen.get(id)??{phases:new Set(),meals:new Set()};
      life.phases.add(phase);
      seen.set(id,life);
      names.add(name);
      assert.equal(sim.life(id)[0].activity,activity,name+' at '+minute);
      const visitor=visitors.find(v=>v.localId===id);
      assert.equal(l.agentId,visitor?.id??null);
      assert(l.location && activity && needs.intent);
      for(const k of ['hunger','thirst','fatigue','hygiene','social'])
        assert(Number.isInteger(needs[k]) && needs[k]>=0 && needs[k]<=100,name+' '+k);
      if(visitor) {
        assert.equal(visitor.name,name);
        assert.deepEqual(visitor.needs,needs);
        assert.equal(visitor.activity,activity);
        if (visitor.meal) life.meals.add(visitor.meal.kind.toLowerCase());
      } else if (phase==='Eating') {
        const kind=activity.match(/breakfast|lunch|dinner/i)?.[0];
        assert(kind);
        life.meals.add(kind.toLowerCase());
      }
    }
    const booking=localAppointment(minute);
    if (booking) {
      const id=localVisit(minute,booking.kind).localId;
      assert.equal(prior.find(l=>l.id===id).phase,'Walking to hotel');
      assert(locals.find(l=>l.id===id).onSite);
      arrivals.push(id);
    }
    prior=locals;
    sim.advance(1);
  }
  assert.equal(arrivals.length,33);
  assert.equal(names.size,20);
  assert.equal(seen.size,20);
  for (const [id,{phases,meals}] of seen) {
    for (const phase of ['Sleeping','Washing','At work','Walking to hotel','Visiting','At home'])
      assert(phases.has(phase),id+' '+phase);
    for (const kind of ['breakfast','lunch','dinner']) assert(meals.has(kind),id+' missed '+kind);
  }
  const view=sim.snapshot().locals;
  view[0].needs.thirst=999;
  assert.notEqual(sim.snapshot().locals[0].needs.thirst,999);
});

test('after an overnight fast, a late breakfast party eats a light snack and keeps its appointment',()=>{
  const sim=createSimulation(429,{startMinute:1440+440});
  const lives=new Map();
  for(let minute=440;minute<560;minute++,sim.advance(1)){
    for(const local of sim.snapshot().locals){
      const {name,phase,onSite,needs}=local;
      if(!['Felix Cole','Noor Evans'].includes(name))continue;
      const day=lives.get(name)??{peak:0,snack:false,arrived:false};
      if(phase==='Snack' && !day.arrived) day.snack=true;
      day.arrived ||= onSite;
      day.peak=Math.max(day.peak,needs.hunger);
      lives.set(name,day);
    }
  }
  assert.equal(lives.size,2);
  for(const [name,day] of lives)assert.ok(day.snack && day.arrived && day.peak<99,name+' '+JSON.stringify(day));
});

test('a diner turned away takes time to reach another café and only eating there relieves hunger',()=>{
  const s={tick:3900,now:390};
  const through=minute=>{
    while(s.now<minute){s.tick+=10;s.now+=1;advanceLocals(s);}
    return localsSnapshot(s).find(l=>l.name==='Sol Rivera');
  };
  advanceLocals(s);
  through(724);
  const g={...localVisit(725,'Lunch'),id:'test',role:'Diner',state:'walkIn',visitKind:'Lunch',
    activity:'Waiting for a table',waitAt:725,lastServed:-Infinity};
  startGuestNeeds(s,g);
  const entering=through(725);
  assert(entering.onSite);
  through(747);
  rememberVisit(s,g);
  advanceLocals(s);
  const walk=through(749);
  assert(!walk.onSite);
  assert.equal(walk.phase,'Walking');
  const arriving=through(752);
  assert.equal(arriving.location,'Corner café');
  assert(arriving.needs.hunger>=walk.needs.hunger);
  assert(through(773).needs.hunger<arriving.needs.hunger-25);
  assert.equal(through(794).phase,'At work');
});
