import { route, stations } from './layout.js';
import { DAY, STEP, hold, note, send } from './sim-motion.js';

// A booking carries its own interests. Each itinerary is a day in town;
// no additional draw from the shared traffic and reservations RNG is needed.
const visits = [
  { purpose:'Business', start:500, end:1010, gate:'townEast', outings:[
    ['Merchant Exchange','Meeting a client at the Exchange','Having lunch with a client','Reviewing proposals at the Exchange'],
    ['Convention Hall','Attending the morning conference','Having lunch with delegates','Joining the afternoon workshops']] },
  { purpose:'Leisure', start:705, end:966, gate:'townWest', outings:[
    ['Old Town','Joining the Old Town walking tour','Stopping at the market for lunch','Exploring the old bookshops'],
    ['River Quarter','Walking the riverside trail','Having lunch by the river','Visiting the boat museum']] },
  { purpose:'Leisure', start:752, end:1050, gate:'townEast', outings:[
    ['Museum Quarter','Visiting the city museum','Having lunch in the museum café','Exploring the sculpture galleries'],
    ['Harbour Gardens','Visiting the glasshouses','Having lunch at the gardens','Walking through the harbour gardens']] },
  { purpose:'Leisure', start:550, end:889, gate:'townWest', outings:[
    ['Market Square','Browsing the morning market','Having lunch at a food stall','Shopping for local produce'],
    ['Old Harbour','Walking around the fishing harbour','Having lunch on the quay','Visiting the maritime collection']] },
  { purpose:'Business', afternoon:true, start:794, end:1045, gate:'townEast', outings:[
    ['Design District','Meeting the project team','Reviewing the project brief','Visiting the client studio'],
    ['Civic Centre','Calling on a client','Reviewing plans with the client','Attending a project review']] },
];
const profile = n => visits[n<.25?0:n<.43?1:n<.63?2:n<.78?3:4];

const walkToLobby = new Map();
function minutesToLobby(gate, speed) {
  if (!walkToLobby.has(gate)) {
    const path=[stations[gate],...route(gate,'lobby',{publicOnly:true})];
    let metres=0;
    for (let i=1;i<path.length;i++) metres+=Math.hypot(path[i].x-path[i-1].x,path[i].z-path[i-1].z);
    walkToLobby.set(gate,metres);
  }
  return Math.ceil(walkToLobby.get(gate)/(speed*STEP))*STEP;
}

function planFor(guest, day) {
  const visit = profile(guest.preferred), base = day*DAY;
  const routine = { day, purpose:visit.purpose, phase:'planned', destination:null, departAt:null, returnAt:null };
  // Departure mornings are reserved for breakfast, preparing to leave and checkout.
  if (Math.floor(guest.departAt/DAY)===day) return {...routine,phase:'checkout'};
  const variant = (day+guest.number)%visit.outings.length;
  const shift = ((guest.number*17+day*23)%39)-19;
  let departAt = base+visit.start+shift, returnAt = base+visit.end+((guest.number*11+day*7)%41)-20;
  let [destination,...stops] = visit.outings[variant];
  let gate=visit.gate, lunchStop=!visit.afternoon;
  if (guest.checkedInAt>=base) {
    const ready = Math.ceil(guest.checkedInAt)+28+guest.number%17;
    if (ready>departAt) {
      departAt=ready;
      if (returnAt-departAt<85) {
        // Short arrival-day walk after unpacking or dinner. Late arrivals stay in.
        departAt=Math.max(ready,base+1175+shift);
        returnAt=departAt+59+guest.number%22;
        if (returnAt>base+1290) return {...routine,phase:'settling'};
        destination='Old Town'; gate='townWest'; lunchStop=false; stops=['Exploring the neighbourhood on foot','Stopping at the town square','Walking back through Old Town'];
      }
    }
  }
  return {...routine,destination,departAt,returnAt,gate,stops,lunchStop};
}

export function updateDay(guest, now) {
  if (!guest.room) return;
  const day=Math.floor(now/DAY);
  if (guest.routine?.day!==day) guest.routine=planFor(guest,day);
}

export function publicRoutine(guest) {
  if (!guest?.routine) return null;
  const { purpose, destination, departAt, returnAt, phase }=guest.routine;
  return { purpose, destination, departAt, returnAt, phase };
}

export function roomActivity(guest, now) {
  const trip=guest.routine;
  if (trip.phase==='checkout' && guest.departAt-now<90) return 'Checking travel documents before checkout';
  if (trip.phase==='planned') return trip.purpose==='Business'?'Reviewing notes for the day':'Reading a guidebook in room '+guest.room;
  return 'Reading in room '+guest.room;
}

export function leaveForTown(s, guest) {
  const trip=guest.routine;
  if (trip.phase!=='planned' || s.now<trip.departAt) return false;
  // An active meal or the reception queue owns the guest until it releases them.
  if (s.now>trip.returnAt-30) { trip.phase='settling';trip.destination=null;trip.departAt=null;trip.returnAt=null;return false; }
  trip.phase='outbound';
  trip.departAt=s.now;
  guest.loungeSeat=null;
  send(guest,trip.gate,'toTown','Walking to '+trip.destination);
  return true;
}

export function advanceTown(s,guest) {
  const trip=guest.routine;
  if (guest.state==='toTown') {
    trip.phase='away';
    trip.walkHomeAt=trip.returnAt-minutesToLobby(trip.gate,guest.speed);
    hold(guest,'inTown',trip.stops[0],0);
    note(s,'guest',guest.name+' left for '+trip.destination);
  }
  if (guest.state!=='inTown') return false;
  if (s.now+1e-7>=trip.walkHomeAt) {
    trip.phase='returning';
    send(guest,'lobby','fromTown','Returning from '+trip.destination);
    return true;
  }
  const time=s.now-trip.day*DAY, fraction=(s.now-trip.departAt)/(trip.returnAt-trip.departAt);
  // A daytime outing includes lunch in town. Late-starting appointments and
  // evening walks move straight on to their afternoon or homeward activity.
  let stop;
  if (trip.lunchStop) {
    const spansLunch=trip.departAt<trip.day*DAY+798 && trip.returnAt>trip.day*DAY+730;
    stop=spansLunch ? (time<730?0:time<798?1:2) : (fraction<.52?0:2);
  } else {
    stop=fraction<.38?0:fraction<.65?1:2;
  }
  guest.activity=trip.stops[stop];
  return true;
}
