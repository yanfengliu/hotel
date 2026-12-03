import * as T from 'three';
import { grip, plantStance, reach, rotate, toolAt } from './character-pose.js';

function accent(t, start, rise, hold, fall) {
  return T.MathUtils.smootherstep(t, start, start + rise) *
    (1 - T.MathUtils.smootherstep(t, start + rise + hold, start + rise + hold + fall));
}
const cycle = (t, length) => T.MathUtils.euclideanModulo(t, length);

export function hideCraftProps(actor) {
  if (actor.chefKnife) actor.chefKnife.visible = false;
  if (actor.skilletSear) actor.skilletSear.visible = false;
  if (!actor.craftProps) return;
  for (const prop of actor.craftProps.values()) prop.visible = false;
}

export function craftProp(actor, key, modelId, size, make, onCreate) {
  actor.craftProps ??= new Map();
  let prop = actor.craftProps.get(key);
  if (!prop) {
    if (!make || (make.has && !make.has(modelId))) return null;
    prop = make(modelId, size);
    prop.traverse(c => { if (c.isMesh) c.castShadow = false; });
    onCreate?.(prop);
    actor.object.add(prop);
    actor.craftProps.set(key, prop);
  }
  prop.visible = true;
  return prop;
}

function tintLiquid(prop, childName, hex) {
  const part = prop.getObjectByName(childName);
  if (!part || !part.isMesh) return part;
  const mat = part.material.clone();
  mat.vertexColors = false;
  mat.color = new T.Color(hex);
  part.material = mat;
  return part;
}

// ---------------------------------------------------------------------------
// Bar service choreographies (Bartender)
// ---------------------------------------------------------------------------

// Bartender opening the house white at the bar: empty wine glass sits on the worktop,
// left hand steadies the bottle upright while right hand twists and pulls the cork.
export function openWineAtBar(actor, t, context, make) {
  const bottle = craftProp(actor, 'wineBottle', 'wine-bottle-75a822', { height: 0.30 }, make);
  const glass = craftProp(actor, 'wineGlass', 'stemmed-wine-glass-a4f002', { height: 0.21 }, make, p => {
    tintLiquid(p, 'wine', '#ead88e');
  });
  if (!bottle || !glass) return false;
  const wineMesh = glass.getObjectByName('wine');
  if (wineMesh) wineMesh.visible = false;

  const p = cycle(t, 3.2);
  const twist = Math.sin(p * Math.PI * 4) * accent(p, 0.2, 0.3, 1.3, 0.3);
  const pull = accent(p, 1.7, 0.35, 0.45, 0.45);
  const workY = 0.652 + actor.surfaceOffset;

  plantStance(actor, 0.008 - 0.015 * pull, 0.024, 0.06, 0.05, 0.01);
  rotate(actor, 'Spine', 0.06 + 0.03 * pull, 0.04);
  rotate(actor, 'Chest', 0.01, 0.03 * twist);
  rotate(actor, 'Neck', -0.02);
  rotate(actor, 'Head', 0.19, -0.06);

  toolAt(actor, 0.165, workY, 0.50, 0, 0, 0, glass);
  toolAt(actor, 0.020, 0.835, 0.385, 0.04, 0.18, -0.04, bottle);
  grip(actor, 'Left', 0.032, 0.125, -0.008, -0.95, -0.25, 0.25, bottle);
  grip(actor, 'Right', -0.020, 0.268 + 0.045 * pull, -0.005, -0.78, 0.28 + 0.32 * twist, -0.24, bottle);
  return true;
}

// Bartender pouring house white into a stemmed wine glass: left hand holds the glass stem
// above the bar top while right hand tilts the bottle smoothly and finishes with a wrist twist.
export function pourWineAtBar(actor, t, context, make) {
  const bottle = craftProp(actor, 'wineBottle', 'wine-bottle-75a822', { height: 0.30 }, make);
  const glass = craftProp(actor, 'wineGlass', 'stemmed-wine-glass-a4f002', { height: 0.21 }, make, p => {
    tintLiquid(p, 'wine', '#ead88e');
  });
  if (!bottle || !glass) return false;

  const p = cycle(t, 3.6);
  const pour = accent(p, 0.35, 0.65, 1.55, 0.70);
  const twist = accent(p, 2.55, 0.28, 0.15, 0.32);
  const fill = Number.isFinite(context.actionProgress)
    ? T.MathUtils.clamp(0.15 + context.actionProgress * 0.85, 0.15, 1)
    : T.MathUtils.clamp(0.20 + T.MathUtils.smootherstep(p, 0.55, 2.55) * 0.80, 0.20, 1);

  const wineMesh = glass.getObjectByName('wine');
  if (wineMesh) {
    wineMesh.visible = true;
    wineMesh.scale.set(0.85 + 0.15 * fill, fill, 0.85 + 0.15 * fill);
  }

  plantStance(actor, -0.015 + 0.020 * pour, 0.026, 0.07 + 0.03 * pour, 0.06 * pour, 0.012);
  rotate(actor, 'Spine', 0.07 + 0.04 * pour, 0.05 * pour);
  rotate(actor, 'Chest', 0.01, 0.05 * pour);
  rotate(actor, 'Neck', -0.03);
  rotate(actor, 'Head', 0.21 + 0.04 * pour, 0.08 * pour);

  const gx = 0.095, gy = 0.885, gz = 0.470;
  toolAt(actor, gx, gy, gz, 0, 0, 0.08 * pour, glass);
  grip(actor, 'Left', 0.018, 0.058, -0.006, -1.06, -0.22, 0.24, glass);

  // Negative Z-roll tilts the bottle neck (+Y) toward +X, landing ~3 cm directly over the glass rim.
  const roll = -1.14 * pour;
  const bx = -0.095 - 0.072 * pour;
  const by = 0.915 + 0.095 * pour;
  const bz = 0.462 + 0.008 * pour;
  toolAt(actor, bx, by, bz, 0.03 * pour, 0.25 * twist, roll, bottle);
  grip(actor, 'Right', 0.020, 0.115, -0.008, -0.86, 0.22 + 0.35 * twist, -0.18 + roll * 0.55, bottle);
  return true;
}

// Bartender measuring pressed citrus juice and soda into the shaker resting on the bar worktop.
export function measureFizzAtBar(actor, t, context, make) {
  const carafe = craftProp(actor, 'citrusCarafe', 'water-carafe-6f1774', { height: 0.26 }, make, p => {
    const cork = p.getObjectByName('stopper-cork');
    if (cork) cork.visible = false;
    tintLiquid(p, 'water', '#f3b844');
  });
  if (!carafe) return false;

  const p = cycle(t, 3.4);
  const pour = accent(p, 0.30, 0.55, 1.35, 0.65);
  const workY = 0.655 + actor.surfaceOffset;

  plantStance(actor, -0.012 + 0.018 * pour, 0.052, 0.34 + 0.04 * pour, 0.05 * pour, 0.015);
  rotate(actor, 'Spine', 0.17 + 0.04 * pour, 0.04 * pour);
  rotate(actor, 'Chest', 0.018, 0.04 * pour);
  rotate(actor, 'Neck', -0.09);
  rotate(actor, 'Head', 0.24 + 0.04 * pour, 0.06 * pour);

  if (actor.tool?.name === 'cocktail-shaker') {
    actor.tool.visible = true;
    toolAt(actor, 0.055, workY, 0.470, 0, 0, 0, actor.tool);
    grip(actor, 'Left', 0.032, 0.120, -0.008, -0.96, -0.24, 0.26, actor.tool);
  } else {
    reach(actor, 'Left', 0.09, workY + 0.12, 0.46, -0.96, -0.24, 0.26);
  }

  const roll = -1.04 * pour;
  toolAt(actor, -0.098 - 0.062 * pour, workY + 0.125 + 0.055 * pour, 0.465, 0.03, 0.06, roll, carafe);
  grip(actor, 'Right', 0.025, 0.110, -0.008, -0.88, 0.20, -0.16 + roll * 0.52, carafe);
  return true;
}

// Bartender washing a glass and wiping the bar counter (no cocktail shaker!).
export function wipeBarStation(actor, t, context, make) {
  const glass = craftProp(actor, 'wineGlass', 'stemmed-wine-glass-a4f002', { height: 0.21 }, make, p => {
    tintLiquid(p, 'wine', '#ead88e');
  });
  if (!glass) return false;
  const wineMesh = glass.getObjectByName('wine');
  if (wineMesh) wineMesh.visible = false;

  const p = cycle(t, 3.2);
  const sweep = Math.sin(p * Math.PI * 2);
  const workY = 0.652 + actor.surfaceOffset;

  plantStance(actor, 0.015 * sweep, 0.038, 0.20, 0.06 * sweep, 0.012);
  rotate(actor, 'Spine', 0.14, 0.05 * sweep);
  rotate(actor, 'Chest', 0.02, 0.06 * sweep);
  rotate(actor, 'Neck', -0.05);
  rotate(actor, 'Head', 0.22, 0.10 * sweep);

  toolAt(actor, 0.135, 0.920, 0.390, 0.10, 0.2 * sweep, -0.15, glass);
  grip(actor, 'Left', 0.020, 0.060, -0.005, -1.04, -0.22, 0.24, glass);
  reach(actor, 'Right', -0.10 + 0.11 * sweep, workY + 0.05, 0.46 + 0.04 * Math.cos(p * Math.PI * 2), -1.35, 0.15 * sweep, -0.10);
  return true;
}

// ---------------------------------------------------------------------------
// Kitchen range & oven choreographies (Chef at kitchen)
// ---------------------------------------------------------------------------

// Seared roast medallion + glossy dark jus reduction seated inside the copper skillet bowl.
export function syncSkilletContents(actor, active, t, inspect, make) {
  const skillet = actor.tool;
  if (!skillet || skillet.name !== 'chef-skillet') return;
  if (!active) {
    if (actor.skilletSear) actor.skilletSear.visible = false;
    return;
  }
  if (!actor.skilletSear) {
    const g = new T.Group();
    g.name = 'SkilletRoastSear';
    // In chef-skillet local frame, bowl center is (0, 0.142), open face points toward +Z.
    const jus = new T.Mesh(
      new T.CylinderGeometry(0.098, 0.092, 0.005, 14),
      new T.MeshStandardMaterial({ color: '#4c200e', roughness: 0.15, metalness: 0.10 }),
    );
    jus.rotation.x = Math.PI / 2;
    jus.position.set(0, 0.142, 0.015);
    const meat = new T.Mesh(
      new T.CylinderGeometry(0.054, 0.060, 0.024, 8),
      new T.MeshStandardMaterial({ color: '#783c21', roughness: 0.68, metalness: 0.02 }),
    );
    meat.rotation.x = Math.PI / 2;
    meat.scale.set(1.20, 1, 0.86);
    meat.position.set(0.004, 0.144, 0.024);
    const herb = new T.Mesh(
      new T.DodecahedronGeometry(0.015, 0),
      new T.MeshStandardMaterial({ color: '#3b6c31', roughness: 0.82 }),
    );
    herb.scale.set(1.3, 0.7, 0.55);
    herb.position.set(0.010, 0.146, 0.038);
    g.add(jus, meat, herb);
    skillet.add(g);
    actor.skilletSear = g;
  }
  actor.skilletSear.visible = true;

  // Left hand holds the long basting spoon comfortably in front of the torso so its bowl reaches over the skillet.
  const spoon = craftProp(actor, 'bastingSpoon', 'culinary-spoon', { depth: 0.28 }, make);
  if (!spoon) return;
  const baste = accent(cycle(t, 5.6), 3.25, 0.45, 0.85, 0.55);
  const scoop = Math.sin(t * 5.2) * baste;
  const benchY = 0.901 + actor.surfaceOffset;
  const sx = 0.085 - 0.125 * baste;
  const sy = benchY + 0.115 - 0.032 * baste + 0.020 * Math.max(0, scoop);
  const sz = 0.460 + 0.085 * baste + 0.012 * scoop;
  toolAt(actor, sx, sy, sz, 0.24 + 0.16 * scoop, -0.68 * baste, 0.18 * scoop, spoon);
  grip(actor, 'Left', 0, 0.022, -0.095, -1.04 + 0.16 * scoop, -0.20 - 0.30 * baste, 0.18, spoon);
}

// Chef loading/warming a baking tray (croissant, muffin, or seasoned beef roast) in the range oven.
export function loadOvenAtRange(actor, t, context, make) {
  const tray = craftProp(actor, 'ovenTray', 'serving-tray-a1cf27', { width: 0.34 }, make);
  if (!tray) return false;

  const act = context.activity || '';
  const itemKey = /croissant/i.test(act) ? 'ovenCroissant'
    : /muffin/i.test(act) ? 'ovenMuffin'
      : /joint|roast|oven/i.test(act) ? 'ovenRoast'
        : null;
  const itemSpec = itemKey === 'ovenCroissant' ? ['butter-croissant', { width: 0.145 }]
    : itemKey === 'ovenMuffin' ? ['chocolate-muffin', { width: 0.11 }]
      : itemKey === 'ovenRoast' ? ['silver-room-service-cloche', { width: 0.26 }]
        : null;

  const itemProp = itemSpec ? craftProp(actor, itemKey, itemSpec[0], itemSpec[1], make, p => {
    const dome = p.getObjectByName('ClocheDome');
    if (dome) dome.visible = false;
  }) : null;

  const p = cycle(t, 4.2);
  const loading = context.state === 'startBatch';
  const slide = loading && Number.isFinite(context.actionProgress)
    ? T.MathUtils.smootherstep(context.actionProgress, 0.05, 0.65) * (1 - 0.35 * T.MathUtils.smootherstep(context.actionProgress, 0.75, 1))
    : accent(p, 0.35, 0.85, 1.35, 0.95);
  const lowBend = 0.25 + 0.75 * slide;

  plantStance(actor, 0.025 * slide, 0.070 + 0.065 * lowBend, 0.34 + 0.22 * lowBend, 0.14 * slide, 0.030);
  rotate(actor, 'Spine', 0.18 + 0.13 * lowBend, 0.06 * slide);
  rotate(actor, 'Chest', 0.035, 0.05 * slide);
  rotate(actor, 'Neck', -0.12 * lowBend);
  rotate(actor, 'Head', 0.20 + 0.08 * lowBend, 0.10 * slide);

  // Oven cavity is centered in front of chef at z = 0.386, rack height y = 0.56.
  const tx = 0.02 + 0.06 * slide;
  const ty = 0.74 - 0.14 * slide + actor.surfaceOffset;
  const tz = 0.26 + 0.13 * slide;
  toolAt(actor, tx, ty, tz, 0.04 * (1 - slide), 0.10 * slide, 0, tray);
  if (itemProp) {
    toolAt(actor, tx, ty + 0.016, tz, 0.04 * (1 - slide), 0.10 * slide, 0, itemProp);
  }
  grip(actor, 'Right', -0.155, 0.022, -0.02, -1.16, 0.16, -0.12, tray);
  grip(actor, 'Left', 0.155, 0.022, -0.02, -1.16, -0.16, 0.12, tray);
  return true;
}

// Chef lifting and placing the heavy cast-iron Dutch oven onto the gas range burner for a rice batch.
export function setStockpotAtRange(actor, t, context, make) {
  const pot = craftProp(actor, 'rangePot', 'camp-dutch-oven-843dda', { width: 0.28 }, make);
  if (!pot) return false;

  const p = cycle(t, 4.0);
  const progress = Number.isFinite(context.actionProgress) ? context.actionProgress : p / 4.0;
  const place = T.MathUtils.smootherstep(progress, 0.05, 0.62);
  const check = accent(p, 2.3, 0.45, 0.40, 0.45);
  const burnerY = 0.888 + actor.surfaceOffset;

  plantStance(actor, 0.055 * place, 0.026 + 0.012 * (1 - place), 0.14 + 0.06 * place, 0.26 * place, 0.020);
  rotate(actor, 'Spine', 0.09 + 0.06 * place, 0.14 * place);
  rotate(actor, 'Chest', 0.02, 0.10 * place);
  rotate(actor, 'Neck', -0.04);
  rotate(actor, 'Head', 0.24 + 0.04 * check, 0.20 * place);

  // Arc the heavy cast-iron pot cleanly up and forward onto the left-side cooktop grate.
  const liftArc = Math.sin(place * Math.PI) * 0.085;
  const px = 0.04 + 0.22 * place;
  const py = T.MathUtils.lerp(0.84, burnerY, place) + liftArc;
  const pz = T.MathUtils.lerp(0.32, 0.56, place);
  toolAt(actor, px, py, pz, 0, 0.18 * place, 0, pot);
  grip(actor, 'Right', -0.142, 0.095, 0, -1.04, 0.18, -0.14, pot);
  grip(actor, 'Left', 0.142, 0.095, 0, -1.04, -0.18, 0.14, pot);
  return true;
}

// ---------------------------------------------------------------------------
// Prep bench & pass choreographies (Chef at prepBench / passShelf)
// ---------------------------------------------------------------------------

// Chef preparing coffee or tea at the espresso station on prepBench:
// turns toward espresso machine/grinder with the stainless steaming pitcher, then pours into breakfast-cup.
export function brewAtBench(actor, t, context, make) {
  const pitcher = craftProp(actor, 'steamPitcher', 'milk-steaming-pitcher-4757b5', { height: 0.155 }, make);
  const cup = craftProp(actor, 'brewCup', 'breakfast-cup', { width: 0.142 }, make);
  if (!pitcher || !cup) return false;

  const benchY = 0.848 + actor.surfaceOffset;
  const p = cycle(t, 4.4);
  const steam = accent(p, 0.15, 0.45, 1.15, 0.50);
  const pour = accent(p, 2.25, 0.45, 0.95, 0.55);

  // Turn gently right (-twist) toward espresso machine when steaming, then back left to pour into the cup.
  const twist = -0.30 * steam + 0.12 * pour;
  plantStance(actor, -0.035 * steam + 0.015 * pour, 0.026, 0.13 + 0.03 * pour, twist, 0.022);
  rotate(actor, 'Spine', 0.10 + 0.04 * pour, twist * 0.65);
  rotate(actor, 'Chest', 0.02, twist * 0.55);
  rotate(actor, 'Neck', -0.04);
  rotate(actor, 'Head', 0.24 + 0.05 * pour, -0.26 * steam + 0.14 * pour);

  // Ceramic cup sits cleanly on the open stainless bench right beside the pastry at (+0.18, 0.54).
  toolAt(actor, 0.185, benchY, 0.540, 0, -0.45, 0, cup);
  reach(actor, 'Left', 0.225, benchY + 0.045, 0.515, -1.16, -0.22, 0.20);

  // Milk steaming pitcher: under steam wand (-0.23, 0.56) during steam phase, then glides to (+0.04, 0.53)
  // and pitches spout (+Z) forward-and-down into the ceramic cup during pour phase.
  const px = T.MathUtils.lerp(-0.08, -0.24, steam) + 0.12 * pour;
  const py = benchY + 0.075 + 0.055 * steam + 0.090 * pour;
  const pz = 0.505 + 0.040 * steam + 0.025 * pour;
  const pYaw = -0.35 * steam + 1.18 * pour;
  const pPitch = 0.64 * pour;
  toolAt(actor, px, py, pz, pPitch, pYaw, 0, pitcher);
  grip(actor, 'Right', 0, 0.088, -0.058, -1.04 + 0.45 * pour, pYaw * 0.55, -0.15, pitcher);
  return true;
}

// Chef seasoning cooked sushi rice and dividing it into shallow pans on prepBench.
export function seasonRiceAtBench(actor, t, context, make) {
  const pan = craftProp(actor, 'ricePan', 'serving-tray-a1cf27', { width: 0.36 }, make, p => {
    const mound = new T.Mesh(
      new T.SphereGeometry(0.11, 10, 6),
      new T.MeshStandardMaterial({ color: '#f3efe2', roughness: 0.90, metalness: 0 }),
    );
    mound.name = 'SeasonedRiceMound';
    mound.scale.set(1.22, 0.34, 0.84);
    mound.position.set(0, 0.022, 0);
    p.add(mound);
  });
  const spoon = craftProp(actor, 'riceSpoon', 'culinary-spoon', { depth: 0.28 }, make);
  if (!pan || !spoon) return false;

  const benchY = 0.848 + actor.surfaceOffset;
  const p = cycle(t, 3.2);
  const fold = Math.sin(p * Math.PI * 2);
  const lift = accent(p, 0.35, 0.35, 0.25, 0.45) + accent(p, 1.85, 0.35, 0.20, 0.45);

  plantStance(actor, 0.025 + 0.016 * fold, 0.030, 0.18, 0.08 + 0.04 * fold, 0.036);
  rotate(actor, 'Spine', 0.13 + 0.02 * lift, 0.06 + 0.04 * fold);
  rotate(actor, 'Chest', 0.02, 0.04 - 0.03 * fold);
  rotate(actor, 'Neck', -0.04);
  rotate(actor, 'Head', 0.28, 0.06 + 0.06 * fold);

  // Place shallow rice pan cleanly on the open stainless bench (+0.11), clear of the coffee grinder.
  toolAt(actor, 0.11, benchY, 0.545, 0, 0, 0, pan);
  grip(actor, 'Left', 0.155, 0.028, -0.065, -1.18, -0.22, 0.22, pan);

  const sx = 0.065 + 0.065 * fold;
  const sy = benchY + 0.042 + 0.052 * lift;
  const sz = 0.495 + 0.025 * Math.cos(p * Math.PI * 2);
  const sPitch = 0.26 - 0.32 * lift;
  const sYaw = 0.30 - 0.18 * fold;
  const sRoll = 0.36 * fold;
  toolAt(actor, sx, sy, sz, sPitch, sYaw, sRoll, spoon);
  grip(actor, 'Right', 0, 0.021, -0.088, -1.04 + sPitch * 0.65, sYaw * 0.8, -0.14 + sRoll * 0.35, spoon);
  return true;
}

// Chef filling the baked tart shell with fresh berries using the culinary plating spoon.
export function fillTartAtBench(actor, t, context, make) {
  const spoon = craftProp(actor, 'tartSpoon', 'culinary-spoon', { depth: 0.26 }, make);
  if (!spoon) return false;

  const benchY = 0.848 + actor.surfaceOffset;
  const p = cycle(t, 3.0);
  const dip = accent(p, 0.15, 0.35, 0.25, 0.40);
  const place = accent(p, 1.30, 0.40, 0.45, 0.45);
  const orbit = Math.sin(p * Math.PI * 2) * place;

  plantStance(actor, -0.012, 0.028, 0.16, -0.04 * dip + 0.03 * place, 0.030);
  rotate(actor, 'Spine', 0.12 + 0.02 * place, -0.03 * dip);
  rotate(actor, 'Chest', 0.02, -0.02);
  rotate(actor, 'Neck', -0.04);
  rotate(actor, 'Head', 0.29, -0.06 * dip + 0.04 * place);

  // Left hand lightly braces beside the tart shell at (+0.02, 0.58).
  reach(actor, 'Left', 0.135, benchY + 0.055, 0.545, -1.24, -0.22, 0.24);

  const sx = -0.035 - 0.070 * dip + 0.025 * orbit;
  const sy = benchY + 0.115 - 0.032 * dip + 0.035 * place;
  const sz = 0.500 - 0.025 * dip + 0.018 * place;
  const sPitch = 0.18 + 0.22 * place - 0.12 * dip;
  const sYaw = 0.42 - 0.25 * dip + 0.10 * orbit;
  const sRoll = 0.28 * place;
  toolAt(actor, sx, sy, sz, sPitch, sYaw, sRoll, spoon);
  grip(actor, 'Right', 0, 0.021, -0.082, -1.04 + sPitch * 0.65, sYaw * 0.8, -0.14 + sRoll * 0.35, spoon);
  return true;
}

// Chef drizzling golden vinaigrette over market greens after trimming them (late portionDish phase).
export function dressGreensAtBench(actor, t, context, make) {
  const cruet = craftProp(actor, 'oilCruet', 'water-carafe-6f1774', { height: 0.24 }, make, p => {
    const cork = p.getObjectByName('stopper-cork');
    if (cork) cork.visible = false;
    tintLiquid(p, 'water', '#d49b1a');
  });
  if (!cruet) return false;

  const benchY = 0.848 + actor.surfaceOffset;
  const p = cycle(t, 2.8);
  const drizzle = 0.38 + 0.62 * accent(p, 0.15, 0.40, 1.45, 0.45);
  const swirl = Math.sin(p * Math.PI * 4) * drizzle;

  plantStance(actor, -0.012, 0.028, 0.16, 0.03 * swirl, 0.030);
  rotate(actor, 'Spine', 0.11, 0.03 * swirl);
  rotate(actor, 'Chest', 0.02, 0.02);
  rotate(actor, 'Neck', -0.04);
  rotate(actor, 'Head', 0.27, 0.02);

  // Left hand steadies the salad bowl rim cleanly outside its 0.128 m radius.
  reach(actor, 'Left', 0.155, benchY + 0.135, 0.545, -1.20, -0.20, 0.24);

  // Negative Z-roll tilts the cruet neck toward +X right above the greens bowl at (+0.02, 0.58).
  const roll = -1.10 * drizzle;
  toolAt(actor, -0.105 - 0.038 * drizzle + 0.018 * swirl, benchY + 0.190 + 0.045 * drizzle, 0.535 + 0.014 * Math.cos(p * Math.PI * 4), 0.05, 0.12, roll, cruet);
  grip(actor, 'Right', 0.022, 0.095, -0.006, -0.92, 0.22, -0.16 + roll * 0.52, cruet);
  return true;
}

// Chef shaping sushi rice nigiri with both palms over the cedar board (late nigiri portionDish phase).
export function shapeNigiriAtBench(actor, t) {
  const benchY = 0.848 + actor.surfaceOffset;
  const p = cycle(t, 2.6);
  const press = accent(p, 0.25, 0.30, 0.35, 0.35) + accent(p, 1.45, 0.30, 0.30, 0.35);
  const turn = Math.sin(p * Math.PI * 2);

  plantStance(actor, 0.008 * turn, 0.030, 0.17, 0.02 * turn, 0.032);
  rotate(actor, 'Spine', 0.13, 0.02 * turn);
  rotate(actor, 'Chest', 0.02, 0);
  rotate(actor, 'Neck', -0.04);
  rotate(actor, 'Head', 0.30, 0);

  // Both hands converge lightly over the cedar nigiri board, pressing and turning rice ovals.
  const y = benchY + 0.095 - 0.025 * press;
  reach(actor, 'Left', 0.075 - 0.024 * press, y, 0.525, -1.16, -0.35, 0.42 + 0.14 * press);
  reach(actor, 'Right', -0.055 + 0.024 * press, y + 0.012, 0.520, -1.18, 0.35, -0.42 - 0.14 * press);
  return true;
}

// Chef layering deli meat & gently pressing the sliced sandwich together (late sandwich portionDish phase).
export function layerSandwichAtBench(actor, t) {
  const benchY = 0.848 + actor.surfaceOffset;
  const p = cycle(t, 2.8);
  const press = accent(p, 0.35, 0.45, 0.65, 0.55);

  plantStance(actor, -0.006, 0.028, 0.17 + 0.02 * press, 0, 0.032);
  rotate(actor, 'Spine', 0.12 + 0.02 * press);
  rotate(actor, 'Chest', 0.02);
  rotate(actor, 'Neck', -0.04);
  rotate(actor, 'Head', 0.28);

  const y = benchY + 0.220 - 0.032 * press;
  reach(actor, 'Left', 0.142 - 0.015 * press, y, 0.535, -1.24, -0.24, 0.28);
  reach(actor, 'Right', -0.105 + 0.015 * press, y + 0.010, 0.535, -1.24, 0.24, -0.28);
  return true;
}

// Chef dressing & garnishing a finished plate at passShelf with the plating spoon,
// targeting whichever pass slot (0 or 1) holds the active ticket.
export function plateAtPass(actor, t, context, make) {
  const spoon = craftProp(actor, 'plateSpoon', 'culinary-spoon', { depth: 0.26 }, make);
  if (!spoon) return false;

  const benchY = 0.848 + actor.surfaceOffset;
  const slotX = context.passPlace === 1 ? 0.18 : -0.14;
  const p = cycle(t, 2.8);
  const dress = accent(p, 0.20, 0.45, 0.90, 0.50);
  const arc = Math.sin(p * Math.PI * 2) * dress;

  const twist = slotX * 0.95;
  plantStance(actor, slotX * 0.18, 0.028, 0.15, twist, 0.028);
  rotate(actor, 'Spine', 0.12, twist * 0.6);
  rotate(actor, 'Chest', 0.02, twist * 0.4);
  rotate(actor, 'Neck', -0.04);
  rotate(actor, 'Head', 0.28, twist * 0.55);

  reach(actor, 'Left', slotX + 0.145, benchY + 0.065, 0.545, -1.22, -0.20, 0.22);
  const sx = slotX - 0.035 + 0.030 * arc;
  const sy = benchY + 0.135 - 0.025 * dress + 0.018 * Math.abs(arc);
  const sz = 0.520 + 0.015 * dress;
  const sPitch = 0.22 + 0.15 * dress;
  const sYaw = 0.34 - twist * 0.5;
  toolAt(actor, sx, sy, sz, sPitch, sYaw, 0.22 * dress, spoon);
  grip(actor, 'Right', 0, 0.021, -0.082, -1.04 + sPitch * 0.65, sYaw * 0.8, -0.14, spoon);
  return true;
}
