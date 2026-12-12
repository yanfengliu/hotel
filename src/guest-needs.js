import { DAY, STEP, minuteOfDay } from './sim-motion.js';
import { personalityFor } from './human-mind.js';
import { guestHash } from './sim-behavior.js';

// These game units rise with time awake and exertion. Only actual activities
// bring relief. An order, a reservation and the midnight audit do not.
const clamp = x => Math.max(0, Math.min(100, x));
const dayOf = now => Math.floor(now / DAY);

export function startGuestNeeds(s, g) {
  if (g.localId) {
    // A visit borrows the same needs as the neighbour's life in town. Only
    // the hotel activity advances them until the walk back to the street.
    const local=s.locals.find(l=>l.id===g.localId);
    local.visitor=g;
    g.needs=local.needs;
    if (local.lastLeft!=null) g.waitLimit=Math.max(5,g.waitLimit+(local.served?1:-3));
    return;
  }
  const t = minuteOfDay(s.now), opening = g.state === 'sleep';
  const preference = guestHash(g.number, 0, 112);
  const awake = Math.max(0, t - 390);
  // Afternoon arrivals have had lunch on their journey.
  const hunger = t < 600 ? 52 : t < 800 ? 47 : t < 1080 ? (t-780)*.21 : 59;
  g.needs = {
    appetite: .19 + .035 * preference,
    hunger: hunger + 9*preference,
    thirst: opening ? 32 : 22 + preference*19,
    fatigue: opening ? 9 : 5 + awake*.075,
    hygiene: opening ? 46 : 11 + awake*.066,
    social: 19 + 20*personalityFor(g).sociability,
  };
}

export function rememberVisit(s, g) {
  if (!g.localId) return;
  const local=s.locals.find(l=>l.id===g.localId);
  local.visitor=null;
  local.lastLeft=s.now;
  local.lastKind=g.visitKind;
  local.served=g.lastServed>=g.waitAt;
}

function inCompany(s, g) {
  if (g.state === 'desk' || g.state === 'receivingTray') return true;
  if (g.state === 'inTown') return g.routine.purpose === 'Business';
  if (g.state === 'outing') return s.guests.some(p => p !== g && p.state === 'outing');
  if (!g.seat || g.moving) return false;
  if (g.seat.startsWith('bar')) return s.staff.bar?.workMethod === 'barChat';
  const opposite = g.seat.endsWith('Opposite') ? g.seat.slice(0, -8) : g.seat + 'Opposite';
  return s.guests.some(p => !p.moving && p.seat === opposite);
}

export function advanceGuestNeeds(s, g) {
  const n = g.needs;
  const asleep = g.state === 'sleep' || g.state === 'suiteRest';
  const walking = g.moving || (g.state === 'inTown' && g.routine.purpose === 'Leisure');
  const eating = g.state === 'eating';
  const habit = g.state === 'suiteHabit' ? g.suiteHabit : null;
  const trip = g.state === 'inTown' ? g.routine : null;
  const stop = trip?.agenda[trip.stopIndex];
  const wash = g.state === 'washingUp';
  const sociable = habit?.key === 'messages' || inCompany(s, g);
  const mind = personalityFor(g);

  let food = 0, water = 0;
  if (eating) {
    const {kind,duration} = g.meal;
    const portion = kind === 'Bar' ? 0 : ['Afternoon tea','Morning café'].includes(kind) ? 30 : 90;
    food = portion / duration;
    water = 75 / duration;
  } else if (stop?.meal) {
    const duration = trip.agenda[trip.stopIndex + 1].at - stop.at;
    food = 90 / duration;
    water = 75 / duration;
  } else if (habit?.food || habit?.water) {
    food = (habit.food ?? 0) / habit.minutes;
    water = (habit.water ?? 0) / habit.minutes;
  } else if (trip) {
    // Sip from the day bag during a long walk or meeting, without replacing
    // the booked appointment in the guest's itinerary.
    if (n.thirst >= 48 && !trip.drinkingUntil) trip.drinkingUntil = s.now + 2;
    if (trip.drinkingUntil > s.now) water = 20;
    else trip.drinkingUntil = null;
  }
  if (food > 0) n.lastFoodAt = s.now;
  advancePressures(n,STEP,{asleep,walking,food,water,wash:wash ? 100/g.duration : 0,
    social:sociable ? (habit ? -4 : -1.2) : mind.sociability*.085});
}

export function advancePressures(n,minutes,{asleep,walking,food,water,wash,social}) {
  n.hunger = clamp(n.hunger + minutes*((asleep ? .06 : n.appetite + (walking ? .025 : 0)) - food));
  n.thirst = clamp(n.thirst + minutes*((asleep ? .04 : walking ? .39 : .29) - water));
  n.fatigue = clamp(n.fatigue + minutes*(asleep ? -.2 : walking ? .117 : .083));
  n.hygiene = clamp(n.hygiene + minutes*(wash ? -wash : asleep ? .075 : walking ? .13 : .095));
  n.social = clamp(n.social + minutes*(asleep ? 0 : social));
}

export function bedtime(g) {
  const usual = 1320 + (g.number % 6)*12;
  return g.needs?.fatigue >= 84 ? Math.max(1320, usual-18) : usual;
}

export function wantsService(g, kind, now) {
  const n = g.needs, mind = personalityFor(g);
  if (!n) return true;
  const day = dayOf(now);
  if (kind === 'Bar') {
    if (minuteOfDay(now) > bedtime(g)-52 || n.fatigue > 87) return false;
    if (n.hunger > 56 && !g.meals.has('Dinner'+day)) return false;
    return n.social > 46 || (n.thirst > 16 && mind.weights.bar > 1);
  }
  if (kind === 'Morning café' || kind === 'Afternoon tea') {
    const next = g.routine?.phase === 'planned' ? g.routine.departAt - now : Infinity;
    if (next < 40 || g.departAt-now < 60) return false;
    const interest = n.hunger + n.thirst*.32 + n.social*.24;
    return interest * mind.weights.cafe > 77 + guestHash(g.number, day, 86)*23;
  }
  return n.hunger >= 27;
}

export function prefersRoomService(g, kind, now) {
  if (g.state !== 'inRoom' || (kind !== 'Lunch' && kind !== 'Dinner')) return false;
  const {fatigue, social, hunger} = g.needs;
  const waiting = g.tableRequest?.key === kind+dayOf(now) ? now-g.tableRequest.at : 0;
  // A tired reader may prefer a tray even when there are tables. A guest
  // hoping for company waits longer, until hunger makes the delay too long.
  if (waiting > 20 + social*.12 - hunger*.16) return true;
  const affinity = personalityFor(g).weights.rest;
  return fatigue*affinity - social*.35 > 50 + 15*guestHash(g.number, dayOf(now), 33);
}

function intent(g, now) {
  if (g.state === 'leftOnFoot' || g.state === 'desk') return g.activity;
  if (g.state === 'eating') return g.meal.kind === 'Bar' ? 'Unwind over a drink' : 'Finish the meal';
  if (g.role === 'Diner') return g.visitReason;
  if (g.state === 'sleep') return 'Rest until morning';
  if (g.state === 'suiteRest' || g.state === 'toSuiteRest') return 'Catch up on rest';
  if (g.state === 'washingUp' || g.state === 'toBasin') return g.bathTime === 'evening' ? 'Freshen up before bed' : 'Freshen up';
  if (g.suiteHabit) return g.suiteHabit.activity;
  if (g.state === 'toRoomMeal') return 'Set down the tray and eat';
  if (g.order) return 'Wait for the order';
  if (!g.room) return g.purpose === 'out' ? 'Catch the shuttle' : 'Get a room and settle in';
  if (g.luggage === 'waiting' || g.luggage === 'delivery') return 'Wait for the porter before unpacking';
  if (g.luggage === 'self') return 'Collect luggage at reception';
  if (g.departAt - now <= 30) return 'Pack and settle the room bill';
  const trip = g.routine;
  if (trip?.phase === 'away') return trip.drinkingUntil > now ? 'Take a water break' : g.activity;
  if (trip?.phase === 'returning') return 'Get back to the hotel';
  if (trip?.phase === 'outbound' || (trip?.phase === 'planned' && trip.departAt-now < 22)) return 'Get to '+trip.destination;
  if (g.needs.fatigue > 83 || g.state === 'toBed') return 'Wind down for the night';
  if (g.needs.thirst >= 50) return 'Find something to drink';
  if (g.needs.hunger >= 52) return 'Find a meal';
  if (g.loungeSeat || g.needs.social > 60) return 'Spend time around other guests';
  return g.activity;
}

// Called from snapshots, including snapshots taken between fixed ticks.
export function guestNeeds(g, now) {
  if (!g.needs) return null;
  return needsView(g.needs,intent(g,now));
}

export function needsView({hunger,thirst,fatigue,hygiene,social},intent) {
  return {hunger:Math.round(hunger),thirst:Math.round(thirst),fatigue:Math.round(fatigue),
    hygiene:Math.round(hygiene),social:Math.round(social),intent};
}
