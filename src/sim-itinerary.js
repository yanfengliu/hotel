import { route, stations } from './layout.js';
import { townDay } from './town-day.js';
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
  let gate=visit.gate, lunchStop=!visit.afternoon, localWalk=false;
  if (guest.checkedInAt>=base) {
    const ready = Math.ceil(guest.checkedInAt)+28+guest.number%17;
    if (ready>departAt) {
      departAt=ready;
      if (returnAt-departAt<85) {
        // Short arrival-day walk after unpacking or dinner. Late arrivals stay in.
        departAt=Math.max(ready,base+1175+shift);
        returnAt=departAt+59+guest.number%22;
        if (returnAt>base+1290) return {...routine,phase:'settling'};
        destination='Old Town'; gate='townWest'; lunchStop=false; localWalk=true; stops=['Exploring the neighbourhood on foot','Stopping at the town square','Walking back through Old Town'];
      }
    }
  }
  return {...routine,destination,departAt,returnAt,gate,stops,lunchStop,localWalk};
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
  if (trip.phase==='planned') {
    if (guest.preparedForDay===trip.day) return 'Checking the route to '+trip.destination;
    if (trip.purpose==='Business') return 'Reviewing notes for the day';
    if (guest.lastHabit?.books) return 'Reading a book from the suite shelf';
    return 'Reading a guidebook in room '+guest.room;
  }
  if (trip.phase==='complete' && now-trip.returnAt < 100) return trip.purpose==='Business'
    ? 'Reviewing notes from '+trip.destination : 'Looking through photographs from '+trip.destination;
  return 'Reading in room '+guest.room;
}

// An early appointment or a full hotel restaurant can leave a resident
// without breakfast. Fit a café stop into the first long session, preserving
// the walk both ways, other appointments and the promised return time.
function planTownMeal(guest, now) {
  const trip=guest.routine, agenda=trip.agenda;
  for (const stop of agenda) if (stop.meal) stop.meal='Lunch';
  const t=now-trip.day*DAY;
  const kind=t<600?'Breakfast':t>=710 && t<870?'Lunch':null;
  if (!kind || guest.meals.has(kind+trip.day) || agenda.some(stop=>stop.meal===kind)) return;
  if (guest.needs.hunger<36) return;
  const duration=kind==='Breakfast'?15:22;
  const index=agenda.findIndex((stop,i)=>i>0 && !stop.meal && stop.at < trip.day*DAY+(kind==='Breakfast'?620:885)
    && agenda[i+1]?.at-stop.at>duration+12);
  if (index<0) return;
  const at=agenda[index].at;
  agenda[index].at+=duration;
  agenda.splice(index,0,{at,activity:'Stopping for '+kind.toLowerCase()+' at a café near '+trip.destination,meal:kind});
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
    trip.agenda=townDay(guest,s.now,trip.walkHomeAt);
    planTownMeal(guest,s.now);
    trip.stopIndex=0;
    hold(guest,'inTown',trip.agenda[0].activity,0);
    note(s,'guest',guest.name+' left for '+trip.destination);
  }
  if (guest.state!=='inTown') return false;
  if (s.now+1e-7>=trip.walkHomeAt) {
    trip.phase='returning';
    send(guest,'lobby','fromTown','Returning from '+trip.destination);
    return true;
  }
  const next=trip.agenda[trip.stopIndex+1];
  if(next && s.now>=next.at) {
    const finished=trip.agenda[trip.stopIndex];
    if (finished.meal) guest.meals.add(finished.meal+trip.day);
    trip.stopIndex++;
    guest.activity=next.activity;
  }
  return true;
}
