import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Vector3 } from 'three';
import { posts } from '../src/staff-roster.js';
import { furnishings } from '../src/world-architecture.js';

const folder=new URL('../public/models/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('catalog.json',folder)));
test('every furnishing and employee resolves to a local catalog entry',()=>{
  for(const id of [...furnishings().map(f=>f.id),...Object.values(posts).map(p=>p.model)])assert.ok(manifest.models[id],id);
  assert.match(manifest.revision,/^[0-9a-f]{40}$/);assert.equal(manifest.defaultLicense,'MIT');assert.equal(manifest.publisherLicense,'CC BY 4.0');
});

// Read the shipped geometry through the same loader as the game. glTF has no
// flatShading flag: smooth vertex normals would round the cheek, hair and coat planes.
async function checkCastSurface(binary, id) {
  const { scene } = await new GLTFLoader().parseAsync(binary, '');
  const skin = scene.getObjectByProperty('isSkinnedMesh', true);
  assert.ok(skin, id);
  assert.equal(skin.material.vertexColors, true, id);
  assert.equal(skin.material.roughness, .85, id);
  assert.equal(skin.material.metalness, 0, id);
  const { index, attributes: { normal } } = skin.geometry;
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(normal, index.getX(i));
    b.fromBufferAttribute(normal, index.getX(i + 1));
    c.fromBufferAttribute(normal, index.getX(i + 2));
    assert.ok(a.distanceToSquared(b) < 1e-8 && a.distanceToSquared(c) < 1e-8,
      id + ' has smoothed corners on triangle ' + i / 3);
  }
}

test('the catalog matches the packed bytes, self-contained glTF and human rig tags',async()=>{
  const ids=Object.keys(manifest.models);
  const files=(await readdir(folder)).filter(s=>s.endsWith('.glb.gz')).sort();
  assert.deepEqual(files,ids.map(id=>id+'.glb.gz').sort());
  const appearances=[];
  for(const [id,entry] of Object.entries(manifest.models)){
    const zipped=await readFile(new URL(id+'.glb.gz',folder));
    assert.equal(zipped.byteLength,entry.bytes,id);assert.equal(createHash('sha256').update(zipped).digest('hex'),entry.sha256,id);
    const glb=gunzipSync(zipped);
    assert.equal(glb.toString('ascii',0,4),'glTF');assert.equal(glb.readUInt32LE(8),glb.length);
    const doc=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
    assert.ok(doc.meshes.length>0,id);
    assert.ok([...(doc.buffers||[]),...(doc.images||[])].every(r=>!r.uri||r.uri.startsWith('data:')),id+' has an external resource');
    if(entry.tags.includes('human')){
      assert.ok(!entry.tags.includes('robot'),id);
      assert.equal(entry.sourceModel,entry.publisherSource.id,id);
      assert.equal(entry.motionRig,'hospitality-person',id);
      assert.equal(entry.rigVariation,'hotel-cast',id);
      assert.equal(entry.publisherSource.license,'CC BY 4.0',id);
      assert.deepEqual(doc.nodes.find(n=>n.extras?.publisherSource)?.extras.publisherSource,entry.publisherSource,id);
      await checkCastSurface(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), id);
      assert.ok(doc.skins?.length>0,id);assert.ok(doc.animations?.some(clip=>clip.name==='Walk'),id);
      assert.ok(doc.animations?.some(clip=>clip.name==='Idle'),id);appearances.push(entry.publisherSource.id);
    }
  }
  assert.ok(new Set(appearances).size>=12,'Expected a distinct cast for seven staff roles and five guest appearances');
});

test('the cast describes its visible wardrobe', () => {
  const wardrobe = {
    'artisan-chef': { has: ['toque', 'jacket', 'neckerchief'], absent: ['apron'] },
    'formal-evening-gala-guest': { has: ['shawl', 'skirt'], absent: ['jacket'] },
    'backpacker-traveller': { has: ['backpack'] },
    'summer-resort-vacationer': { has: ['sun-hat'] },
    'lounge-mixologist-bartender': { has: ['waistcoat', 'apron', 'bow-tie'] },
  };
  for (const [id, {has, absent = []}] of Object.entries(wardrobe)) {
    const {tags} = manifest.models[id];
    for (const tag of has) assert.ok(tags.includes(tag), id + ' is missing ' + tag);
    for (const tag of absent) assert.ok(!tags.includes(tag), id + ' has an outdated ' + tag);
  }
});
