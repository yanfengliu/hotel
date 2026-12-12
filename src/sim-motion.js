import { route, stations } from './layout.js';
import { moodOf, personalityFor } from './human-mind.js';

// Distances are metres and clock units are simulated minutes.
export const STEP = 0.1;
export const DAY = 1440;
export const minuteOfDay = t => ((t % DAY) + DAY) % DAY;

export function rng(seed) {
  let state = (Number(seed) >>> 0) || 1;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function at(id) {
  const p = stations[id];
  if (!p) throw new Error('Unknown hotel station ' + id);
  return { x: p.x, z: p.z };
}

export function person(id, name, role, model, station, speed = 63) {
  return {
    id, name, role, model, ...at(station), speed, path: [], station, dest: station,
    facing: stations[station].facing ?? 0, activity: 'On duty', state: 'idle', pose: 'idle',
    moving: false, remaining: 0, task: null, duty: true,
  };
}

export function send(a, destination, state, activity, pose = 'walk') {
  a.path = route(a, destination, { publicOnly: a.role === 'Guest' || a.role === 'Diner' });
  a.fromStation = a.station;
  a.dest = destination;
  a.state = state;
  a.activity = activity;
  a.pose = pose;
  a.moving = a.path.length > 0;
  if (a.moving) {
    a.station = null;
  } else {
    a.station = destination;
    a.facing = stations[destination].facing ?? a.facing;
  }
}

export function hold(a, state, activity, minutes, pose = 'idle') {
  a.state = state;
  a.activity = activity;
  a.pose = pose;
  a.remaining = minutes;
  a.duration = minutes;
}

export function advancePath(a, distance) {
  while (a.path.length) {
    const next = a.path[0];
    const dx = next.x-a.x;
    const dz = next.z-a.z;
    const length = Math.hypot(dx,dz);
    if (length > 1e-7) a.facing = Math.atan2(dx, dz);
    if (length > distance) {
      a.x += dx * distance / length;
      a.z += dz * distance / length;
      return;
    }
    a.x = next.x;
    a.z = next.z;
    distance -= length;
    a.path.shift();
  }
  a.moving = false;
  a.station = a.dest;
  if (stations[a.dest]?.facing !== undefined) a.facing = stations[a.dest].facing;
}

export function renderPerson(a, residual) {
  // Fixed operational ticks must not make walking snap between positions in the viewport.
  const p = { ...a, path: [...a.path] };
  if (p.moving && residual > 0) {
    advancePath(p, residual * p.speed);
    // A short final stride can finish between two six-second work ticks.
    // Start the cleaning pose on contact without moving the work timer forward.
    if (!p.moving && ['toMakeBed','toInspectRoom','toCleanBath'].includes(p.state)) p.pose='work';
  }
  const sleeping = p.pose === 'sleep' ? stations[p.station]?.sleepAt : null;
  const sitting = p.pose === 'sit' ? stations[p.station]?.sitAt : null;
  const center = sleeping ?? sitting ?? p;
  return {
    ...(p.state==='returnStaff' && p.pose==='carry' && p.usedDishes ? {usedDishes:[...p.usedDishes]} : {}),
    ...(['cooking','startBatch','portionDish','onDutyTask'].includes(p.state) && p.workMethod ? {workMethod:p.workMethod} : {}),
    ticket:p.task??null, id: p.id, name: p.name, role: p.role, model: p.model,
    ...(p.moving && p.fromStation ? {fromStation:p.fromStation} : {}),
    ...(p.breakItem ? {breakItem:p.breakItem} : {}),
    ...(p.bikeParked ? {bikeParked:true} : {}),
    ...(p.profile?.commute==='Cycle' && !p.bikeParked &&
      ((p.state==='arrivingStaff' && p.dest==='bikeRack') || (p.state==='offShift' && p.dest==='townWest')) ? {walkingBike:true} : {}),
    ...(p.bellCart ? {bellCart:p.bellCart} : {}),
    ...(p.bellJob ? {luggageFor:p.bellJob.guestId} : {}),
    ...(p.luggage ? {luggage:p.luggage} : {}),
    mood: moodOf(p),
    likes: personalityFor(p).likes,
    dislikes: personalityFor(p).dislikes,
    ...(p.visitReason ? {localId:p.localId,visitReason:p.visitReason,visitDeadline:p.visitDeadline} : {}), x: center.x, z: center.z, facing: sleeping ? 0 : p.facing,
    ...(p.state==='eating' && p.meal ? {meal:{dish:p.meal.dish,kind:p.meal.kind,
      progress:Math.min(1,Math.max(0,1-(p.remaining-residual)/p.meal.duration))}} : {}),
    ...(['setDownCrate','stockSpareLinen','stockShelves','portionDish','portionBatch','startBatch','cooking','dressPlate',
      'takeOrder','checkTable','collectCheck','handoff'].includes(p.state) && p.duration>0
      ? {actionProgress:Math.min(1,Math.max(0,1-(p.remaining-residual)/p.duration))} : {}),
    y: sleeping ? stations[p.station].y : sitting?.y ?? 0, moving: p.moving, state: p.state,
    pose: p.pose==='walk'&&!p.moving?'idle':p.pose, activity: p.activity, station: p.station, destination: p.dest, room: p.room || null,
  };
}

export function note(s, type, text) {
  s.events.unshift({ id: ++s.sequence, minute: s.now, type, text });
  if (s.events.length > 120) s.events.pop();
}

export function post(s, kind, label, amount, cashChange = 0) {
  const round = v => Math.round(v * 100) / 100 || 0;
  amount = round(amount);
  cashChange = round(cashChange);
  s.finance.cash = round(s.finance.cash + cashChange);
  s.ledger.unshift({ id: ++s.sequence, minute: s.now, kind, label, amount, cashChange });
  if (s.ledger.length > 160) s.ledger.pop();
  if (amount < 0) {
    s.finance.expenses = round(s.finance.expenses - amount);
    const b = s.economics?.breakdown;
    if (b) {
      const abs = -amount;
      if (kind === 'payroll') b.payroll = round(b.payroll + abs);
      else if (kind === 'ingredients') b.ingredients = round(b.ingredients + abs);
      else if (kind === 'utilities') b.utilities = round(b.utilities + abs);
      else if (kind === 'laundry') b.laundry = round(b.laundry + abs);
      else if (kind === 'amenities') b.amenities = round(b.amenities + abs);
      else if (kind === 'spoilage') b.spoilage = round(b.spoilage + abs);
      else if (kind === 'supplier') b.linen = round(b.linen + abs);
      else if (kind === 'interest') b.interest = round(b.interest + abs);
    }
  }
}

export function charge(s, a, kind, label, amount) {
  const key = kind === 'room' ? 'roomRevenue' : 'foodRevenue';
  s.finance[key] += amount;
  a.folio += amount;
  s.finance.receivables += amount;
  post(s, kind, a.name + ' · ' + label, amount);
}

export function roomOf(s, a) { return s.rooms.find(r => r.id === a.room); }
export function roomStation(a) { return 'room' + a.room; }
export function restInRoom(a) { send(a, roomStation(a)+'Chair', 'toRoom', 'Returning to room ' + a.room); }
export function roundMoney(v) { return Math.round(v * 100) / 100; }
