import assert from 'node:assert/strict';
import test from 'node:test';
import { createSimulation } from '../src/sim.js';
import { posts } from '../src/staff-roster.js';
import { advanceLaundry, orderSupplies } from '../src/sim-operations.js';
import { DAY, STEP, advancePath, person, post } from '../src/sim-motion.js';
import { createKitchen, pickIngredients, replaceExpiredParts, reservation } from '../src/sim-kitchen.js';
import { advanceBatch } from '../src/sim-kitchen-batches.js';
import { advanceCook } from '../src/sim-kitchen-work.js';
import { createEconomics, dailyUtilityCost, inspectPerishableStock, maybeMinibarRefreshment, postOverdraftInterest, refillMinibar } from '../src/sim-economics.js';

function pantry(now=490) {
  return {now,sequence:0,orders:[],events:[],ledger:[],kitchen:createKitchen(),economics:createEconomics(),
    stock:{food:19,linen:6,soiledLinen:1},
    finance:{cash:500,foodRevenue:0,receivables:0,expenses:0,supplierPayable:0}};
}

test('only the overdrawn closing balance bears interest once per audit, and deposits end the charge',()=>{
  const s=pantry(DAY-1);
  post(s,'payroll','Payroll',-4150,-4150);
  postOverdraftInterest(s);
  assert.equal(s.finance.cash,-3650);
  s.now=DAY;
  postOverdraftInterest(s);
  postOverdraftInterest(s);
  assert.equal(s.finance.cash,-3651.20);
  assert.equal(s.finance.expenses,4151.20);
  assert.equal(s.economics.breakdown.interest,1.20);
  post(s,'payment','Guest settlement',0,3700);
  s.now+=DAY;
  postOverdraftInterest(s);
  assert.equal(s.finance.cash,48.80);
  assert.equal(s.ledger.filter(e=>e.kind==='interest').length,1);
});

test('unsold rooms earn no ADR and payroll continues when high rates push the hotel into overdraft',()=>{
  const sim=createSimulation(147,{startMinute:390});
  assert.ok(sim.setRate(450).ok);
  sim.advance(5*DAY-390);
  const first=sim.snapshot();
  assert.equal(first.metrics.occupied,0);
  assert.equal(first.finance.adr,0);
  assert.equal(first.finance.revpar,0);
  assert.equal(first.finance.overdraftRate,12);
  assert.ok(first.finance.overdraft>0);
  assert.equal(first.finance.overdraft,-first.finance.cash);
  const charge=first.ledger.find(e=>e.kind==='interest' && e.minute===5*DAY);
  assert.ok(charge);
  assert.equal(charge.amount,charge.cashChange);
  const principal=first.finance.overdraft+charge.amount;
  assert.equal(-charge.amount,Math.round(principal*.12/365*100)/100);
  assert.ok(sim.setRate(174).ok);
  sim.advance(DAY);
  const next=sim.snapshot();
  assert.ok(next.metrics.checkIns>first.metrics.checkIns);
  assert.ok(next.finance.breakdown.payroll>first.finance.breakdown.payroll);
  assert.ok(next.finance.breakdown.interest>first.finance.breakdown.interest);
  const expenses=Object.values(next.finance.breakdown).reduce((sum,n)=>sum+n,next.finance.accruedWages);
  assert.equal(Math.round(100*expenses),Math.round(100*next.finance.expenses));
});

test('the last afternoon tea option is offered and late tickets must replace expired stock without stealing holds',()=>{
  const s=pantry();
  const dry=s.kitchen.lots.find(l=>l.store==='dry');
  dry.items={pastry:3,coffee:1};
  dry.expiresAt=600;
  s.kitchen.lots=[dry];
  s.stock.food=1;
  const late=reservation(s,'Afternoon tea',0,0);
  assert.equal(late.dish,'croissant');
  s.orders.push(late);
  s.now=600;
  inspectPerishableStock(s);
  assert.equal(s.stock.food,0);
  assert.equal(s.economics.breakdown.spoilage,4);
  assert.equal(s.kitchen.lots.length,0);
  assert.equal(replaceExpiredParts(s,late),false);
  const fresh={...dry,id:'today',expiresAt:1500,items:{pastry:3,coffee:1}};
  s.kitchen.lots.push(fresh);
  const next=reservation(s,'Breakfast',0,0);
  s.orders.push(next);
  assert.equal(replaceExpiredParts(s,late),false);
  const available={...fresh,id:'extra',items:{pastry:3,coffee:1}};
  s.kitchen.lots.push(available);
  assert.equal(replaceExpiredParts(s,late),true);
  pickIngredients(s,{station:'dryStore'},late,'dry');
  assert.deepEqual(fresh.items,{pastry:3,coffee:1});
  assert.ok(late.reservation.every(p=>p.picked && p.lot==='extra'));
});

test('an expired cooked portion cannot block the very batch needed to replace it',()=>{
  for(const [dish,prepared,raw,side,minutes] of [
    ['roast','roastBeef','beef',{greens:1,wine:1},85],
    ['nigiri','seasonedRice','rice',{fish:2},24],
  ]){
    const s=pantry(1080);
    const chef=person('chef','Leo Park','Chef','artisan-chef','kitchen');
    const [cold,dry]=['cold','dry'].map(store=>s.kitchen.lots.find(l=>l.store===store));
    cold.items={...side};
    dry.items={};
    (raw==='rice'?dry:cold).items[raw]=12;
    s.kitchen.lots.push({...cold,id:'old',items:{[prepared]:2},expiresAt:1150});
    s.stock.food=4;
    const order={id:1,kind:'Dinner',status:'Ordered',...reservation(s,'Dinner',0,0)};
    assert.equal(order.dish,dish);
    s.orders.push(order);
    s.now=1150;
    inspectPerishableStock(s);
    for(let tick=0;tick<(minutes+25)/STEP && order.status!=='Ready at pass';tick++){
      s.now=1150+tick*STEP;
      if(chef.moving)advancePath(chef,chef.speed*STEP);
      advanceCook(s,chef,false,{Dinner:{prep:6,cost:4}},null);
    }
    assert.equal(order.status,'Ready at pass',dish);
    assert.ok(s.now>=1150+minutes);
    assert.equal(s.kitchen.trace.filter(t=>t.stage==='batch-stored').length,1);
    assert.ok(order.reservation.every(part=>part.picked && part.lot!=='old'));
    assert.ok(!s.kitchen.shortage,'Raw stock on hand needs no extra truck');
    assert.equal(s.stock.food,2.5);
    assert.equal(s.economics.breakdown.spoilage,2);
    assert.equal(s.ledger.filter(e=>e.kind==='ingredients').length,1);
  }
});

test('shipping estimates account for commitments, extended lead times and the closing shift',()=>{
  const booked=pantry(),collected=pantry();
  booked.orders.push(reservation(booked,'Breakfast',0,0));
  pickIngredients(collected,{station:'dryStore'},reservation(collected,'Breakfast',0,0),'dry');
  assert.ok(orderSupplies(booked).ok && orderSupplies(collected).ok);
  assert.deepEqual(booked.supply.crates,collected.supply.crates);
  const s=pantry(1440+389);
  s.supply=null;
  const held=reservation(s,'Dinner',0,0);
  s.orders.push(held);
  const cold=s.kitchen.lots.find(l=>l.store==='cold');
  cold.expiresAt=s.now+75;
  assert.ok(orderSupplies(s).ok);
  assert.equal(s.supply.eta,s.now+35);
  const control=pantry(s.now);
  control.kitchen.lots=control.kitchen.lots.filter(l=>l.store==='dry');
  assert.ok(orderSupplies(control).ok);
  assert.deepEqual(s.supply.crates,control.supply.crates);
  const late=pantry(1300);
  assert.ok(orderSupplies(late).ok);
  assert.equal(late.supply.eta,1440+410);
  assert.equal(orderSupplies(late).ok,false);
  const chef=person('chef','Leo Park','Chef','artisan-chef','kitchen');
  late.kitchen.lots.find(l=>l.store==='cold').items.beef=8;
  late.now=1240;
  assert.equal(advanceBatch(late,chef,false),false,'An 85-minute roast cannot be left cooking overnight');
  late.now=1440+420;
  assert.equal(advanceBatch(late,chef,false),true);
  assert.equal(chef.batch,'beef');
  assert.equal(dailyUtilityCost({now:1440,rooms:[],kitchen:{lastCookedAt:500}}),45);
  assert.equal(dailyUtilityCost({now:2880,rooms:[],kitchen:{lastCookedAt:500}}),42);
});

test('the minibar charges a real bottle and vendor cost once, with finite stock until housekeeping visits',()=>{
  const s=pantry(1200);
  const g={name:'Sam',room:'101',meals:new Set(),folio:0};
  assert.equal(maybeMinibarRefreshment(s,g),false);
  g.room='102';
  for(let day=0;day<3;day++){
    assert.ok(maybeMinibarRefreshment(s,g));
    assert.equal(maybeMinibarRefreshment(s,g),false);
    s.now+=1440;
  }
  assert.equal(maybeMinibarRefreshment(s,g),false);
  refillMinibar(s,{id:'102'});
  assert.ok(maybeMinibarRefreshment(s,g));
  assert.equal(g.folio,36);
  assert.equal(s.finance.receivables,36);
  assert.equal(s.finance.cash,492);
  assert.equal(s.economics.breakdown.ingredients,8);
  assert.equal(s.stock.food,19);
});

test('an away guest’s fresh linen travels from the cart and the sealed return enters a paid wash',()=>{
  const s=pantry(610);
  const cleaner=person('cleaner','Emilia Reed','Housekeeper','housekeeping-attendant','laundry',48);
  s.staff={cleaner};
  s.rooms=[{id:'102',guestId:'resident',status:'occupied'}];
  s.guests=[{id:'resident',state:'inTown',routine:{walkHomeAt:850}}];
  s.economics.minibarStock['102']=1;
  const stops=new Set();
  for(let tick=0;tick<1000;tick++){
    if(cleaner.moving)advancePath(cleaner,cleaner.speed*STEP);
    advanceLaundry(s);
    if(cleaner.station)stops.add(cleaner.station);
    if(cleaner.state==='returnLinen'){
      assert.equal(cleaner.usedLinen,1);
      assert.equal(cleaner.pose,'carry');
      assert.equal(cleaner.dest,'linenHamper');
    }
    const inUse=cleaner.freshLinen || cleaner.usedLinen || 0;
    assert.equal(s.stock.linen+s.stock.soiledLinen+inUse+(s.washer?.sets??0),7);
    s.now+=STEP;
  }
  for(const stop of ['linenCart','room102Bed','room102Bath','linenHamper','washer','dryer'])assert.ok(stops.has(stop),stop);
  assert.equal(s.rooms[0].stayoverDay,0);
  assert.equal(s.stock.linen,7);
  assert.equal(s.economics.minibarStock['102'],3);
  assert.equal(s.economics.breakdown.laundry,2.75);
  assert.equal(s.finance.cash,497.25);
});

test('three busy days reconcile every open tab, case, ticket, invoice and paid shift across audits',()=>{
  const sim=createSimulation(147,{startMinute:390});
  const seen=new Set();
  let orders=0,drinks=0,washes=0,settlements=0,expired=0,prepared=0,deliveries=0;
  const cents=amount=>Math.round(amount*100);
  for(let minute=390;minute<=3*1440;minute+=15){
    // Exercise manual buying and room service alongside automatic replenishment.
    if(minute>=510 && minute<=660 && sim.orderSupplies().ok)orders++;
    if(minute===540)assert.ok(sim.requestRoomService().ok);
    const snap=sim.snapshot();
    const {kitchen:k,stock,finance:f}=snap;
    for(const e of snap.ledger){
      if(seen.has(e.id))continue;
      seen.add(e.id);
      if(e.kind==='food' && e.label.includes('minibar'))drinks++;
      if(e.kind==='laundry')washes++;
      if(e.kind==='payment')settlements+=e.cashChange;
      if(e.kind==='spoilage')expired-=e.amount;
      if(e.kind==='ingredients' && !e.label.includes('minibar'))prepared-=e.amount;
      if(e.kind==='supplier')deliveries++;
    }
    let expiring=0;
    for(const lot of k.lots){
      assert.ok(lot.receivedAt<=minute && minute<lot.expiresAt);
      if(lot.expiresAt<=minute+1440)expiring+=lot.units/4;
      assert.ok(lot.items.every(item=>item.reserved>=0 && item.reserved<=item.units));
    }
    const assets=k.lots.concat(k.receiving,k.batches).reduce((n,l)=>n+l.units,k.inPrep);
    assert.equal(assets,stock.food*4);
    assert.equal(f.foodStockValue,assets);
    assert.equal(f.expiringToday,expiring);
    assert.equal(f.foodPurchases,deliveries*96+f.supplierPayable+drinks*2);
    assert.equal(f.foodStockValue+f.breakdown.ingredients+f.breakdown.spoilage,19*4+f.foodPurchases);
    assert.equal(f.breakdown.ingredients,prepared+drinks*2);
    assert.equal(f.breakdown.spoilage,expired);
    const foodProfit=f.foodRevenue-prepared-drinks*2-expired;
    assert.equal(cents(f.foodMargin),f.foodRevenue?Math.round(100*foodProfit/f.foodRevenue*100):0);
    assert.equal(f.committedPurchases,stock.onOrder*4+(k.shipment?.linen??0)*8);
    assert.equal(cents(f.freeCash),cents(f.cash-f.accruedWages-f.supplierPayable-f.committedPurchases));
    const roomTabs=snap.rooms.reduce((sum,r)=>sum+r.folio,0);
    const diners=snap.service.orders.filter(o=>!o.room && o.status==='Eating').reduce((sum,o)=>sum+o.amount,0);
    assert.equal(f.receivables,roomTabs+diners);
    assert.equal(f.receivables+settlements,f.openingReceivables+f.revenue);
    const earned=snap.staff.reduce((sum,a)=>sum+a.paidMinutes*posts[a.post].wage/60,0);
    assert.ok(Math.abs(earned-f.breakdown.payroll-f.accruedWages)<=0.005001);
    assert.equal(cents(f.expenses),cents(Object.values(f.breakdown).reduce((sum,n)=>sum+n,f.accruedWages)));
    assert.equal(cents(f.profit),cents(f.revenue-f.expenses));
    sim.advance(15);
  }
  assert.ok(orders>=2 && deliveries>=5 && washes>=3 && drinks>0 && prepared>400 && settlements>3000);
});
