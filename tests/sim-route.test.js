import test from 'node:test';
import assert from 'node:assert/strict';
import { recordDiningTrip } from '../src/route-study.js';
import { createSimulation } from '../src/sim.js';
import { advanceGuests } from '../src/sim-stays.js';
import { stations } from '../src/layout.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const inKitchen=p=>p.x>-16 && p.x<-10.25 && p.z>-2.55 && p.z<.58;

test('the recorded breakfast guest gets from table 2 through the public lobby to room 104 without entering the pass',()=>{
  const trip=recordDiningTrip();
  const first=trip.frames[0].guest;
  const last=trip.frames.at(-1).guest;
  assert.equal(first.name,'Maya Brooks');
  assert(distance(first,stations.table2)<.01);
  assert(distance(last,stations.room104Chair)<.01);
  assert.equal(last.moving,false);
  assert(trip.length>27 && trip.length<31);
  let previous=-1;
  for(const checkpoint of trip.stops){
    assert(checkpoint.index>previous,checkpoint.name);
    previous=checkpoint.index;
  }
  for(const frame of trip.frames){
    assert.equal(inKitchen(frame.guest),false,'guest in staff-only kitchen at '+frame.minute);
    assert(distance(frame.server,frame.guest)>4,'guest too close to kitchen server at '+frame.minute);
  }
  const lobbyGap=Math.min(...trip.frames.map(f=>distance(f.guest,stations.lobby)));
  assert(lobbyGap<.3);
});

test('settled, departed agents leave the internal roster and daily turnover remains bounded over six weeks',()=>{
  const remaining={id:'still-here',state:'waitShuttle',waitAt:500};
  const s={now:500,guests:[remaining,...Array.from({length:1500},(_,i)=>({id:'left-'+i,state:'leftOnFoot'}))]};
  advanceGuests(s,()=>false);
  assert.deepEqual(s.guests,[remaining]);
  const sim=createSimulation();
  for(let shift=0;shift<42*3;shift++){
    sim.advance(480);
    const snap=sim.snapshot();
    assert(snap.agents.length<35);
    assert(snap.events.length<=120 && snap.ledger.length<=160 && snap.service.recent.length<=9);
    assert(snap.agents.every(a=>!a.left));
  }
  const final=sim.snapshot();
  assert(final.metrics.checkIns>100 && final.metrics.checkOuts>100);
  assert(final.metrics.walkInCovers>400);
});
