import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Raycaster, Vector3 } from 'three';
import { actorPose, loadModels, poseModel, releaseModel } from '../src/assets.js';
import { dishModels } from '../src/dining-menu.js';
import { collectMotionSamples } from '../src/motion-study-samples.js';
import { makeStage, showSample } from '../src/motion-study-stage.js';

test('stationary shoes and the supporting foot of a stride meet the rendered motion-study floor', async t => {
  const base = new URL('../public/models/', import.meta.url);
  const fetchRemote = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url, ...args) => {
    if (typeof url === 'string' && url.startsWith('./models/')) {
      return new Response(await readFile(new URL(url.slice(9), base)));
    }
    return fetchRemote(url, ...args);
  });
  const samples = Object.values(collectMotionSamples()).flat();
  await loadModels(dishModels);
  await loadModels(samples.flatMap(({ person, props }) => [person.model, ...props.map(p => p.id)]));
  const stage = makeStage(null);
  const down = new Vector3(0, -1, 0), vertex = new Vector3(), ray = new Raycaster();
  for (const sample of samples) {
    showSample(stage, sample);
    const skin = stage.actor.getObjectByProperty('isSkinnedMesh', true);
    const joints = skin.geometry.getAttribute('skinIndex');
    const feet = skin.skeleton.bones.map((bone, index) => ({ name: bone.name, vertices: [], index }))
      .filter(bone => ['LeftFoot','RightFoot'].includes(bone.name));
    assert.equal(feet.length, 2);
    for (let i = 0; i < joints.count; i++) {
      feet.find(foot => foot.index === joints.getX(i))?.vertices.push(i);
    }
    for (const time of [0, .75, 1.9, 3.25, 5.5, 8, 12, 23.9]) {
      const person = sample.person;
      poseModel(stage.actor, actorPose(person), time, person);
      stage.scene.updateMatrixWorld(true);
      const clearances=[];
      for (const foot of feet) {
        const sole = new Vector3(0, Infinity, 0);
        for (const index of foot.vertices) {
          skin.getVertexPosition(index, vertex).applyMatrix4(skin.matrixWorld);
          if (vertex.y < sole.y) sole.copy(vertex);
        }
        assert.ok(Number.isFinite(sole.y), foot.name + ' has no weighted shoe vertices');
        ray.set(new Vector3(sole.x, 2, sole.z), down);
        const [floor] = ray.intersectObject(stage.ground);
        assert.ok(floor, 'No floor under ' + foot.name);
        const distance = sole.y - floor.point.y;
        clearances.push(distance);
        assert.ok(distance > -.005 && (person.moving || distance < .005),
          person.role + ' ' + person.state + ' at ' + time + 's ' + foot.name + ' clears floor by ' + distance + ' m');
      }
      assert.ok(Math.min(...clearances)<.005, 'one foot supports every sample of the stride');
    }
  }
  releaseModel(stage.actor);
  stage.ground.geometry.dispose();
  stage.ground.material.dispose();
  stage.light.shadow.dispose();
});
