import test from 'node:test';
import assert from 'node:assert/strict';
import { recordCurbReplay } from '../src/curb-study.js';
import { advanceGuests, reserveShuttlePlace } from '../src/sim-stays.js';
import { boardShuttle } from '../src/sim-operations.js';
import { person, advancePath } from '../src/sim-motion.js';
import { curbPlaces, stations } from '../src/layout.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

test('day-two shuttle passengers occupy distinct places and physically board a stationary bus in order',()=>{
  const frames=recordCurbReplay();
  const [a,b]=frames[0].people;
  assert.equal(frames[0].minute,2048);
  assert.deepEqual([a.name,b.name],['Luca Reyes','Clara Singh']);
  assert.equal(a.state,'waitShuttle');
  assert.equal(b.state,'waitShuttle');
  assert(distance(a,b)>1.19);
  const boarded=[];
  for(const frame of frames) {
    const waiting=frame.people.filter(p=>p.state==='waitShuttle');
    if(waiting.length===2)assert(distance(...waiting)>1.19);
    const atDoor=frame.people.filter(p=>p.state==='boardingShuttle');
    assert(atDoor.length<=1);
    for(const rider of atDoor){
      assert.equal(frame.shuttle.state,'boarding');
      assert.equal(frame.shuttle.moving,false);
      assert(distance(rider,stations.shuttleDoor)<.01);
      assert(distance(rider,frame.shuttle)<1.3);
    }
    for(const p of frame.people)if(p.state==='aboard'&&!boarded.includes(p.name)){
      assert.equal(frame.shuttle.state,'boarding');
      boarded.push(p.name);
    }
  }
  assert.deepEqual(boarded,['Luca Reyes','Clara Singh']);
  assert(frames.some(frame=>frame.shuttle?.state==='outbound'));
  assert.equal(frames.at(-1).shuttle,null);
});

test('a full waiting area offers a walking exit; empty places can be reused and a later shuttle takes waiting passengers',()=>{
  const s={now:500,sequence:0,vehicles:[],events:[],metrics:{shuttleBoardings:0},guests:[]};
  function passenger(number){
    const p=person('g'+number,'Guest '+number,'Guest','business-flyer','desk');
    p.number=number;s.guests.push(p);reserveShuttlePlace(s,p);return p;
  }
  const queued=curbPlaces.map((_,i)=>passenger(i+1));
  assert.equal(new Set(queued.map(p=>p.curbPlace)).size,curbPlaces.length);
  assert.equal(passenger(8).state,'leftOnFoot');
  for(const p of s.guests)if(p.moving)advancePath(p,1000);
  advanceGuests(s,()=>false);
  const full={boarded:8,dwell:3,drop:0};
  boardShuttle(s,full);
  assert(queued.every(p=>p.state==='waitShuttle'));
  const following={boarded:0,dwell:3,drop:0};
  boardShuttle(s,following);
  assert.equal(following.boardingId,queued[0].id);
  assert.equal(queued[0].curbPlace,curbPlaces[0]);
  assert.equal(s.metrics.shuttleBoardings,0);
  advancePath(queued[0],1000);
  for(let tick=0;tick<5;tick++)boardShuttle(s,following);
  assert.equal(s.metrics.shuttleBoardings,1);
  assert.equal(following.boardingId,queued[1].id);
  const next=passenger(9);
  assert.equal(next.curbPlace,curbPlaces[0]);
  assert.equal(next.state,'toCurb');
});
