import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { loadModels, makeModel } from '../src/assets.js';
import { kitchenDisplay } from '../src/work-props.js';
import { nextPassPlace } from '../src/sim-kitchen-work.js';
import { carriedLoad } from '../src/work-props.js';
import { furnishings } from '../src/world-architecture.js';

test('both sealed cases, stored crates and plated food rest on the actual kitchen meshes',async()=>{
  const fixtureIds=['stainless-prep-table-5254d2','wire-shelving-rack-799aec'];
  const original=globalThis.fetch;
  globalThis.fetch=async u=>new Response(await readFile(new URL('../public/'+u.slice(2),import.meta.url)));
  try{await loadModels([...fixtureIds,'detachable-supply-crate','butter-croissant']);}
  finally{globalThis.fetch=original;}
  const fixtures=furnishings().filter(f=>fixtureIds.includes(f.id)).map(f=>{
    const obj=makeModel(f.id,f);obj.position.set(f.x,.032,f.z);obj.rotation.y=f.ry;obj.updateMatrixWorld(true);return obj;
  });
  const props=new Group(),update=kitchenDisplay(props);
  const snapshot={agents:[{role:'Chef',state:'portionDish',ticket:1}],service:{orders:[{id:1,dish:'croissant'},{id:2,dish:'croissant',status:'Ready at pass'}]},
    kitchen:{receiving:[{store:'cold',location:'assigned'},{store:'dry',location:'receiving'}],stores:[{id:'dry',portions:6,items:[{}]}]}};
  update(snapshot);assert.equal(props.children.length,6);
  for(const obj of props.children){
    const box=new Box3().setFromObject(obj);
    const surface=box.min.y;
    // A wire shelf is open between rods. Look across the underside for a real bearing point.
    let nearest=Infinity;
    for(let x=box.min.x+.02;x<box.max.x-.01;x+=.025)for(let z=box.min.z+.02;z<box.max.z-.01;z+=.025){
      const ray=new Raycaster(new Vector3(x,surface+.025,z),new Vector3(0,-1,0),0,.07);
      for(const hit of ray.intersectObjects(fixtures))nearest=Math.min(nearest,Math.abs(hit.point.y-surface));
    }
    assert.ok(nearest<.007,obj.name+' at '+obj.position.toArray()+' clearance '+nearest);
  }
  const plated=props.children.find(o=>o.name==='butter-croissant' && o.position.x>-12.5);
  snapshot.service.orders[1].status='Collecting';update(snapshot);
  assert.equal(plated.visible,true);
  snapshot.service.orders[1].status='Out for service';update(snapshot);
  assert.equal(plated.visible,false);
  assert.equal(carriedLoad({role:'Chef',state:'stockShelves',pose:'work'}).id,'detachable-supply-crate');
  for(const lot of snapshot.kitchen.receiving)lot.location='carried';
  snapshot.agents=[];snapshot.service.orders=[];update(snapshot);
  assert.equal(props.children.filter(o=>o.visible).length,2);
});

test('a kitchen ticket waits for a landing place until the server physically picks up a plate',()=>{
  const tickets=[{status:'Ready at pass',passPlace:0},{status:'Collecting',passPlace:1}];
  assert.equal(nextPassPlace(tickets),undefined);
  tickets[1].status='Out for service';
  assert.equal(nextPassPlace(tickets),1);
});
