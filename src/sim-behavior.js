import { DAY, STEP, hold, minuteOfDay, note, restInRoom, roomStation, send } from './sim-motion.js';
import { recordExperience } from './sim-economics.js';

// Organized human-behavior policies for Juniper House:
// - All 3 furnished bar stools with matched behind-the-bar service posts.
// - Rear garden & arched creek-bridge strolling routine for residents.
// - Stayover housekeeping refresh while multi-night guests are out in town.
// - Realistic shuttle patience aligned to the 40-minute shuttle cycle.

export const barSeats = ['barSeat', 'barSeatNorth', 'barSeatSouth'];
export const barServeStation = seat =>
  seat === 'barSeatNorth' ? 'barNorth' : seat === 'barSeatSouth' ? 'barSouth' : 'bar';

export const creekWalkStations = [
  'gardenEntry', 'gardenEast', 'gardenBend', 'gardenCorner',
  'gardenRearEast', 'gardenRearMid', 'creekLanding',
  'bridgeSouth', 'bridgeApex', 'bridgeNorth', 'creekOverlook',
];

// Deterministic per-guest/day hash (0..1) that never perturbs the shared simulation RNG.
export function guestHash(number, day, salt = 0) {
  let n = Math.imul((number * 73856093) ^ (day * 19349663) ^ (salt * 83492791), 2654435761);
  n = Math.imul(n ^ (n >>> 15), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}

// Offer a peaceful garden & creek-bridge walk during pleasant daytime hours when
// a resident has time before/after town outings and is not approaching checkout.
export function offerGardenStroll(s, guest) {
  if (!guest.room || guest.state !== 'inRoom' || guest.moving || guest.order) return false;
  const t = minuteOfDay(s.now);
  const day = Math.floor(s.now / DAY);
  // Pleasant daylight hours (09:00–11:15 or 14:45–17:45), clear of checkout and town departure.
  const morningSlot = t >= 545 && t <= 665;
  const afternoonSlot = t >= 885 && t <= 1065;
  if (!morningSlot && !afternoonSlot) return false;
  const slotKey = (morningSlot ? 'gardenAm' : 'gardenPm') + day;
  if (guest.meals.has(slotKey)) return false;
  // Outdoorsy guests (number % 4 === 0) enjoy both morning and afternoon creek walks; others take one walk per day.
  if (guest.number % 4 !== 0 && (guest.meals.has('gardenAm' + day) || guest.meals.has('gardenPm' + day))) return false;
  if (guest.departAt - s.now < 55) return false;
  if (guest.routine?.phase === 'planned' && guest.routine.departAt - s.now < 48) return false;
  // One standing place at the overlook. Reserve it for the whole round
  // trip so a second walker doesn't have to pass on the narrow bridge.
  if (s.guests.some(g => ['toGarden', 'atGarden', 'fromGarden'].includes(g.state))) return false;
  // Stagger individual residents deterministically across the windows.
  const h = guestHash(guest.number, day, morningSlot ? 11 : 19);
  const targetMinute = morningSlot ? (550 + Math.floor(h * 90)) : (895 + Math.floor(h * 135));
  if (t < targetMinute || t > targetMinute + 30) return false;

  guest.meals.add(slotKey);
  send(guest, 'creekOverlook', 'toGarden', 'Strolling across the creek bridge');
  note(s, 'guest', guest.name + ' went for a walk across the creek bridge');
  return true;
}

export function advanceGardenStroll(s, guest) {
  if (guest.state === 'toGarden') {
    const dwell = 4.5 + guestHash(guest.number, Math.floor(s.now / DAY), 23) * 4.0;
    hold(guest, 'atGarden', 'Taking in the view by the creek', dwell, 'idle');
    return true;
  }
  if (guest.state === 'atGarden') {
    guest.remaining -= STEP;
    if (guest.remaining <= 1e-6) {
      send(guest, roomStation(guest) + 'Chair', 'fromGarden', 'Returning from the creek garden');
    }
    return true;
  }
  if (guest.state === 'fromGarden') {
    restInRoom(guest);
    return true;
  }
  return false;
}

// Stayover housekeeping refresh: when an occupied room's resident is away in town
// and housekeeping has no higher-priority vacated turnovers or wet laundry, tidy the suite.
export function findStayoverRoom(s) {
  const day = Math.floor(s.now / DAY);
  const t = minuteOfDay(s.now);
  if (t < 570 || t > 1005) return null;
  for (const r of s.rooms) {
    if (r.status !== 'occupied' || r.stayoverDay === day) continue;
    const g = s.guests.find(a => a.id === r.guestId);
    if (!g || g.state !== 'inTown') continue;
    // Ensure the guest has at least 30 minutes left in town so housekeeping never collides with their return.
    if (!g.routine?.walkHomeAt || g.routine.walkHomeAt - s.now < 30) continue;
    return r;
  }
  return null;
}

export function advanceStayover(s, worker, room) {
  const base = 'room' + room.id;
  switch (worker.state) {
    case 'toStayoverBed':
      hold(worker, 'stayoverBed', 'Changing sheets in room ' + room.id, 5.5, 'work');
      return true;
    case 'stayoverBed':
      worker.remaining -= STEP;
      if (worker.remaining <= 1e-6) {
        send(worker, base + 'Bath', 'toStayoverBath', 'Refreshing towels in room ' + room.id);
      }
      return true;
    case 'toStayoverBath':
      hold(worker, 'stayoverBath', 'Replacing fresh towels in room ' + room.id, 2.2, 'work');
      return true;
    case 'stayoverBath':
      worker.remaining -= STEP;
      if (worker.remaining <= 1e-6) {
        room.stayoverDay = Math.floor(s.now / DAY);
        worker.stayoverRoom = null;
        recordExperience(s, 4.8);
        note(s, 'housekeeping', 'Stayover refresh completed · room ' + room.id);
        send(worker, 'linenHamper', 'returnLinen', 'Returning the sealed stayover linen bag', 'carry');
      }
      return true;
    default:
      return false;
  }
}

// The hotel shuttle runs every 40 minutes from 06:30 to 22:10. Departing guests
// wait up to 42 minutes while the shuttle is operating instead of abandoning after 10 minutes.
export function shuttleWaitExpired(s, guest) {
  const t = minuteOfDay(s.now);
  const shuttleRunning = t >= 390 && t < 1330;
  const maxWait = shuttleRunning ? 42 : 10;
  const shuttlePresent = s.vehicles?.some(v => v.kind === 'shuttle' && v.state !== 'outbound');
  return !shuttlePresent && (s.now - guest.waitAt >= maxWait);
}
