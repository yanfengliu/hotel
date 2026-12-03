import { createSimulation, DEFAULT_SEED } from './sim.js';
import { stations } from './layout.js';

const firstMinute = 390;
const lastMinute = 1439;

// Locate actual walks, including delays due to breakfast, the lounge or a ticket.
// Retain only the moments for each round trip. Playback reconstructs the full hotel.
export function guestDayTrips() {
  const sim = createSimulation(DEFAULT_SEED, {startMinute:firstMinute});
  const trips = new Map();
  for (let tick=firstMinute*10; tick<=lastMinute*10; tick++) {
    const minute = tick/10;
    const snap = sim.snapshot({details:false});
    for (const room of snap.rooms) {
      const phase = room.routine?.phase;
      if (!room.guestId) continue;
      let trip = trips.get(room.guestId);
      if (!trip && phase==='outbound') {
        trip = {id:room.guestId, name:room.guest, room:room.id, purpose:room.routine.purpose,
          left:minute, leaving:minute, leavingDistance:Infinity, returnDistance:Infinity, eveningRank:Infinity};
        trips.set(trip.id,trip);
      }
      if (!trip) continue;
      if (phase==='away') trip.awayStart ??= minute;
      if (phase==='returning') trip.returnStart ??= minute;
      if (phase==='complete') trip.back ??= minute;
      if (phase==='outbound' || phase==='returning') {
        const guest = snap.agents.find(a=>a.id===trip.id);
        if (!guest) continue;
        // Frame the traveler inside reception, clear of the overhanging entrance canopy.
        // The sidewalks continue far past the building. Record which part of
        // each walk is inside the property camera so its approach gets full time.
        if (Math.abs(guest.x)<=19) {
          if (phase==='outbound') trip.leftFrontage=minute;
          else trip.reachedFrontage ??= minute;
        }
        const distance = Math.hypot(guest.x-stations.lobby.x,guest.z-stations.lobby.z);
        if (phase==='outbound' && distance<trip.leavingDistance) {
          trip.leaving=minute; trip.leavingDistance=distance;
        }
        if (phase==='returning' && distance<trip.returnDistance) {
          trip.returning=minute; trip.returnDistance=distance;
        }
      }
      if (phase==='complete' && minute>=17*60) {
        const guest = snap.agents.find(a=>a.id===trip.id);
        if (!guest || guest.moving) continue;
        const rank = guest.state==='eating' ? 0 : guest.state==='outing' ? 1 : 2;
        if (rank < trip.eveningRank) { trip.evening=minute; trip.eveningRank=rank; }
      }
    }
    if (tick<lastMinute*10) sim.advance(.1);
  }
  return [...trips.values()].filter(t=>t.awayStart!=null && t.returning!=null && t.back!=null && t.evening!=null)
    .map(t=>({id:t.id,name:t.name,room:t.room,purpose:t.purpose,start:t.left,awayStart:t.awayStart,
      returnStart:t.returnStart,back:t.back,leftFrontage:t.leftFrontage??t.awayStart,
      reachedFrontage:t.reachedFrontage??t.returnStart,leaving:t.leaving,returning:t.returning,
      away:Math.round((t.awayStart+t.returnStart)*5)/10,evening:t.evening}));
}

// Leave enough real time to see a person cross the lobby, then compress the
// hours spent in town. Never step over their first frame back on the property.
export function nextGuestMinute(minute,elapsed,trip) {
  const boundary = [trip.leftFrontage,trip.awayStart,trip.returnStart,trip.reachedFrontage,trip.back,trip.evening].find(t=>t>minute+1e-7);
  if (boundary===undefined) return trip.evening;
  const walking = minute<trip.leftFrontage || (minute>=trip.reachedFrontage && minute<trip.back);
  return Math.min(boundary,minute+elapsed*(walking?.055:60));
}
