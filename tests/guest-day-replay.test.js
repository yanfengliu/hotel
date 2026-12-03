import assert from 'node:assert/strict';
import test from 'node:test';
import { createSimulation } from '../src/sim.js';
import { stations } from '../src/layout.js';
import { guestDayTrips, nextGuestMinute } from '../src/guest-day-recording.js';

test('guest-day study frames both travel purposes at their actual lobby crossings, absence and evening return',()=>{
  const trips=guestDayTrips();
  assert.deepEqual(new Set(trips.map(t=>t.purpose)),new Set(['Business','Leisure']));
  const moments=trips.flatMap(t=>[
    {trip:t,minute:t.leaving,phase:'outbound'},
    {trip:t,minute:t.away,phase:'away'},
    {trip:t,minute:t.returning,phase:'returning'},
    {trip:t,minute:t.evening,phase:'complete'},
  ]).sort((a,b)=>a.minute-b.minute);
  const sim=createSimulation(undefined,{startMinute:390});
  let previous=390;
  for (const {trip,minute,phase} of moments) {
    sim.advance(minute-previous); previous=minute;
    const snap=sim.snapshot(), room=snap.rooms.find(r=>r.id===trip.room);
    assert.equal(room.guestId,trip.id); assert.equal(room.routine.phase,phase);
    const guest=snap.agents.find(a=>a.id===trip.id);
    if (phase==='away') { assert.equal(guest,undefined); continue; }
    assert.ok(guest);
    if (phase==='complete') { assert.ok(!guest.moving); continue; }
    assert.ok(guest.moving && Math.hypot(guest.x-stations.lobby.x,guest.z-stations.lobby.z)<5,
      trip.name+' should be visible walking across the lobby');
  }
  for(const trip of trips) {
    assert.ok(trip.start<=trip.leaving && trip.leaving<trip.away && trip.away<trip.returning && trip.returning<trip.evening);
    assert.equal(nextGuestMinute(trip.away,1e6,trip),trip.returnStart);
    assert.equal(nextGuestMinute(trip.returnStart,1e6,trip),trip.reachedFrontage);
    assert.equal(nextGuestMinute(trip.evening,1,trip),trip.evening);
  }
});
