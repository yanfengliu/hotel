import { stations } from './layout.js';

// Spatial realism & interpersonal physics:
// 1. Designated waiting slots so guests & staff never stack at identical coordinates.
// 2. Smooth right-hand passing lanes when moving agents cross in corridors, lobbies, or sidewalks.
// 3. Social gaze targets for face-to-face interactions (check-in, handoffs, shift briefings, shared tables).

export const diningWaitSlots = ['diningWait1', 'diningWait2', 'diningWait3'];
export const deskOverflowSlots = ['deskOverflow1', 'deskOverflow2'];

const DOOR_PINCHES = [
  { x: 0, z: 7.55, r: 1.05 },       // front entrance
  { x: 0, z: -2.55, r: 0.95 },      // lobby-to-hallway
  { x: -11.3, z: -2.55, r: 0.95 },  // service hall door
  { x: 9.28, z: -2.55, r: 0.95 },   // laundry door
  { x: -16.0, z: -1.2, r: 0.95 },   // loading dock door
  { x: -11.3, z: 0.58, r: 0.90 },   // kitchen pass
  { x: -4.1, z: 3.88, r: 0.80 },    // dining entry
  { x: -18.1, z: -1.2, r: 0.90 },   // loading dock handoff
  { x: -14.88, z: -0.26, r: 0.55 }, // receiving bench handoff
  { x: -11.53, z: -0.30, r: 0.65 }, // pass pickup handoff
  { x: 0.70, z: 11.10, r: 0.75 },   // shuttle door boarding
];
for (let i = 0; i < 8; i++) {
  const rx = -14 + i * 4;
  DOOR_PINCHES.push({ x: rx - 0.72, z: -5.15, r: 0.95 }); // suite doorway
  DOOR_PINCHES.push({ x: rx + 0.96, z: -6.85, r: 0.75 }); // en-suite doorway
}

const smootherstep = (x, a, b) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export function claimWaitSlot(guests, actor, slots, field) {
  if (actor[field] && slots.includes(actor[field])) return actor[field];
  const taken = new Set(guests.filter(g => g !== actor && !g.left && g[field]).map(g => g[field]));
  const slot = slots.find(id => !taken.has(id)) ?? slots[0];
  actor[field] = slot;
  return slot;
}

export function releaseWaitSlot(actor, field) {
  if (actor) actor[field] = null;
}

// Compute a gentle right-hand lateral passing offset for moving agents when
// another awake agent is close ahead. Stationary agents remain on their exact
// calibrated furniture/contact marks; doorway pinch points smoothly damp to 0.
export function applyPersonalSpace(agents) {
  const offsets = new Map();
  for (let i = 0; i < agents.length; i++) {
    const a = agents[i];
    if (!a.moving || a.pose === 'sleep' || a.pose === 'sit') continue;
    // Stay centered on the narrow wooden creek bridge and near doorway pinch points.
    if (Math.abs(a.x - 9.5) < 1.2 && a.z < -17.6 && a.z > -26.2) continue;
    let pinch = 1;
    for (const d of DOOR_PINCHES) {
      const dist = Math.hypot(a.x - d.x, a.z - d.z);
      if (dist < d.r) pinch = Math.min(pinch, smootherstep(dist, d.r * 0.45, d.r));
    }
    if (pinch <= 0.02) continue;

    const fx = Math.sin(a.facing || 0);
    const fz = Math.cos(a.facing || 0);
    // Right-hand side vector in Three.js (+Y up, forward = (sin, cos)) is (-cos, sin).
    const rx = -fz;
    const rz = fx;

    let shift = 0;
    for (let j = 0; j < agents.length; j++) {
      if (i === j) continue;
      const b = agents[j];
      if (b.pose === 'sleep' || b.pose === 'sit') continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist >= 1.55) continue;
      // Hold the passing lane through the crossing, even at the instant the
      // two projected positions coincide. Ease back after the shoulders clear.
      const along = dx * fx + dz * fz;
      if (along <= -1.35) continue;
      const across = dx * rx + dz * rz;
      // If the other person is already well off to one side, no shift needed.
      if (Math.abs(across) > 0.72) continue;
      const proximity = (1 - smootherstep(dist, 0.35, 1.55)) *
        (1 - smootherstep(Math.abs(across), 0.4, 0.72)) * smootherstep(along, -1.35, -0.35);
      // Prefer right-hand passing unless the obstacle is clearly sitting on our right.
      const dir = b.moving ? 1 : (across > 0.06 ? -1 : 1);
      shift += dir * proximity * 0.24;
    }

    // Clamp inside safe half-corridor budget (<= 0.24 m keeps >= 0.30 m fixture clearance).
    shift = Math.max(-0.24, Math.min(0.24, shift)) * pinch;
    if (Math.abs(shift) > 0.002) offsets.set(a.id, { dx: rx * shift, dz: rz * shift });
  }

  for (const a of agents) {
    const off = offsets.get(a.id);
    if (!off) continue;
    // Never push an agent outside interior walls or off sidewalks.
    const nx = a.x + off.dx;
    const nz = a.z + off.dz;
    if (Math.abs(a.z + 3.9) < 0.7 && (nz < -4.65 || nz > -3.15)) {
      a.x = nx;
      a.z = Math.max(-4.55, Math.min(-3.25, nz));
    } else {
      a.x = nx;
      a.z = nz;
    }
  }
}

// Determine a natural face-to-face gaze target during real social interactions.
export function computeSocialGaze(agents) {
  const byStation = new Map();
  const byId = new Map();
  for (const a of agents) {
    byId.set(a.id, a);
    if (a.station) {
      if (!byStation.has(a.station)) byStation.set(a.station, []);
      byStation.get(a.station).push(a);
    }
  }
  const lookAt = (subject, target) => {
    if (!target || target === subject) return;
    subject.gazeAt = { x: target.x, z: target.z, y: (target.y || 0) + (target.pose === 'sit' ? 1.16 : 1.52) };
  };

  for (const a of agents) {
    if (a.moving || a.pose === 'sleep') continue;
    // 1. Reception check-in / check-out conversation.
    if (a.state === 'desk') {
      const clerk = byStation.get('reception')?.[0];
      if (clerk) { lookAt(a, clerk); lookAt(clerk, a); }
    }
    // 2. Room-service doorway handoff.
    if (a.state === 'handoff' && a.station?.endsWith('Door')) {
      const roomStationId = a.station.slice(0, -4);
      const guest = byStation.get(roomStationId)?.find(g => g.state === 'receivingTray');
      if (guest) { lookAt(a, guest); lookAt(guest, a); }
    }
    // 3. Table service handoff, order taking, table check-ins, and check settlement.
    if (['handoff', 'takeOrder', 'checkTable', 'collectCheck'].includes(a.state) && a.station?.endsWith('Serve')) {
      const seat = a.station.slice(0, -5);
      const diner = byStation.get(seat)?.[0];
      if (diner) {
        const progress = a.actionProgress ?? .5;
        diner.tableVisit = { state: a.state, attention: smootherstep(Math.min(progress, 1-progress), 0, .18) };
        lookAt(a, diner);
        lookAt(diner, a);
      }
    }
    // 4. Shift handover briefing.
    if (a.state === 'handingOver') {
      const relief = agents.find(b => b !== a && b.state === 'takingOver' && b.role === a.role);
      if (relief) { lookAt(a, relief); lookAt(relief, a); }
    }
    // 5. Loading dock manifest check (porter <-> supplier driver).
    if (a.state === 'unloading' && a.station === 'loading') {
      const driver = agents.find(b => b.state === 'atHatch');
      if (driver) { lookAt(a, driver); lookAt(driver, a); }
    }
    // 6. Dining companions across the same bistro table.
    if (a.companion && !a.tableVisit && a.station?.startsWith('table')) {
      const opp = a.station.endsWith('Opposite') ? a.station.slice(0, -8) : a.station + 'Opposite';
      const partner = byStation.get(opp)?.[0];
      if (partner) lookAt(a, partner);
    }
    // 7. Bartender conversing with a seated bar patron.
    if (a.workMethod === 'barChat') {
      const seat = a.station === 'barNorth' ? 'barSeatNorth' : a.station === 'barSouth' ? 'barSeatSouth' : 'barSeat';
      const patron = byStation.get(seat)?.[0];
      if (patron) { lookAt(a, patron); lookAt(patron, a); }
    }
    // 8. Coworker conversation (e.g. Reception <-> Porter, Chef <-> Server).
    if (a.workMethod === 'chat') {
      let best = null, bestD = 4.6;
      for (const b of agents) {
        if (b === a || b.pose === 'sleep' || b.role === 'Guest' || b.role === 'Diner') continue;
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        if (d < bestD) { bestD = d; best = b; }
      }
      if (best) { lookAt(a, best); if (!best.moving && !best.gazeAt) lookAt(best, a); }
    }
  }

  // 9. Ambient human awareness: stationary idle people notice nearby moving or seated people
  // instead of staring blankly into space while someone walks right past them.
  for (const a of agents) {
    if (a.moving || a.pose === 'sleep' || a.gazeAt) continue;
    if (a.pose === 'sit' && (a.state === 'inRoom' || a.state === 'outing')) continue;
    if (a.state !== 'idle' && a.state !== 'greetShuttle' && a.state !== 'coverDesk') continue;
    let nearest = null, bestScore = 4.4;
    for (const b of agents) {
      if (b === a || b.pose === 'sleep') continue;
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      if (d >= 4.4 || d < 0.25) continue;
      // Prefer watching moving people or guests in front of us.
      const score = d - (b.moving ? 0.9 : 0) - (b.role === 'Guest' || b.role === 'Diner' ? 0.4 : 0);
      if (score < bestScore) { bestScore = score; nearest = b; }
    }
    if (nearest) lookAt(a, nearest);
  }
}

export function isReceivingBusyForChef(s) {
  const chef = s.staff?.chef;
  if (!chef) return false;
  return Boolean(
    chef.dest === 'receiving' ||
    chef.station === 'receiving' ||
    s.kitchen?.lots?.some(l => l.location === 'receiving' || l.location === 'assigned'),
  );
}

// Helper for checking whether a porter should yield the receiving bench to the chef.
export function shouldPorterYieldReceiving(s, porter) {
  if (!porter || porter.moving || porter.state !== 'idle' || porter.station !== 'receiving') return false;
  if (s.supply?.stage === 'At loading dock' || s.supply?.stage === 'Receiving') return false;
  return Boolean(isReceivingBusyForChef(s) && stations.receivingLedger);
}
