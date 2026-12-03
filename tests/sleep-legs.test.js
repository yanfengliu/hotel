import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Raycaster, Vector3 } from 'three';
import { actorElevation } from '../src/actor-floor.js';
import { loadModels, makeModel, poseModel, releaseModel } from '../src/assets.js';
import { stations } from '../src/layout.js';
import { furnishings } from '../src/world-architecture.js';

const guests = ['summer-resort-vacationer','business-flyer','formal-evening-gala-guest','luxury-first-class-guest','backpacker-traveller'];
const regions = ['Head','Spine','Chest','LeftLeg','RightLeg','LeftFoot','RightFoot'];

function probe(guest,bed) {
  const skin = guest.getObjectByProperty('isSkinnedMesh',true);
  const attrs = skin.geometry.attributes;
  const point = new Vector3(), ray = new Raycaster(new Vector3(),new Vector3(0,-1,0));
  const heights = new Map(), gaps = new Map(regions.map(name=>[name,Infinity]));
  for (let i=0; i<attrs.position.count; i++) {
    const name = skin.skeleton.bones[attrs.skinIndex.getX(i)].name;
    if (!gaps.has(name)) continue;
    skin.getVertexPosition(i,point).applyMatrix4(skin.matrixWorld);
    const key = point.x+'/'+point.z;
    if (!heights.has(key)) {
      ray.ray.origin.set(point.x,1.07,point.z);
      heights.set(key,ray.intersectObject(bed)[0]?.point.y);
    }
    const height = heights.get(key);
    assert.ok(Number.isFinite(height),guest.name+' '+name+' outside '+bed.name);
    gaps.set(name,Math.min(gaps.get(name),point.y-height));
  }
  return gaps;
}

test('both heels settle onto each bed, with supported heads and enough room for draped clothing',async()=>{
  const beds = furnishings().filter(p=>['101','102','103'].includes(p.suite) && p.id.endsWith('-bed'));
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async path=>new Response(await readFile(new URL('../public/'+path.slice(2),import.meta.url)));
  try { await loadModels([...beds.map(p=>p.id),...guests]); }
  finally { globalThis.fetch=originalFetch; }

  const fixtures = beds.map(p=>{
    const bed = makeModel(p.id,p);
    bed.position.set(p.x,p.y,p.z); bed.rotation.y=p.ry; bed.updateMatrixWorld(true);
    return { bed, station:'room'+p.suite+'Bed' };
  });
  for (const id of guests) for (const height of [1.66,1.683,1.706,1.729]) {
    const guest = makeModel(id,{height});
    const sleep = station=>{
      const marker=stations[station], ctx={pose:'sleep',state:'sleep',station,y:marker.y};
      guest.position.set(marker.sleepAt.x,actorElevation(ctx),marker.sleepAt.z);
      poseModel(guest,'sleep',0,ctx); guest.updateMatrixWorld(true);
    };
    const signature = ()=>regions.flatMap(name=>guest.getObjectByName(name).matrixWorld.toArray());
    let first;
    for (const { bed, station } of fixtures) {
      sleep(station);
      first ??= signature();
      const gap = probe(guest,bed), label=id+' '+height+' on '+bed.name;
      assert.ok(Math.abs(gap.get('Head'))<.003,label+' head on pillow');
      assert.ok(Math.abs(Math.min(gap.get('Spine'),gap.get('Chest')))<.002,label+' back on duvet');
      for (const side of ['Left','Right']) {
        assert.ok(Math.abs(gap.get(side+'Foot'))<.003,label+' unsupported '+side+' heel');
        assert.ok(gap.get(side+'Leg')>=-.005,label+' '+side+' calf or skirt intersects duvet');
        const knee=guest.getObjectByName(side+'Leg').rotation.x;
        assert.ok(knee>=0 && knee<1.3,label+' '+side+' knee flexion');
      }
    }
    poseModel(guest,'idle',6); sleep(fixtures[0].station);
    assert.deepEqual(signature(),first,id+' returns to the same pose after changing beds');
    releaseModel(guest);
  }
});
