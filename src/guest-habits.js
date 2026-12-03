import { DAY, STEP, hold, minuteOfDay, restInRoom, roomStation, send } from './sim-motion.js';

// The first two appointments at each shared table are separate people.
// Some neighbours return for a later service with the same name and wardrobe.
const locals = [
  ['Sofia Park',0], ['Theo Lake',1], ['Noor Evans',3], ['Felix Cole',4], ['Mina Bell',0],
  ['Sol Rivera',1], ['Iris Shah',2], ['Juno Scott',3], ['Owen Hall',4], ['Nia Ellis',0],
  ['Ezra Lee',1], ['Ravi Fox',0], ['Ines Ford',1], ['Elena Rios',2], ['Ben Walsh',3],
  ['Cleo Dunn',4], ['Marta Soto',0], ['Ken Roy',1], ['Sal Gomez',2], ['Jo Bellamy',3],
];
// The first booking numbers preserve each regular’s menu rotation on opening day.
const usualOrder = [8,9,11,12,13,14,15,16,17,18,19,23,24,25,26,27,28,29,30,31];
const localAppointments = new Map([
  [446,0],[468,1],[501,2],[528,3],[560,4],[725,5],[738,6],[755,7],[773,8],[788,9],[810,10],
  [1040,11],[1060,12],[1090,13],[1105,14],[1125,15],[1142,16],[1155,17],[1174,18],[1193,19],
  [1221,0],[1270,1],[1305,12],
]);
const companions = new Map([[501,3],[528,2],[725,6],[738,5],[1090,14],[1105,13]]);
const byPurpose = {
  Breakfast: ['Eating before opening the shop',8],
  Lunch: ['Taking a lunch break from work',10],
  Dinner: ['Dining in the neighbourhood after work',18],
  Bar: ['Stopping for a drink on the way home',11],
};
export function localVisit(now, kind) {
  const time = minuteOfDay(now), index = localAppointments.get(time);
  if (index === undefined) throw new Error('No resident visit scheduled at '+time);
  const [name,wardrobe] = locals[index];
  const companion = companions.get(time);
  const [reason,patience] = byPurpose[kind];
  return {name, wardrobe, localId:'local-'+index, menuPreference:usualOrder[index],
    visitReason:companion!=null ? 'Meeting '+locals[companion][0]+' for '+kind.toLowerCase() : reason,
    waitLimit:companion!=null ? 22 : patience+(index%4),
    leaveReason:companion!=null ? 'Leaving to meet the friend elsewhere'
      : kind==='Lunch'||kind==='Breakfast' ? 'Leaving to get back to work' : 'Walking on to another neighbourhood spot'};
}

export function advanceRoomHabit(guest) {
  if (guest.state === 'toBasin') {
    hold(guest, 'washingUp', 'Washing up at the basin before '+(guest.bathTime==='morning'?'breakfast':'bed'),
      3.4+guest.preferred*2.3,'work');
  } else if (guest.state === 'toBag') {
    hold(guest, 'organizingBag', guest.bagTask, 2.8+guest.preferred*2,'work');
  } else if (guest.state !== 'washingUp' && guest.state !== 'organizingBag') return false;

  guest.remaining -= STEP;
  if (guest.remaining <= 0) restInRoom(guest);
  return true;
}

export function offerRoomHabit(s, guest) {
  const day = Math.floor(s.now/DAY), t = minuteOfDay(s.now), trip = guest.routine;
  const untilOut = trip.phase==='planned' ? trip.departAt-s.now : Infinity;
  if (untilOut < 6 || guest.departAt-s.now < 24) return;
  const base = roomStation(guest);
  if (guest.checkedInAt && s.now-guest.checkedInAt<24 && !guest.unpacked) {
    guest.unpacked = true;
    guest.bagTask = 'Unpacking a change of clothes at the bedside';
    send(guest, base+'Bed', 'toBag', 'Carrying an overnight bag to the bedside');
  } else if (untilOut <= 18 && guest.preparedForDay !== day) {
    guest.preparedForDay = day;
    guest.bagTask = trip.purpose==='Business' ? 'Packing meeting notes and a notebook' : 'Packing water and a city guide';
    send(guest, base+'Bed', 'toBag', 'Getting a day bag ready for '+trip.destination);
  } else {
    const bathTime = t<580 && s.now-guest.wakeAt<45 ? 'morning'
      : t>1240+Math.floor(guest.preferred*38) && t<1320 ? 'evening' : null;
    if (!bathTime || guest.lastWash===day+bathTime) return;
    guest.lastWash = day+bathTime;
    guest.bathTime = bathTime;
    send(guest, base+'Bath', 'toBasin', 'Going to the en-suite to wash up');
  }
}
