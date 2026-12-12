import { createLifeLog } from './sim-life-log.js';
import { createKitchen, kitchenSnapshot } from './sim-kitchen.js';
import { initializeStaff, advanceStaff, staffSnapshot } from './sim-staff-life.js';
import { advanceDriverLives, driverActivity, driverSnapshot } from './sim-drivers.js';
import { DAY, STEP, minuteOfDay, rng, advancePath, walkingSpeed, renderPerson, note, post, roundMoney } from './sim-motion.js';
import { publicRoutine } from './sim-itinerary.js';
import { guestNeeds } from './guest-needs.js';
import { advanceLocals, localsSnapshot } from './local-life.js';
import { seedResidents, advanceGuests, advanceDesk, nightAudit } from './sim-stays.js';
import { offerMeal, requestRoomMeal, advanceMeals, serviceSnapshot } from './sim-meals.js';
import { advanceTraffic, advanceLaundry, orderSupplies } from './sim-operations.js';
import { applyPersonalSpace, computeSocialGaze } from './sim-spatial.js';
import { createEconomics, dailyUtilityCost, economicsSnapshot, inspectPerishableStock, postOverdraftInterest, suiteTier } from './sim-economics.js';

const INITIAL = 390;
export const START_MINUTE = 490;
export const DEFAULT_SEED = 147;

export function createSimulation(seed=DEFAULT_SEED, {startMinute=START_MINUTE}={}) {
  if(!Number.isFinite(startMinute)||startMinute<INITIAL)throw new RangeError('Starting time must follow the 06:30 opening handover.');
  const s={
    random:rng(seed),tick:INITIAL*10,now:INITIAL,target:INITIAL,sequence:0,rate:174,
    rooms:Array.from({length:8},(_,i)=>({id:String(101+i),status:'ready',guestId:null,dirtySince:null})),
    guests:[],staff:{},guestId:0,orderId:0,tripId:0,events:[],ledger:[],orders:[],completedOrders:[],tableClear:{},
    finance:{cash:4250,roomRevenue:0,foodRevenue:0,expenses:0,receivables:0,supplierPayable:0},
    economics:createEconomics(),
    openingReceivables:0,kitchen:createKitchen(),stock:{food:19,linen:6,soiledLinen:1},supply:null,washer:null,wages:0,
    metrics:{checkIns:0,checkOuts:0,meals:0,roomDeliveries:0,drinks:0,walkInCovers:0,walkInDeclined:0,roomsCleaned:0,deliveries:0,declined:0,shuttleBoardings:0,
      covers:{Breakfast:0,'Morning café':0,Lunch:0,'Afternoon tea':0,Dinner:0,Bar:0,'Room service':0}},
    deskQueue:[],bellQueue:[],vehicles:[],nextShuttle:409,nextThrough:397,
  };
  const lives=createLifeLog();
  initializeStaff(s);
  seedResidents(s);
  note(s,'system','Morning handover · seven guests in house');
  orderSupplies(s,489);
  advanceDriverLives(s);
  advanceLocals(s);
  lives.update(s);

  function step() {
    s.tick++;s.now=s.tick/10;
    const t=minuteOfDay(s.now);
    if(t===0)nightAudit(s);
    // Accrued pay is posted daily; stock and room folios keep their own accounts.
    if(t===0) {
      // Keep the fractional cent on the books for the next pay period.
      const wage=roundMoney(s.wages);post(s,'payroll','Daily staff payroll',-wage,-wage);s.wages-=wage;
      const util=dailyUtilityCost(s);
      post(s,'utilities','Daily utilities and operating overhead',-util,-util);
      postOverdraftInterest(s);
      note(s,'finance','Daily payroll and operating costs posted');
    }
    if(s.now>=s.kitchen.nextExpiry)inspectPerishableStock(s);
    for(const a of [...s.guests,...s.employees]) {
      if(a.moving)advancePath(a,walkingSpeed(a)*STEP);
    }
    advanceStaff(s);advanceGuests(s,offerMeal);advanceDesk(s);advanceMeals(s);advanceLaundry(s);advanceTraffic(s);
    advanceLocals(s);
    lives.update(s);
  }

  function advance(minutes) {
    if(!Number.isFinite(minutes)||minutes<0)throw new RangeError('Advance requires nonnegative finite minutes.');
    s.target+=minutes;
    const end=Math.floor(s.target*10+1e-7);
    while(s.tick<end)step();
  }

  function snapshot({details=true, renderOnly=false}={}) {
    const residual=Math.max(0,s.target-s.now);
    const active=[...s.employees.filter(a=>a.onSite),...s.vehicles.filter(v=>v.driverOnFoot).map(v=>v.driverOnFoot),...s.guests.filter(a=>!a.left && a.state!=='inTown')];
    const agents=active.map(a=>renderPerson(a,residual));
    applyPersonalSpace(agents);
    const diners=new Map(agents.filter(a=>a.pose==='sit' && a.station?.startsWith('table')).map(a=>[a.station,a]));
    for(const [seat,guest] of diners){
      const opposite=seat.endsWith('Opposite')?seat.slice(0,-8):seat+'Opposite';
      if(diners.has(opposite)){
        guest.companion=diners.get(opposite).name;
        guest.mood='Sociable';
      }
    }
    computeSocialGaze(agents);
    const vehicles=s.vehicles.map(a=>{
      const v={...a,path:[...a.path]};if(v.moving&&residual>0)advancePath(v,v.speed*residual);
      return {id:v.id,model:v.model,kind:v.kind,driver:{...v.driver,activity:driverActivity(v),onFoot:!!v.driverOnFoot},x:v.x,z:v.z,facing:v.facing,moving:v.moving,state:v.state};
    });
    if (renderOnly) {
      // Lightweight 60 Hz frame slice for the 3D viewport: skips cloning 120 events,
      // 160 ledger postings, 160 kitchen trace records, and full staff schedules.
      const dryLots=s.kitchen.lots.filter(l=>l.store==='dry' && l.location==='stored');
      const dryUnits=dryLots.reduce((sum,l)=>sum+Object.values(l.items).reduce((a,b)=>a+b,0),0);
      return {
        minute:s.target,
        rooms:s.rooms.map(r=>({id:r.id,status:r.status,guestId:r.guestId,turnoverStage:r.turnoverStage??null})),
        agents,
        vehicles,
        kitchen:{
          stores:[{id:'dry',portions:dryUnits/4,items:dryUnits>0?[true]:[]}],
          receiving:s.kitchen.lots.filter(l=>l.location!=='stored').map(l=>({store:l.store,location:l.location})),
          batches:Object.values(s.kitchen.batches).map(b=>({raw:b.raw,stage:b.stage})),
        },
        stock:{linen:s.stock.linen,soiledLinen:s.stock.soiledLinen,laundryStage:s.washer?.stage??null},
        service:serviceSnapshot(s),
      };
    }
    const guestById=new Map(s.guests.map(g=>[g.id,g]));
    const staff=details?staffSnapshot(s):[];
    const drivers=details?driverSnapshot(s):[];
    const needs=new Map();
    if(details){
      for(const a of [...staff,...drivers])needs.set(a.id,a.needs);
      for(const {driver} of vehicles)driver.needs=needs.get(driver.id);
      for(const g of s.guests)if(!g.left)needs.set(g.id,guestNeeds(g,s.now));
      for(const person of agents)if(needs.has(person.id))person.needs=needs.get(person.id);
    }
    const rooms=s.rooms.map(r=>{
      const g=r.guestId?guestById.get(r.guestId):null;
      const tier=suiteTier(r.id);
      return {id:r.id,status:r.status,tier:tier.name,priority:s.economics.priorityRoom===r.id,guest:g?.name??null,guestId:r.guestId,rate:g?.quotedRate??(s.rate+tier.premium),
        ...(details && g?{needs:needs.get(g.id)}:{}),
        turnoverStage:r.turnoverStage??null,routine:publicRoutine(g),folio:g?.folio??0,departure:g?.departAt??null,dirtySince:r.dirtySince,
        activity:g?.activity??r.turnoverStage??(r.status==='ready'?'Available for check-in':r.status==='dirty'?'Awaiting housekeeping':'Turnover in progress')};
    });
    const counts=Object.fromEntries(['occupied','ready','dirty','cleaning'].map(status=>[status,rooms.filter(r=>r.status===status).length]));
    const revenue=s.finance.roomRevenue+s.finance.foodRevenue;
    return {
      minute:s.target,day:Math.floor(s.target/DAY)+1,rate:s.rate,rooms,
      agents,...(details?{staff,drivers,locals:localsSnapshot(s),departed:lives.departedGuests(),kitchen:kitchenSnapshot(s)}:{}),
      vehicles,
      events:s.events.map(e=>({...e})),ledger:s.ledger.map(e=>({...e})),
      finance:{...s.finance,revenue,accruedWages:Math.max(0,roundMoney(s.wages)),expenses:roundMoney(s.finance.expenses+s.wages),
        profit:roundMoney(revenue-s.finance.expenses-s.wages),openingCash:4250,openingReceivables:s.openingReceivables,
        ...economicsSnapshot(s)},
      stock:{...s.stock,laundryStage:s.washer?.stage??null,onOrder:s.supply?(s.supply.food-s.supply.receivedFood):0,orderEta:s.supply?.eta??null,deliveryStatus:s.supply?.stage??'No open delivery',laundryCycle:s.washer?.sets??0},
      metrics:{...s.metrics,covers:{...s.metrics.covers},...counts,available:counts.ready,occupancy:counts.occupied/rooms.length*100,
        waiting:s.deskQueue.length+s.guests.filter(g=>g.state==='waitRoom'||g.state==='deskOverflow').length},
      service:serviceSnapshot(s),reservationQueue:s.deskQueue.map(id=>guestById.get(id)?.name),
    };
  }

  function setRate(value) {
    const amount=Number(value);
    if(!Number.isFinite(amount)||amount<60||amount>450)return {ok:false,message:'Choose a nightly rate between $60 and $450.'};
    s.rate=Math.round(amount);
    note(s,'finance','New bookings quoted at $'+s.rate+' per night');
    return {ok:true,message:'New bookings will be quoted $'+s.rate+'.'};
  }

  function prioritizeRoom(roomId) {
    const r = s.rooms.find(room => room.id === String(roomId));
    if (!r) return { ok: false, message: 'Unknown room ' + roomId + '.' };
    if (r.status !== 'dirty') return { ok: false, message: 'Room ' + r.id + ' is not awaiting housekeeping.' };
    s.economics.priorityRoom = s.economics.priorityRoom === r.id ? null : r.id;
    const active = s.economics.priorityRoom === r.id;
    note(s, 'housekeeping', active ? 'Room ' + r.id + ' prioritized for next turnover' : 'Cleared housekeeping priority on room ' + r.id);
    return { ok: true, message: active ? 'Room ' + r.id + ' prioritized for housekeeping.' : 'Housekeeping priority cleared.' };
  }

  advance(startMinute-INITIAL);
  return {advance,snapshot,life:lives.read,away:lives.away,setRate,prioritizeRoom,orderSupplies:()=>orderSupplies(s),requestRoomService:()=>requestRoomMeal(s)};
}
