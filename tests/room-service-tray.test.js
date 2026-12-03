import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Raycaster, Triangle, Vector3 } from 'three';
import { loadModels, makeModel, poseModel, releaseModel } from '../src/assets.js';
import { collectMotionSamples } from '../src/motion-study-samples.js';

const models=['summer-resort-vacationer','business-flyer','backpacker-traveller','formal-evening-gala-guest','luxury-first-class-guest'];

function handSurface(skin,side) {
  const joint=skin.skeleton.bones.findIndex(b=>b.name===side+'Hand');
  const {index,attributes}=skin.geometry,faces=[];
  for(let i=0;i<index.count;i+=3) {
    const indices=[index.getX(i),index.getX(i+1),index.getX(i+2)];
    if(indices.every(v=>attributes.skinIndex.getX(v)===joint)) faces.push(indices);
  }
  assert.ok(faces.length>0);
  return faces;
}

function distanceToHand(skin,faces,target) {
  const point=new Vector3(),tri=new Triangle();
  let nearest=Infinity;
  for(const [a,b,c] of faces) {
    skin.getVertexPosition(a,tri.a).applyMatrix4(skin.matrixWorld);
    skin.getVertexPosition(b,tri.b).applyMatrix4(skin.matrixWorld);
    skin.getVertexPosition(c,tri.c).applyMatrix4(skin.matrixWorld);
    tri.closestPointToPoint(target,point);
    nearest=Math.min(nearest,target.distanceTo(point));
  }
  return nearest;
}

test('both palms support the underside of the actual room-service tray through every guest stride',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(new URL('../public/'+url.slice(2),import.meta.url))));
  await loadModels([...models,'silver-room-service-cloche']);
  const [,sample]=collectMotionSamples().trays;
  assert.equal(sample.person.state,'toRoomMeal');
  const up=new Vector3(0,1,0),ray=new Raycaster();
  for(const id of models)for(const height of [1.66,1.683,1.706,1.729]){
    const object=makeModel(id,{height});
    object.position.set(sample.person.x,0,sample.person.z);
    object.rotation.y=sample.person.facing;
    const skin=object.getObjectByProperty('isSkinnedMesh',true);
    const hands=['Right','Left'].map(side=>handSurface(skin,side));
    for(const pose of ['carry','walk-carry'])for(let beat=0;beat<16;beat++){
      poseModel(object,pose,beat*.08,{...sample.person,role:beat%2?'Guest':'Diner'});
      object.updateMatrixWorld(true);
      const tray=object.getObjectByName('silver-room-service-cloche');
      assert.ok(tray && tray.visible,'one visible guest payload');
      for(const [i,hand] of hands.entries()){
        const sign=i===0?-1:1;
        // Cast from below the edge so the dome cannot count as a handhold.
        ray.set(tray.localToWorld(new Vector3(sign*.14,-.12,0)),up);
        const hit=ray.intersectObject(tray,true)[0];
        assert.ok(hit,'expected the underside of the plate');
        const gap=distanceToHand(skin,hand,hit.point);
        assert.ok(gap<.003,id+' '+height+' '+pose+' phase '+beat+' underside gap '+gap);
      }
    }
    poseModel(object,'idle',0,sample.person);
    assert.equal(object.getObjectByName('silver-room-service-cloche'),undefined,'put away the carried tray');
    releaseModel(object);
  }
});
