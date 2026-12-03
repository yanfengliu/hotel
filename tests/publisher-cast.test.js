import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as T from 'three';
import { coveredBodyFace, publisherCast } from '../scripts/polyfork-cast.mjs';
import { readPolyforkModel } from '../scripts/polyfork-source.mjs';

const models = new URL('../public/models/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('catalog.json',models)));
const credits = await readFile(new URL(manifest.credits,models),'utf8');

async function packed(id) {
  const raw = gunzipSync(await readFile(new URL(id+'.glb.gz',models)));
  return new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'');
}

function paintedFaces(mesh, histogram, coveredJoints) {
  const {index,attributes:{position,color}} = mesh.geometry;
  const paint = new Array(color.count);
  for(let i=0;i<paint.length;i++) paint[i] =
    [color.getX(i),color.getY(i),color.getZ(i)].map(v=>Math.round(v*65535)).join(',');
  const count = index?.count ?? position.count;
  let total=0;
  for(let i=0;i<count;i+=3) {
    if(coveredBodyFace(mesh,i,coveredJoints)) continue;
    total++;
    const key = [0,1,2].map(v=>paint[index?.getX(i+v)??(i+v)]).join('/');
    histogram.set(key,(histogram.get(key)??0)+1);
  }
  return total;
}

test('all twelve roles retain publisher triangle counts, face colors and credits', async()=>{
  assert.equal(Object.keys(publisherCast).length,12);
  for(const [id,spec] of Object.entries(publisherCast)) {
    const entry=manifest.models[id];
    assert.equal(entry.publisherSource.id,spec.id,id);
    assert.ok(credits.includes(entry.publisherSource.page),id);
    assert.ok(credits.includes(entry.publisherSource.modifications),id);
    const originals=new Map(), shipped=new Map();
    const source=await readPolyforkModel(spec);
    let sourceCount=0;
    source.scene.traverse(mesh=>{
      if(mesh.isMesh && !spec.omit?.includes(mesh.name)) sourceCount+=paintedFaces(mesh,originals,spec.coveredBodyJoints);
    });
    const {scene}=await packed(id);
    let actual=0;
    scene.traverse(mesh=>{if(mesh.isMesh)actual+=paintedFaces(mesh,shipped);});
    for(const [color,n] of originals) assert.ok((shipped.get(color)??0)>=n,id+' lost publisher face colors');
    if(id==='formal-dining-waiter') assert.ok(actual>sourceCount,'The hotel tray should be present');
    else assert.equal(actual,sourceCount,id+' must only use original published triangles');
  }
});

test('the actual waiter apron covers the moving thighs in both halves of Walk', async()=>{
  const {scene,animations}=await packed('formal-dining-waiter');
  const mesh=scene.getObjectByProperty('isSkinnedMesh',true);
  const {color}=mesh.geometry.attributes;
  const walk=animations.find(clip=>clip.name==='Walk'), mixer=new T.AnimationMixer(scene);
  mixer.clipAction(walk).play();
  // The publisher's apron and trousers have separate paint swatches. At this
  // height both are present beneath the plate and above the hem in both strides.
  const swatch=index=>[color.getX(index),color.getY(index),color.getZ(index)].map(v=>Math.round(v*255)).join(',');
  const byPart = {};
  const source=await readPolyforkModel(publisherCast['formal-dining-waiter']);
  for(const [part,name] of [['apron','attach-coat-mesh'],['leg','attach-bottom-mesh']]) {
    const paint=source.scene.getObjectByName(name).geometry.attributes.color;
    byPart[part]=new Set(Array.from({length:paint.count},(_,i)=>
      [paint.getX(i),paint.getY(i),paint.getZ(i)].map(v=>Math.round(v*255)).join(',')));
  }
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,-1));
  for(let i=0;i<16;i++) {
    mixer.setTime(i*walk.duration/16);scene.updateMatrixWorld(true);
    let tested=0;
    for(const x of [-.07,-.04,.04,.07]) for(const y of [.66,.70,.74]) {
      ray.ray.origin.set(x,y,2);
      const hits=ray.intersectObject(mesh);
      const trouser=hits.find(h=>byPart.leg.has(swatch(h.face.a)));
      if(!trouser) continue;
      tested++;
      const apron=hits.find(h=>byPart.apron.has(swatch(h.face.a)));
      assert.ok(apron && apron.point.z>=trouser.point.z,'Thigh through the apron at phase '+i+' ('+x+','+y+')');
    }
    assert.ok(tested>0,'Each wave must sample the covered leg at phase '+i);
  }
});
