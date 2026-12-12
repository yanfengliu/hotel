import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Vector3 } from 'three';
import { loadModels, makeModel, poseModel, releaseModel } from '../src/assets.js';
import { dishModels } from '../src/dining-menu.js';
import { stations, tables } from '../src/layout.js';
import { createSimulation } from '../src/sim.js';
import { applyPersonalSpace } from '../src/sim-spatial.js';

test('each server post is beside its chair and the extended platter clears the diner', () => {
  for (const table of tables) for (const suffix of ['', 'Opposite']) {
    const id = table.id + suffix;
    const seat = stations[id], post = stations[id + 'Serve'];
    const dx = post.x - seat.x, dz = post.z - seat.z;
    assert.ok(Math.hypot(dx, dz) > .65, id);
    assert.ok(Math.abs(dx * Math.sin(seat.facing) + dz * Math.cos(seat.facing)) < .01, id);
    const gap = Math.hypot(dx + .435 * Math.sin(post.facing), dz + .435 * Math.cos(post.facing));
    assert.ok(gap > .275 + .18, id + ' platter clears seated torso');
  }
});

test('breakfast service starts on the floor and guests look up at their own server between bites', async t => {
  t.mock.method(globalThis, 'fetch', async url => new Response(await readFile(new URL('../public/' + url.slice(2), import.meta.url))));
  const sim = createSimulation();
  const visits = new Set();
  let meal, pair;
  for (let i = 0; i < 450; i++, sim.advance(.1)) {
    const { agents, minute } = sim.snapshot({ renderOnly: true });
    const server = agents.find(a => a.role === 'Server');
    for (const diner of agents.filter(a => a.tableVisit)) {
      assert.equal(diner.station + 'Serve', server.station);
      assert.equal(diner.tableVisit.state, server.state);
      assert.equal(diner.gazeAt.x, server.x);
      assert.equal(diner.gazeAt.z, server.z);
      assert.equal(server.gazeAt.x, diner.x);
      assert.ok(server.gazeAt.y < diner.gazeAt.y);
      if (minute < 500) visits.add(server.state);
      if (diner.tableVisit.attention === 1) {
        if (diner.companion && diner.state === 'atMeal') pair ??= diner;
        if (diner.meal) meal ??= diner;
      }
    }
  }
  assert.deepEqual(visits, new Set(['checkTable', 'takeOrder', 'handoff', 'collectCheck']));
  assert.ok(meal && pair);
  assert.equal(pair.mood, 'Sociable');
  await loadModels([meal.model, pair.model, ...dishModels]);
  for (const person of [meal, pair]) {
    const actor = makeModel(person.model, { height: 1.71 });
    actor.rotation.y = person.facing;
    const direction = new Vector3(person.gazeAt.x-person.x, .36, person.gazeAt.z-person.z).normalize();
    const scores = [];
    for (let i = 0; i < 90; i++) {
      poseModel(actor, 'sit', i / 5, person);
      scores.push(actor.getObjectByName('Head').getWorldDirection(new Vector3()).dot(direction));
    }
    assert.ok(Math.max(...scores) > .95, person.name + ' meets the server’s gaze');
    if (person.meal) assert.ok(Math.min(...scores) < .45, person.name + ' looks back down to eat');
    releaseModel(actor);
  }
});

test('passing walkers keep their lanes at the crossing and return gradually after passing', () => {
  let previous;
  for (let i = -80; i <= 80; i++) {
    const walkers = [1,-1].map(sign => ({
      id: sign, x: 4 + sign * i / 100, z: -3.9, facing: sign * Math.PI / 2, moving: true, pose: 'walk',
    }));
    applyPersonalSpace(walkers);
    const shift = walkers[0].z - walkers[1].z;
    if (i === 0) assert.ok(shift > .45);
    if (previous !== undefined) assert.ok(Math.abs(shift-previous) < .03, 'jump at ' + i);
    previous = shift;
  }
  assert.equal(previous, 0);
});
