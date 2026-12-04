import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { Raycaster, Triangle, Vector3 } from 'three';
import { createSimulation } from '../src/sim.js';
import { dishModels, dishes } from '../src/dining-menu.js';
import { loadModels, makeModel, poseModel, releaseModel } from '../src/assets.js';
import { actorElevation } from '../src/actor-floor.js';
import { furnishings } from '../src/world-architecture.js';

test('the four guests at 08:13 face their own tables and only served orders have food',()=>{
  const sim=createSimulation(undefined,{startMinute:493}),s=sim.snapshot();
  const seated=s.agents.filter(a=>a.station?.startsWith('table') && a.pose==='sit');
  assert.equal(seated.length,4);
  assert.equal(new Set(seated.map(p=>p.facing.toFixed(1))).size,4);
  assert.equal(new Set(seated.map(p=>p.model)).size,4);
  const served=seated.filter(p=>p.meal);
  assert.deepEqual(served.map(p=>p.meal.dish).sort(),['croissant','muffin','tart']);
  for(const p of served){
    assert.equal(s.service.orders.find(o=>o.guest===p.name).dishName,dishes[p.meal.dish].name);
    assert(p.meal.progress>0 && p.meal.progress<1);
  }
  assert.equal(seated.find(p=>p.state==='atMeal').name,'Isla Grant');
  assert.equal(seated.find(p=>p.state==='atMeal').meal,undefined);
  sim.advance(1);
  for(const a of sim.snapshot().agents.filter(a=>a.meal && a.state==='eating')){
    const previous=served.find(p=>p.id===a.id);
    if(previous)assert(a.meal.progress>previous.meal.progress);
  }
});

test('real breakfast props land on the bistro furniture and reach each guest’s hand during a lift',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(new URL('../public/'+url.slice(2),import.meta.url))));
  const breakfast=createSimulation(undefined,{startMinute:493}).snapshot();
  const seated=breakfast.agents.filter(p=>p.station?.startsWith('table'));
  await loadModels([...dishModels,'wrought-iron-bistro-table',...seated.map(p=>p.model)]);
  const ray=new Raycaster(),down=new Vector3(0,-1,0),tableProps=furnishings();
  for(const p of seated){
    const tab=tableProps.find(f=>f.table===p.station),table=makeModel(tab.id,tab);
    table.position.set(tab.x,.032,tab.z);table.rotation.y=tab.ry;table.updateMatrixWorld(true);
    const fabric=table.getObjectByName('Linen topper'),timber=table.getObjectByName('Timber tabletop');
    if(fabric){
      const v=fabric.geometry.attributes.position;
      for(let i=0;i<v.count;i++){
        if(v.getY(i)<timber.position.y)
          assert(Math.hypot(v.getX(i)/timber.scale.x,v.getZ(i)/timber.scale.z)>1.02,'Linen must clear the wooden rim');
      }
    }
    const actor=makeModel(p.model,{height:1.66+(p.id.length%4)*.023});
    actor.position.set(p.x,actorElevation(p),p.z);actor.rotation.y=p.facing;
    let lifts=0,placed=0,closest=Infinity,high=-Infinity;
    for(let tick=0;tick<128;tick++){
      poseModel(actor,'sit',tick*.25,p);actor.updateMatrixWorld(true);
      if(!p.meal){
        assert.equal(actor.getObjectByName('bistro-menu-card')?.visible,true);
        assert.equal(actor.getObjectByName('guest-reading-book')?.visible,false);
        for(const id of dishModels)assert.equal(actor.getObjectByName(id),undefined);
        break;
      }
      const dish=dishes[p.meal.dish],food=actor.getObjectByName(dish.food),drink=actor.getObjectByName(dish.drink);
      for(const [item,side] of [[drink,'Right'],[food,'Left']]){
        const pos=item.getWorldPosition(new Vector3());
        high=Math.max(high,pos.y);
        if(pos.y>1.02){
          lifts++;
          const palm=actor.getObjectByName(side+'Hand').localToWorld(new Vector3(0,-.065,.007));
          assert(pos.distanceTo(palm)<.095,p.name+' lost grip on '+item.name+': '+pos.distanceTo(palm));
          const face=actor.getObjectByName('Head').localToWorld(new Vector3(0,.043,.104));
          closest=Math.min(closest,face.distanceTo(pos));
        }else if(item===drink && drink.rotation.x===0){
          ray.set(new Vector3(pos.x,1.6,pos.z),down);
          const top=ray.intersectObject(table,true)[0]?.point.y;
          assert(Math.abs(pos.y-top)<.012,'Glass does not meet the tabletop at '+p.station+': '+(pos.y-top));
          placed++;
        }
      }
    }
    if(p.meal){assert(lifts>4 && placed>4 && high>1.04);assert(closest<.155,p.name+' never brought food or drink to their lips: '+closest);}
    poseModel(actor,'walk',0,{...p,meal:undefined});for(const id of dishModels)assert.equal(actor.getObjectByName(id),undefined);
    releaseModel(actor);
  }
});

test('the breakfast guest grips the stock croissant and brings its crust to the lips',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(new URL('../public/'+url.slice(2),import.meta.url))));
  const guest=createSimulation(undefined,{startMinute:493}).snapshot().agents.find(p=>p.meal?.dish==='croissant');
  await loadModels([guest.model,...dishModels]);
  const actor=makeModel(guest.model,{height:1.66+(guest.id.length%4)*.023});
  const skin=actor.getObjectByProperty('isSkinnedMesh',true);
  const joints=skin.geometry.attributes.skinIndex;
  const leftHand=skin.skeleton.bones.findIndex(b=>b.name==='LeftHand');
  const vertices=Array.from({length:joints.count},(_,i)=>i).filter(i=>joints.getX(i)===leftHand);
  const tri=new Triangle(),nearest=new Vector3();
  let lifts=0,mouthGap=Infinity;
  for(let t=0;t<80;t+=.25){
    poseModel(actor,'sit',t,guest); actor.updateMatrixWorld(true);
    const pastry=actor.getObjectByName('butter-croissant');
    if(pastry.position.y<1.02)continue;
    const lips=actor.getObjectByName('Head').localToWorld(new Vector3(0,.043,.104));
    const hand=vertices.map(i=>skin.getVertexPosition(i,new Vector3()).applyMatrix4(skin.matrixWorld));
    let gap=Infinity;
    pastry.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const {index,attributes:{position}}=mesh.geometry;
      const count=index?.count??position.count;
      for(let i=0;i<count;i+=3){
        const corner=(point,j)=>point.fromBufferAttribute(position,index?.getX(i+j)??i+j).applyMatrix4(mesh.matrixWorld);
        corner(tri.a,0);corner(tri.b,1);corner(tri.c,2);
        for(const point of hand) gap=Math.min(gap,tri.closestPointToPoint(point,nearest).distanceTo(point));
        mouthGap=Math.min(mouthGap,tri.closestPointToPoint(lips,nearest).distanceTo(lips));
      }
    });
    assert.ok(gap<.004,'Pastry lost hand contact during lift at '+t+' seconds');
    lifts++;
  }
  assert.ok(lifts>20 && mouthGap<.005,'Breakfast guest must take a bite');
  releaseModel(actor);
});

test('all plated dinner and delivery orders alternate bites and sips with contact from pickup through set-down',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(new URL('../public/'+url.slice(2),import.meta.url))));
  const sim=createSimulation();
  assert(sim.requestRoomService().ok);
  let roomDiner;
  for(let i=0;i<350 && !roomDiner;i++){
    sim.advance(.1);roomDiner=sim.snapshot().agents.find(a=>a.room==='101' && a.meal?.kind==='Room service');
  }
  assert(roomDiner);
  const dinner=createSimulation(undefined,{startMinute:1128}).snapshot();
  const guests=dinner.agents.filter(a=>a.meal?.kind==='Dinner');
  assert.equal(new Set(guests.map(p=>p.meal.dish)).size,3);
  guests.push(roomDiner);
  await loadModels([...dishModels,...guests.map(p=>p.model)]);
  for(const person of guests){
    const dish=dishes[person.meal.dish],actor=makeModel(person.model,{height:1.66+(person.id.length%4)*.023});
    const early={...person,meal:{...person.meal,progress:.04}};
    poseModel(actor,'sit',0,early);
    const edible=actor.getObjectByName('EdiblePortion'),full=edible.scale.y;
    const fork=actor.getObjectByName('table-fork'),glass=actor.getObjectByName(dish.drink);
    let lowest=Infinity, sips=0,bites=0;
    for(let i=0;i<1600;i++){
      const seconds=i/20;
      poseModel(actor,'sit',seconds,person);actor.updateMatrixWorld(true);
      const onDesk=person.meal.kind==='Room service';
      const sign=onDesk?1:-1;
      const base=onDesk?.6372:.765;
      const inAir=glass.position.y>base+.001;
      if(inAir){
        const palm=actor.getObjectByName((sign>0?'Left':'Right')+'Hand').localToWorld(new Vector3(0,-.065,.007));
        const grip=glass.position.clone().add(new Vector3(sign*.041,.045,-.018));
        assert(palm.distanceTo(grip)<.048,person.name+' glass gap at '+seconds+'s: '+palm.distanceTo(grip));
        sips++;
      }
      const bite=actor.getObjectByName(dish.bite);
      if(bite.visible){
        const tip=fork.localToWorld(new Vector3(0,.18,0));
        const grip=fork.localToWorld(new Vector3(0,.058,0));
        const right=actor.getObjectByName('RightHand').localToWorld(new Vector3(0,-.065,.007));
        const left=actor.getObjectByName('LeftHand').localToWorld(new Vector3(0,-.065,.007));
        assert(Math.min(grip.distanceTo(left),grip.distanceTo(right))<.048,person.name+' fork gap at '+seconds+'s: '+Math.min(grip.distanceTo(left),grip.distanceTo(right))+' at '+grip.toArray());
        assert(bite.getWorldPosition(new Vector3()).distanceTo(tip)<.001);
        const lips=actor.getObjectByName('Head').localToWorld(new Vector3(0,.043,.104));
        lowest=Math.min(lowest,tip.distanceTo(lips));bites++;
      }
    }
    poseModel(actor,'sit',0,{...person,meal:{...person.meal,progress:.95}});
    assert(sips>50 && bites>25 && lowest<.025 && edible.scale.y<full*.4,person.name+' did not finish an entrée');
    releaseModel(actor);
  }
});
