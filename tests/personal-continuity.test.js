import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulation } from '../src/sim.js';
import { atToolStation } from '../src/character-motion.js';
import { carriedLoad } from '../src/work-props.js';

test('the driver leaves the cab, waits with the porter, returns and leaves with the van',()=>{
  const sim=createSimulation(undefined,{startMinute:488});
  const phases=new Set(), names=new Set(), journeys=new Set();
  let point=null;
  for(let tick=0;tick<125;tick++){
    const snap=sim.snapshot({details:false});
    for(const vehicle of snap.vehicles){
      const d=vehicle.driver;
      assert.ok(d.id&&d.name&&d.purpose&&d.origin&&d.destination);
      journeys.add(d.role);
      if(vehicle.kind!=='supplier')continue;
      names.add(d.name);
      if(!d.onFoot){phases.add(vehicle.state);continue;}
      assert.equal(vehicle.moving,false);
      if(point)assert.deepEqual([vehicle.x,vehicle.z],point);
      point=[vehicle.x,vehicle.z];
      const person=snap.agents.find(a=>a.id===d.id);
      assert.equal(person.name,d.name);phases.add(person.state);
    }
    sim.advance(.1);
  }
  assert.equal(names.size,1);
  for(const phase of ['inbound','toHatch','atHatch','toCab','outbound'])assert.ok(phases.has(phase),phase);
  assert.ok(journeys.has('Shuttle driver') && journeys.has('Supplier driver'));
  assert.ok(sim.life('supplier-am').some(e=>e.activity.includes('signed manifest')));
});

test('a person’s recent life is bounded, immutable to readers and independent of advance chunking',()=>{
  const sim=createSimulation(undefined,{startMinute:490}),other=createSimulation(undefined,{startMinute:490});
  sim.advance(50);
  for(let i=0;i<500;i++)other.advance(.1);
  const staff=sim.snapshot().staff;
  for(const {id} of staff){
    const history=sim.life(id);
    assert.ok(history.length && history.length<=6);
    assert.deepEqual(history,other.life(id));
    assert.ok(history.every((e,i)=>i===0 || e.minute<history[i-1].minute));
    history[0].activity='mutated';assert.notEqual(sim.life(id)[0].activity,'mutated');
  }
  const chef=staff.find(a=>a.role==='Chef'&&a.onSite);
  assert.ok(sim.life(chef.id).some(e=>/plating|pass/i.test(e.activity)));
});

test('gathering, inspecting, and cooking have station-specific work and hand props',()=>{
  assert.equal(atToolStation('artisan-chef','kitchen'),true);
  for(const station of ['receiving','prepBench','coldStore','passShelf'])assert.equal(atToolStation('artisan-chef',station),false);
  assert.equal(carriedLoad({pose:'carry',role:'Chef',state:'shelveCrate'}).id,'detachable-supply-crate');
  assert.equal(carriedLoad({pose:'carry',role:'Chef',state:'plateDish'},{dish:'croissant'}).id,'butter-croissant');
  assert.equal(carriedLoad({pose:'work',role:'Chef',state:'portionDish'}),null);
});
