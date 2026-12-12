import { DAY, STEP, person, send, hold, roomStation, restInRoom, minuteOfDay, note, charge, post } from './sim-motion.js';

import { advanceTown, leaveForTown, roomActivity, updateDay } from './sim-itinerary.js';
import { advanceRoomHabit, localVisit, morningWashDue, offerRoomHabit } from './guest-habits.js';
import { deskAvailable, deskWorker } from './sim-staff-life.js';
import { curbPlaces, stations } from './layout.js';
import { advanceGardenStroll, guestHash, offerGardenStroll, shuttleWaitExpired } from './sim-behavior.js';
import { claimWaitSlot, deskOverflowSlots, diningWaitSlots, releaseWaitSlot } from './sim-spatial.js';
import { bookingWillingness, pickReadySuite, recordExperience, suiteTier } from './sim-economics.js';
import { advanceGuestNeeds, bedtime, rememberVisit, startGuestNeeds } from './guest-needs.js';

const names = ['Ada Hill','Remy Chen','Jules Hart','Maya Brooks','Luca Reyes','Isla Grant','Alex Lin','Robin Bell','Eli Finch','Amara James','Dara Holt','Imani Lloyd','Lena Orr','Tariq Hayes','June Daly','Anton King','Nico Dean','Alma Rowe','Max Tate','Clara Singh','Sam Wright','Tess Young','Ari Long','Nell West'];
const guestModels = ['summer-resort-vacationer','business-flyer','backpacker-traveller','formal-evening-gala-guest','luxury-first-class-guest'];

function guest(s, station) {
  const number = ++s.guestId;
  const slot = (number-1)%names.length;
  const family = (slot+Math.floor((number-1)/names.length)*7)%names.length;
  const name = names[slot].split(' ')[0]+' '+names[family].split(' ')[1];
  const a = person('g' + number, name, 'Guest', guestModels[(number-1)%guestModels.length], station, 51 + s.random()*21);
  a.number = number;
  a.folio = 0;
  a.room = null;
  a.order = null;
  a.seat = null;
  a.meals = new Set();
  a.quotedRate = s.rate;
  a.preferred = s.random();
  a.lastServed = -1000;
  a.stayNights = 1 + Math.floor(s.random()*3);
  s.guests.push(a);
  return a;
}

export function seedResidents(s) {
  for (let i=0;i<7;i++) {
    const room=s.rooms[i];
    const a=guest(s,'room'+room.id+'Bed');
    a.room=room.id; room.guestId=a.id; room.status='occupied';
    a.departAt = i === 6 ? 473 : i < 2 ? 596 + 31*i : DAY * (1 + i%2) + 570 + i*7;
    a.wakeAt= 408 + i*6;
    updateDay(a,s.now);
    a.quotedRate=(i%3===0 ? s.rate-12 : s.rate);
    hold(a,'sleep','Sleeping in room '+room.id,0,'sleep');
    startGuestNeeds(s,a);
    // Opening folios were earned during the preceding night. Their later settlement
    // increases cash, never the current simulation's room revenue a second time.
    a.folio=a.quotedRate;
    s.finance.receivables+=a.folio;
    s.openingReceivables+=a.folio;
  }
}

function joinDesk(s,a,purpose) {
  a.purpose=purpose;
  if (!s.deskQueue.includes(a.id) && s.deskQueue.length>=3) {
    const slot=claimWaitSlot(s.guests,a,deskOverflowSlots,'deskOverflowSlot');
    send(a,slot,'deskOverflow','Waiting for the reception queue to move');
    return;
  }
  releaseWaitSlot(a,'deskOverflowSlot');
  if (!s.deskQueue.includes(a.id)) s.deskQueue.push(a.id);
  const slot=Math.min(3,s.deskQueue.indexOf(a.id)+1);
  send(a,'queue'+slot,'queue',purpose==='bags' ? 'Queuing to collect luggage' :
    purpose==='out' ? 'Queuing to check out' : 'Queuing to check in');
}

export function arrive(s) {
  const active=s.guests.filter(a=>['queue','desk','waitRoom','toDesk','fromCurb'].includes(a.state) && !a.room).length;
  const roomLeft=s.rooms.filter(r=>r.status!=='occupied').length;
  const willingness=bookingWillingness(s,s.random());
  const due=s.guests.filter(g=>g.room && g.departAt<=s.now+45).length;
  if(active>=roomLeft+due || s.rate>willingness) {
    s.metrics.declined++;
    note(s,'frontdesk',s.rate>willingness?'Rate declined · inquiry released':'No vacancy · referred traveler to a nearby hotel');
    return;
  }
  const a=guest(s,'curb');
  a.willingness=willingness;
  startGuestNeeds(s,a);
  hold(a,'fromCurb','Collecting luggage at the curb',0.3);
  note(s,'traffic',a.name+' arrived by shuttle');
}

function loungeSeat(s) {
  return ['lounge','lounge2'].find(seat=>!s.guests.some(g=>g.loungeSeat===seat));
}

export function dropIn(s,kind) {
  const visit=localVisit(s.now,kind);
  if (s.guests.some(g=>!g.left && g.localId===visit.localId)) return;
  let a;
  if (kind === 'Morning café' || kind === 'Afternoon tea') {
    s.cafeId = (s.cafeId || 0) + 1;
    const speed = 54 + guestHash(visit.menuPreference ?? s.cafeId, Math.floor(s.now / DAY), 79) * 16;
    a = person('c' + s.cafeId, visit.name, 'Diner', guestModels[visit.wardrobe], 'streetExit', speed);
    a.number = 500 + s.cafeId;
    a.folio = 0; a.room = null; a.order = null; a.seat = null; a.meals = new Set(); a.lastServed = -Infinity;
    s.guests.push(a);
  } else {
    a = guest(s,'streetExit');
  }
  Object.assign(a, visit);
  a.model=guestModels[visit.wardrobe];
  a.role='Diner';a.visitKind=kind;a.waitAt=s.now;
  startGuestNeeds(s,a);
  a.visitDeadline=s.now+a.waitLimit;
  const waitSlot=claimWaitSlot(s.guests,a,diningWaitSlots,'diningWaitSlot');
  send(a,waitSlot,'walkIn',kind==='Bar'?'Approaching the bar':'Arriving for '+kind.toLowerCase());
}

export function advanceDesk(s) {
  if (!deskAvailable(s)) return;
  const desk=deskWorker(s);
  const a=s.guests.find(g=>g.id===s.deskQueue[0]);
  if (!a) {
    if (desk.activity.startsWith('Checking in ') || desk.activity.startsWith('Checking out ')) {
      desk.activity=desk.state==='coverDesk'?'Covering reception during the break':'Reception · ready for guests';
      desk.pose='idle';
    }
    return;
  }
  // Only the guest at the front of the line can enter the customer side of the desk.
  for(let i=0;i<s.deskQueue.length;i++){
    const g=s.guests.find(k=>k.id===s.deskQueue[i]);
    const target='queue'+Math.min(3,i+1);
    if(g?.state==='queue' && g.dest!==target) send(g,target,'queue',g.activity);
  }
  if (a.state==='queue' && !a.moving) {
    if (a.purpose==='in' && !s.rooms.some(r=>r.status==='ready')) {
      s.deskQueue.shift();a.loungeSeat=loungeSeat(s);a.waitAt=s.now;
      send(a,a.loungeSeat??'entry','waitRoom','Waiting for a clean room');
      note(s,'frontdesk',a.name+' will wait in the lounge for a clean room');return;
    }
    send(a,'desk','toDesk',a.purpose==='out'?'Presenting the room key':'Approaching reception');
  }
  if(a.state==='toDesk' && !a.moving) {
    if (desk.state==='onDutyTask') { desk.state='idle'; desk.dutyTask=null; desk.workMethod=null; }
    if (a.purpose==='bags') {
      hold(a,'desk','Collecting luggage from reception',.8);
      desk.activity='Checking out luggage for '+a.name;
    } else {
      hold(a,'desk',a.purpose==='in'?'Checking in':'Settling room folio',a.purpose==='in'?3.6:2.2);
      desk.activity=(a.purpose==='in'?'Checking in ':'Checking out ')+a.name;
    }
    desk.pose='work';
  }
  if(a.state!=='desk') return;
  a.remaining-=STEP;
  if(a.remaining>1e-6) return;
  s.deskQueue.shift();
  if (a.purpose==='bags') {
    a.luggage='collected';
    send(a,roomStation(a)+'Chair','toRoom','Carrying luggage to the room','carry');
  } else if(a.purpose==='out') {
    const r=s.rooms.find(room=>room.id===a.room);
    const amount=a.folio;
    post(s,'payment',a.name+' · paid folio',0,amount);
    s.finance.receivables-=amount;
    a.folio=0;r.guestId=null;r.status='dirty';r.dirtySince=s.now;
    note(s,'frontdesk','Room '+r.id+' checked out · $'+amount+' settled');
    s.metrics.checkOuts++;
    a.room=null;reserveShuttlePlace(s,a);
  } else {
    const r=pickReadySuite(s.rooms,a);
    r.status='occupied';r.guestId=a.id;a.room=r.id;
    const tier=suiteTier(r.id);
    // Apply suite tier premium for newly booked Deluxe/Garden suites after opening check-ins,
    // while keeping Classic rooms at the exact base quote and honoring locked pre-arrival quotes.
    if (s.now > 520 && tier.premium > 0 && (a.willingness ?? Infinity) >= a.quotedRate + tier.premium) {
      a.quotedRate += tier.premium;
    }
    a.departAt=(Math.floor(s.now/DAY)+a.stayNights)*DAY+565+Math.floor(90*s.random());
    a.wakeAt=s.now;
    a.checkedInAt=s.now;
    updateDay(a,s.now);
    s.metrics.checkIns++;
    if (a.waitAt && s.now - a.waitAt > 12) recordExperience(s, 3.6, a.name + ' waited in the lobby for a clean room');
    else recordExperience(s, 4.7);
    note(s,'frontdesk',a.name+' checked into '+r.id+' ('+tier.name+') · $'+a.quotedRate+' nightly');
    if (s.bellQueue && s.staff.porter?.duty) {
      a.luggage='waiting';
      s.bellQueue.push({guestId:a.id,guestName:a.name,roomId:r.id,createdAt:s.now});
      restInRoom(a);
    } else {
      a.luggage='collected';
      send(a,roomStation(a)+'Chair','toRoom','Carrying luggage to the room','carry');
    }
  }
}

export function reserveShuttlePlace(s,guest) {
  const reserved = new Set(s.guests.filter(g=>!g.left).map(g=>g.curbPlace));
  const place = curbPlaces.find(id=>!reserved.has(id));
  if (!place) {
    note(s,'traffic',guest.name+' took the pedestrian exit · shuttle waiting area full');
    send(guest,'streetExit','leftOnFoot','Continuing on foot');
    return;
  }
  guest.curbPlace = place;
  guest.curbAt = s.now;
  send(guest,place,'toCurb','Leaving with luggage');
}

export function nightAudit(s) {
  let occupied=0;
  for(const a of s.guests) if(a.room) {
    charge(s,a,'room','Room '+a.room+' · nightly charge',a.quotedRate);
    occupied++;
    a.meals.clear();
  }
  note(s,'finance','Night audit posted '+occupied+' occupied rooms');
}

function visitLounge(s,a,activity) {
  const seat=loungeSeat(s);
  if (!seat) return false;
  a.loungeSeat=seat;
  a.loungeActivity=activity;
  send(a,seat,'toLounge','Walking to the reading lounge');
  return true;
}

export function advanceGuests(s,tryMeal) {
  for(const a of s.guests) {
    if (a.needs) advanceGuestNeeds(s,a);
    updateDay(a,s.now);
    if(a.moving)continue;
    if(a.room && advanceTown(s,a))continue;
    if(a.room && advanceGardenStroll(s,a))continue;
    if(a.room && advanceRoomHabit(a,s))continue;
    if(a.state==='fromTown') {
      a.routine.phase='complete';
      note(s,'guest',a.name+' returned from '+a.routine.destination);
      if(!tryMeal(s,a) && !visitLounge(s,a,a.routine.purpose==='Business'?'Writing up meeting notes':'Reading in the lounge after the outing')) restInRoom(a);
      continue;
    }
    if(a.state==='toPackWardrobe') {
      hold(a,'packWardrobe','Gathering clothes from the wardrobe for checkout',3.8,'work');
      continue;
    }
    if(a.state==='packWardrobe') {
      a.remaining-=STEP;
      if(a.remaining<=0 || s.now>=a.departAt-14) {
        send(a,roomStation(a)+'Aisle','toPack','Packing suitcase for checkout');
      }
      continue;
    }
    if(a.state==='toPack')hold(a,'packing','Packing suitcase for checkout',0,'work');
    if(a.state==='packing') {
      if(s.now>=a.departAt)joinDesk(s,a,'out');
      continue;
    }
    if(a.state==='fromCurb') {
      a.remaining-=STEP;
      if(a.remaining<=0)joinDesk(s,a,'in');
      continue;
    }
    if(a.state==='toCurb') {
      hold(a,'waitShuttle','Waiting for departure shuttle',0);
      a.waitAt=s.now;
      continue;
    }
    if(a.state==='waitShuttle' && shuttleWaitExpired(s,a)) {
      a.curbPlace=null;
      recordExperience(s, 3.2, a.name + ' left on foot after waiting for the shuttle');
      send(a,'streetExit','leftOnFoot','Continuing on foot');
      continue;
    }
    if(a.state==='leftOnFoot'){
      rememberVisit(s,a);
      releaseWaitSlot(a,'diningWaitSlot');releaseWaitSlot(a,'deskOverflowSlot');a.left=true;continue;
    }
    if(a.state==='deskOverflow') {
      if(s.deskQueue.length<3)joinDesk(s,a,a.purpose);
      continue;
    }
    if(a.state==='waitRoom') {
      a.pose=a.loungeSeat?'sit':'idle';
      if(s.rooms.some(r=>r.status==='ready') && !s.deskQueue.some(id=>s.guests.find(g=>g.id===id)?.purpose==='in')) {
        a.loungeSeat=null;joinDesk(s,a,'in');
      } else if(s.now-a.waitAt>60) {
        a.loungeSeat=null;s.metrics.declined++;
        recordExperience(s, 2.2, a.name + ' accepted referral after a 60-minute room wait');
        note(s,'frontdesk',a.name+' accepted referral after waiting for a room');
        send(a,'streetExit','leftOnFoot','Leaving for alternative accommodation');
      }
      continue;
    }
    if(a.state==='toRoom') { hold(a,'inRoom',roomActivity(a,s.now),0,'sit'); a.inRoomSince=s.now; }
    if(a.state==='toBed')hold(a,'sleep','Sleeping in room '+a.room,0,'sleep');
    if(a.state==='sleep') {
      if(s.now>=a.wakeAt)restInRoom(a);
      continue;
    }
    if(a.state==='toLounge') {
      hold(a,'outing',a.loungeActivity,18+(a.number%5)*5,'sit');
    }
    if(a.state==='outing') {
      if(leaveForTown(s,a))continue;
      a.remaining-=STEP;
      if(a.remaining<=0){a.loungeSeat=null;restInRoom(a);}
      continue;
    }
    if(!a.room || a.state!=='inRoom')continue;
    if(s.now>=a.departAt){joinDesk(s,a,'out');continue;}
    if (a.luggage==='self') { joinDesk(s,a,'bags');continue; }
    if (a.luggage==='waiting' || a.luggage==='delivery') {
      a.activity='Checking the welcome booklet while waiting for luggage';
      continue;
    }
    // Let early arrivals unpack and freshen up before joining breakfast,
    // even when the porter took longer than the usual dining offset.
    if ((a.checkedInAt && !a.unpacked) || morningWashDue(a,s.now)) {
      offerRoomHabit(s,a);
      if (a.state!=='inRoom') continue;
    }
    const t=minuteOfDay(s.now), day=Math.floor(s.now/DAY);
    if(t>=bedtime(a) || t<360) {
      a.wakeAt=(day+(t>=1320?1:0))*DAY+408+(a.number%8)*6;
      send(a,roomStation(a)+'Bed','toBed','Turning in for the night');continue;
    }
    if (a.departAt-s.now<=22) {
      const target = stations[roomStation(a)+'Nook'] ? roomStation(a)+'Nook' : roomStation(a)+'Aisle';
      send(a,target,target.endsWith('Nook')?'toPackWardrobe':'toPack','Gathering belongings for checkout');continue;
    }
    if(leaveForTown(s,a))continue;
    if(a.departAt-s.now>45 && tryMeal(s,a))continue;
    const outingKey='walk'+day;
    if(!a.meals.has(outingKey) && t>610+(a.number%6)*12 && t<690 && a.departAt-s.now>80) {
      if(visitLounge(s,a,'Reading in the lounge')){a.meals.add(outingKey);continue;}
    }
    const pmLoungeKey='loungePm'+day;
    if(!a.meals.has(pmLoungeKey) && t>930+(a.number%5)*14 && t<1050 && a.departAt-s.now>90) {
      if(visitLounge(s,a,'Relaxing in the afternoon lounge')){a.meals.add(pmLoungeKey);continue;}
    }
    if(offerGardenStroll(s,a))continue;
    offerRoomHabit(s,a);
  }
  s.guests=s.guests.filter(a=>!a.left);
}
