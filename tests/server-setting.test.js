import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Raycaster, Vector3 } from 'three';
import { dishModels, dishes } from '../src/dining-menu.js';
import { loadModels, makeModel, poseModel } from '../src/assets.js';
import { createSimulation } from '../src/sim.js';
import { kitchenRecording } from '../src/kitchen-recording.js';

function handGap(skin,side,target) {
  const {skinIndex,skinWeight}=skin.geometry.attributes;
  const joint=skin.skeleton.bones.findIndex(b=>b.name===side+'Hand');
  let gap=Infinity;
  const p=new Vector3();
  for(let i=0;i<skinIndex.count;i++) {
    if(skinIndex.getX(i)!==joint || skinWeight.getX(i)<.97)continue;
    skin.getVertexPosition(i,p).applyMatrix4(skin.matrixWorld);
    gap=Math.min(gap,p.distanceTo(target));
  }
  return gap;
}
function touchesBase(item,base) {
  const p=item.getWorldPosition(new Vector3());
  const hit=new Raycaster(new Vector3(p.x,p.y+1,p.z),new Vector3(0,-1,0)).intersectObject(base,true)[0];
  assert(hit && Math.abs(hit.point.y-p.y)<.001,item.name+' must touch '+base.name);
}
function indices(group) {
  let count=0;group.traverse(m=>{if(m.isMesh)count+=m.geometry.index.count;});return count;
}

test('the actual waiter supports the ordered breakfast and returns both diners’ emptied settings',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(new URL('../public/'+url.slice(2),import.meta.url))));
  const film=kitchenRecording(),pickup=film.moments.find(e=>e.stage==='collected');
  const sim=createSimulation(undefined,{startMinute:pickup.minute}),snap=sim.snapshot();
  const server=snap.agents.find(a=>a.name===pickup.actor);
  const serviceOrder=snap.service.orders.find(o=>o.id===server.ticket);
  assert.equal(serviceOrder.id,film.order);
  await loadModels([server.model,...dishModels]);
  const actor=makeModel(server.model,{height:1.706});
  actor.position.set(server.x,.04,server.z);actor.rotation.y=1.18;
  const skin=actor.getObjectByProperty('isSkinnedMesh',true),cloche=actor.getObjectByName('ServingTray');
  for(const state of ['serve','handoff'])for(let frame=0;frame<8;frame++) {
    poseModel(actor,state==='handoff'?'carry':'walk-carry',frame*.14,{...server,state,serviceOrder});
    actor.updateMatrixWorld(true);
    assert.equal(cloche.scale.x,0);
    const setting=actor.getObjectByName('Restaurant order'),platter=setting.getObjectByName('Serving platter');
    const dish=dishes[film.dish],plate=setting.getObjectByName('side-plate');
    touchesBase(plate,platter);touchesBase(setting.getObjectByName(dish.food),plate);
    touchesBase(setting.getObjectByName(dish.drink),platter);
    for(const side of ['Right','Left']) {
      const origin=platter.localToWorld(new Vector3(side==='Right'?-.16:.16,-.13,0));
      const underside=new Raycaster(origin,new Vector3(0,1,0)).intersectObject(platter,true)[0];
      assert(underside);
      assert(handGap(skin,side,underside.point)<.003,side+' hand at '+state+' '+frame);
    }
  }
  let used;
  for(let i=0;i<900 && !used;i++) {
    sim.advance(.1);
    used=sim.snapshot().agents.find(a=>a.id===server.id && a.usedDishes?.length===2);
  }
  assert(used && used.usedDishes.includes(film.dish));
  poseModel(actor,'walk-carry',.1,used);actor.updateMatrixWorld(true);
  const dirty=actor.getObjectByName('Used table setting');
  assert.equal(cloche.scale.x,0);
  assert.equal(actor.getObjectByName('Restaurant order'),undefined);
  assert.equal(dirty.children.filter(c=>c.name==='side-plate').length,used.usedDishes.length);
  for(const id of used.usedDishes)assert.equal(dirty.getObjectByName(dishes[id].food),undefined);
  const cups=dirty.children.filter(c=>c.name==='breakfast-cup');
  assert.equal(cups.length,2);
  assert(cups[0].position.distanceTo(cups[1].position)>.122);
  const fresh=makeModel('breakfast-cup');
  assert(cups.every(c=>indices(c)<indices(fresh)),'returned cups have been emptied');
  for(const cup of cups)touchesBase(cup,dirty.getObjectByName('Serving platter'));
  poseModel(actor,'walk-carry',1,{...server,serviceOrder:{...serviceOrder,kind:'Room service'}});
  assert.equal(cloche.scale.x,1);assert.equal(actor.getObjectByName('Used table setting'),undefined);
  poseModel(actor,'walk',0,{...server,state:'returnStaff'});
  assert.equal(cloche.scale.x,0);
});


test('lunch and dinner service carries the catalog dish uncovered and collects its emptied bowl, board or plate',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(new URL('../public/'+url.slice(2),import.meta.url))));
  await loadModels(['formal-dining-waiter',...dishModels]);
  const actor=makeModel('formal-dining-waiter',{height:1.66});
  for(const id of ['tart','sandwich','greens','nigiri','roast']) {
    const dish=dishes[id],server={role:'Server',state:'handoff',serviceOrder:{dish:id,kind:'Dinner'}};
    poseModel(actor,'carry',0,server);actor.updateMatrixWorld(true);
    const fresh=actor.getObjectByName('Restaurant order'),platter=fresh.getObjectByName('Serving platter');
    const food=fresh.getObjectByName(dish.food),glass=fresh.getObjectByName(dish.drink);
    assert(food && glass);assert.equal(food.getObjectByName('ClocheDome'),undefined);
    touchesBase(glass,platter);
    touchesBase(food,dish.plate?fresh.getObjectByName('side-plate'):platter);
    poseModel(actor,'walk-carry',1,{role:'Server',state:'returnStaff',usedDishes:[id]});actor.updateMatrixWorld(true);
    const dirty=actor.getObjectByName('Used table setting'),empty=dirty.getObjectByName(dish.drink);
    assert.equal(dirty.getObjectByName('EdiblePortion'),undefined);
    assert.equal(dirty.getObjectByName('ClocheDome'),undefined);
    if(dish.plate)assert.equal(dirty.getObjectByName(dish.food),undefined);
    else assert(dirty.getObjectByName(dish.food),'returns the original vessel');
    assert(indices(empty)<indices(glass),dish.drink+' must lose its contents on the return');
  }
});
