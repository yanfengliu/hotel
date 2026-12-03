import { stations, vehicleRoutes } from './layout.js';
import { DAY, STEP, minuteOfDay, advancePath, send, hold, note, post } from './sim-motion.js';
import { arrive } from './sim-stays.js';

export const positions = [
  ['front','Avery Stone','Receptionist','front-desk-receptionist','reception',0,1440,24],
  ['cleaner','Emilia Reed','Housekeeper','housekeeping-attendant','laundry',420,1020,21],
  ['chef','Leo Park','Chef','artisan-chef','kitchen',385,1300,28],
  ['server','Mina Moss','Server','formal-dining-waiter','service',410,1330,21],
  ['bar','Rafael Grey','Bartender','lounge-mixologist-bartender','bar',1005,1395,23],
  ['porter','Finn West','Porter','hotel-bellhop-porter','receiving',390,1320,20],
];
const standby = {front:'Reception · ready for guests',cleaner:'Checking housekeeping board',chef:'Preparing the kitchen',server:'Standing by at the pass',bar:'Tending the bar',porter:'Receiving and luggage service'};

export function advanceStaff(s) {
  const t=minuteOfDay(s.now);
  for(const [id,, , ,home,start,end,wage] of positions) {
    const a=s.staff[id];
    const on=t>=start && t<end;
    const mustFinish=(id==='chef'||id==='server') && s.orders.some(o=>!['Eating','Complete'].includes(o.status) && o.kind!=='Bar');
    const barFinish=id==='bar' && s.orders.some(o=>o.kind==='Bar' && o.status!=='Eating');
    if(!on && !mustFinish && !barFinish && a.state==='idle' && a.duty) {
      send(a,'streetExit','offShift','Clocking out');
    }
    if(a.state==='offShift'&&!a.moving) {a.duty=false;a.state='off';}
    if(on&&(a.state==='off'||a.state==='offShift')) {
      a.duty=true;send(a,home,'returnStaff','Opening the '+a.role.toLowerCase()+' station');
    }
    if(a.state==='returnStaff' && !a.moving)hold(a,'idle',standby[id],0);
    // Keep each post staffed through relief rather than assigning one worker a 24-hour shift.
    if(a.duty && a.state==='idle' && !a.moving) {
      const relief=id==='front'?(t<420||t>=1380?'Noel Ward':t>=900?'Blair Stone':'Avery Stone')
        :id==='chef'?(t>=870?'Priya Shah':'Leo Park')
        :id==='server'?(t>=880?'Sage Tran':'Mina Moss')
        :id==='porter'?(t>=875?'Kai Webb':'Finn West'):null;
      if(relief && a.name!==relief) {
        a.name=relief;
        note(s,'system',a.role+' shift handover · '+relief+' on duty');
      }
    }
    if(a.duty)s.wages+=wage*STEP/60;
  }
}

export function advanceLaundry(s) {
  const a=s.staff.cleaner;
  if(s.washer && s.now>=s.washer.done) {
    s.stock.linen+=s.washer.sets;
    post(s,'laundry','Laundry · wash, dry and fold '+s.washer.sets+' sets',-s.washer.sets*1.25,-s.washer.sets*1.25);
    note(s,'housekeeping',s.washer.sets+' clean linen sets returned to stock');s.washer=null;
  }
  if(!a.duty||a.moving)return;
  if(a.state==='cleanRoom') {
    const room=s.rooms.find(r=>r.id===a.task);
    if(room.status!=='dirty')throw new Error('Turnover requires a vacated room');
    room.status='cleaning';hold(a,'cleaning','Stripping and cleaning room '+room.id,24+s.random()*9,'work');
    note(s,'housekeeping','Turnover started · room '+room.id);
  } else if(a.state==='cleaning') {
    a.remaining-=STEP;
    if(a.remaining>1e-6)return;
    const r=s.rooms.find(x=>x.id===a.task);
    r.status='ready';r.dirtySince=null;a.task=null;
    s.metrics.roomsCleaned++;
    note(s,'housekeeping','Room '+r.id+' inspected and ready');
    send(a,'laundry','returnLinen','Returning used linen to the laundry','carry');
  } else if(a.state==='returnLinen') {
    s.stock.soiledLinen++;hold(a,'idle',standby.cleaner,0);
  } else if(a.state==='idle') {
    if(!s.washer && s.stock.soiledLinen>=2) {
      const sets=Math.min(4,s.stock.soiledLinen);s.stock.soiledLinen-=sets;s.washer={sets,done:s.now+47};
      note(s,'housekeeping','Laundry started · '+sets+' linen sets');
    }
    const dirty=s.rooms.filter(r=>r.status==='dirty').sort((a,b)=>a.dirtySince-b.dirtySince)[0];
    if(dirty && s.stock.linen>0) {
      s.stock.linen--;a.task=dirty.id;
      send(a,'room'+dirty.id+'Bed','cleanRoom','Taking fresh linen to room '+dirty.id,'carry');
    }
  }
}

export function orderSupplies(s,eta) {
  if(s.supply) return {ok:false,message:'A supplier delivery is already scheduled.'};
  if(s.stock.food>=60)return {ok:false,message:'The pantry is still well stocked.'};
  const t=minuteOfDay(s.now),day=Math.floor(s.now/DAY);
  const time=eta ?? (t<390?(day*DAY+400):t>=1260?((day+1)*DAY+410):s.now+35);
  s.supply={eta:time,stage:'Ordered',food:24,linen:(s.stock.linen+s.stock.soiledLinen+(s.washer?.sets??0)<5?2:0)};
  note(s,'delivery','Supplier confirmed · 24 pantry portions');
  return {ok:true,message:'24 portions ordered for delivery.'};
}

function vehicle(s,kind,points) {
  const id=kind==='trafficEast'||kind==='trafficWest'?'traffic-'+(++s.tripId):kind;
  const model=kind==='shuttle'?'executive-shuttle-minibus':kind==='supplier'?'parcel-delivery-van':'vintage-roadster-coupe';
  const speed=kind.startsWith('traffic')?130:47;
  const v={id,kind,model,...points[0],path:points.slice(1),speed,facing:Math.atan2(points[1].x-points[0].x,points[1].z-points[0].z),moving:true,state:'inbound',dwell:0};
  s.vehicles.push(v);return v;
}

function driveOut(v) {
  v.path=vehicleRoutes[v.kind+'Out'].slice(1);v.moving=true;v.state='outbound';
}

function deskTrips(s,t) {
  // A scheduled shuttle circulates every forty minutes. Reservations are spaced across
  // curb calls, with one early arrival and a busier check-in period after 14:00.
  if(s.now<s.nextShuttle)return;
  if(s.vehicles.some(v=>v.kind==='trafficEast'||(v.kind==='supplier' && v.state==='inbound')))return;
  s.nextShuttle+=40;
  if(t<390||t>=1330||s.vehicles.some(v=>v.kind==='shuttle'))return;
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
    const clear=dir==='trafficWest' || (!s.vehicles.some(v=>v.kind==='shuttle'||(v.kind==='supplier'&&v.state==='inbound')) && s.nextShuttle-s.now>1.2);
    if(clear && vehicleRoutes[dir]) {
      vehicle(s,dir,vehicleRoutes[dir]);s.nextThrough=s.now+3.5+s.random()*8;
    }
  }
  if(s.supply?.stage==='Ordered' && s.now>=s.supply.eta &&
    !s.vehicles.some(v=>v.kind==='supplier' || v.kind==='trafficEast' || (v.kind==='shuttle' && v.state==='inbound')) &&
    !pedestriansAtDriveway(s.guests)) {
    vehicle(s,'supplier',vehicleRoutes.supplierIn);s.supply.stage='In transit';
  }
  for(const v of s.vehicles) {
    if(v.moving)advancePath(v,v.speed*STEP);
    if(v.moving)continue;
    if(v.state==='outbound'||v.kind.startsWith('traffic')){v.left=true;continue;}
    if(v.state==='inbound') {
      if(v.kind==='supplier') {
        s.supply.stage='At loading dock';v.state='unloading';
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
  const a=s.staff.porter;
  if(!a.duty||a.moving)return;
  if(a.state==='idle' && s.supply?.stage==='At loading dock') {
    s.supply.stage='Receiving';send(a,'loading','atDock','Meeting the supplier');
  } else if(a.state==='atDock') {
    hold(a,'unloading','Checking the delivery manifest',3.5,'work');
  } else if(a.state==='unloading') {
    a.remaining-=STEP;
    if(a.remaining>1e-6)return;
    const van=s.vehicles.find(v=>v.kind==='supplier');
    driveOut(van);s.supply.stage='Moving to pantry';send(a,'receiving','storeCrates','Taking supplies to the pantry','carry');
  } else if(a.state==='storeCrates') {
    const load=s.supply;const cost=load.food*4+load.linen*8;
    s.stock.food+=load.food;s.stock.linen+=load.linen;s.metrics.deliveries++;
    // Pantry purchases transfer cash into inventory. Ingredient cost hits profit only
    // when a portion is taken for a guest, preventing the same purchase being expensed twice.
    post(s,'supplier','Pantry delivery · '+load.food+' portions',-load.linen*8,-cost);
    note(s,'delivery','Pantry received '+load.food+' portions · supplier paid $'+cost);
    s.supply=null;hold(a,'idle',standby.porter,0);
  }
  if(!s.supply&&s.stock.food<=9)orderSupplies(s);
}
