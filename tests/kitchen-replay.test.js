import assert from 'node:assert/strict';
import test from 'node:test';
import { createSimulation } from '../src/sim.js';
import { stations } from '../src/layout.js';
import { kitchenRecording, kitchenMoment, nextKitchenMinute } from '../src/kitchen-recording.js';

test('kitchen replay follows the first served table ticket containing an ingredient from the delivered case',()=>{
  const film=kitchenRecording();
  const sim=createSimulation(undefined,{startMinute:film.start});
  let minute=film.start;
  const stages=film.moments.map(e=>e.stage);
  const expected=['checking','carrying','received','inspecting','stored','picked','prepping'];
  if(['croissant','muffin','roast'].includes(film.dish))expected.push('cooking');
  assert.deepEqual(stages,[...expected,'plated','collected','served']);
  const orderStages=new Set(['picked','prepping','cooking','plated','collected','served']);
  for(const event of film.moments) {
    sim.advance(event.minute-minute);minute=event.minute;
    const snap=sim.snapshot(),actor=snap.agents.find(a=>a.name===event.actor && a.role===event.role);
    assert(actor);
    assert(Math.hypot(actor.x-stations[event.station].x,actor.z-stations[event.station].z)<.04,
      event.stage+' must frame the handler still at the recorded station');
    assert(snap.kitchen.trace.some(e=>e.stage===event.stage && e.minute===event.minute && e.lot===event.lot && e.order===event.order));
    if(!orderStages.has(event.stage) || event.stage==='picked') {
      assert.equal(event.lot,film.lot);assert.equal(event.shipment,film.shipment);
    }
    if(orderStages.has(event.stage)) {
      assert.equal(event.order,film.order);assert.equal(event.guest,film.guest);assert.equal(event.dish,film.dish);
    }
  }
  const snap=sim.snapshot(),history=snap.kitchen.trace.toReversed();
  const purchased=new Set(history.filter(e=>e.stage==='received' && e.shipment===film.shipment).map(e=>e.lot));
  const ticketIds=new Set(history.filter(e=>e.stage==='picked' && purchased.has(e.lot)).map(e=>e.order));
  const firstTable=history.find(e=>e.stage==='served' && /^table/.test(e.station) && ticketIds.has(e.order));
  assert.equal(firstTable.order,film.order);
  const picked=film.moments.find(e=>e.stage==='picked');
  const manifest=history.filter(e=>e.stage==='picked' && e.lot===film.lot && e.order===film.order)
    .map(e=>({name:e.ingredient,units:e.units}));
  assert(picked.ingredients.every(i=>i.name.length && i.units>0));
  assert(manifest.length>0);assert.deepEqual(picked.ingredients,manifest);
  const diner=snap.agents.find(a=>a.id===film.guestId);
  assert.equal(diner.name,film.guest);assert.equal(diner.meal.dish,film.dish);
  assert.equal(diner.station,film.seat);
});

test('accelerated kitchen playback stops at every custody handoff in both scrub directions',()=>{
  const film=kitchenRecording();
  const {moments}=film;
  for(const time of [...moments,...moments.toReversed()])assert.equal(kitchenMoment(film,time.minute),time);
  for(const [index,event] of moments.entries()) {
    const end=moments[index+1]?.minute??film.end;
    assert.equal(nextKitchenMinute(film,event.minute,1e5,false),end);
  }
  const inStore=moments.find(e=>e.stage==='stored').minute;
  const carrying=moments.find(e=>e.stage==='collected').minute;
  assert(nextKitchenMinute(film,inStore,.2,false)-inStore>2);
  assert(nextKitchenMinute(film,carrying,.2,true)-carrying<.03);
  assert.equal(nextKitchenMinute(film,film.end,1,false),film.end);
});
