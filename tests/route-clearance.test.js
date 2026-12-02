import test from 'node:test';
import assert from 'node:assert/strict';
import { furnishings } from '../src/world-architecture.js';
import { route, stations } from '../src/layout.js';
import { bodyRadius, fixtureGap, recordClearanceWalks } from '../src/route-clearance.js';

const fixtures=furnishings().filter(f=>['curved-reception-desk','fluted-cocktail-bar-counter','velvet-brass-bar-stool'].includes(f.id));

function assertClear(from,to,publicOnly) {
  let previous=stations[from];
  for(const point of route(from,to,{publicOnly})){
    const n=Math.max(1,Math.ceil(Math.hypot(point.x-previous.x,point.z-previous.z)/.025));
    for(let i=0;i<=n;i++){
      const p={x:previous.x+(point.x-previous.x)*i/n,z:previous.z+(point.z-previous.z)*i/n};
      for(const f of fixtures)assert(fixtureGap(p,f)>=bodyRadius,from+' to '+to+' intersects '+f.id+' at '+p.x+','+p.z);
    }
    previous=point;
  }
}

test('both directions around front desk, patron stools and staff bar clear the furnished footprints by 30 cm',()=>{
  assert.equal(fixtures.length,5);
  for(const [a,b,publicOnly] of [
    ['desk','room108Chair',true],['desk','streetExit',true],['desk','queue1',true],
    ['diningEntry','barSeat',true],['barSeat','room104Chair',true],
    ['reception','streetExit',false],['diningEntry','bar',false],
  ]){
    assertClear(a,b,publicOnly);
    assertClear(b,a,publicOnly);
  }
  const desk=fixtures.find(f=>f.id==='curved-reception-desk');
  const stools=fixtures.filter(f=>f.id==='velvet-brass-bar-stool');
  assert.equal(fixtureGap({x:1.413,z:1.209},desk),0);
  assert(stools.some(f=>fixtureGap({x:-6.5098,z:.9611},f)===0));
});

test('actual check-in and drink service follow their clear aisles and sit at the furnished stool only after walking',()=>{
  const [desk,bar]=recordClearanceWalks();
  assert(desk.gap>=.43 && bar.gap>=.35);
  assert(Math.hypot(desk.walk[0].x-stations.desk.x,desk.walk[0].z-stations.desk.z)<.01);
  assert(desk.walk.some(p=>p.x<.55 && p.z>1.63));
  const doorway=desk.walk.filter(p=>Math.abs(p.z-stations.hallDoor.z)<.15);
  assert(doorway.length>0 && doorway.every(p=>Math.abs(p.x)<.40));
  const stool=fixtures.find(f=>f.id==='velvet-brass-bar-stool' && f.z===stations.barSeat.z);
  assert(bar.walk.every(p=>fixtureGap(p,stool)>=bodyRadius));
  const seated=bar.frames.at(-1);
  assert.equal(seated.pose,'sit');
  assert.equal(seated.x,stool.x);
  assert.equal(seated.z,stool.z);
});
