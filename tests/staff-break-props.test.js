import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { Box3, Vector3 } from 'three';
import { loadModels, makeModel, poseModel, releaseModel } from '../src/assets.js';
import { createSimulation } from '../src/sim.js';

test('breaks show the employee’s own packed lunch or water in their hands, reaching their lips',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(new URL('../public/'+url.slice(2),import.meta.url))));
  const sim=createSimulation(),examples=new Map();
  for(let i=0;i<24*60 && examples.size<7;i++){
    sim.advance(1);
    for(const p of sim.snapshot().agents){
      if(p.breakItem)examples.set(p.state==='deskMeal'?'night desk':p.breakItem,p);
    }
  }
  assert.deepEqual([...examples.keys()].sort(),['croissant','muffin','night desk','nigiri','salad','tart','water']);
  const items={salad:'market-salad',nigiri:'nigiri-board',croissant:'butter-croissant',muffin:'chocolate-muffin',tart:'berry-tart',water:'orange-juice'};
  await loadModels([...Object.values(items),'table-fork','greens-bite','nigiri-bite',...[...examples.values()].map(p=>p.model)]);
  const guestGlass=makeModel('orange-juice'),guestLiquid=guestGlass.getObjectByProperty('isMesh',true).material;
  for(const [label,p] of examples){
    const actor=makeModel(p.model,{height:1.66+(p.id.length%4)*.023});
    const skin=actor.getObjectByProperty('isSkinnedMesh',true);
    const indices=skin.geometry.attributes.skinIndex;
    const handJoint=skin.skeleton.bones.findIndex(b=>b.name==='LeftHand');
    const leftVertices=Array.from({length:indices.count},(_,i)=>i).filter(i=>indices.getX(i)===handJoint);
    let nearest=Infinity, farthest=0;
    for(let tick=0;tick<110;tick++){
      poseModel(actor,p.pose,tick*.1,p); actor.updateMatrixWorld(true);
      const food=actor.getObjectByName(items[p.breakItem]);
      const lips=actor.getObjectByName('Head').localToWorld(new Vector3(0,.043,.104));
      const hand=side=>actor.getObjectByName(side+'Hand').localToWorld(new Vector3(0,-.065,.007));
      const bounds=new Box3().setFromObject(food,true);
      const fork=actor.getObjectByName('table-fork');
      let distance;
      if(fork || p.breakItem==='nigiri'){
        const rice=actor.getObjectByName('nigiri-bite');
        const tip=fork?fork.localToWorld(new Vector3(0,.18,0)):rice.getWorldPosition(new Vector3());
        const grip=fork?fork.localToWorld(new Vector3(0,.058,0)):tip;
        assert(grip.distanceTo(hand('Right'))<.06,label+' lost hand contact');
        const gap=Math.min(...leftVertices.map(i=>bounds.distanceToPoint(skin.getVertexPosition(i,new Vector3()).applyMatrix4(skin.matrixWorld))));
        assert(gap<.006,p.name+' lunch plate lost hand contact by '+gap);
        distance=tip.distanceTo(lips);
      }else{
        assert(bounds.distanceToPoint(hand('Right'))<.06,label+' lost the grip');
        distance=bounds.distanceToPoint(lips);
      }
      nearest=Math.min(nearest,distance); farthest=Math.max(farthest,distance);
    }
    assert(nearest<.021 && farthest>.23,label+' must actually take a bite or sip: '+nearest+' to '+farthest);
    poseModel(actor,'walk',0,{...p,breakItem:undefined});
    assert.equal(actor.getObjectByName('Staff break'),undefined);
    releaseModel(actor);
  }
  assert.equal(guestGlass.getObjectByProperty('isMesh',true).material,guestLiquid);
});
