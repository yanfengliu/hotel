import { assignDriver, startUnloading, advanceSupplierDriver, advanceDriverLives } from './sim-drivers.js';
import { stations, vehicleRoutes } from './layout.js';
import { DAY, STEP, minuteOfDay, advancePath, send, hold, note } from './sim-motion.js';
import { arrive } from './sim-stays.js';
import { planShipment, recordKitchen } from './sim-kitchen.js';

import { advanceReceiving } from './sim-receiving.js';
import { advanceBellhop, expireBellJobs } from './sim-bellhop.js';

export { advanceStaff } from './sim-staff-life.js';
export { advanceLaundry } from './sim-housekeeping.js';

export function orderSupplies(s,eta) {
  if(s.supply) return {ok:false,message:'A supplier delivery is already scheduled.'};
  if(s.stock.food>=60 && !s.kitchen.shortage)return {ok:false,message:'The pantry is still well stocked.'};
  const t=minuteOfDay(s.now),day=Math.floor(s.now/DAY);
  const time=eta ?? (t>=1260?(day+1)*DAY+410:Math.max(day*DAY+400,s.now+35));
  const cleaner=s.staff?.cleaner;
  const inRoom=cleaner?.freshLinen || cleaner?.usedLinen || 0;
  const linen=s.stock.linen+s.stock.soiledLinen+(s.washer?.sets??0)+inRoom<5?2:0;
  s.supply={...planShipment(s,time),eta:time,stage:'Ordered',food:24,receivedFood:0,linen,linenLocation:linen?'van':null};
  for (const lot of s.supply.crates) {
    recordKitchen(s,{name:s.supply.supplier,role:'Supplier',station:null},'ordered','Confirmed '+lot.store+' case',{lot});
  }
  note(s,'delivery',s.supply.supplier+' confirmed · 24 pantry portions');
  return {ok:true,message:'24 portions ordered for delivery.'};
}

const trafficModels = ['compact-hatchback-386417', 'city-taxi-eefa91', 'vintage-roadster-coupe'];
function vehicle(s,kind,points) {
  const id=kind==='trafficEast'||kind==='trafficWest'?'traffic-'+(++s.tripId):kind;
  const model=kind==='shuttle'?'executive-shuttle-minibus':kind==='supplier'?'parcel-delivery-van':trafficModels[s.tripId%trafficModels.length];
  // Speeds in metres per minute. A different approach speed per motorist
  // leaves the simulation's random sequence for guest and inventory choices.
  const speed=kind.startsWith('traffic') ? 190+(s.tripId*37)%80 : kind==='shuttle'?60:54;
  const v={id,kind,model,...points[0],path:points.slice(1),speed,facing:Math.atan2(points[1].x-points[0].x,points[1].z-points[0].z),moving:true,state:'inbound',dwell:0};
  assignDriver(v,s.now,s.tripId);
  s.vehicles.push(v);return v;
}

function driveOut(v) {
  v.path=vehicleRoutes[v.kind+'Out'].slice(1);v.moving=true;v.state='outbound';
  v.speed=24;
}

function driveStep(v) {
  advancePath(v,v.speed*STEP);
  if(!v.moving || v.kind.startsWith('traffic')) return;
  if(v.state==='outbound') {
    const atCorner=v.kind==='supplier' && v.z>-13;
    v.speed=Math.min(atCorner?48:140,v.speed+20);
  } else {
    // Slow through the turn and roll the last few metres to the door.
    const stop=v.path.at(-1);
    const distance=Math.hypot(stop.x-v.x,stop.z-v.z);
    v.speed=Math.min(v.speed,Math.max(21,12+distance*3.3));
  }
}

function deskTrips(s,t) {
  // A scheduled shuttle circulates every forty minutes. Reservations are spaced across
  // curb calls, with one early arrival and a busier check-in period after 14:00.
  if(s.now<s.nextShuttle)return;
  if(s.vehicles.some(v=>(v.kind==='trafficEast' && Math.abs(v.x)<24.8)||(v.kind==='supplier' && v.state==='inbound')))return;
  s.nextShuttle+=40;
  if(t<390||t>=1330||s.vehicles.some(v=>v.kind==='shuttle' && v.x<24.8))return;
  const v=vehicle(s,'shuttle',vehicleRoutes.shuttleIn);
  const slot=Math.round((t-409)/40);
  v.drop=[2,11,13,14,16,18].includes(slot)?(slot===14?2:1):0;
}

// One door serves alighting guests first, then one waiting guest at a time.
export function boardShuttle(s,v) {
  const passenger=s.guests.find(g=>g.id===v.boardingId);
  if(passenger) {
    if(passenger.moving)return;
    if(passenger.state==='toShuttleDoor') {
      hold(passenger,'boardingShuttle','Boarding the shuttle',.35);
      return;
    }
    passenger.remaining-=STEP;
    if(passenger.remaining>1e-6)return;
    passenger.curbPlace=null;
    passenger.left=true;
    v.boardingId=null;
    v.boarded++;
    s.metrics.shuttleBoardings++;
    note(s,'traffic',passenger.name+' boarded the departure shuttle');
  }
  if(v.boarded>=8 || v.dwell<=0 || v.drop>0 || s.guests.some(g=>g.state==='fromCurb'))return;
  const next=s.guests.filter(g=>!g.left && g.state==='waitShuttle')
    .sort((a,b)=>a.curbAt-b.curbAt || a.number-b.number)[0];
  if(next) {
    v.boardingId=next.id;
    send(next,'shuttleDoor','toShuttleDoor','Walking to the shuttle door');
  }
}

// Wait outside the simulation until an arriving van has a clear turn. Its
// rear clears the pavement within 0.30 simulated minutes of entering the road.
function pedestriansAtDriveway(guests) {
  const crossing=stations.drivewayCrossing;
  return guests.some(guest=>{
    if (!guest.moving) return false;
    const dx=Math.abs(guest.x-crossing.x);
    if (dx<3.2 && Math.abs(guest.z-crossing.z)<1.4) return true;
    return dx<3.2+guest.speed*.30 && guest.path.some(p=>p.x===crossing.x && p.z===crossing.z);
  });
}

export function advanceTraffic(s) {
  const t=minuteOfDay(s.now);
  deskTrips(s,t);
  if(s.now>=s.nextThrough && t>=340 && t<1390) {
    const dir=s.tripId%2?'trafficEast':'trafficWest';
    const clear=dir==='trafficWest' || (!s.vehicles.some(v=>(v.kind==='shuttle' && v.x<24.8)||(v.kind==='supplier'&&v.state==='inbound')) && s.nextShuttle-s.now>1.2);
    if(clear && vehicleRoutes[dir]) {
      vehicle(s,dir,vehicleRoutes[dir]);s.nextThrough=s.now+3.5+s.random()*8;
    }
  }
  if(s.supply?.stage==='Ordered' && s.now>=s.supply.eta &&
    !s.vehicles.some(v=>v.kind==='supplier' || (v.kind==='trafficEast' && Math.abs(v.x)<24.8) || (v.kind==='shuttle' && v.state==='inbound')) &&
    !pedestriansAtDriveway([...s.guests, ...(s.employees || [])])) {
    vehicle(s,'supplier',vehicleRoutes.supplierIn);s.supply.stage='In transit';
  }
  for(const v of s.vehicles) {
    if(v.kind==='supplier' && advanceSupplierDriver(v))driveOut(v);
    if(v.moving)driveStep(v);
    if(v.moving)continue;
    if(v.state==='outbound'||v.kind.startsWith('traffic')){v.left=true;continue;}
    if(v.state==='inbound') {
      if(v.kind==='supplier') {
        s.supply.stage='At loading dock';v.state='unloading';startUnloading(v);
        note(s,'delivery','Supplier van reached the loading dock');
      } else {
        v.state='boarding';v.dwell=3;v.boarded=0;v.boardingId=null;
        if(v.drop>0){arrive(s);v.drop--;v.nextDrop=s.now+0.35;}
      }
    } else if(v.state==='boarding') {
      if(v.drop>0 && s.now>=v.nextDrop){arrive(s);v.drop--;v.nextDrop=s.now+0.35;}
      boardShuttle(s,v);
      v.dwell-=STEP;if(v.dwell<=1e-6 && !v.boardingId)driveOut(v);
    }
  }
  s.vehicles=s.vehicles.filter(v=>!v.left);
  expireBellJobs(s);
  const a=s.staff.porter;
  if(a.duty && !a.moving) {
    const hadSupply=Boolean(s.supply);
    advanceReceiving(s,a);
    if(!a.moving && !(hadSupply && !s.supply))advanceBellhop(s,a);
    if(!s.supply && (s.stock.food<=9 || (s.kitchen.shortage && !s.kitchen.lots.some(l=>l.location!=='stored'))))orderSupplies(s);
  }
  advanceDriverLives(s);
}
