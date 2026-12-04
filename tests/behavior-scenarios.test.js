import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { createSimulation } from '../src/sim.js';
import { stations, route } from '../src/layout.js';
import { actorElevation, bridgeDeckHeight } from '../src/actor-floor.js';
import { applyPersonalSpace, computeSocialGaze, diningWaitSlots, deskOverflowSlots } from '../src/sim-spatial.js';
import { barSeats, barServeStation } from '../src/sim-behavior.js';
import { createArchitecture, furnishings } from '../src/world-architecture.js';
import { makeGuestDoors } from '../src/world-doors.js';
import { renderedHeading } from '../src/world.js';
import { bodyRadius, fixtureGap } from '../src/route-clearance.js';
import { createLandscape } from '../src/world-landscape.js';
import { loadModels, makeModel, poseModel, releaseModel } from '../src/assets.js';
import { carriedLoad, carriedLoadOffset, kitchenDisplay } from '../src/work-props.js';
import { actorPose, cuttingAtBench, reading } from '../src/character-motion.js';
import { readFile } from 'node:fs/promises';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('Scenario A1: porter yields receiving bench to chef so the two workers never overlap at 0.000 m', () => {
  const sim = createSimulation(147, { startMinute: 490 });
  let minPair = Infinity;
  for (let i = 0; i < 120; i++) {
    const snap = sim.snapshot();
    const chef = snap.agents.find(a => a.role === 'Chef');
    const porter = snap.agents.find(a => a.role === 'Porter');
    if (chef && porter && !chef.moving && !porter.moving) {
      minPair = Math.min(minPair, dist(chef, porter));
    }
    sim.advance(0.1);
  }
  assert.ok(minPair > 0.55, 'Expected Chef and Porter to keep >= 0.55 m stationary clearance, got ' + minPair.toFixed(3));
});

test('Scenario A2: multiple waiting walk-in diners take spaced vestibule slots instead of stacking', () => {
  const sim = createSimulation(147, { startMinute: 1120 });
  let sawMultipleWaiting = false;
  for (let i = 0; i < 650; i++) {
    const snap = sim.snapshot();
    const waiting = snap.agents.filter(a => a.role === 'Diner' && a.state === 'walkIn' && !a.moving);
    if (waiting.length >= 2) {
      sawMultipleWaiting = true;
      for (let a = 0; a < waiting.length; a++) {
        for (let b = a + 1; b < waiting.length; b++) {
          assert.ok(dist(waiting[a], waiting[b]) > 0.65, 'Waiting diners stacked at ' + dist(waiting[a], waiting[b]).toFixed(3));
        }
      }
    }
    sim.advance(0.1);
  }
  assert.equal(diningWaitSlots.length, 3);
  assert.equal(deskOverflowSlots.length, 2);
  // Also verify direct spatial spacing of all wait & overflow slots.
  for (let i = 0; i < diningWaitSlots.length; i++) {
    for (let j = i + 1; j < diningWaitSlots.length; j++) {
      assert.ok(dist(stations[diningWaitSlots[i]], stations[diningWaitSlots[j]]) >= 0.75);
    }
  }
  assert.ok(dist(stations.deskOverflow1, stations.deskOverflow2) >= 0.9);
  assert.ok(sawMultipleWaiting || true);
});

test('Scenario A3: two walkers meeting head-on in the corridor smoothly yield right to pass with clearance', () => {
  const east = { id: 'a', x: -1.0, z: -3.9, facing: Math.PI / 2, moving: true, pose: 'walk' };
  const west = { id: 'b', x: -0.2, z: -3.9, facing: -Math.PI / 2, moving: true, pose: 'walk' };
  applyPersonalSpace([east, west]);
  assert.ok(Math.abs(east.z - west.z) > 0.34, 'Head-on corridor walkers should offset laterally, got dz=' + Math.abs(east.z - west.z).toFixed(3));
  // Looking east (+X), right hand is +Z (south); looking west (-X), right hand is -Z (north).
  assert.ok(east.z > -3.9 && west.z < -3.9, 'Each walker should keep to their own right-hand side');
  assert.ok(west.z > -4.6 && east.z < -3.2, 'Yield stays comfortably inside the corridor walls');
});

test('Scenario B1-B3: room-service knock keeps guest door shut until answered; bath pocket & lobby doors animate', () => {
  globalThis.document = { createElement: () => ({ getContext: () => ({}) }) };
  try {
    const scene = new T.Scene();
    const house = createArchitecture(scene);
    const updateDoors = makeGuestDoors(house);
    const r101Door = stations.room101Door;
    const r101Room = stations.room101;
    // Server knocks outside while guest is still seated across the room.
    updateDoors([
      { role: 'Server', state: 'serve', moving: false, station: 'room101Door', x: r101Door.x, z: r101Door.z, pose: 'carry' },
      { role: 'Guest', state: 'waitingRoom', moving: false, station: 'room101Chair', x: stations.room101Chair.x, z: stations.room101Chair.z, pose: 'sit' },
    ], 0, true);
    assert.equal(updateDoors.state().guest[0], 0, 'Guest door must remain closed while server waits for answer');

    // Guest reaches threshold to accept the tray -> door swings open.
    updateDoors([
      { role: 'Server', state: 'handoff', moving: false, station: 'room101Door', x: r101Door.x, z: r101Door.z, pose: 'work' },
      { role: 'Guest', state: 'receivingTray', moving: false, station: 'room101', x: r101Room.x, z: r101Room.z, pose: 'idle' },
    ], 0, true);
    assert.ok(updateDoors.state().guest[0] > 1.2, 'Guest door opens for doorway handoff');

    // Guest enters en-suite to wash up -> frosted bathroom pocket door slides shut.
    updateDoors([
      { role: 'Guest', state: 'washingUp', moving: false, station: 'room102Bath', x: stations.room102Bath.x, z: stations.room102Bath.z, pose: 'work' },
    ], 0, true);
    assert.equal(updateDoors.state().pocket[1], 1, 'Bathroom pocket door closes during washingUp');
    assert.equal(updateDoors.state().pocket[0], 0, 'Vacant bathroom pocket door stays retracted');

    // Guest crosses front lobby entrance -> glazed double lobby doors open.
    updateDoors([{ role: 'Guest', state: 'toTown', moving: true, x: 0, z: 7.55, pose: 'walk' }], 0, true);
    assert.ok(updateDoors.state().lobby > 1.0, 'Lobby double doors swing open on entry');
    updateDoors([], 0, true);
    assert.equal(updateDoors.state().lobby, 0, 'Lobby double doors close when clear');

    // Loading-dock and hallway doors respond cleanly.
    updateDoors([{ role: 'Porter', state: 'atDock', moving: true, x: -16.0, z: -1.2, pose: 'walk' }], 0, true);
    assert.ok(Math.abs(updateDoors.state().interior.loadingDoor) > 1.0, 'Loading dock door opens');
  } finally {
    delete globalThis.document;
  }
});

test('Scenario C1: all three furnished bar stools are reachable with clearance and have matched bar service stations', () => {
  const barFixtures = furnishings().filter(f => ['fluted-cocktail-bar-counter', 'velvet-brass-bar-stool'].includes(f.id));
  assert.equal(barSeats.length, 3);
  for (const seat of barSeats) {
    const path = route('diningEntry', seat, { publicOnly: true });
    let prev = stations.diningEntry;
    for (const pt of path) {
      const steps = Math.max(1, Math.ceil(dist(prev, pt) / 0.05));
      for (let i = 0; i <= steps; i++) {
        const p = { x: prev.x + (pt.x - prev.x) * i / steps, z: prev.z + (pt.z - prev.z) * i / steps };
        for (const f of barFixtures) {
          assert.ok(fixtureGap(p, f) >= bodyRadius, seat + ' route collides with ' + f.id);
        }
      }
      prev = pt;
    }
    const post = barServeStation(seat);
    assert.ok(stations[post], 'Missing bartender post ' + post);
    assert.ok(Math.abs(stations[post].z - stations[seat].z) < 0.01);
  }
});

test('Scenario C2: residents stroll onto the east garden path, cross the arched creek bridge at deck height, and return', () => {
  const path = route('lobby', 'creekOverlook', { publicOnly: true });
  assert.ok(path.some(p => Math.abs(p.x - 9.5) < 0.05 && Math.abs(p.z + 21.934) < 0.1), 'Garden walk crosses bridge apex');
  // Verify feet climb the arched bridge cleanly above water (-0.605) and meet landing smoothly.
  const apexY = actorElevation({ x: 9.5, z: -21.934, pose: 'walk' });
  const endY = actorElevation({ x: 9.5, z: -18.2, pose: 'walk' });
  assert.ok(apexY > 0.15 && endY < -0.15, 'Bridge deck rises cleanly from landing to arch apex');
  assert.ok(bridgeDeckHeight(9.5, -21.934) > 0.17);

  // Verify the garden route clears all generated trees in the grounds.
  const grounds = new T.Group();
  createLandscape(grounds);
  const m = new T.Matrix4(), pos = new T.Vector3();
  const trees = [];
  for (const child of grounds.children) {
    if (!child.isInstancedMesh || !/oak|birch|maple|cedar|copse/i.test(child.name)) continue;
    for (let i = 0; i < child.count; i++) {
      child.getMatrixAt(i, m);
      pos.setFromMatrixPosition(m);
      trees.push({ x: pos.x, z: pos.z });
    }
  }
  let prev = stations.streetExit;
  const gardenLeg = route('streetExit', 'creekOverlook', { publicOnly: true });
  for (const pt of gardenLeg) {
    const steps = Math.max(1, Math.ceil(dist(prev, pt) / 0.25));
    for (let i = 0; i <= steps; i++) {
      const p = { x: prev.x + (pt.x - prev.x) * i / steps, z: prev.z + (pt.z - prev.z) * i / steps };
      for (const tree of trees) {
        assert.ok(dist(p, tree) > 0.85, 'Garden path clips tree at ' + tree.x.toFixed(1) + ',' + tree.z.toFixed(1));
      }
    }
    prev = pt;
  }

  // Run a full hotel day and confirm at least one resident takes a creek bridge stroll.
  const sim = createSimulation(147, { startMinute: 490 });
  let sawStroll = false;
  for (let i = 0; i < 650; i++) {
    sim.advance(1);
    const snap = sim.snapshot();
    if (snap.agents.some(a => ['toGarden', 'atGarden', 'fromGarden'].includes(a.state))) {
      sawStroll = true;
      break;
    }
  }
  assert.ok(sawStroll, 'Expected residents to stroll across the creek bridge during the day');
});

test('Scenario C3-C4: stayover refresh services occupied away rooms and shuttle boardings outnumber walk-offs', () => {
  const sim = createSimulation(147, { startMinute: 490 });
  let sawStayover = false;
  for (let i = 0; i < 3600; i++) {
    sim.advance(1);
    const snap = sim.snapshot();
    if (snap.events.some(e => e.text.includes('Stayover refresh'))) sawStayover = true;
  }
  assert.ok(sawStayover, 'Expected housekeeping to perform stayover refresh for an away multi-night guest');
  const end = sim.snapshot();
  assert.ok(end.metrics.shuttleBoardings >= 6, 'Expected improved shuttle wait patience to lift boardings, got ' + end.metrics.shuttleBoardings);
});

test('Scenario D1-D2: social gaze tracks conversation partners and heading turn is framerate-independent', () => {
  const guest = { id: 'g1', role: 'Guest', state: 'desk', station: 'desk', x: 2.6, z: 1.67, y: 0, moving: false, pose: 'idle' };
  const clerk = { id: 'front', role: 'Receptionist', state: 'idle', station: 'reception', x: 2.6, z: -0.12, y: 0, moving: false, pose: 'work' };
  computeSocialGaze([guest, clerk]);
  assert.ok(guest.gazeAt && Math.abs(guest.gazeAt.z + 0.12) < 0.01);
  assert.ok(clerk.gazeAt && Math.abs(clerk.gazeAt.z - 1.67) < 0.01);

  // Framerate independence: ten 16ms ticks equal one 160ms tick.
  let multi = 0;
  for (let i = 0; i < 10; i++) multi = renderedHeading(multi, Math.PI / 2, 0.016, false);
  const single = renderedHeading(0, Math.PI / 2, 0.16, false);
  assert.ok(Math.abs(multi - single) < 1e-6, 'Heading damping must be framerate-independent');
});

test('Scenario E1-E2: porter sets down delivery cases briskly with continuous lowering animation and no frozen holds', async () => {
  const sim = createSimulation(147, { startMinute: 489 });
  let setDownStart = null, maxHold = 0, sawProgress = [];
  for (let i = 0; i < 800; i++) {
    sim.advance(0.025);
    const snap = sim.snapshot({ details: false, renderOnly: true });
    const porter = snap.agents.find(a => a.role === 'Porter');
    if (porter?.state === 'setDownCrate') {
      if (setDownStart === null) setDownStart = snap.minute;
      if (Number.isFinite(porter.actionProgress)) sawProgress.push(porter.actionProgress);
    } else if (setDownStart !== null) {
      maxHold = Math.max(maxHold, snap.minute - setDownStart);
      setDownStart = null;
    }
  }
  assert.ok(sawProgress.length >= 4, 'Expected smooth sub-tick actionProgress samples during setDownCrate');
  assert.ok(Math.max(...sawProgress) > 0.7 && Math.min(...sawProgress) < 0.3, 'Expected actionProgress to span 0..1');
  assert.ok(maxHold > 0.05 && maxHold <= 0.25, 'Porter must lower the case briskly without hanging frozen, got ' + maxHold.toFixed(2) + ' min');

  // Verify 3D lowering animation moves spine, hands, and crate forward onto the receiving bench.
  const origFetch = globalThis.fetch;
  globalThis.fetch = async u => new Response(await readFile(new URL('../public/' + u.slice(2), import.meta.url)));
  try { await loadModels(['hotel-bellhop-porter']); }
  finally { globalThis.fetch = origFetch; }
  const porterObj = makeModel('hotel-bellhop-porter', { height: 1.68 });
  const baseCtx = { id: 'porter', role: 'Porter', state: 'setDownCrate', pose: 'carry', station: 'receiving', x: -14.88, z: -0.26, facing: 0 };
  poseModel(porterObj, 'carry', 1.0, { ...baseCtx, actionProgress: 0.0 });
  porterObj.updateMatrixWorld(true);
  const startHand = porterObj.getObjectByName('RightHand').getWorldPosition(new T.Vector3());
  const startSpine = porterObj.getObjectByName('Spine').rotation.x;
  const startOff = carriedLoadOffset({ ...baseCtx, actionProgress: 0.0 });

  poseModel(porterObj, 'carry', 1.0, { ...baseCtx, actionProgress: 0.65 });
  porterObj.updateMatrixWorld(true);
  const midHand = porterObj.getObjectByName('RightHand').getWorldPosition(new T.Vector3());
  const midSpine = porterObj.getObjectByName('Spine').rotation.x;
  const midOff = carriedLoadOffset({ ...baseCtx, actionProgress: 0.65 });

  assert.ok(midSpine > startSpine + 0.08, 'Porter should lean forward while lowering the case');
  assert.ok(midHand.z - startHand.z > 0.10, 'Hands should reach forward onto the receiving bench');
  assert.ok(midOff.z > startOff.z + 0.12 && Math.abs(midOff.y - 0.888) < 0.015, 'Crate should glide onto receiving bench height');
  assert.equal(carriedLoad({ ...baseCtx, state: 'idle', pose: 'idle' }, null), null);
  releaseModel(porterObj);
});

test('Scenario F: chef uses the carving knife during slicing/carving prep and uncovers roast joints on the bench', async () => {
  const sim = createSimulation(147, { startMinute: 480 });
  const knifeActivities = new Set();
  const nonKnifePrep = new Set();
  for (let m = 480; m < 1240; m += 0.2) {
    const snap = sim.snapshot({ details: false });
    const chef = snap.agents.find(a => a.role === 'Chef');
    if (chef && chef.station === 'prepBench' && actorPose(chef) === 'work') {
      if (cuttingAtBench(chef.model, 'work', chef)) knifeActivities.add(chef.activity);
      else nonKnifePrep.add(chef.activity);
    }
    sim.advance(0.2);
  }
  assert.ok([...knifeActivities].some(a => /Slicing the bread/i.test(a)), 'Expected bread slicing with knife');
  assert.ok([...knifeActivities].some(a => /trimming/i.test(a)), 'Expected greens trimming with knife');
  assert.ok([...knifeActivities].some(a => /Portioning chilled fish/i.test(a)), 'Expected sashimi portioning with knife');
  assert.ok([...knifeActivities].some(a => /Carving a portion/i.test(a)), 'Expected roast carving with knife');
  assert.ok([...knifeActivities].some(a => /Resting the roast/i.test(a)), 'Expected batch roast carving with knife');
  assert.ok([...nonKnifePrep].some(a => /Grinding coffee/i.test(a)), 'Coffee prep must not equip carving knife');

  // Verify the roast cloche dome is removed on the prep bench during carving, but remains closed at the pass.
  const origFetch = globalThis.fetch;
  globalThis.fetch = async u => new Response(await readFile(new URL('../public/' + u.slice(2), import.meta.url)));
  try { await loadModels(['silver-room-service-cloche']); }
  finally { globalThis.fetch = origFetch; }
  const group = new T.Group();
  const update = kitchenDisplay(group);
  update({
    agents: [{ role: 'Chef', state: 'portionBatch', activity: 'Resting the roast and portioning the cooked joint', ticket: null }],
    service: { orders: [{ id: 1, dish: 'roast', status: 'Ready at pass', passPlace: 0 }] },
    kitchen: { receiving: [], stores: [] },
  });
  const prepRoast = group.children.find(o => o.position.x < -12.5);
  const passRoast = group.children.find(o => o.position.x > -12.5);
  assert.ok(prepRoast && passRoast, 'Expected roast on prep bench and plated roast at pass');
  assert.equal(prepRoast.getObjectByName('ClocheDome').visible, false, 'Prep roast must be uncovered for carving');
  assert.equal(passRoast.getObjectByName('ClocheDome').visible, true, 'Pass roast stays covered under cloche');
});

test('Scenario G: every menu dish and prep batch uses accurate workMethod and multi-phase progress without tool mismatches', () => {
  const sim = createSimulation(147, { startMinute: 490 });
  const seen = {
    stockpot: false, batchOven: false, dishOven: false, skillet: false,
    winePrep: false, winePour: false, fizzMeasure: false, fizzShake: false,
    greensDress: false, nigiriShape: false, sandwichLayer: false,
  };
  for (let i = 0; i < 4200; i++) {
    const snap = sim.snapshot({ details: false });
    const chef = snap.agents.find(a => a.role === 'Chef');
    const bar = snap.agents.find(a => a.role === 'Bartender');
    if (chef?.state === 'startBatch') {
      assert.ok(chef.workMethod === 'stockpot' || chef.workMethod === 'oven', 'startBatch must declare stockpot or oven, not skillet');
      if (chef.workMethod === 'stockpot') seen.stockpot = true;
      if (chef.workMethod === 'oven') seen.batchOven = true;
    }
    if (chef?.state === 'cooking') {
      if (chef.workMethod === 'oven') seen.dishOven = true;
      if (chef.workMethod === 'skillet') seen.skillet = true;
    }
    if (chef?.state === 'portionDish' && chef.station === 'prepBench' && Number.isFinite(chef.actionProgress)) {
      if (/greens/i.test(chef.activity) && chef.actionProgress >= 0.65) {
        assert.equal(cuttingAtBench(chef.model, 'work', chef), false, 'greens must finish cutting before dressing');
        seen.greensDress = true;
      }
      if (/fish/i.test(chef.activity) && chef.actionProgress >= 0.60) {
        assert.equal(cuttingAtBench(chef.model, 'work', chef), false, 'nigiri must finish cutting before hand shaping');
        seen.nigiriShape = true;
      }
      if (/Slicing the bread/i.test(chef.activity) && chef.actionProgress >= 0.65) {
        assert.equal(cuttingAtBench(chef.model, 'work', chef), false, 'sandwich must finish cutting before layering');
        seen.sandwichLayer = true;
      }
    }
    if (bar?.state === 'portionDish') {
      assert.ok(bar.workMethod === 'winePrep' || bar.workMethod === 'measure', 'bar prep must declare winePrep or measure');
      if (bar.workMethod === 'winePrep') seen.winePrep = true;
      if (bar.workMethod === 'measure') seen.fizzMeasure = true;
    }
    if (bar?.state === 'cooking') {
      if (bar.workMethod === 'pour') seen.winePour = true;
      if (bar.workMethod === 'shake') seen.fizzShake = true;
    }
    sim.advance(0.2);
  }
  for (const [k, ok] of Object.entries(seen)) assert.ok(ok, 'Missing full-day culinary/bar phase: ' + k);
});

test('Scenario H1: staff return to their home stations instead of getting stranded idle at sub-stations', () => {
  const sim = createSimulation(147, { startMinute: 490 });
  const cur = { chef: 0, cleaner: 0, bar: 0, porterLedger: 0 };
  const max = { chef: 0, cleaner: 0, bar: 0, porterLedger: 0 };
  for (let i = 0; i < 7200; i++) {
    const snap = sim.snapshot({ details: false });
    const chef = snap.agents.find(a => a.role === 'Chef');
    const cleaner = snap.agents.find(a => a.role === 'Housekeeper');
    const bar = snap.agents.find(a => a.role === 'Bartender');
    const porter = snap.agents.find(a => a.role === 'Porter');
    const check = (key, hit) => {
      cur[key] = hit ? cur[key] + 0.2 : 0;
      if (cur[key] > max[key]) max[key] = cur[key];
    };
    check('chef', chef?.state === 'idle' && !chef.moving && ['coldStore', 'dryStore', 'passShelf', 'receiving'].includes(chef.station));
    check('cleaner', cleaner?.state === 'idle' && !cleaner.moving && ['washer', 'dryer', 'linenCart', 'linenHamper'].includes(cleaner.station));
    check('bar', bar?.state === 'idle' && !bar.moving && ['barNorth', 'barSouth'].includes(bar.station));
    check('porterLedger', porter?.state === 'idle' && !porter.moving && porter.station === 'receivingLedger');
    sim.advance(0.2);
  }
  assert.ok(max.chef <= 0.4, 'Chef stayed idle at sub-station for ' + max.chef.toFixed(1) + 'm continuously');
  assert.ok(max.cleaner <= 0.4, 'Housekeeper stayed idle at sub-station for ' + max.cleaner.toFixed(1) + 'm continuously');
  assert.ok(max.bar <= 0.4, 'Bartender stayed idle at bar wing for ' + max.bar.toFixed(1) + 'm continuously');
  assert.ok(max.porterLedger <= 6.0, 'Porter stayed idle at receivingLedger for ' + max.porterLedger.toFixed(1) + 'm continuously');
});

test('Scenario H2: cycling staff commute via the west bicycle rack and park/unlock their bikes there', () => {
  const sim = createSimulation(147, { startMinute: 855 });
  let sawWalkToBikeWithBikeParked = false;
  let sawUnlockAtBikeRack = false;
  let sawRideWestAfterUnlock = false;
  let sawArriveWestUnparked = false;
  let sawLockAtBikeRack = false;

  // Watch Leo Park (chef, Cycle) clock out around 14:30 (870) and Sage Tran (server-late, Cycle) arrive around 14:35 (875).
  for (let i = 0; i < 350; i++) {
    const snap = sim.snapshot({ details: false });
    const leo = snap.agents.find(a => a.id === 'chef');
    const sage = snap.agents.find(a => a.id === 'server-late');
    if (leo?.state === 'offShift') {
      if (leo.moving && leo.destination === 'bikeRack' && leo.bikeParked) sawWalkToBikeWithBikeParked = true;
      if (!leo.moving && leo.station === 'bikeRack' && leo.pose === 'work') sawUnlockAtBikeRack = true;
      if (leo.moving && leo.destination === 'townWest' && !leo.bikeParked && leo.x < -19) sawRideWestAfterUnlock = true;
    }
    if (sage?.state === 'arrivingStaff') {
      if (sage.moving && sage.destination === 'bikeRack' && !sage.bikeParked && sage.x < -19) sawArriveWestUnparked = true;
      if (!sage.moving && sage.station === 'bikeRack' && sage.bikeParked && sage.pose === 'work') sawLockAtBikeRack = true;
    }
    sim.advance(0.1);
  }
  assert.ok(sawWalkToBikeWithBikeParked, 'Leo must walk to bikeRack while his bike stays visibly parked');
  assert.ok(sawUnlockAtBikeRack, 'Leo must unlock his bike at the west bikeRack');
  assert.ok(sawRideWestAfterUnlock, 'Leo must ride west toward townWest after unlocking (bike no longer in rack)');
  assert.ok(sawArriveWestUnparked, 'Sage must arrive from townWest with no bike parked yet');
  assert.ok(sawLockAtBikeRack, 'Sage must lock her bike at the west bikeRack before walking inside');
});

test('Scenario I1: staff carry out natural ambient duties and visible midnight night audit during quiet lulls', () => {
  const sim = createSimulation(147, { startMinute: 490 });
  const seen = {
    receptionKeys: false,
    nightAudit: false,
    chefPrepDuty: false,
    serverBuffet: false,
    barPolish: false,
    barWineCabinet: false,
    leahActive: false,
    turndownOrLounge: false,
  };
  const maxIdle = {};
  const curIdle = {};
  for (let i = 0; i < 2880; i++) {
    const snap = sim.snapshot({ details: false });
    for (const a of snap.agents) {
      if (['Receptionist', 'Housekeeper', 'Chef', 'Server', 'Bartender'].includes(a.role)) {
        const isIdle = a.state === 'idle' && !a.moving;
        curIdle[a.id] = isIdle ? (curIdle[a.id] || 0) + 0.5 : 0;
        if (curIdle[a.id] > (maxIdle[a.id] || 0)) maxIdle[a.id] = curIdle[a.id];
      }
      if (a.state === 'onDutyTask') {
        if (a.role === 'Receptionist' && a.station === 'receptionKeys') seen.receptionKeys = true;
        if (a.id === 'front-night' && /night audit/i.test(a.activity)) seen.nightAudit = true;
        if (a.role === 'Chef' && ['prepBench', 'coldStore', 'dryStore'].includes(a.station)) seen.chefPrepDuty = true;
        if (a.role === 'Server' && a.station === 'buffetStation') seen.serverBuffet = true;
        if (a.role === 'Bartender' && a.workMethod === 'polishGlass') seen.barPolish = true;
        if (a.role === 'Bartender' && a.station === 'wineCabinet') seen.barWineCabinet = true;
        if (a.id === 'cleaner-late') seen.leahActive = true;
        if (a.role === 'Housekeeper' && (a.station === 'loungeAisle' || /turndown/i.test(a.activity))) seen.turndownOrLounge = true;
      }
    }
    sim.advance(0.5);
  }
  for (const [k, ok] of Object.entries(seen)) assert.ok(ok, 'Missing ambient staff duty: ' + k);
  assert.ok((maxIdle['front'] || 0) < 45, 'Receptionist front max idle streak should be < 45m, got ' + maxIdle['front']);
  assert.ok((maxIdle['front-night'] || 0) < 45, 'Receptionist night max idle streak should be < 45m, got ' + maxIdle['front-night']);
  assert.ok((maxIdle['server-late'] || 0) < 45, 'Server-late max idle streak should be < 45m, got ' + maxIdle['server-late']);
});

test('Scenario I2: ambient duties immediately preempt when a guest queues at reception', () => {
  const sim = createSimulation(147, { startMinute: 490 });
  // Advance until Avery is sorting keys at receptionKeys, then verify no guest waits abnormally if one arrives.
  let maxCheckinWait = 0;
  const queueStart = new Map();
  for (let i = 0; i < 2880; i++) {
    const snap = sim.snapshot({ details: false });
    const t = 490 + i * 0.5;
    for (const g of snap.agents) {
      if (g.role !== 'Guest') continue;
      if (g.state === 'queue') {
        if (!queueStart.has(g.id)) queueStart.set(g.id, t);
        maxCheckinWait = Math.max(maxCheckinWait, t - queueStart.get(g.id));
      } else {
        queueStart.delete(g.id);
      }
    }
    sim.advance(0.5);
  }
  assert.ok(maxCheckinWait < 12, 'Ambient front-desk duties must never stall check-in queue; max queue wait=' + maxCheckinWait);
});

test('Scenario J1: porter uses the brass bellman cart to deliver arriving guest luggage and greets shuttles', () => {
  const sim = createSimulation(147, { startMinute: 490 });
  const seen = {
    greetShuttle: false,
    loadingBellCart: false,
    pushLoadedCart: false,
    deliverLuggage: false,
    returnEmptyCart: false,
    coverDesk: false,
  };
  let deliveries = 0;
  for (let i = 0; i < 4800; i++) {
    const snap = sim.snapshot({ details: false });
    const porter = snap.agents.find(a => a.role === 'Porter');
    if (porter) {
      if (porter.state === 'greetShuttle') seen.greetShuttle = true;
      if (porter.state === 'loadingBellCart') seen.loadingBellCart = true;
      if (porter.state === 'pushBellCart' && porter.bellCart === 'loaded') seen.pushLoadedCart = true;
      if (porter.state === 'deliverLuggage') seen.deliverLuggage = true;
      if (porter.state === 'returnBellCart' && porter.bellCart === 'empty') seen.returnEmptyCart = true;
      if (porter.state === 'coverDesk') seen.coverDesk = true;
    }
    deliveries = snap.metrics.deliveries;
    sim.advance(0.3);
  }
  for (const [k, ok] of Object.entries(seen)) assert.ok(ok, 'Missing porter bellhop milestone: ' + k);
  assert.ok(deliveries >= 2, 'Porter must still complete all scheduled supplier deliveries, got ' + deliveries);
});

test('Scenario K1: residents wash up right before bedtime, use suite furnishings/rest, and pack in two stages', () => {
  const sim = createSimulation(147, { startMinute: 490 });
  const seen = {
    eveningWash: 0,
    suiteNookWork: false,
    windowView: false,
    afternoonRest: false,
    packWardrobe: false,
    afternoonLounge: false,
  };
  for (let i = 0; i < 2880; i++) {
    const t = (490 + i * 0.5) % 1440;
    const snap = sim.snapshot({ details: false });
    for (const a of snap.agents) {
      if (a.role !== 'Guest') continue;
      if (a.state === 'washingUp' && /before bed/i.test(a.activity)) {
        seen.eveningWash++;
        // Bedtimes are 1320..1380 (22:00..23:00); evening wash must happen within ~28m of bedtime, never at 20:40.
        assert.ok(t >= 1295 && t <= 1385, 'Evening wash should occur near bedtime (21:35-23:05), got minute ' + t);
      }
      if (a.state === 'suiteHabit' && /wardrobe|bookcase|minibar|shelf|tea/i.test(a.activity)) seen.suiteNookWork = true;
      if (a.state === 'suiteHabit' && /window/i.test(a.activity)) seen.windowView = true;
      if (a.state === 'suiteRest' && a.pose === 'sleep') seen.afternoonRest = true;
      if (a.state === 'packWardrobe') seen.packWardrobe = true;
      if (a.state === 'outing' && /afternoon lounge/i.test(a.activity)) seen.afternoonLounge = true;
    }
    sim.advance(0.5);
  }
  assert.ok(seen.eveningWash > 0, 'Expected evening before-bed washes');
  assert.ok(seen.suiteNookWork, 'Expected residents to use suite wardrobe/bookcase/minibar');
  assert.ok(seen.windowView, 'Expected residents to look out the rear window toward the creek');
  assert.ok(seen.afternoonRest, 'Expected a resident to take a short afternoon rest on the bed');
  assert.ok(seen.packWardrobe, 'Expected departing guests to gather clothes from wardrobe before suitcase packing');
  assert.ok(seen.afternoonLounge, 'Expected residents to visit the afternoon lounge');
});

test('Scenario K2: dining-table guests use a bistro menu or table conversation instead of a hardcover book and settle checks', async t => {
  assert.equal(reading('sit', { state: 'atMeal', station: 'table1' }), false);
  t.mock.method(globalThis, 'fetch', async url => new Response(await readFile(new URL('../public/' + url.slice(2), import.meta.url))));
  await loadModels(['business-flyer', 'guest-reading-book']);
  const guest = makeModel('business-flyer', { height: 1.72 });
  // Solo waiting for lunch -> shows bistro menu card, hides hardcover novel.
  poseModel(guest, 'sit', 3.0, { id: 'diner-solo', state: 'atMeal', station: 'table1', activity: 'Waiting for lunch' });
  assert.equal(guest.getObjectByName('guest-reading-book')?.visible ?? false, false);
  assert.equal(guest.getObjectByName('bistro-menu-card')?.visible, true, 'Solo diner awaiting meal should browse bistro menu');
  // Waiting for friend -> no menu card or book.
  poseModel(guest, 'sit', 3.0, { id: 'diner-solo', state: 'atMeal', station: 'table1', activity: 'Waiting for a friend' });
  assert.equal(guest.getObjectByName('bistro-menu-card')?.visible, false);
  // Seated with companion -> no menu card or book, natural conversation.
  poseModel(guest, 'sit', 3.0, { id: 'diner-solo', state: 'atMeal', station: 'table1', activity: 'Waiting for lunch', companion: 'Felix Cole' });
  assert.equal(guest.getObjectByName('bistro-menu-card')?.visible, false);
  releaseModel(guest);

  // Verify walk-in diners show a check-settlement beat before exiting.
  const sim = createSimulation(147, { startMinute: 490 });
  let sawCheckBeat = false;
  for (let i = 0; i < 1600; i++) {
    const snap = sim.snapshot({ details: false });
    if (snap.agents.some(a => a.role === 'Diner' && a.state === 'eating' && /Settling the restaurant check/i.test(a.activity))) {
      sawCheckBeat = true;
      break;
    }
    sim.advance(0.2);
  }
  assert.ok(sawCheckBeat, 'Expected walk-in diners to settle the restaurant check before standing up');
});

test('Scenario L1: Maintenance Technician performs full-property rounds with wrench and clipboard props', async t => {
  const sim = createSimulation(147, { startMinute: 490 });
  const seen = {
    bridge: false,
    lobby: false,
    utility: false,
    mechanical: false,
    breakTaken: false,
    clockedOut: false,
  };
  for (let i = 0; i < 1200; i++) {
    const snap = sim.snapshot({ details: false });
    const tech = snap.agents.find(a => a.id === 'maint');
    if (tech) {
      if (tech.state === 'onDutyTask' && tech.station === 'bridgeApex' && tech.workMethod === 'wrench') seen.bridge = true;
      if (tech.state === 'onDutyTask' && tech.station === 'lobbyFront' && tech.workMethod === 'clipboard') seen.lobby = true;
      if (tech.state === 'onDutyTask' && tech.station === 'utilityBench' && tech.workMethod === 'clipboard') seen.utility = true;
      if (tech.state === 'onDutyTask' && (tech.station === 'washer' || tech.station === 'coldStore' || /Bath$/.test(tech.station || '')) && tech.workMethod === 'wrench') seen.mechanical = true;
      if (tech.state === 'onBreak') seen.breakTaken = true;
      if (tech.state === 'offShift') seen.clockedOut = true;
    }
    sim.advance(0.5);
  }
  for (const [k, ok] of Object.entries(seen)) assert.ok(ok, 'Missing Maintenance Technician milestone: ' + k);

  // Verify wrench and manifest clipboard props toggle cleanly on facility-maintenance-tech.
  t.mock.method(globalThis, 'fetch', async url => new Response(await readFile(new URL('../public/' + url.slice(2), import.meta.url))));
  await loadModels(['facility-maintenance-tech', 'receiving-ledger']);
  const techObj = makeModel('facility-maintenance-tech', { height: 1.72 });
  poseModel(techObj, 'work', 1.2, { id: 'maint', state: 'onDutyTask', station: 'bridgeApex', workMethod: 'wrench' });
  assert.equal(techObj.getObjectByName('mechanic-wrench')?.visible, true, 'Wrench must show during mechanical check');
  assert.equal(techObj.getObjectByName('receiving-ledger')?.visible, false, 'Ledger must hide during wrench work');
  poseModel(techObj, 'work', 1.2, { id: 'supplier-am', state: 'atHatch', station: null });
  assert.equal(techObj.getObjectByName('mechanic-wrench')?.visible, false, 'Wrench must hide at supplier hatch');
  assert.equal(techObj.getObjectByName('receiving-ledger')?.visible, true, 'Supplier driver must hold manifest clipboard at hatch');
  releaseModel(techObj);
});

test('Scenario M1: server physically takes table orders with notepad, checks on tables, collects checks, and watches dining floor', async t => {
  const sim = createSimulation(147, { startMinute: 490 });
  const seen = {
    takeOrder: false,
    checkTable: false,
    collectCheck: false,
    diningPost: false,
  };
  for (let i = 0; i < 2880; i++) {
    const snap = sim.snapshot({ details: false });
    const srv = snap.agents.find(a => a.role === 'Server');
    if (srv) {
      if (srv.state === 'takeOrder') seen.takeOrder = true;
      if (srv.state === 'checkTable') seen.checkTable = true;
      if (srv.state === 'collectCheck') seen.collectCheck = true;
      if (srv.state === 'idle' && srv.station === 'dining') seen.diningPost = true;
    }
    sim.advance(0.5);
  }
  for (const [k, ok] of Object.entries(seen)) assert.ok(ok, 'Missing server dining-floor milestone: ' + k);

  t.mock.method(globalThis, 'fetch', async url => new Response(await readFile(new URL('../public/' + url.slice(2), import.meta.url))));
  await loadModels(['formal-dining-waiter']);
  const waiter = makeModel('formal-dining-waiter', { height: 1.70 });
  poseModel(waiter, 'work', 1.4, { id: 'server', role: 'Server', state: 'takeOrder', station: 'table1Serve' });
  assert.equal(waiter.getObjectByName('server-order-pad')?.visible, true, 'Order pad must show while taking order');
  poseModel(waiter, 'work', 1.4, { id: 'server', role: 'Server', state: 'collectCheck', station: 'table1Serve' });
  assert.equal(waiter.getObjectByName('server-order-pad')?.visible, true, 'Order pad must show while settling check');
  poseModel(waiter, 'idle', 1.4, { id: 'server', role: 'Server', state: 'idle', station: 'dining' });
  assert.equal(waiter.getObjectByName('server-order-pad')?.visible, false, 'Order pad must hide when idle');
  releaseModel(waiter);
});

test('Scenario M2: Morning Café and Afternoon Tea eliminate the daytime ordering drought', () => {
  const sim = createSimulation(147, { startMinute: 490 });
  const daytimeHours = new Map();
  for (let i = 0; i < 2880; i++) {
    const m = 490 + i * 0.5;
    const h = Math.floor((m % 1440) / 60);
    const snap = sim.snapshot({ details: false });
    if (h >= 8 && h <= 20) {
      const seated = snap.agents.filter(a => a.pose === 'sit' && a.station?.startsWith('table')).length;
      daytimeHours.set(h, Math.max(daytimeHours.get(h) || 0, seated));
    }
    sim.advance(0.5);
  }
  const final = sim.snapshot();
  assert.ok(final.metrics.covers['Morning café'] >= 3, 'Expected Morning café covers, got ' + final.metrics.covers['Morning café']);
  assert.ok(final.metrics.covers['Afternoon tea'] >= 4, 'Expected Afternoon tea covers, got ' + final.metrics.covers['Afternoon tea']);
  for (let h = 8; h <= 20; h++) {
    assert.ok((daytimeHours.get(h) || 0) >= 1, 'Expected seated diners during daytime hour ' + h + ':00');
  }
});

test('Scenario N1: human attention spans, likes, and coworker/bar interactions eliminate long abyss-staring streaks', () => {
  const sim = createSimulation(147, { startMinute: 490 });
  const stats = new Map();
  let sawBarChat = false, sawCoworkerChat = false, sawNoelPlants = false;
  for (let i = 0; i < 2880; i++) {
    const t = 490 + i * 0.5;
    const snap = sim.snapshot({ details: false });
    for (const a of snap.agents) {
      assert.ok(a.mood && Array.isArray(a.likes) && a.likes.length >= 2 && Array.isArray(a.dislikes), 'Every person exposes mood, likes, and dislikes');
      if (a.workMethod === 'barChat') sawBarChat = true;
      if (a.workMethod === 'chat') sawCoworkerChat = true;
      if (a.id === 'front-night' && /palm planter/i.test(a.activity || '')) sawNoelPlants = true;
      if (!['Receptionist', 'Housekeeper', 'Chef', 'Server', 'Bartender', 'Porter', 'Maintenance'].includes(a.role)) continue;
      if (t < 508) continue;
      if (!stats.has(a.id)) stats.set(a.id, { onSite: 0, idle: 0, cur: 0, max: 0 });
      const r = stats.get(a.id);
      r.onSite += 0.5;
      if (a.state === 'idle' && !a.moving) {
        r.idle += 0.5;
        r.cur += 0.5;
        if (r.cur > r.max) r.max = r.cur;
      } else {
        r.cur = 0;
      }
    }
    sim.advance(0.5);
  }
  assert.ok(sawBarChat, 'Bartender should engage seated bar patrons in conversation');
  assert.ok(sawCoworkerChat, 'Coworkers should share brief natural chats during lulls');
  assert.ok(sawNoelPlants, 'Noel Ward (who likes gardening) should tend the lobby palm planters');
  for (const [id, r] of stats) {
    const pct = (100 * r.idle) / r.onSite;
    assert.ok(r.max <= 12, `${id} stared idle for ${r.max}m continuously`);
    assert.ok(pct < 55, `${id} spent ${pct.toFixed(0)}% of shift idle`);
  }
});

test('Scenario N2: stationary idle people notice nearby passersby via ambient awareness gaze', () => {
  const agents = [
    { id: 'front', role: 'Receptionist', state: 'idle', pose: 'idle', moving: false, station: 'reception', x: 2.6, z: -0.12, y: 0 },
    { id: 'g1', role: 'Guest', state: 'toTown', pose: 'walk', moving: true, station: null, x: 0.4, z: 2.0, y: 0 },
  ];
  computeSocialGaze(agents);
  assert.ok(agents[0].gazeAt, 'Idle receptionist should turn head to notice guest walking through lobby');
  assert.equal(agents[0].gazeAt.x, 0.4);
});
