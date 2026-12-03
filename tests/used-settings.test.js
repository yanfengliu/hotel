import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { Group, Raycaster, Vector3 } from 'three';
import { loadModels, makeModel } from '../src/assets.js';
import { dishModels, dishes } from '../src/dining-menu.js';
import { kitchenRecording } from '../src/kitchen-recording.js';
import { createSimulation } from '../src/sim.js';
import { furnishings } from '../src/world-architecture.js';
import { usedSettingDisplay } from '../src/used-settings.js';

test('used settings remain at each original chair and on the bar until the responsible worker clears them',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(new URL('../public/'+url.slice(2),import.meta.url))));
  const furniture=furnishings();
  await loadModels([...dishModels,...furniture.filter(p=>p.table || p.id==='fluted-cocktail-bar-counter').map(p=>p.id)]);
  const scene=new Group(),draw=usedSettingDisplay(scene,makeModel);
  const film=kitchenRecording(),table=film.seat.replace(/Opposite$/,'');
  const sim=createSimulation(undefined,{startMinute:film.end});
  const tops=new Map();
  function verifyPlace(setting) {
    const id=setting.seat.replace(/Opposite$/,'');
    const group=scene.getObjectByName('Used setting at '+setting.seat);
    const dish=dishes[setting.dish];
    assert(group.getObjectByName(dish.drink));
    if(dish.plate){assert(group.getObjectByName('side-plate'));assert(!group.getObjectByName(dish.food));}
    if(dish.bite){assert(group.getObjectByName('table-fork'));assert(!group.getObjectByName('EdiblePortion'));}
    if(!tops.has(id)) {
      const prop=furniture.find(p=>id==='barSeat'?p.id==='fluted-cocktail-bar-counter':p.table===id);
      const top=makeModel(prop.id,prop);top.position.set(prop.x,prop.y||.032,prop.z);
      top.rotation.y=prop.ry;top.updateMatrixWorld(true);tops.set(id,top);
    }
    scene.updateMatrixWorld(true);
    for(const item of group.children) {
      const p=item.getWorldPosition(new Vector3());
      const hit=new Raycaster(new Vector3(p.x,p.y+1,p.z),new Vector3(0,-1,0)).intersectObject(tops.get(id),true)[0];
      assert(hit && Math.abs(hit.point.y-p.y)<.012,item.name+' touches the actual surface at '+setting.seat);
    }
  }
  let single,pair,transfer,bar,barWashed=false,lunchFork=false;
  for(let step=0;step<6000 && !(barWashed && lunchFork && transfer);step++) {
    const snap=sim.snapshot(),used=snap.service.usedSettings;
    draw(used);
    const mates=used.filter(p=>p.seat.replace(/Opposite$/,'')===table);
    if(!single && mates.length===1 && snap.agents.some(a=>a.meal && a.station?.replace(/Opposite$/,'')===table)) {
      single=mates[0];verifyPlace(single);
    }
    if(!pair && mates.length===2 && mates.some(p=>p.id===film.order)) {
      pair=mates;for(const place of pair)verifyPlace(place);
      assert.notEqual(pair[0].seat,pair[1].seat);
    }
    if(pair && !transfer) {
      if(mates.length===0) {
        const server=snap.agents.find(a=>a.role==='Server' && a.usedDishes?.length===2);
        assert.deepEqual(server?.usedDishes,pair.map(p=>p.dish),'the exact two settings leave on the same tick');
        for(const p of pair)assert(!scene.getObjectByName('Used setting at '+p.seat));
        transfer=true;
      }else assert.equal(mates.length,2);
    }
    if(!bar) {
      bar=used.find(p=>p.seat==='barSeat');
      if(bar)verifyPlace(bar);
    }else if(!used.some(p=>p.id===bar.id)){
      assert(snap.kitchen.trace.some(e=>e.stage==='cleared' && e.order===bar.id && e.station==='bar'));
      assert(!scene.getObjectByName('Used setting at barSeat'));barWashed=true;
    }
    if(!lunchFork){
      const setting=used.find(p=>p.kind==='Lunch' && dishes[p.dish].bite);
      if(setting){verifyPlace(setting);lunchFork=true;}
    }
    sim.advance(.1);
  }
  assert(single && pair && transfer && barWashed && lunchFork);
  draw(pair);for(const place of pair)verifyPlace(place);
  draw([]);assert.equal(scene.children.length,0);
});
