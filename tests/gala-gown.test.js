import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {Raycaster, Vector3} from 'three';
import {loadModels, makeModel, poseModel, releaseModel} from '../src/assets.js';
import {collectMotionSamples} from '../src/motion-study-samples.js';

test('the stock evening gown covers the lap when its guest sits to read', async t => {
  t.mock.method(globalThis, 'fetch', async url =>
    new Response(await readFile(new URL('../public/'+url.slice(2), import.meta.url))));
  const id = 'formal-evening-gala-guest';
  await loadModels([id]);
  const person = makeModel(id, {height:1.69});
  const sample = collectMotionSamples().guests[1].person;
  poseModel(person, 'sit', 1.5, {...sample, model:id});
  person.updateMatrixWorld(true);
  const skin = person.getObjectByProperty('isSkinnedMesh', true);
  const color = skin.geometry.attributes.color;

  // Inspect the cloth at both bent hips from the corresponding aisle.
  for (const side of [-1, 1]) {
    const direction = new Vector3(-.462*side, -.1, -.887).normalize();
    for (const [x, y, z] of [[.122, .542, .089], [.141, .537, .079]]) {
      const origin = new Vector3(side*x,y,z).addScaledVector(direction,-1);
      const [hit] = new Raycaster(origin, direction).intersectObject(skin, false);
      assert.ok(hit, 'The gown must cover the bend of the hip');
      assert.ok(color.getY(hit.face.a) > color.getX(hit.face.a), 'Emerald fabric must remain visible over the thigh');
    }
  }
  releaseModel(person);
});
