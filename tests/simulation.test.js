import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulation } from '../src/sim.js';
import { stations } from '../src/layout.js';

const distance = (a,b) => Math.hypot(a.x-b.x, a.z-b.z);
const room = (s,id) => s.rooms.find(r=>r.id===id);
const agent = (s,id) => s.agents.find(a=>a.id===id);

function visitMinutes(sim, minutes, interval, examine) {
  for (let step=0;step<Math.round(minutes/interval);step++) {
    sim.advance(interval);
    examine(sim.snapshot());
  }
}

test('08:10 opens at an operating eight-room inn with physically separated service posts and vehicles',()=>{
  const s=createSimulation().snapshot();
  assert.equal(s.minute,490);
  assert.equal(s.rooms.length,8);
  assert.equal(s.metrics.occupied,6);
  assert.equal(s.metrics.cleaning,1);
  assert.equal(s.metrics.ready,1);
  assert.equal(s.stock.deliveryStatus,'Receiving');
  assert.equal(s.service.period,'Breakfast');
  assert(s.agents.some(a=>a.role==='Diner'));
  assert(s.agents.some(a=>a.pose==='sit' && a.station.startsWith('table')));
  assert(s.reservationQueue.length>0);
  assert(s.agents.some(a=>s.reservationQueue.includes(a.name) && ['queue1','desk'].includes(a.destination)));
  const shuttle=s.vehicles.find(v=>v.kind==='shuttle');
  const supplier=s.vehicles.find(v=>v.kind==='supplier');
  assert(distance(shuttle,supplier)>15);
  assert.deepEqual(new Set([shuttle.model,supplier.model]),new Set(['executive-shuttle-minibus','parcel-delivery-van']));
  assert.equal(agent(s,'front').model,'front-desk-receptionist');
  assert.equal(agent(s,'cleaner').model,'housekeeping-attendant');
  assert(distance(stations.receiving,stations.service)>3);
});

test('fixed-time updates agree across render rates; a walker advances continuously between ticks',()=>{
  const a=createSimulation();
  const b=createSimulation();
  a.advance(40);
  for(let i=0;i<160;i++)b.advance(.25);
  assert.deepEqual(a.snapshot(),b.snapshot());
  const opening=createSimulation(147,{startMinute:488.2});
  let before,after;
  for(let i=0;i<100;i++) {
    before=opening.snapshot();
    const who=before.agents.find(p=>p.moving);
    if(who) {
      opening.advance(.005);
      after=agent(opening.snapshot(),who.id);
      const moved=distance(who,after);
      assert(moved>0 && moved<.5);
      break;
    }
    opening.advance(.1);
  }
  assert(after,'at least one guest or staff member walked');
  assert.throws(()=>a.advance(-.01),RangeError);
  assert.throws(()=>a.advance(NaN),RangeError);
  assert.throws(()=>a.advance(Infinity),RangeError);
});

test('changing the room rate applies to new bookings; a previously quoted guest keeps their rate',()=>{
  const sim=createSimulation();
  const before=sim.snapshot();
  assert.equal(sim.setRate(59).ok,false);
  assert.equal(sim.setRate(451).ok,false);
  assert.equal(sim.snapshot().rate,174);
  assert.equal(sim.setRate(160).ok,true);
  sim.advance(15);
  const after=sim.snapshot();
  assert.equal(room(after,'108').status,'occupied');
  assert.equal(room(after,'108').rate,174);
  for(const original of before.rooms.filter(r=>r.status==='occupied'))assert.equal(room(after,original.id).rate,original.rate);
  sim.advance(445);
  assert(sim.snapshot().rooms.some(r=>r.status==='occupied' && r.rate===160));
});

test('the front desk settles the guest folio and a vacated room passes inspection before resale',()=>{
  const sim=createSimulation(147,{startMinute:471});
  const states=[];
  let settlement;
  visitMinutes(sim,80,.25,s=>{
    const r=room(s,'107');
    if(r.status!==states.at(-1))states.push(r.status);
    if(r.status!=='occupied')assert.equal(r.guest,null);
    if(r.status==='cleaning'){
      const cleaner=agent(s,'cleaner');
      if (cleaner.moving) assert.ok(cleaner.destination.startsWith('room'+r.id));
      else {
        assert.ok(cleaner.station.startsWith('room'+r.id));
        assert.equal(cleaner.pose,'work');
        assert.equal(cleaner.facing,stations[cleaner.station].facing);
      }
    }
    settlement??=s.ledger.find(e=>e.label==='Alex Lin · paid folio');
  });
  assert.deepEqual(states,['occupied','dirty','cleaning','ready']);
  assert(settlement.cashChange>0);
  assert.equal(settlement.amount,0);
  assert(sim.snapshot().stock.linen>=0);
  assert(sim.snapshot().metrics.roomsCleaned>=1);
});

test('a supplier is paid once the porter receives and moves the stock, which is expensed only when used',()=>{
  const sim=createSimulation();
  assert.equal(sim.orderSupplies().ok,false);
  const before=sim.snapshot();
  let delivery;
  visitMinutes(sim,9,.1,s=>{
    const item=s.ledger.find(e=>e.kind==='supplier');
    if(!delivery && item) {
      delivery=item;
      const porter=agent(s,'porter');
      assert.equal(porter.station,'receiving');
      assert.equal(s.stock.onOrder,0);
      assert.equal(item.cashChange,-96);
      assert.equal(item.amount,0);
      const consumed=s.ledger.filter(e=>e.kind==='ingredients' && e.minute>before.minute).length;
      assert.equal(s.stock.food,before.stock.food+24-consumed);
    }
  });
  assert(delivery);
  assert.equal(sim.orderSupplies().ok,true);
  assert.equal(sim.orderSupplies().ok,false);
});

test('room service is cooked, carried to the correct guest and posted exactly once at handoff',()=>{
  const sim=createSimulation();
  assert.equal(sim.requestRoomService().ok,true);
  const placed=sim.snapshot().service.orders.find(o=>o.kind==='Room service');
  assert.equal(placed.room,'101');
  const stages=new Set();
  let served=false;
  let handoff=false;
  visitMinutes(sim,34,.1,s=>{
    const order=s.service.orders.find(o=>o.id===placed.id);
    const bill=s.ledger.filter(e=>e.kind==='food' && e.label===placed.guest+' · Room service');
    const server=agent(s,'server');
    const guest=s.agents.find(a=>a.name===placed.guest && a.room===placed.room);
    if(order)stages.add(order.status);
    if(server.activity==='Handing over room service' && order && !served) {
      handoff=true;
      assert.equal(server.station,'room101Door');
      assert.equal(guest.station,'room101');
      assert(distance(server,guest)<1.5);
      assert.equal(guest.facing,0);
      assert.equal(server.facing,Math.PI);
    }
    if(order?.status==='Delivered'||order?.status==='Eating')served=true;
    if(order?.status==='Eating') {
      assert.equal(guest.station,'room101Chair');
      assert.equal(guest.pose,'sit');
    }
    if(!served)assert.equal(bill.length,0);
    if(served) {
      assert.equal(bill.length,1);
      assert.equal(bill[0].amount,31);
      assert.equal(bill[0].cashChange,0);
    }
  });
  for(const stage of ['Preparing','Collecting','Out for service','Delivered','Eating'])assert(stages.has(stage),stage);
  assert(handoff);
  assert(sim.snapshot().service.recent.some(o=>o.id===placed.id && o.status==='Complete'));
  assert.equal(createSimulation(147,{startMinute:1340}).requestRoomService().ok,false);
});

test('lounge study holds each chair once while approaching or reading, then lets another reader sit',()=>{
  const sim=createSimulation(147,{startMinute:640});
  const owners=new Map([['lounge',new Set()],['lounge2',new Set()]]);
  let fullySeated=false;
  visitMinutes(sim,62,.1,s=>{
    const people=s.agents.filter(p=>owners.has(p.destination));
    assert.equal(new Set(people.map(p=>p.destination)).size,people.length);
    const seated=people.filter(p=>p.pose==='sit');
    for(const p of seated) {
      assert.equal(p.station,p.destination);
      assert(distance(p,stations[p.station])<.01);
      owners.get(p.station).add(p.id);
    }
    if(seated.length===2)fullySeated=true;
  });
  assert(fullySeated);
  assert(new Set([...owners.values()].flatMap(x=>[...x])).size>=3);
});

test('sleepers occupy the mattress while waking guests use the aisle alongside it',()=>{
  const sim=createSimulation(147,{startMinute:399});
  const sleeper=agent(sim.snapshot(),'g1');
  const bed=stations.room101Bed;
  assert.equal(sleeper.pose,'sleep');
  assert.equal(sleeper.y,bed.y);
  assert.equal(sleeper.facing,0);
  assert(distance(sleeper,bed.sleepAt)<.01);
  assert(distance(sleeper,bed)>.9);
  sim.advance(9);
  const waking=agent(sim.snapshot(),'g1');
  assert.equal(waking.destination,'room101Chair');
  assert.equal(waking.y,0);
  assert(distance(waking,bed)<.01);
});

test('night audit bills exactly the occupied locked rates once and keeps working capital reconciled',()=>{
  const sim=createSimulation();
  sim.advance(949.9);
  const prior=sim.snapshot();
  const overnight=prior.rooms.filter(r=>r.status==='occupied').reduce((sum,r)=>sum+r.rate,0);
  sim.advance(.1);
  let after=sim.snapshot();
  assert.equal(after.finance.roomRevenue-prior.finance.roomRevenue,overnight);
  assert.equal(after.finance.receivables-prior.finance.receivables,overnight);
  assert(after.finance.cash<prior.finance.cash);
  sim.advance(1);
  assert.equal(sim.snapshot().finance.roomRevenue,after.finance.roomRevenue);
  visitMinutes(sim,1440*4,30,s=>{
    const f=s.finance;
    const workingCapitalIncome=(f.cash-f.openingCash)+(f.receivables-f.openingReceivables)+(s.stock.food-19)*4-f.supplierPayable-f.accruedWages;
    assert(Math.abs(f.profit-workingCapitalIncome)<.02);
    assert.equal(f.revenue,f.foodRevenue+f.roomRevenue);
    assert.equal(s.rooms.filter(r=>r.guest).length,s.metrics.occupied);
    assert.equal(new Set(s.rooms.filter(r=>r.guest).map(r=>r.guestId)).size,s.metrics.occupied);
    for(const k of ['linen','food','soiledLinen','laundryCycle'])assert(s.stock[k]>=0);
    assert(s.service.freeTables>=0 && s.service.freeTables<=4);
    const seated=s.agents.filter(p=>p.pose==='sit').map(p=>p.station);
    assert.equal(new Set(seated).size,seated.length);
    const queue=s.agents.filter(p=>p.destination?.startsWith('queue')).map(p=>p.destination);
    assert.equal(new Set(queue).size,queue.length);
  });
  after=sim.snapshot();
  for(const n of Object.values(after.metrics.covers))assert(n>0);
  assert(after.metrics.walkInCovers>0);
  assert(after.metrics.checkIns>8 && after.metrics.checkOuts>8 && after.metrics.roomsCleaned>8);
  assert(after.metrics.deliveries>3);
  assert(after.metrics.shuttleBoardings>0);
});

test('the shuttle and supply van take their turns on the shared approach before pulling into separate bays',()=>{
  const sim=createSimulation(147,{startMinute:488});
  const states=new Set();
  visitMinutes(sim,8,.05,s=>{
    const vehicles=s.vehicles.filter(v=>v.kind==='shuttle' || v.kind==='supplier');
    assert(vehicles.filter(v=>v.state==='inbound').length<=1);
    for(const v of vehicles)states.add(v.kind+' '+v.state);
    if(vehicles.length===2 && vehicles.every(v=>!v.moving))assert(distance(...vehicles)>15);
  });
  assert(states.has('shuttle inbound') && states.has('supplier inbound'));
  assert(states.has('shuttle boarding') && states.has('supplier unloading'));
});
