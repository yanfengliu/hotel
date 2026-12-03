import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulation } from '../src/sim.js';
import { advanceTraffic, orderSupplies } from '../src/sim-operations.js';
import { advanceCook } from '../src/sim-kitchen-work.js';
import { person, advancePath, STEP } from '../src/sim-motion.js';
import { createKitchen, reservation, planShipment, receiveCrate, pickIngredients, storeDetails, kitchenSnapshot, recipes } from '../src/sim-kitchen.js';

test('a ticket reserves its actual ingredients FIFO, offers an available alternative and waits for unsorted stock',()=>{
  const s={kitchen:createKitchen(),orders:[],now:490,stock:{food:19},finance:{supplierPayable:0}};
  const chef={role:'Chef',name:'Cook',station:'dryStore'};
  assert(Object.values(recipes).every(recipe=>Object.values(recipe).reduce((a,b)=>a+b)===4));
  for(let n=0;n<3;n++){
    const order=reservation(s,'Breakfast',0,0);
    assert.equal(order.dish,'croissant');s.orders.push({...order,id:n+1});
  }
  assert.notEqual(reservation(s,'Breakfast',0,0).dish,'croissant');
  s.supply={...planShipment(s),stage:'At loading dock',receivedFood:0};
  assert.equal(kitchenSnapshot(s).shipment.crates.reduce((n,c)=>n+c.units,0),96);
  for(const lot of s.supply.crates){
    lot.location='carried';
    receiveCrate(s,{...chef,station:'receiving'},lot);
  }
  assert(kitchenSnapshot(s).receiving.every(lot=>lot.location==='receiving'));
  assert.notEqual(reservation(s,'Breakfast',0,0).dish,'croissant');
  for(const lot of s.kitchen.lots)lot.location='stored';
  const next=reservation(s,'Breakfast',0,0);
  assert.equal(next.dish,'croissant');
  assert(next.reservation.some(r=>r.lot==='delivery-1-dry'));
  const first=s.orders[0];
  assert.throws(()=>pickIngredients(s,{...chef,station:'kitchen'},first,'dry'),/at their store/);
  pickIngredients(s,chef,first,'dry');
  assert(first.reservation.every(r=>r.picked));
  assert.equal(kitchenSnapshot(s).inPrep,4);
  s.kitchen.lots=s.kitchen.lots.filter(l=>l.location!=='stored');
  assert.equal(reservation(s,'Dinner',0,0),null);
});

test('the same purchased lot reaches a named breakfast guest through real service stations',()=>{
  const sim=createSimulation();
  sim.advance(59);
  const events=sim.snapshot().kitchen.trace.toReversed();
  const pick=events.find(e=>e.stage==='picked' && e.shipment==='delivery-1');
  assert(pick,'Expected an ingredient from the morning delivery on a breakfast ticket');
  const custody=events.filter(e=>e.lot===pick.lot).map(e=>[e.stage,e.station]);
  const store=storeDetails[pick.lot.endsWith('cold')?'cold':'dry'].station;
  for(const [stage,station] of [['checking','loading'],['carrying','loading'],['received','receiving'],
    ['inspecting','receiving'],['stored',store],['picked',store]]) {
    assert(custody.some(([a,b])=>a===stage && b===station),stage+' at '+station);
  }
  const chain=events.filter(e=>e.order===pick.order);
  const stages=chain.map(e=>e.stage);
  let previous=-1;
  for(const stage of ['picked','prepping','plated','collected','served']){
    const index=stages.indexOf(stage);
    assert(index>previous,stage+' must follow the previous transfer');previous=index;
  }
  const server=chain.find(e=>e.stage==='collected');
  assert.equal(server.station,'passPickup');
  const served=chain.find(e=>e.stage==='served');
  assert.equal(served.actor,server.actor);
  assert.match(served.station,/^table/);
  assert.equal(served.guest,pick.guest);
  assert.equal(served.dish,pick.dish);
});

test('long-lead batches cook before sale and every paid ingredient stays in the store, on the bench, or in the pot until expensed',()=>{
  const sim=createSimulation();
  const events=new Map();
  for(let i=0;i<150;i++){
    sim.advance(10);
    const {kitchen:k,stock}=sim.snapshot();
    const storeUnits=k.stores.reduce((sum,l)=>sum+4*l.portions,0);
    const receiving=k.receiving.reduce((sum,l)=>sum+l.units,0);
    const batches=k.batches.reduce((sum,b)=>sum+b.units,0);
    assert.equal(storeUnits+receiving+batches+k.inPrep,stock.food*4);
    for(const e of k.trace)events.set(JSON.stringify(e),e);
  }
  const history=[...events.values()];
  for(const [name,minimum] of [['sushi rice',24],['roast joint',85]]){
    const stored=history.find(e=>e.stage==='batch-stored' && e.activity.includes(name));
    assert(stored,'Expected a stored batch of '+name);
    const started=history.find(e=>e.stage==='batch-started' && e.shipment===stored.shipment && stored.activity.includes(e.lot) && (name==='sushi rice'?e.activity.includes('rice'):e.activity.includes('joint')));
    assert(started);
    assert.equal(started.station,'kitchen');assert.equal(stored.station,'coldStore');
    assert(stored.minute-started.minute>minimum);
    const picked=history.find(e=>e.stage==='picked' && e.lot===stored.lot);
    assert(picked && picked.minute>=stored.minute,'A ticket may only take the cooked batch after storage');
  }
});


test('a depleted hotel accepts one case at a time and pays once after the linen bundle reaches the laundry',()=>{
  const porter=person('porter','Receiving porter','Porter','parcel-delivery-worker','receiving');
  const chef=person('chef','Morning chef','Chef','head-chef','kitchen');
  const s={now:480,kitchen:createKitchen(),stock:{food:0,linen:1,soiledLinen:0},orders:[],guests:[],
    staff:{porter},vehicles:[],nextShuttle:Infinity,nextThrough:Infinity,supply:null,
    sequence:0,events:[],ledger:[],finance:{cash:500,expenses:0,supplierPayable:0},metrics:{deliveries:0}};
  s.kitchen.lots=[];s.kitchen.shortage=true;
  assert.equal(reservation(s,'Breakfast',0,0),null);
  assert(orderSupplies(s,s.now).ok);
  const manifest=s.supply;
  assert.equal(manifest.linen,2);
  const units=lot=>Object.values(lot.items).reduce((a,b)=>a+b,0);
  let sawPartialReceipt=false, sawLinenInTransit=false;
  for(let tick=1;tick<=220 && s.supply;tick++){
    s.now=480+tick*STEP;
    if(porter.moving)advancePath(porter,porter.speed*STEP);
    if(chef.moving)advancePath(chef,chef.speed*STEP);
    advanceCook(s,chef,false,{},null);
    advanceTraffic(s);
    const carried=manifest.crates.filter(c=>c.location==='carried');
    assert(carried.length+Number(manifest.linenLocation==='carried')<=1);
    const accepted=manifest.crates.filter(c=>c.location==='received').reduce((n,c)=>n+units(c),0);
    assert.equal(s.stock.food*4,accepted);
    assert.equal(manifest.receivedFood*4,accepted);
    if(!s.supply)break;
    const van=s.vehicles.find(v=>v.kind==='supplier');
    assert.equal(s.finance.cash,500);
    assert.equal(s.finance.supplierPayable,accepted);
    assert.equal(s.stock.linen,1);
    assert.equal(s.ledger.filter(e=>e.kind==='supplier').length,0);
    if(accepted>0 && accepted<96){
      sawPartialReceipt=true;
      assert.equal(van.driverStage,'atHatch');
      assert(chef.crate==='delivery-1-cold' || chef.state==='idle' || s.kitchen.lots.some(l=>l.id==='delivery-1-cold' && l.location==='stored'));
    }
    if(manifest.linenLocation==='carried'){
      sawLinenInTransit=true;
      assert.equal(accepted,96);
      assert(['takeSpareLinen','stockSpareLinen'].includes(porter.state));
      assert.equal(porter.dest,'linenCart');
      assert(!van || van.driverStage!=='atHatch');
    }
  }
  assert(sawPartialReceipt && sawLinenInTransit);
  assert.equal(s.supply,null);
  assert.equal(s.finance.supplierPayable,0);
  assert.equal(s.metrics.deliveries,1);
  assert.equal(s.stock.linen,3);
  assert.equal(s.stock.food,24);
  const payment=s.ledger.filter(e=>e.kind==='supplier');
  assert.equal(payment.length,1);
  assert.equal(payment[0].cashChange,-112);
  assert.equal(payment[0].amount,-16);
  const events=s.kitchen.trace.toReversed();
  const take=(stage,lot)=>events.find(e=>e.stage===stage && e.lot==='delivery-1-'+lot);
  const cold=take('received','cold'),dry=take('received','dry'),linen=take('linen-stored','linen');
  assert(take('carrying','cold').minute<cold.minute && cold.minute<take('carrying','dry').minute);
  assert(take('inspecting','cold').minute<dry.minute);
  assert(take('carrying','dry').minute<dry.minute && dry.minute<linen.minute);
  assert.equal(linen.station,'linenCart');
  assert.equal(linen.minute,payment[0].minute);
});
