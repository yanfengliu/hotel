import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { positions } from '../src/sim-operations.js';
import { furnishings } from '../src/world-architecture.js';

const folder=new URL('../public/models/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('catalog.json',folder)));
test('every furnishing and employee resolves to a local catalog entry',()=>{
  for(const id of [...furnishings().map(f=>f.id),...positions.map(p=>p[3])])assert.ok(manifest.models[id],id);
  assert.match(manifest.revision,/^[0-9a-f]{40}$/);assert.equal(manifest.license,'MIT');
});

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
      assert.ok(!entry.tags.includes('robot'),id);assert.equal(entry.sourceModel,'hospitality-person',id);
      assert.ok(doc.skins?.length>0,id);assert.ok(doc.animations?.some(clip=>clip.name==='Walk'),id);
      assert.ok(doc.animations?.some(clip=>clip.name==='Idle'),id);appearances.push(JSON.stringify(entry.appearance));
    }
  }
  assert.ok(new Set(appearances).size>=12,'Expected a distinct cast for seven staff roles and five guest appearances');
});
