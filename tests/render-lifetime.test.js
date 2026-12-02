import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Group } from 'three';
import { loadModels, makeModel, poseModel, releaseModel } from '../src/assets.js';

test('departed guests release their private bone textures and leave other rigs and the catalog intact',async t=>{
  const key='business-flyer';
  const base=new URL('../public/models/',import.meta.url);
  const upstream=globalThis.fetch;
  t.mock.method(globalThis,'fetch',async(url,...args)=>{
    if(typeof url==='string' && url.startsWith('./models/'))return new Response(await readFile(new URL(url.slice(9),base)));
    return upstream(url,...args);
  });
  await loadModels([key]);
  const lobby=new Group();
  const [departing,resident]=[makeModel(key),makeModel(key)];
  lobby.add(departing,resident);
  const rig=obj=>obj.getObjectByProperty('isSkinnedMesh',true);
  const first=rig(departing),second=rig(resident);
  assert.equal(first.geometry,second.geometry);
  assert.equal(first.material,second.material);
  assert.notEqual(first.skeleton,second.skeleton);
  first.skeleton.computeBoneTexture();second.skeleton.computeBoneTexture();
  const disposals=t.mock.fn(), shared=t.mock.fn();
  first.skeleton.boneTexture.addEventListener('dispose',disposals);
  first.geometry.addEventListener('dispose',shared);first.material.addEventListener('dispose',shared);
  releaseModel(departing);releaseModel(departing);
  assert.equal(disposals.mock.callCount(),1);
  assert.equal(first.skeleton.boneTexture,null);
  assert.equal(shared.mock.callCount(),0);
  assert.ok(second.skeleton.boneTexture);
  assert.ok(lobby.children.includes(resident));assert.equal(departing.parent,null);
  poseModel(resident,'walk',.25);
  const next=makeModel(key);
  assert.equal(rig(next).geometry,second.geometry);
  releaseModel(resident);releaseModel(next);
});
