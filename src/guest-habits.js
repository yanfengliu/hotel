import { DAY, STEP, hold, minuteOfDay, restInRoom, roomStation, send } from './sim-motion.js';
import { suiteDesigns } from './suite-design.js';
import { guestHash } from './sim-behavior.js';
import { stations } from './layout.js';
import { personalityFor, updateMind } from './human-mind.js';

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
  [446,0],[468,1],[501,2],[528,3],[560,4],
  [610,15],[628,16],[636,17],[695,18],
  [725,5],[738,6],[755,7],[773,8],[788,9],[810,10],
  [860,4],[895,7],[922,8],[932,9],[962,10],[1015,19],
  [1040,11],[1060,12],[1090,13],[1105,14],[1125,15],[1142,16],[1155,17],[1174,18],[1193,19],
  [1221,0],[1270,1],[1305,12],
]);
const companions = new Map([[501,3],[528,2],[628,17],[636,16],[725,6],[738,5],[922,9],[932,8],[1090,14],[1105,13]]);
const byPurpose = {
  Breakfast: ['Eating before opening the shop',8],
  'Morning café': ['Stopping in for coffee and a pastry',10],
  Lunch: ['Taking a lunch break from work',10],
  'Afternoon tea': ['Meeting for afternoon tea and pastry',12],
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

function suiteNookTask(roomId, step) {
  const design = suiteDesigns[roomId];
  if (step % 2 === 1) {
    return { pose: 'idle', activity: 'Looking out the rear window toward the creek', walk: 'Walking to the rear window', minutes: 4.2 };
  }
  if (design?.storage === 'compact-minibar-fridge') {
    return { pose: 'work', activity: 'Making a cup of tea at the suite minibar', walk: 'Walking to the suite minibar', minutes: 3.4 };
  }
  if (design?.storage?.includes('bookcase')) {
    return { pose: 'work', activity: 'Browsing books on the suite shelf', walk: 'Walking to the suite bookcase', minutes: 3.6 };
  }
  return { pose: 'work', activity: 'Choosing clothes from the wardrobe', walk: 'Walking to the suite wardrobe', minutes: 3.5 };
}

export function advanceRoomHabit(guest, s = null) {
  if (guest.state === 'toBasin') {
    hold(guest, 'washingUp', 'Washing up at the basin before '+(guest.bathTime==='morning'?'breakfast':'bed'),
      3.4+guest.preferred*2.3,'work');
  } else if (guest.state === 'toBag') {
    hold(guest, 'organizingBag', guest.bagTask, 2.8+guest.preferred*2,'work');
  } else if (guest.state === 'toSuiteHabit') {
    const h = guest.suiteHabit ?? { pose: 'idle', activity: 'Stretching in room ' + guest.room, minutes: 3.5 };
    hold(guest, 'suiteHabit', h.activity, h.minutes, h.pose);
  } else if (guest.state === 'toSuiteRest') {
    hold(guest, 'suiteRest', 'Resting on the bed in room ' + guest.room, guest.restMinutes ?? 16, 'sleep');
  } else if (!['washingUp', 'organizingBag', 'suiteHabit', 'suiteRest'].includes(guest.state)) {
    return false;
  }

  // Wake/wrap up early if checkout or a planned town outing is approaching.
  if (s && (guest.state === 'suiteHabit' || guest.state === 'suiteRest')) {
    const trip = guest.routine;
    const untilOut = trip?.phase === 'planned' ? trip.departAt - s.now : Infinity;
    if (untilOut < 12 || guest.departAt - s.now < 25) {
      guest.suiteHabit = null;
      restInRoom(guest);
      return true;
    }
  }

  guest.remaining -= STEP;
  if (guest.remaining <= 0) {
    guest.suiteHabit = null;
    guest.inRoomSince = null;
    restInRoom(guest);
  }
  return true;
}

export function offerRoomHabit(s, guest) {
  const day = Math.floor(s.now/DAY), t = minuteOfDay(s.now), trip = guest.routine;
  const untilOut = trip.phase==='planned' ? trip.departAt-s.now : Infinity;
  if (untilOut < 6 || guest.departAt-s.now < 24) return;
  const base = roomStation(guest);
  const bedAt = 1320 + (guest.number % 6) * 12;
  if (guest.checkedInAt && s.now-guest.checkedInAt<24 && !guest.unpacked) {
    guest.unpacked = true;
    guest.bagTask = 'Unpacking a change of clothes at the bedside';
    send(guest, base+'Bed', 'toBag', 'Carrying an overnight bag to the bedside');
  } else if (untilOut <= 18 && guest.preparedForDay !== day) {
    guest.preparedForDay = day;
    guest.bagTask = trip.purpose==='Business' ? 'Packing meeting notes and a notebook' : 'Packing water and a city guide';
    send(guest, base+'Bed', 'toBag', 'Getting a day bag ready for '+trip.destination);
  } else {
    // Anchor evening wash-up to 10-22 minutes right before this guest's actual bedtime.
    const eveningStart = bedAt - 22 + Math.floor(guest.preferred * 8);
    const bathTime = t<580 && s.now-guest.wakeAt<45 ? 'morning'
      : t>=eveningStart && t<bedAt-4 ? 'evening' : null;
    if (bathTime && guest.lastWash!==day+bathTime) {
      guest.lastWash = day+bathTime;
      guest.bathTime = bathTime;
      send(guest, base+'Bath', 'toBasin', 'Going to the en-suite to wash up');
      return;
    }

    // Break up long static desk-chair stretches based on this guest's own attention span and likes.
    if (s.now < 515 || untilOut < 20 || guest.departAt - s.now < 34 || t >= bedAt - 26) return;
    updateMind(guest, true);
    if ((guest.restlessness ?? 0) < 1.0) return;
    const seq = guest.suiteHabitSeq ?? 0;
    const mind = personalityFor(guest);

    // One brief afternoon rest on the bed, weighted by whether the guest likes quiet rest.
    const restKey = 'rest' + day;
    const restChance = (mind.weights?.rest ?? 1.0) >= 1.2 ? 0.25 : 0.45;
    if (t >= 810 && t <= 1040 && !guest.meals.has(restKey) && untilOut > 32 && guestHash(guest.number, day, 61) > restChance) {
      guest.meals.add(restKey);
      guest.restMinutes = 15 + Math.floor(guestHash(guest.number, day, 67) * 7);
      guest.suiteHabitSeq = seq + 1;
      guest.restlessness = 0;
      send(guest, base + 'Bed', 'toSuiteRest', 'Lying down for a short afternoon rest');
      return;
    }

    if (stations[base + 'Nook']) {
      // Outdoorsy guests lean toward gazing out the creek window; organizers & readers prefer wardrobe/bookcase/minibar.
      const windowPref = (mind.weights?.window ?? 1.0) > (mind.weights?.nook ?? 1.0) ? (seq % 3 !== 0 ? 1 : 0) : (seq % 2);
      const task = suiteNookTask(guest.room, windowPref);
      guest.suiteHabit = task;
      guest.suiteHabitSeq = seq + 1;
      guest.restlessness = 0;
      send(guest, base + 'Nook', 'toSuiteHabit', task.walk);
    }
  }
}
