import * as T from 'three';
import { rooms, tables } from './layout.js';
import { getSuiteLayout, suiteDesigns } from './suite-design.js';
import { hasModel } from './assets.js';

function disableShadows(obj) {
  obj.traverse(c => { if (c.isMesh) c.castShadow = false; });
  return obj;
}

// Living world props & micro-animations driven directly by the live simulation snapshot:
// - Guest rolling suitcases & occupied-suite luggage on racks
// - Kitchen Dutch oven on active batch cooks, gas burner & oven glow, rising steam wisps
// - Laundry spinning washer/dryer drums, status LEDs, and dynamic linen stack piles
// - Dining table candle lanterns that light & gently flicker at dusk/evening
// - Staff commuter bicycles parked in the bike rack while cycling staff are on shift
// - Vehicle headlights, ground light cones, taillights, brake lights, and spinning wheels

const LUGGAGE_STATES = new Set([
  'fromCurb', 'queue', 'deskOverflow', 'toDesk', 'desk', 'waitRoom',
  'toCurb', 'waitShuttle', 'toShuttleDoor', 'boardingShuttle',
]);

function makeSoftDiscTexture() {
  const size = 64, pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot((2 * x + 1) / size - 1, (2 * y + 1) / size - 1);
    const a = Math.exp(-3.8 * r * r) * (1 - T.MathUtils.smoothstep(r, 0.58, 1));
    const k = (y * size + x) * 4;
    pixels[k] = pixels[k + 1] = pixels[k + 2] = 255;
    pixels[k + 3] = Math.round(255 * Math.max(0, Math.min(1, a)));
  }
  const tex = new T.DataTexture(pixels, size, size);
  tex.minFilter = tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function attachVehicleRig(obj, modelId, discTex) {
  const wheels = [];
  obj.traverse(c => {
    if (c.name && /^wheel-(fl|fr|rl|rr)$/.test(c.name)) wheels.push(c);
  });

  // Measure scaled local bounds for accurate headlight & taillight placement.
  obj.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(obj);
  const halfW = (box.max.x - box.min.x) * 0.5;
  const height = box.max.y - box.min.y;
  const frontZ = box.max.z;
  const rearZ = box.min.z;

  const headY = height * (modelId === 'parcel-delivery-van' ? 0.34 : 0.38);
  const tailY = height * (modelId === 'parcel-delivery-van' ? 0.36 : 0.42);
  const lightX = halfW * 0.68;

  const headMat = new T.MeshBasicMaterial({ color: '#fff3cf', transparent: true, opacity: 0.95 });
  const tailMat = new T.MeshBasicMaterial({ color: '#ff3828', transparent: true, opacity: 0.9 });
  const coneMat = new T.MeshBasicMaterial({
    map: discTex, color: '#ffe8b6', transparent: true, opacity: 0.32,
    depthWrite: false, blending: T.AdditiveBlending,
  });

  const nightGroup = new T.Group();
  nightGroup.name = 'Vehicle lights';
  const bulbGeo = new T.BoxGeometry(0.16, 0.10, 0.04);
  const coneGeo = new T.PlaneGeometry(1.55, 4.4);
  for (const sign of [-1, 1]) {
    const hl = new T.Mesh(bulbGeo, headMat);
    hl.position.set(sign * lightX, headY, frontZ + 0.01);
    const tl = new T.Mesh(bulbGeo, tailMat);
    tl.position.set(sign * lightX, tailY, rearZ - 0.01);
    const cone = new T.Mesh(coneGeo, coneMat);
    cone.rotation.x = -Math.PI / 2;
    cone.position.set(sign * lightX * 0.88, 0.035, frontZ + 2.15);
    nightGroup.add(hl, tl, cone);
  }
  // Subtle brake bar glow visible even in daytime when stopped.
  const brakeMat = new T.MeshBasicMaterial({ color: '#ff2b1c', transparent: true, opacity: 0 });
  const brakeBar = new T.Group();
  for (const sign of [-1, 1]) {
    const b = new T.Mesh(new T.BoxGeometry(0.20, 0.12, 0.05), brakeMat);
    b.position.set(sign * lightX, tailY, rearZ - 0.015);
    brakeBar.add(b);
  }
  obj.add(nightGroup, brakeBar);

  // Soft contact shadow decal right beneath the chassis.
  const shadowMat = new T.MeshBasicMaterial({
    map: discTex, color: '#1b201b', transparent: true, opacity: 0.38, depthWrite: false,
  });
  const shadow = new T.Mesh(new T.PlaneGeometry(halfW * 2.45, (frontZ - rearZ) * 1.15), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.012, (frontZ + rearZ) * 0.5);
  obj.add(shadow);

  // Stylized flat-shaded cab driver visible behind the windshield while seated inside the vehicle.
  const cabDriver = new T.Group();
  cabDriver.name = 'Cab driver';
  const isShuttle = modelId === 'executive-shuttle-minibus';
  const isVan = modelId === 'parcel-delivery-van';
  const coatColor = isShuttle ? '#243a4d' : isVan ? '#3e474f' : '#5f5246';
  const skinMat = new T.MeshStandardMaterial({ color: '#e1b594', roughness: 0.85, flatShading: true });
  const coatMat = new T.MeshStandardMaterial({ color: coatColor, roughness: 0.85, flatShading: true });
  const capMat = new T.MeshStandardMaterial({ color: isShuttle ? '#1a2b3a' : '#2e3438', roughness: 0.8, flatShading: true });
  const torso = new T.Mesh(new T.BoxGeometry(0.36, 0.34, 0.22), coatMat);
  const head = new T.Mesh(new T.BoxGeometry(0.21, 0.22, 0.21), skinMat);
  head.position.set(0, 0.27, 0);
  cabDriver.add(torso, head);
  if (isShuttle || isVan) {
    const cap = new T.Mesh(new T.BoxGeometry(0.23, 0.08, 0.26), capMat);
    cap.position.set(0, 0.39, 0.03);
    cabDriver.add(cap);
  }
  const invS = obj.scale.x > 1e-4 ? 1 / obj.scale.x : 1;
  cabDriver.scale.setScalar(invS);
  const seatX = halfW * 0.42 * invS;
  const seatY = height * (isShuttle ? 0.56 : isVan ? 0.58 : 0.54) * invS;
  const seatZ = frontZ * (isShuttle ? 0.44 : isVan ? 0.28 : 0.06) * invS;
  cabDriver.position.set(seatX, seatY, seatZ);
  obj.add(cabDriver);

  obj.userData.vehicleRig = {
    wheels, nightGroup, headMat, tailMat, coneMat, brakeMat, cabDriver,
    wheelAngle: 0,
  };
}

export function updateVehicleRig(obj, moved, moving, nightFactor, driverOnFoot = false) {
  const rig = obj.userData.vehicleRig;
  if (!rig) return;
  if (rig.cabDriver) rig.cabDriver.visible = !driverOnFoot;
  if (moved > 1e-4 && rig.wheels.length) {
    rig.wheelAngle += moved / 0.30;
    for (const w of rig.wheels) w.rotation.x = rig.wheelAngle;
  }
  const lightsOn = nightFactor > 0.05;
  rig.nightGroup.visible = lightsOn;
  if (lightsOn) {
    rig.coneMat.opacity = 0.34 * nightFactor;
    rig.headMat.opacity = 0.95 * nightFactor;
    rig.tailMat.opacity = (moving ? 0.65 : 1.0) * nightFactor;
  }
  rig.brakeMat.opacity = !moving ? 0.85 : 0;
}

export function createLivingProps(scene, makeModel, staticFurnishings = [], dynamicRefs = {}) {
  const root = new T.Group();
  root.name = 'Living hotel props';
  scene.add(root);
  const discTex = makeSoftDiscTexture();

  // 1. Dining table candle lanterns (4 tables) sharing one flicker material (0 extra shadows).
  const lanterns = [];
  const flameSpriteMat = new T.SpriteMaterial({
    map: discTex, color: '#ffbe66', transparent: true, opacity: 0,
    depthWrite: false, blending: T.AdditiveBlending,
  });
  for (const t of tables) {
    const lantern = disableShadows(makeModel('table-candle-lantern-a7b5af', { height: 0.19 }));
    lantern.position.set(t.x, 0.772, t.z);
    lantern.rotation.y = t.angle;
    const flameNode = lantern.getObjectByName('flame');
    const sprite = new T.Sprite(flameSpriteMat);
    sprite.position.set(t.x, 0.885, t.z);
    sprite.scale.set(0.36, 0.36, 1);
    root.add(lantern, sprite);
    lanterns.push({ lantern, flameNode, sprite, phase: t.x * 1.7 + t.z });
  }

  // 2. Bellman cart vintage suitcase (moves dynamically with the real lobby bellman cart when Porter wheels it).
  const bellmanCartMesh = dynamicRefs.bellmanCart || null;
  const bellmanHome = bellmanCartMesh
    ? { x: bellmanCartMesh.position.x, y: bellmanCartMesh.position.y, z: bellmanCartMesh.position.z, ry: bellmanCartMesh.rotation.y }
    : { x: 5.87, y: 0.032, z: 1.36, ry: -0.15 };
  const cartCase = disableShadows(makeModel('suitcase-6c392f', { width: 0.48 }));
  const cartSpinner = disableShadows(makeModel('spinner-suitcase-1a55f1', { height: 0.58 }));
  cartCase.position.set(5.85, 0.24, 1.38);
  cartCase.rotation.y = 0.22;
  cartSpinner.visible = false;
  root.add(cartCase, cartSpinner);

  // 3. Suite resident luggage (shown when room is occupied) + rumpled linen indicator when dirty.
  const suiteCases = new Map();
  const dirtyThrows = new Map();
  const rumpleMat = new T.MeshStandardMaterial({ color: '#e8e0cf', roughness: 0.95 });
  const cornerGeo = new T.BoxGeometry(0.72, 0.055, 0.56);
  const towelGeo = new T.BoxGeometry(0.36, 0.03, 0.28);
  for (const r of rooms) {
    const d = suiteDesigns[r.id];
    const layout = getSuiteLayout(r);
    const hasRack = d.accent === 'folding-luggage-rack';
    const bagId = hasRack ? 'suitcase-6c392f' : 'spinner-suitcase-1a55f1';
    const bag = disableShadows(makeModel(bagId, hasRack ? { width: 0.50 } : { height: 0.62 }));
    if (hasRack) {
      bag.position.set(r.x - d.side * 1.31, 0.505, -10.12);
      bag.rotation.y = Math.PI / 2;
    } else {
      // Tuck cleanly against the rear wall beside the wardrobe/storage, clear of bedside and chair.
      bag.position.set(r.x - d.side * 1.56, 0.04, -10.92);
      bag.rotation.y = d.side > 0 ? 0.35 : -0.35;
    }
    bag.visible = false;
    bag.userData.homePos = bag.position.clone();
    bag.userData.homeRotY = bag.rotation.y;
    root.add(bag);
    suiteCases.set(r.id, bag);

    // Subtle folded-back rumpled duvet corner on vacated dirty rooms so housekeeping need is legible.
    const fold = new T.Group();
    const corner = new T.Mesh(cornerGeo, rumpleMat);
    corner.position.set(layout.bed.x - d.side * 0.26, layout.mattressTop + 0.025, layout.bed.z - 0.16);
    corner.rotation.y = d.side * 0.28;
    corner.receiveShadow = true;
    const towel = new T.Mesh(towelGeo, rumpleMat);
    towel.position.set(layout.bed.x + d.side * 0.22, layout.mattressTop + 0.02, layout.bed.z + 0.45);
    towel.rotation.y = -0.45;
    fold.add(corner, towel);
    fold.visible = false;
    root.add(fold);
    dirtyThrows.set(r.id, fold);
  }

  // 4. Kitchen Dutch oven (lazily mounted once deferred model loads & batch cooks), gas burner flames, oven glow, and steam wisps.
  let dutchOven = null;
  function ensureDutchOven() {
    if (!dutchOven && hasModel('camp-dutch-oven-843dda')) {
      dutchOven = disableShadows(makeModel('camp-dutch-oven-843dda', { width: 0.28 }));
      dutchOven.position.set(-13.158, 0.914, -2.165);
      root.add(dutchOven);
    }
    return dutchOven;
  }

  const burnerMat = new T.MeshBasicMaterial({
    color: '#ff8a34', transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending,
  });
  const burnerSkillet = new T.Mesh(new T.RingGeometry(0.042, 0.100, 20), burnerMat);
  burnerSkillet.rotation.x = -Math.PI / 2;
  burnerSkillet.position.set(-12.480, 0.906, -1.884);

  const burnerBatchMat = burnerMat.clone();
  const burnerBatch = new T.Mesh(new T.RingGeometry(0.048, 0.108, 20), burnerBatchMat);
  burnerBatch.rotation.x = -Math.PI / 2;
  burnerBatch.position.set(-13.158, 0.906, -2.165);

  const ovenGlowMat = new T.MeshBasicMaterial({
    color: '#ff9b42', transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending,
  });
  const ovenGlow = new T.Mesh(new T.PlaneGeometry(0.62, 0.25), ovenGlowMat);
  ovenGlow.position.set(-12.82, 0.43, -1.612);
  root.add(burnerSkillet, burnerBatch, ovenGlow);

  // Steam wisps (6 lightweight additive sprites reused over active range / espresso machine).
  const steamWisps = Array.from({ length: 6 }, (_, i) => {
    const mat = new T.SpriteMaterial({
      map: discTex, color: '#f6f2e9', transparent: true, opacity: 0, depthWrite: false,
    });
    const sp = new T.Sprite(mat);
    sp.visible = false;
    root.add(sp);
    return { sp, mat, phase: i * 1.13 };
  });

  // 5. Laundry machines live drums, indicator LEDs, and dynamic clean/soiled linen stacks.
  const laundryGroup = new T.Group();
  const drumMat = new T.MeshStandardMaterial({ color: '#dde5df', roughness: 0.85 });
  const washDrum = new T.Group();
  washDrum.position.set(11.70, 0.56, -1.42);
  const dryDrum = new T.Group();
  dryDrum.position.set(13.00, 0.56, -1.42);
  for (const drum of [washDrum, dryDrum]) {
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const cloth = new T.Mesh(new T.BoxGeometry(0.16, 0.11, 0.08), drumMat);
      cloth.position.set(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0);
      drum.add(cloth);
    }
    drum.visible = false;
    laundryGroup.add(drum);
  }
  const ledGeo = new T.BoxGeometry(0.06, 0.035, 0.03);
  const washLedMat = new T.MeshBasicMaterial({ color: '#45d48a' });
  const dryLedMat = new T.MeshBasicMaterial({ color: '#f6aa3d' });
  const washLed = new T.Mesh(ledGeo, washLedMat);
  washLed.position.set(11.98, 1.04, -1.39);
  washLed.visible = false;
  const dryLed = new T.Mesh(ledGeo, dryLedMat);
  dryLed.position.set(13.28, 1.04, -1.39);
  dryLed.visible = false;
  laundryGroup.add(washLed, dryLed);

  const cleanStacks = Array.from({ length: 4 }, (_, i) => {
    const b = disableShadows(makeModel('folded-linen-bundle', { width: 0.34 }));
    b.position.set(13.34 + (i % 2) * 0.36, 0.56 + Math.floor(i / 2) * 0.22, 0.14);
    b.visible = false;
    laundryGroup.add(b);
    return b;
  });
  const soiledStacks = Array.from({ length: 2 }, (_, i) => {
    const b = disableShadows(makeModel('folded-linen-bundle', { width: 0.36 }));
    b.position.set(15.36, 0.42 + i * 0.14, -0.47);
    b.rotation.set(0.18, i * 0.8 + 0.4, 0.12);
    b.visible = false;
    laundryGroup.add(b);
    return b;
  });
  root.add(laundryGroup);

  // 6. Staff commuter bicycles parked in the west staff rack when cycling staff are on shift.
  const cyclistIds = ['chef', 'server-late', 'porter'];
  const staffBikes = cyclistIds.map((id, i) => {
    const bike = disableShadows(makeModel('city-bicycle-5b67d1', { height: 1.02 }));
    bike.position.set(-17.12, -0.175, 1.78 + i * 0.62);
    bike.rotation.y = Math.PI / 2;
    bike.visible = false;
    root.add(bike);
    return { id, bike };
  });

  // 7. Evening illuminated garden bollards glow sprites & 1 instanced ground-pool mesh along the creek walk.
  const bollardPlacements = staticFurnishings.filter(p => p.id === 'illuminated-bollard-9af752');
  const bollardGlowMat = new T.SpriteMaterial({
    map: discTex, color: '#ffd394', transparent: true, opacity: 0,
    depthWrite: false, blending: T.AdditiveBlending,
  });
  const bollardPoolMat = new T.MeshBasicMaterial({
    map: discTex, color: '#f2c182', transparent: true, opacity: 0,
    depthWrite: false, blending: T.AdditiveBlending,
  });
  const bollardGroup = new T.Group();
  bollardGroup.name = 'Garden bollard lighting';
  const bollardPoolGeo = new T.PlaneGeometry(2.4, 2.4);
  const bollardPools = new T.InstancedMesh(bollardPoolGeo, bollardPoolMat, Math.max(1, bollardPlacements.length));
  const poolObj = new T.Object3D();
  bollardPlacements.forEach((bp, i) => {
    const sp = new T.Sprite(bollardGlowMat);
    sp.position.set(bp.x, (bp.y ?? -0.18) + bp.height * 0.82, bp.z);
    sp.scale.set(0.62, 0.62, 1);
    bollardGroup.add(sp);
    poolObj.position.set(bp.x, (bp.y ?? -0.18) + 0.025, bp.z);
    poolObj.rotation.set(-Math.PI / 2, 0, 0);
    poolObj.updateMatrix();
    bollardPools.setMatrixAt(i, poolObj.matrix);
  });
  if (bollardPlacements.length) bollardGroup.add(bollardPools);
  root.add(bollardGroup);

  // 8. Guest rolling luggage helper attached directly to agent root meshes.
  function syncAgentLuggage(agentObj, agent) {
    const wantsLuggage =
      agent.role === 'Guest' &&
      (LUGGAGE_STATES.has(agent.state) || (agent.state === 'leftOnFoot' && !agent.room));
    let bag = agentObj.userData.luggage;
    if (!wantsLuggage) {
      if (bag) bag.visible = false;
      return;
    }
    if (!bag) {
      bag = disableShadows(makeModel('spinner-suitcase-1a55f1', { height: 0.68 }));
      bag.name = 'Guest suitcase';
      agentObj.add(bag);
      agentObj.userData.luggage = bag;
    }
    bag.visible = true;
    if (agent.moving) {
      bag.position.set(-0.34, 0, -0.26);
      bag.rotation.set(-0.24, 0, 0);
    } else {
      bag.position.set(-0.36, 0, 0.04);
      bag.rotation.set(0, 0.12, 0);
    }
  }

  function update(snapshot, clock, nightFactor) {
    if (!snapshot) return;

    // 1. Candle lanterns glow softly during evening Dinner + Bar service (17:00-23:00),
    //    and are extinguished once the dining room closes for the night.
    const tod = ((snapshot.minute % 1440) + 1440) % 1440;
    const eveningService = tod >= 1020 && tod < 1380;
    const candleOn = eveningService ? T.MathUtils.smoothstep(nightFactor, 0.12, 0.65) : 0;
    const candleVisible = candleOn > 0.02;
    if (candleVisible) {
      const flicker = 0.90 + 0.10 * Math.sin(clock * 7.3) * Math.cos(clock * 11.1);
      flameSpriteMat.opacity = 0.62 * candleOn * flicker;
    }
    for (const l of lanterns) {
      if (l.flameNode) l.flameNode.visible = candleVisible;
      l.sprite.visible = candleVisible;
      if (candleVisible) {
        const s = 0.34 + 0.03 * Math.sin(clock * 6.5 + l.phase);
        l.sprite.scale.set(s, s, 1);
      }
    }

    // 2. Suite occupied luggage (moves right in front of the guest while packing for checkout) + dirty-room cue.
    const packingByRoom = new Map();
    for (const a of snapshot.agents || []) {
      if (a.state === 'packing' && a.room) packingByRoom.set(a.room, a);
    }
    for (const r of snapshot.rooms || []) {
      const bag = suiteCases.get(r.id);
      if (bag) {
        bag.visible = r.status === 'occupied';
        const packer = bag.visible ? packingByRoom.get(r.id) : null;
        if (packer) {
          const fx = Math.sin(packer.facing || 0);
          const fz = Math.cos(packer.facing || 0);
          bag.position.set(packer.x + fx * 0.44, 0.04, packer.z + fz * 0.44);
          bag.rotation.y = (packer.facing || 0) + Math.PI;
        } else if (bag.userData.homePos) {
          bag.position.copy(bag.userData.homePos);
          bag.rotation.y = bag.userData.homeRotY;
        }
      }
      const dirty = dirtyThrows.get(r.id);
      if (dirty) {
        dirty.visible = r.status === 'dirty' || r.turnoverStage === 'Stripping used linen';
      }
    }

    // 3. Kitchen cookware, flames, oven glow & rising steam + 5. Staff bicycles (single agent pass).
    const batches = snapshot.kitchen?.batches || [];
    const riceCooking = batches.some(b => b.raw === 'rice' && b.stage === 'Cooking');
    const beefBaking = batches.some(b => b.raw === 'beef' && b.stage === 'Cooking');
    const activeAgents = snapshot.agents || [];
    let chef = null;
    let bellhop = null;
    for (const { bike } of staffBikes) bike.visible = false;
    for (let i = 0; i < activeAgents.length; i++) {
      const a = activeAgents[i];
      if (!chef && a.role === 'Chef') chef = a;
      if (!bellhop && a.bellCart) bellhop = a;
      for (let j = 0; j < staffBikes.length; j++) {
        if (staffBikes[j].id === a.id) {
          staffBikes[j].bike.visible = a.bikeParked ?? (a.state !== 'arrivingStaff' && a.state !== 'offShift');
        }
      }
    }
    if (bellhop && bellmanCartMesh) {
      const fx = Math.sin(bellhop.facing || 0);
      const fz = Math.cos(bellhop.facing || 0);
      // Bellman cart half-length is 0.55 m; placing center 1.04 m ahead puts the rear push rail
      // at 0.49 m in front of the porter, right in his outstretched hands with full stride clearance.
      const cx = bellhop.x + fx * 1.04;
      const cz = bellhop.z + fz * 1.04;
      // Rotate cart lengthwise along walking heading so its narrow 0.68 m width glides cleanly through doors.
      const cry = (bellhop.facing || 0) + Math.PI / 2;
      bellmanCartMesh.position.set(cx, 0.032, cz);
      bellmanCartMesh.rotation.y = cry;
      const loaded = bellhop.bellCart === 'loaded';
      cartCase.visible = loaded;
      cartSpinner.visible = loaded;
      if (loaded) {
        cartCase.position.set(cx - fx * 0.14, 0.24, cz - fz * 0.14);
        cartCase.rotation.y = cry + 0.15;
        cartSpinner.position.set(cx + fx * 0.18, 0.22, cz + fz * 0.18);
        cartSpinner.rotation.y = cry - 0.1;
      }
    } else {
      if (bellmanCartMesh) {
        bellmanCartMesh.position.set(bellmanHome.x, bellmanHome.y, bellmanHome.z);
        bellmanCartMesh.rotation.y = bellmanHome.ry;
      }
      cartCase.visible = true;
      cartCase.position.set(5.85, 0.24, 1.38);
      cartCase.rotation.y = 0.22;
      cartSpinner.visible = false;
    }
    const skilletHot = chef?.state === 'cooking' && chef.workMethod === 'skillet';
    const ovenHot = beefBaking || ((chef?.state === 'cooking' || chef?.state === 'startBatch') && chef.workMethod === 'oven');
    const stockpotLoading = chef?.state === 'startBatch' && chef.workMethod === 'stockpot';
    const espressoHot = chef?.state === 'portionDish' && /coffee|tea|grinding/i.test(chef.activity || '');

    const ovenPot = riceCooking ? ensureDutchOven() : dutchOven;
    if (ovenPot) ovenPot.visible = riceCooking;
    burnerSkillet.visible = skilletHot;
    if (skilletHot) burnerMat.opacity = 0.62 + 0.14 * Math.sin(clock * 14);
    burnerBatch.visible = riceCooking || stockpotLoading;
    if (burnerBatch.visible) burnerBatchMat.opacity = 0.55 + 0.12 * Math.sin(clock * 11 + 1.2);
    ovenGlow.visible = ovenHot;
    if (ovenHot) ovenGlowMat.opacity = 0.36 + 0.06 * Math.sin(clock * 4.2);

    const steamSources = [];
    if (riceCooking) steamSources.push([-13.158, 1.18, -2.165]);
    if (skilletHot) steamSources.push([-12.480, 1.03, -1.884]);
    if (espressoHot) steamSources.push([-13.16, 1.18, 0.18]);
    for (let i = 0; i < steamWisps.length; i++) {
      const w = steamWisps[i];
      if (!steamSources.length) { w.sp.visible = false; continue; }
      const src = steamSources[i % steamSources.length];
      const p = (clock * 0.55 + w.phase) % 1;
      w.sp.visible = true;
      w.sp.position.set(
        src[0] + Math.sin(clock * 1.9 + w.phase) * 0.055 * p,
        src[1] + p * 0.42,
        src[2] + Math.cos(clock * 1.6 + w.phase) * 0.045 * p,
      );
      const scale = 0.12 + p * 0.24;
      w.sp.scale.set(scale, scale, 1);
      w.mat.opacity = Math.sin(p * Math.PI) * 0.34;
    }

    // 4. Laundry spinning drums, status LEDs, and linen stack quantities.
    const stage = snapshot.stock?.laundryStage;
    const washing = stage === 'Washing';
    const drying = stage === 'Drying';
    const waitTransfer = stage === 'Awaiting transfer';
    const waitUnload = stage === 'Awaiting unload';
    washDrum.visible = washing;
    if (washing) washDrum.rotation.z = clock * 4.5;
    dryDrum.visible = drying;
    if (drying) dryDrum.rotation.z = -clock * 3.8;
    washLed.visible = washing || waitTransfer;
    if (washLed.visible) {
      washLedMat.color.set(waitTransfer ? '#f5b038' : '#45d48a');
      washLed.visible = !waitTransfer || Math.sin(clock * 5) > -0.2;
    }
    dryLed.visible = drying || waitUnload;
    if (dryLed.visible) {
      dryLedMat.color.set(waitUnload ? '#45d48a' : '#f5a538');
      dryLed.visible = !waitUnload || Math.sin(clock * 5) > -0.2;
    }
    const cleanCount = Math.min(4, Math.max(0, Math.round((snapshot.stock?.linen ?? 0) * 0.6)));
    cleanStacks.forEach((b, i) => { b.visible = i < cleanCount; });
    const soiledCount = Math.min(2, Math.max(0, snapshot.stock?.soiledLinen ?? 0));
    soiledStacks.forEach((b, i) => { b.visible = i < soiledCount; });

    // 5. Garden path bollards glow at dusk/night.
    bollardGroup.visible = nightFactor > 0.04;
    if (bollardGroup.visible) {
      bollardGlowMat.opacity = 0.62 * nightFactor;
      bollardPoolMat.opacity = 0.42 * nightFactor;
    }
  }

  return {
    discTex,
    syncAgentLuggage,
    update,
    dispose() {
      root.removeFromParent();
      discTex.dispose();
      flameSpriteMat.dispose();
      rumpleMat.dispose(); cornerGeo.dispose(); towelGeo.dispose();
      burnerMat.dispose(); burnerBatchMat.dispose(); ovenGlowMat.dispose();
      drumMat.dispose(); washLedMat.dispose(); dryLedMat.dispose();
      bollardGlowMat.dispose(); bollardPoolMat.dispose(); bollardPoolGeo.dispose(); bollardPools.dispose();
      for (const w of steamWisps) w.mat.dispose();
    },
  };
}
