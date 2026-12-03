import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Group, Raycaster, Vector3 } from 'three';
import { actorElevation } from '../src/actor-floor.js';
import { landscapePaving } from '../src/garden-surfaces.js';
import { curbPlaces, rooms, route, stations, vehicleRoutes } from '../src/layout.js';
import { bodyRadius, fixtureGap } from '../src/route-clearance.js';
import { advancePath, person, send, STEP } from '../src/sim-motion.js';
import { advanceTraffic } from '../src/sim-operations.js';
import { furnishings } from '../src/world-architecture.js';

const models = JSON.parse(await readFile(new URL('../public/models/catalog.json',import.meta.url))).models;
const publicRoute = (from,to) => route(from,to,{publicOnly:true});
const point = p => ({x:p.x,z:p.z});
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const town = ['townEast','townWest'];

function* samples(start,path,step) {
  let previous=start;
  for (const end of path) {
    const steps=Math.max(1,Math.ceil(distance(previous,end)/step));
    for (let i=1;i<=steps;i++) {
      yield { x:previous.x+(end.x-previous.x)*i/steps, z:previous.z+(end.z-previous.z)*i/steps };
    }
    previous=end;
  }
}

test('both town routes carry residents through their own door and the public entrance in each direction',()=>{
  for (const destination of town) for (const room of rooms) {
    const chair='room'+room.id+'Chair';
    const there=publicRoute(chair,destination);
    const back=publicRoute(destination,chair);
    for (const id of ['room'+room.id+'Door','hallDoor','lobby','entry']) {
      assert(there.some(p=>distance(p,stations[id])<.001));
      assert(back.some(p=>distance(p,stations[id])<.001));
    }
    assert.deepEqual(there.at(-1),point(stations[destination]));
    assert.deepEqual(back.at(-1),point(stations[chair]));
    assert(Math.abs(there.at(-1).x)>145);
    assert.equal(Math.sign(there.at(-1).x),destination==='townEast'?1:-1);
  }
});

test('the outgoing footpaths clear the shuttle queue and fixtures and remain on the rendered walkable surface',()=>{
  const paving=new Group();landscapePaving(paving);paving.updateMatrixWorld(true);
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
  const lamps=furnishings().filter(f=>f.id==='harbour-lamp-post-3d8032').map(f=>{
    const [low,high]=models[f.id].bounds,scale=f.height/(high[1]-low[1]);
    return {...f,width:(high[0]-low[0])*scale,depth:(high[2]-low[2])*scale};
  });
  const obstacles=[...lamps,...furnishings().filter(f=>f.id==='slatted-teak-garden-bench')];
  for (const destination of town) {
    let pavementLength=0;
    const crossed=new Set();
    for (const p of samples(stations.curbJunction,publicRoute('curbJunction',destination),.07)) {
      ray.ray.origin.set(p.x,1,p.z);
      const hit=ray.intersectObjects(paving.children,false)[0];
      assert(hit,'missing ground at '+JSON.stringify(p));
      assert(Math.abs(hit.point.y-actorElevation(p))<.0005,'ground height at '+JSON.stringify(p));
      crossed.add(hit.object.name);pavementLength++;
      for (const wait of curbPlaces) assert(distance(p,stations[wait])>=2*bodyRadius,'shuttle queue '+wait);
      for (const fixture of obstacles) assert(fixtureGap(p,fixture)>=bodyRadius,fixture.id);
      for (const [x,z] of [[13.25,10.16],[-13.74,10],[42.4,9.76]]) {
        assert(distance(p,{x,z})>=bodyRadius+.24,'trunk clearance');
      }
    }
    assert(pavementLength>1800);
    assert(crossed.has(destination==='townWest'?'West sidewalk':'East sidewalk'));
    if (destination==='townWest') {
      assert(crossed.has('Service lane'));
      assert(crossed.has('Dropped driveway kerb'));
    }
  }
});

test('pedestrians have body clearance beside the arriving and departing shuttle',()=>{
  const [low,high]=models['executive-shuttle-minibus'].bounds;
  const width=1.96,depth=width*(high[2]-low[2])/(high[0]-low[0]);
  const sidewalk=town.flatMap(id=>[...samples(stations.curbJunction,publicRoute('curbJunction',id),.08)])
    .filter(p=>Math.abs(p.x)<29);
  for (const path of [vehicleRoutes.shuttleIn,vehicleRoutes.shuttleOut]) {
    for (let i=1;i<path.length;i++) {
      const from=path[i-1],to=path[i],ry=Math.atan2(to.x-from.x,to.z-from.z);
      for (const center of samples(from,[to],.09)) {
        const bus={...center,width,depth,ry};
        for (const pedestrian of sidewalk) assert(fixtureGap(pedestrian,bus)>=bodyRadius);
      }
    }
  }
});

function trafficState(guest) {
  return {now:490,supply:{eta:490,stage:'Ordered'},vehicles:[],guests:[guest],nextThrough:Infinity,
    nextShuttle:Infinity,sequence:0,events:[],staff:{porter:{duty:false}}};
}

test('supplier van admits pedestrians across the driveway before entering and leaves both sidewalks clear',()=>{
  const [low,high]=models['parcel-delivery-van'].bounds;
  const width=2.02,depth=width*(high[2]-low[2])/(high[0]-low[0]);
  for (const returning of [false,true]) for (const speed of [51,72]) {
    let deferred=false,immediate=false;
    for (let delta=-35;delta<=35;delta+=.7) {
      const start=returning?'townWest':'lobby';
      const guest=person('walker','Visitor','Guest','business-flyer',start,speed);
      send(guest,returning?'lobby':'townWest','walking','Walking');
      // Place the pedestrian on the actual path a measured distance before or
      // after the crossing. Varying this offset exercises different arrival times.
      let toCrossing=0,previous=guest;
      for (const p of guest.path) {
        toCrossing+=distance(previous,p);previous=p;
        if (distance(p,stations.drivewayCrossing)<.001) break;
      }
      advancePath(guest,Math.max(0,toCrossing+delta));
      const s=trafficState(guest);
      const copy=v=>({...v,path:[...v.path]});
      for (let step=0;step<18;step++) {
        const walk=copy(guest),existing=s.vehicles.find(v=>v.kind==='supplier');
        const truck=existing?copy(existing):{
          ...vehicleRoutes.supplierIn[0],path:vehicleRoutes.supplierIn.slice(1),moving:true,facing:Math.PI/2
        };
        if (guest.moving) advancePath(guest,speed*STEP);
        advanceTraffic(s);
        const van=s.vehicles.find(v=>v.kind==='supplier');
        if (!step) { if (van) immediate=true;else deferred=true; }
        if (van) {
          // Measure both bodies at the same instant within each 6-second tick.
          for (let frame=0;frame<16;frame++) {
            if (truck.moving) advancePath(truck,47*STEP/16);
            if (walk.moving) advancePath(walk,speed*STEP/16);
            assert(fixtureGap(walk,{...truck,ry:truck.facing,width,depth})>=bodyRadius,'van crossed a pedestrian');
          }
        }
        s.now+=STEP;
      }
      assert.equal(s.supply.stage,'At loading dock');
    }
    assert(deferred && immediate,'both yield and immediate entry are exercised');
  }
});
