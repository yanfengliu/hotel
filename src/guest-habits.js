import { DAY, STEP, hold, minuteOfDay, restInRoom, roomStation, send } from './sim-motion.js';
import { suiteDesigns } from './suite-design.js';
import { guestHash } from './sim-behavior.js';
import { stations } from './layout.js';
import { chooseWeightedAction, personalityFor, recordChosenDuty, updateMind } from './human-mind.js';
import { bedtime } from './guest-needs.js';
import { maybeMinibarRefreshment } from './sim-economics.js';

export {localVisit} from './local-life.js';

function startHabit(g, habit) {
  g.suiteHabit = habit;
  g.restlessness = 0;
  const target=roomStation(g)+habit.station;
  if (g.station===target) hold(g,'suiteHabit',habit.activity,habit.minutes,habit.pose);
  else send(g, target, 'toSuiteHabit', habit.walk);
}

function chooseRoomBreak(guest, now) {
  const t = minuteOfDay(now), design = suiteDesigns[guest.room];
  const options = [
    { key:'stretch', station:'Aisle', pose:'idle', minutes:2.4, interval:115,
      walk:'Stepping away from the chair', activity:'Stretching after sitting for a while' },
    { key:'messages', tag:'social', station:'Chair', pose:'sit', minutes:9.4, interval:170,
      priority:.45+guest.needs.social/60, walk:'Getting comfortable at the writing table',
      activity:'Catching up on messages from home' },
  ];
  if (stations[roomStation(guest)+'Nook']) {
    if (t < 1150) options.push({ key:'window', tag:'window', station:'Nook', pose:'idle', minutes:3.4, interval:150,
      walk:'Walking to the rear window', activity:'Looking out the rear window toward the creek' });
    if (design.storage.includes('bookcase')) options.push({ key:'books', tag:'nook', station:'Nook', pose:'work', minutes:3.6,
      interval:210, walk:'Walking to the suite bookcase', activity:'Browsing books on the suite shelf' });
    if (design.storage.includes('wardrobe')) options.push({ key:'clothes', tag:'nook', station:'Nook', pose:'work', minutes:3.5,
      interval:380, walk:'Walking to the suite wardrobe', activity:t < 1000 ? 'Choosing clothes from the wardrobe' : 'Laying out clothes for tomorrow' });
  }
  const last = guest.lastHabit ??= {};
  const eligible = options.filter(o => last[o.key] == null || now-last[o.key] >= o.interval);
  const habit = chooseWeightedAction(guest, eligible, Math.floor(now/DAY), guest.suiteHabitSeq ?? 0);
  if (!habit) return;
  last[habit.key] = now;
  recordChosenDuty(guest, habit.key);
  guest.suiteHabitSeq = (guest.suiteHabitSeq ?? 0)+1;
  startHabit(guest, habit);
}

function offerRefreshment(s, guest, untilOut) {
  const t = minuteOfDay(s.now), day = Math.floor(s.now/DAY);
  const {hunger, thirst, lastFoodAt} = guest.needs;
  const checkout = guest.departAt - s.now;
  // Early shuttle guests can't sit through a full breakfast and still pack.
  // Use their own travel food. No kitchen ticket or room charge is created.
  if (checkout <= 45 && t < 600 && hunger > 48 && !guest.meals.has('Breakfast'+day)) {
    startHabit(guest, {key:'travel', station:'Chair', pose:'sit', minutes:7.5, food:48, water:45,
      walk:'Taking breakfast out of the travel bag', activity:'Eating a packed breakfast before checkout'});
    return true;
  }
  if (untilOut < 5 || checkout < 26) return false;
  if (t >= 1185 && t < 1295 && thirst >= 20 && !guest.meals.has('minibar'+day)
      && suiteDesigns[guest.room].storage === 'compact-minibar-fridge') {
    startHabit(guest, {key:'minibar', station:'Nook', pose:'work', minutes:3.2, water:54,
      walk:'Walking to the suite minibar', activity:'Having a chilled drink from the minibar'});
    return true;
  }
  if (thirst >= 49 || (thirst >= 35 && untilOut < 25)) {
    startHabit(guest, {key:'water', station:'Bath', pose:'work', minutes:1.6, water:50,
      walk:'Going to the basin for water', activity:'Drinking water and refilling a bottle'});
    return true;
  }
  if (hunger >= 76 && t > 600 && t < 1080 && s.now-(lastFoodAt ?? 0) > 210 && untilOut >= 15
      && !guest.meals.has('snack'+day)) {
    startHabit(guest, {key:'snack', station:'Chair', pose:'sit', minutes:6, food:28,
      walk:'Getting a snack from the day bag', activity:'Eating a snack from the day bag'});
    return true;
  }
  return false;
}

export function advanceRoomHabit(guest, s = null) {
  if (guest.state === 'toBasin') {
    hold(guest, 'washingUp', guest.bathTime==='day' ? 'Freshening up after the outing'
      : 'Washing up at the basin before '+(guest.bathTime==='morning'?'breakfast':'bed'),
      3.4+guest.preferred*2.3,'work');
  } else if (guest.state === 'toBag') {
    hold(guest, 'organizingBag', guest.bagTask, 2.8+guest.preferred*2,'work');
  } else if (guest.state === 'toSuiteHabit') {
    const h = guest.suiteHabit ?? { pose: 'idle', activity: 'Stretching in room ' + guest.room, minutes: 3.5 };
    if (h.key === 'minibar' && !maybeMinibarRefreshment(s, guest)) {
      guest.suiteHabit = null;
      guest.meals.add('minibar'+Math.floor(s.now/DAY));
      restInRoom(guest);
      return true;
    }
    hold(guest, 'suiteHabit', h.activity, h.minutes, h.pose);
  } else if (guest.state === 'toSuiteRest') {
    hold(guest, 'suiteRest', 'Resting on the bed in room ' + guest.room, guest.restMinutes ?? 16, 'sleep');
  } else if (!['washingUp', 'organizingBag', 'suiteHabit', 'suiteRest'].includes(guest.state)) {
    return false;
  }

  // Wake/wrap up early if checkout or a planned town outing is approaching.
  if (s && ((guest.state === 'suiteHabit' && !guest.suiteHabit?.food && !guest.suiteHabit?.water) || guest.state === 'suiteRest')) {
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
    if (guest.suiteHabit?.key === 'travel') guest.meals.add('Breakfast'+Math.floor(s.now/DAY));
    if (guest.suiteHabit?.key === 'snack') guest.meals.add('snack'+Math.floor(s.now/DAY));
    guest.suiteHabit = null;
    guest.inRoomSince = null;
    restInRoom(guest);
  }
  return true;
}

export function morningWashDue(guest, now) {
  return minuteOfDay(now)<580 && now-guest.wakeAt<45 && guest.lastWash!==Math.floor(now/DAY)+'morning';
}

export function offerRoomHabit(s, guest) {
  const day = Math.floor(s.now/DAY), t = minuteOfDay(s.now), trip = guest.routine;
  const untilOut = trip.phase==='planned' ? trip.departAt-s.now : Infinity;
  if (untilOut < 6 || guest.departAt-s.now < 23) return;
  const base = roomStation(guest);
  const bedAt = bedtime(guest);
  if (guest.checkedInAt && !guest.unpacked) {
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
    const bathTime = morningWashDue(guest,s.now) ? 'morning'
      : t>=eveningStart && t<bedAt-1 ? 'evening'
      : guest.needs.hygiene >= 78 && t < bedAt-90 ? 'day' : null;
    if (bathTime && guest.lastWash!==day+bathTime) {
      guest.lastWash = day+bathTime;
      guest.bathTime = bathTime;
      send(guest, base+'Bath', 'toBasin', 'Going to the en-suite to wash up');
      return;
    }
    if (offerRefreshment(s, guest, untilOut)) return;

    // Break up long static desk-chair stretches based on this guest's own attention span and likes.
    if (t < 515 || untilOut < 20 || guest.departAt - s.now < 34 || t >= bedAt - 26) return;
    updateMind(guest, true);
    if ((guest.restlessness ?? 0) < 1.0) return;
    const seq = guest.suiteHabitSeq ?? 0;
    const mind = personalityFor(guest);

    // One brief afternoon rest on the bed, weighted by whether the guest likes quiet rest.
    const restKey = 'rest' + day;
    const restThreshold = 45 + guestHash(guest.number, day, 61)*10 - 10*mind.weights.rest;
    if (t >= 810 && t <= 1040 && !guest.meals.has(restKey) && untilOut > 32 && guest.needs.fatigue >= restThreshold) {
      guest.meals.add(restKey);
      guest.restMinutes = 15 + Math.floor(guestHash(guest.number, day, 67) * 7);
      guest.suiteHabitSeq = seq + 1;
      guest.restlessness = 0;
      send(guest, base + 'Bed', 'toSuiteRest', 'Lying down for a short afternoon rest');
      return;
    }

    chooseRoomBreak(guest, s.now);
  }
}
