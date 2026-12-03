import test from 'node:test';
import { Box3, Matrix4, Raycaster, Scene, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createHotelLighting } from '../src/world-lighting.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { loadModels, makeModel } from '../src/assets.js';
import { createLandscape } from '../src/world-landscape.js';
import { furnishings } from '../src/world-architecture.js';
import { stations } from '../src/layout.js';
import { bodyRadius, fixtureGap } from '../src/route-clearance.js';

const output = new URL('../public/models/', import.meta.url);
const catalog = JSON.parse(await readFile(new URL('catalog.json', output)));
const placements = furnishings();

test('the game serves its static PolyFork models with the original geometry and material bytes', async () => {
  const published = Object.entries(catalog.models).filter(([, model]) => model.publisherSource && !model.joints && !model.sourcePart);
  for (const [id, model] of published) {
    const raw = gunzipSync(await readFile(new URL(id + '.glb.gz', output)));
    const source = model.publisherSource;
    assert.equal(createHash('sha256').update(raw).digest('hex'), source.sha256, id);
    assert.equal(source.license, 'CC BY 4.0', id);
  }
  const detached = Object.entries(catalog.models).filter(([, model]) => model.publisherSource && model.sourcePart);
  assert.ok(detached.some(([id]) => id === 'chef-knife'));
  for (const [id, model] of detached) {
    assert.equal(model.publisherSource.license, 'CC BY 4.0', id);
    assert.ok(model.publisherSource.modifications.includes(model.sourcePart), id);
  }
  assert.ok(published.some(([id]) => id === 'harbour-lamp-post-3d8032'));
  assert.ok(published.some(([id]) => id === 'alcove-bookcase-83894d'));
  assert.ok(published.some(([id, model]) => id === 'butter-croissant' && model.publisherSource.id === 'croissant-758d69'));
});

test('the curb lamps leave space for walking guests and both library rooms have fitted catalog storage', () => {
  const lamps = placements.filter(p => p.id === 'harbour-lamp-post-3d8032');
  const [low, high] = catalog.models['harbour-lamp-post-3d8032'].bounds;
  assert.equal(lamps.length, 3);
  for (const lamp of lamps) {
    const scale = lamp.height / (high[1] - low[1]);
    const footprint = {...lamp, width:(high[0] - low[0])*scale, depth:(high[2] - low[2])*scale};
    const start = stations.curb, end = stations.sidewalkPass;
    const t = Math.max(0, Math.min(1, (lamp.x - start.x) / (end.x - start.x)));
    assert.ok(fixtureGap({x: start.x+(end.x-start.x)*t, z: start.z+(end.z-start.z)*t}, footprint) > bodyRadius);
  }
  for (const [suite, id] of [['104', 'slatted-bookcase'], ['108', 'alcove-bookcase-83894d']]) {
    const shelf = placements.find(p => p.suite === suite && p.id === id);
    assert.ok(shelf, suite);
    assert.ok(fixtureGap(stations['room'+suite+'Bed'], shelf) > bodyRadius, 'bedside access in '+suite);
    assert.ok(fixtureGap(stations['room'+suite+'Chair'], shelf) > bodyRadius, 'chair access in '+suite);
  }
});

test('night illumination follows the hanging panes of each rotated publisher lamp', async t => {
  const entry = catalog.models['harbour-lamp-post-3d8032'];
  const bytes = gunzipSync(await readFile(new URL('harbour-lamp-post-3d8032.glb.gz', output)));
  const {scene: template} = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const scene = new Scene(), lighting = createHotelLighting(scene, {});
  t.after(lighting.dispose);
  const models = placements.filter(p => p.id === 'harbour-lamp-post-3d8032').map(p => {
    const model = template.clone(true);
    model.position.set(p.x,.032,p.z);
    model.rotation.y=p.ry;
    model.scale.setScalar(p.height/(entry.bounds[1][1]-entry.bounds[0][1]));
    scene.add(model);
    return model;
  });
  lighting.fitStreetLamps(models);
  lighting.setTime(1280);
  const panels = scene.getObjectByName('Lit street lanterns'), pools = scene.getObjectByName('Streetlight pools');
  assert.equal(panels.count, models.length);
  const matrix = new Matrix4(), point = new Vector3();
  for (const [i, model] of models.entries()) {
    const source = model.getObjectByName('lantern-body');
    panels.getMatrixAt(i, matrix);
    source.updateWorldMatrix(true, false);
    const box = new Box3(), positions = panels.geometry.attributes.position, indices = panels.geometry.index;
    assert.ok(indices.count >= 6 && indices.count < source.geometry.index.count, 'illuminate only the amber glazing');
    for (let k = 0; k < indices.count; k++) {
      const id = indices.getX(k);
      assert.ok(source.geometry.attributes.color.getX(id) > .25, 'iron must stay dark');
      box.expandByPoint(point.fromBufferAttribute(positions, id).applyMatrix4(matrix));
    }
    pools.getMatrixAt(i, matrix);
    const center = box.getCenter(new Vector3());
    point.setFromMatrixPosition(matrix);
    assert.ok(Math.hypot(point.x-center.x,point.z-center.z) < .001, 'pool lands below the glass');
    assert.ok(scene.getObjectByName('Evening fixtures').children.some(o => o.isSprite && o.position.distanceTo(center) < .001));
  }
});

test('the creek crossing joins both gravel paths at tread height with water under its arch', async t => {
  const bridge = placements.find(p => p.id === 'moat-bridge-4fbcd9');
  assert.ok(bridge);
  t.mock.method(globalThis, 'fetch', async url => new Response(await readFile(new URL('../public/'+url.slice(2), import.meta.url))));
  await loadModels([bridge.id]);
  const mesh = makeModel(bridge.id, bridge), grounds = new Scene();
  createLandscape(grounds);
  mesh.position.set(bridge.x, bridge.y, bridge.z);
  mesh.rotation.y = bridge.ry;
  grounds.add(mesh);
  grounds.updateMatrixWorld(true);
  const ray = new Raycaster(new Vector3(), new Vector3(0,-1,0));
  function elevation(object, x, z) {
    ray.ray.origin.set(x,10,z);
    const hit = ray.intersectObject(object, true)[0];
    assert.ok(hit, 'deck or water is missing at '+[x,z]);
    return hit.point.y;
  }
  const paths = grounds.children.filter(p => p.name === 'Gravel creek walk');
  assert.equal(paths.length, 2);
  for (const [i, path] of paths.entries()) {
    const vertices = path.geometry.attributes.position, j = i ? 0 : vertices.count - 2;
    const end = new Vector3().fromBufferAttribute(vertices, j)
      .lerp(new Vector3().fromBufferAttribute(vertices, j+1), .5);
    // Probe just inside the landing to avoid testing a triangle's outer edge.
    const z = end.z + Math.sign(bridge.z-end.z)*.06;
    const deck = elevation(mesh, end.x, z);
    assert.ok(Math.abs(end.y-deck) < .035, 'gap between path and deck: '+Math.abs(end.y-deck));
  }
  const water = grounds.getObjectByName('Creek pools and shallows');
  assert.ok(elevation(mesh, bridge.x, bridge.z) - elevation(water, bridge.x, bridge.z) > .6);
});
