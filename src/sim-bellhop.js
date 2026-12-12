import { STEP, hold, note, send } from './sim-motion.js';
import { recordExperience } from './sim-economics.js';
import { stations } from './layout.js';
import { homeStation } from './staff-roster.js';

export const BELLHOP_STATES = new Set([
  'toBellCart', 'loadingBellCart', 'pushBellCart', 'deliverLuggage', 'returnBellCart',
  'toLobbyGreet', 'greetShuttle',
]);

function deliveryApproaching(s) {
  if (!s.supply) return false;
  if (['At loading dock', 'Receiving', 'Moving to pantry', 'Moving to laundry', 'In transit'].includes(s.supply.stage)) return true;
  return s.supply.eta != null && s.supply.eta <= s.now + 5;
}

function receptionNeedsCoverSoon(s, porter) {
  if (s.deskCover === porter) return true;
  const front = s.staff?.front;
  if (!front || front.id === 'front-night' || !front.breaks?.length) return false;
  return front.breaks[0].due <= s.now + 4;
}

function busyEndingSoon(s, porter) {
  if (porter.breaks?.[0] && s.now >= porter.breaks[0].due - 4) return true;
  if (s.now >= porter.shiftStart + porter.profile.hours - 10) return true;
  if (s.employees?.some(e => e !== porter && e.post === 'porter' && e.state === 'readyStaff')) return true;
  return false;
}

function releaseBags(s,job) {
  const guest=s.guests.find(g=>g.id===job.guestId);
  if (guest) guest.luggage='self';
}

// A porter can be away on desk relief for longer than a luggage promise.
// Release unclaimed bags even while the porter is unavailable.
export function expireBellJobs(s) {
  while (s.bellQueue?.length && s.now-s.bellQueue[0].createdAt>=12) {
    releaseBags(s,s.bellQueue.shift());
  }
}

export function advanceBellhop(s, porter) {
  if (!s.bellQueue || !porter.duty || porter.moving || s.deskCover === porter) return false;

  // Active luggage escort state machine: never abandon the cart in a corridor.
  if (porter.bellJob) {
    const job = porter.bellJob;
    switch (porter.state) {
      case 'toBellCart':
        // Safe to cancel before touching the cart if a supplier van just docked.
        if (deliveryApproaching(s)) {
          releaseBags(s,job);
          porter.bellJob = null;
          porter.bellCart = null;
          send(porter, homeStation(s,'porter'), 'returnStaff', 'Heading back to meet the delivery van');
          return true;
        }
        hold(porter, 'loadingBellCart', 'Loading ' + job.guestName + '’s luggage onto the bellman cart', 0.6, 'work');
        return true;

      case 'loadingBellCart':
        porter.remaining -= STEP;
        if (porter.remaining > 1e-6) return true;
        porter.bellCart = 'loaded';
        send(porter, 'room' + job.roomId + 'Door', 'pushBellCart', 'Wheeling luggage to room ' + job.roomId, 'carry');
        return true;

      case 'pushBellCart':
        if (s.guests.some(g=>g.id===job.guestId && g.moving)) return true;
        hold(porter, 'deliverLuggage', 'Delivering luggage to ' + job.guestName + ' at room ' + job.roomId, 1.0, 'work');
        return true;

      case 'deliverLuggage':
        porter.remaining -= STEP;
        if (porter.remaining > 1e-6) return true;
        porter.bellCart = 'empty';
        for (const guest of s.guests) if (guest.id===job.guestId) guest.luggage='delivered';
        if (s.economics) recordExperience(s, 4.9);
        note(s, 'frontdesk', porter.name + ' delivered luggage to room ' + job.roomId);
        send(porter, 'bellCart', 'returnBellCart', 'Returning the bellman cart to the lobby', 'carry');
        return true;

      case 'returnBellCart':
        porter.bellJob = null;
        porter.bellCart = null;
        if (deliveryApproaching(s) || busyEndingSoon(s, porter) || receptionNeedsCoverSoon(s, porter)) {
          send(porter, homeStation(s,'porter'), 'returnStaff', 'Returning to the receiving bay');
        } else {
          send(porter, homeStation(s,'porter'), 'returnStaff', 'Parking the bellman cart and returning to receiving');
        }
        return true;
    }
  }

  // Active curb/lobby shuttle greeting (instantly interruptible for deliveries or desk cover).
  if (porter.state === 'toLobbyGreet' || porter.state === 'greetShuttle') {
    if (deliveryApproaching(s) || busyEndingSoon(s, porter) || receptionNeedsCoverSoon(s, porter)) {
      send(porter, homeStation(s,'porter'), 'returnStaff', 'Returning to receiving');
      return true;
    }
    if (porter.state === 'toLobbyGreet') {
      hold(porter, 'greetShuttle', 'Welcoming shuttle travelers at the hotel entrance', 2.4, 'idle');
      return true;
    }
    porter.remaining -= STEP;
    if (porter.remaining > 1e-6) return true;
    porter.lastGreetAt = s.now;
    // If a newly checked-in guest already queued luggage, go right to the bellman cart from the lobby!
    const nextJob = claimBellJob(s, porter);
    if (nextJob) return true;
    send(porter, homeStation(s,'porter'), 'returnStaff', 'Returning to the receiving bay');
    return true;
  }

  if (porter.state !== 'idle' || porter.task != null) return false;
  if (deliveryApproaching(s) || busyEndingSoon(s, porter) || receptionNeedsCoverSoon(s, porter)) return false;

  // Priority 1: deliver luggage for recently checked-in guests.
  if (claimBellJob(s, porter)) return true;

  // Priority 2: meet the arriving/boarding hotel shuttle at the front entrance.
  const shuttleActive = s.vehicles?.some(v => v.kind === 'shuttle' && (v.drop>0 || v.boardingId));
  const guestsAtCurb = s.guests?.some(g => !g.left && (g.state === 'fromCurb' || g.state === 'waitShuttle'));
  if ((shuttleActive || guestsAtCurb) && stations.lobbyGreet && (porter.lastGreetAt == null || s.now - porter.lastGreetAt > 18)) {
    send(porter, 'lobbyGreet', 'toLobbyGreet', 'Walking to the entrance to welcome shuttle guests');
    return true;
  }

  return false;
}

function claimBellJob(s, porter) {
  if (!stations.bellCart || !s.bellQueue?.length) return false;
  while (s.bellQueue.length) {
    const job = s.bellQueue.shift();
    const guest=s.guests.find(g=>g.id===job.guestId);
    if (!guest || guest.left) continue;
    const room = s.rooms?.find(r => r.id === job.roomId);
    if (!room || room.status!=='occupied' || room.guestId!==job.guestId || !stations['room'+job.roomId+'Door']) {
      releaseBags(s,job);
      continue;
    }
    guest.luggage='delivery';
    porter.bellJob = job;
    send(porter, 'bellCart', 'toBellCart', 'Fetching the bellman cart for room ' + job.roomId);
    return true;
  }
  return false;
}
