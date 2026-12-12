import * as T from 'three';
import { MathUtils } from 'three';
import { attendToServer, grip, palmSurface, plantStance, reach, rotate, sides, toolAt } from './character-pose.js';
import { suiteDesigns } from './suite-design.js';
import { groundHeight } from './actor-floor.js';
import { settleSleeper } from './bed-contact.js';
import { carriedLoadOffset } from './work-props.js';
import {
  brewAtBench, dressGreensAtBench, fillTartAtBench, hideCraftProps,
  layerSandwichAtBench, loadOvenAtRange, measureFizzAtBar, openWineAtBar,
  plateAtPass, pourWineAtBar, seasonRiceAtBench, setStockpotAtRange,
  shapeNigiriAtBench, syncSkilletContents, wipeBarStation,
} from './kitchen-craft.js';

export const workTools = {
  'artisan-chef': ['chef-skillet', .46],
  'lounge-mixologist-bartender': ['cocktail-shaker', .235],
  'front-desk-receptionist': ['room-key-folio', .18],
  'hotel-bellhop-porter': ['receiving-ledger', .24],
  'facility-maintenance-tech': ['receiving-ledger', .24],
  ...Object.fromEntries(['summer-resort-vacationer','formal-evening-gala-guest','business-flyer',
    'backpacker-traveller','luxury-first-class-guest'].map(model=>[model,['guest-reading-book',.23]])),
};

export const reading = (pose,context) => pose==='sit' && (context.state==='inRoom' || context.state==='outing');

export function worktopOffset(context) {
  return Number.isFinite(context.x) && Number.isFinite(context.z) ? .04-groundHeight(context.x,context.z) : 0;
}

export function actorPose(a) {
  if (a.moving) return a.pose === 'carry' ? 'walk-carry' : 'walk';
  if (a.role === 'Server' && a.state === 'handoff') return 'carry';
  return ['sleep','sit','work','carry'].includes(a.pose) ? a.pose : 'idle';
}

export function characterVariation(id) {
  let hash = 2166136261;
  for (const c of String(id)) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  return (hash >>> 0) / 0x100000000;
}

// A held accent has an approach, dwell, and release; its derivative vanishes at each join.
function accent(t, start, rise, hold, fall) {
  return MathUtils.smootherstep(t,start,start+rise) *
    (1-MathUtils.smootherstep(t,start+rise+hold,start+rise+hold+fall));
}
const cycle = (t, length) => MathUtils.euclideanModulo(t, length);

function quiet(actor, t, seated) {
  const u = actor.variation;
  const breathing = Math.sin(t*(1.11+u*.28)) + .20*Math.sin(t*.71+.9);
  const shift = accent(cycle(t,12.8),1.1,1.35,3.25,1.85) - .68*accent(cycle(t,12.8),8.1,.98,1,1.12);
  const glance = accent(cycle(t,10.3),.9,.62,1.34,.92) - .66*accent(cycle(t,13.1),7.6,.75,.8,1.02);
  const weight = .014*(u-.5) + shift*.034;
  if (!seated) plantStance(actor, weight, .016+Math.abs(shift)*.002, .012, -.032*shift, -.006);
  rotate(actor,'Spine', (seated?.075:.024) + breathing*.010, shift*.034, weight*.78);
  rotate(actor,'Chest', -.018-breathing*.008, glance*.055, -weight*.55);
  rotate(actor,'Neck', -.038, glance*.075);
  rotate(actor,'Head', .055+breathing*.009-.038*glance, glance*.245+(u-.5)*.10, shift*.022);
  for (const side of sides) {
    const s = side==='Left'?1:-1;
    rotate(actor,side+'Shoulder', 0, -.014*s, -s*(.035 + breathing*.012));
    rotate(actor,side+'Arm', (seated?-.25:-.075)+shift*s*.036, s*(.06+.05*u), s*(.12+.04*s*(u-.5)));
    rotate(actor,side+'ForeArm', (seated?-.76:-.205)-s*(.075+u*.06)+shift*s*.04, s*.045);
    rotate(actor,side+'Hand', -.035, s*.07, -.025*s);
  }
}

function cook(actor,t,context,make) {
  const p = cycle(t,5.6);
  const pull = accent(p,.65,.52,.10,.67) + .75*accent(p,2.05,.43,.05,.61);
  const inspect = accent(p,3.50,.54,.47,.64);
  plantStance(actor,-.022+.014*pull,.024,.15-.045*pull,.035,.010);
  rotate(actor,'Spine',.09+inspect*.05, .055, .022);
  rotate(actor,'Chest',.020, -.06*pull);
  rotate(actor,'Neck',-.05); rotate(actor,'Head',.26+.07*inspect, .12);
  // The skillet rests over the range's front-right circular grate (0.914 m high).
  // Draw it toward the hip, lift its far rim, and let the iron settle back onto the burner.
  toolAt(actor,-.120,.901+actor.surfaceOffset+.068*pull,.826-.088*pull,-Math.PI/2-.20*pull,.045*pull);
  grip(actor,'Right',-.006,.404,0,-.40,.21,-.30);
  const searing = context?.state === 'cooking' && context?.workMethod === 'skillet';
  if (searing) {
    syncSkilletContents(actor, true, t, inspect, make);
  } else {
    syncSkilletContents(actor, false, t, inspect, make);
    rotate(actor,'LeftArm',-.22+inspect*.08, .12, .20);
    rotate(actor,'LeftForeArm',-.94+.24*inspect); rotate(actor,'LeftHand',.07,.15);
  }
}

function mix(actor,t) {
  const p = cycle(t,6.6);
  const lift = accent(p,.52,.88,2.27,.95);
  const shaking = accent(p,1.46,.26,1.64,.36)*Math.sin((p-1.46)*13.7);
  const setDown = 1-lift;
  plantStance(actor,.014-.038*lift,.057-.031*lift,.39*setDown+.03,.085*lift,.006);
  rotate(actor,'Spine',.18*setDown+.045,.09*lift);
  rotate(actor,'Chest',.018-.035*lift, .075*lift+.018*shaking);
  rotate(actor,'Neck',-.10*setDown);
  rotate(actor,'Head',.21*setDown+.085, -.14*lift);
  // Shaker base rests on the rear worktop. Both hands share one rigid vessel.
  toolAt(actor,-.075-.027*lift+.018*shaking,.655+actor.surfaceOffset+.426*lift+.028*shaking,
    .473-.153*lift+.024*shaking, -.28+.67*lift, .06, .15*lift);
  grip(actor,'Right',-.035,.077,-.004,-.58, .25,-.23);
  grip(actor,'Left',.024,.18,.009,-.81,-.35,.33);
}

function checkIn(actor,t) {
  const p = cycle(t,7.8);
  const present = accent(p,2.1,.95,1.34,1.12);
  const consult = accent(p,.14,.49,.52,.71);
  plantStance(actor,-.005-.035*present,.036+.029*present,.18+.13*present,.055*present,.015);
  rotate(actor,'Spine',.13+.15*consult,.05*present);
  rotate(actor,'Chest',-.015,.085*present);
  rotate(actor,'Neck',-.135*present);
  rotate(actor,'Head',.12+.235*consult-.18*present,-.09*consult);
  // Turn the welcome folio face-up, extend it toward the guest, then listen.
  toolAt(actor,-.093-.046*present,.948-.062*present,.28+.204*present,-.32+.12*present,.10,-1.04-.30*present);
  grip(actor,'Right',-.005,.035,-.038,-.60, .14,-.14);
  rotate(actor,'LeftArm',-.14-.18*consult,.045,.13);
  rotate(actor,'LeftForeArm',-.62-.48*consult);
  rotate(actor,'LeftHand',.08,-.09);
}

function restOnPillow(actor,station,make,t) {
  const room = /room(\d+)Bed/.exec(station)?.[1];
  if (!suiteDesigns[room]) return;
  const breath = Math.sin(t * 0.92) * 0.011;
  rotate(actor,'Spine',.035 + breath);
  rotate(actor,'Chest',breath * 0.8);
  // Loosen the arms and allow the far knee to open slightly against the quilt.
  rotate(actor,'LeftArm',-.09,.012,-.08);rotate(actor,'LeftForeArm',-.24,-.06);
  rotate(actor,'RightArm',-.16,-.02,.13);rotate(actor,'RightForeArm',-.54,.20);
  rotate(actor,'LeftUpLeg',-.11,-.08,.045);rotate(actor,'LeftLeg',.17);
  settleSleeper(actor,room,make);
}

function clean(actor,t,station) {
  const p = cycle(t,5.8);
  const stroke = accent(p,.48,.99,.12,1.05) + .88*accent(p,3.05,.83,.08,.84);
  const lift = accent(p,1.6,.32,.31,.45) + accent(p,3.96,.29,.25,.46);
  const room = Number(/room(\d+)/.exec(station)?.[1] ?? 101);
  const lowBed = suiteDesigns[room]?.bed==='upholstered-king-bed';
  const top = (lowBed?.531:.678)+actor.surfaceOffset;
  plantStance(actor,-.022+.043*stroke,lowBed?.158:.098,lowBed?.78:.64,
    -.072*stroke,.016);
  rotate(actor,'Spine',.23+.09*stroke,-.105*stroke);
  rotate(actor,'Chest',.045,-.12*stroke);
  rotate(actor,'Neck',-.23);rotate(actor,'Head',.20,-.14+.28*stroke);
  // One palm holds the edge in place as the other smooths the duvet and lifts on return.
  const palmHeight = .045 * actor.pivot.scale.y;
  const brace=palmSurface(actor,'Left',-1.43,-.07,.045,'y',-1);
  reach(actor,'Left',.189,top,.443,-1.43,-.07,.045,brace);
  reach(actor,'Right',-.194+.258*stroke,top+palmHeight+.075*lift,.437+.088*stroke,
    -1.44+.31*lift,.24+.23*stroke,-.045);
}

function receive(actor,t) {
  const p=cycle(t,6.2);
  const scan=accent(p,.43,.84,1.13,.85),point=accent(p,3.30,.52,.85,.73);
  plantStance(actor,.012-.027*scan,.024,.06+.05*scan,-.07*point,0);
  rotate(actor,'Spine',.05+.06*scan);rotate(actor,'Chest',-.015,.075*point);
  rotate(actor,'Neck',.05+.08*scan);rotate(actor,'Head',.095+.19*scan,.16*point);
  toolAt(actor,-.075,.93+.027*scan,.27,-.29,.15,-.91);
  grip(actor,'Right',0,.026,-.064,-.63,.17,-.2);
  reach(actor,'Left',.11-.068*scan,.99+.14*point,.29+.13*point,-.78,-.27);
}

function offerTray(actor,t,receiving) {
  const breath = Math.sin(t*1.2)*.006;
  plantStance(actor,-.013,.037,.20,.045,.022);
  rotate(actor,'Spine',.13+breath);rotate(actor,'Chest',.018);
  rotate(actor,'Neck',-.12);rotate(actor,'Head',.115,.05);
  if (receiving) {
    reach(actor,'Right',-.13,.922,.465,-1.35,.07,-.16);
    reach(actor,'Left',.15,.916,.45,-1.28,-.11,.17);
  } else {
    // The platter is rigidly attached 12 cm forward of the right wrist.
    // Keeping that wrist level keeps the covered meal level through the exchange.
    reach(actor,'Right',-.067,.902,.452,0);
    reach(actor,'Left',.088,.936,.485,-1.33,-.22,.12);
  }
}

// Alternate a held support hand with a working hand. The reach height and
// length change at a shelf, basin, worktop or laundry hamper.
function handleAtStation(actor,t,context) {
  const shelf=['dryStore','coldStore'].includes(context.station);
  const low=context.workMethod==='oven'||['washer','dryer','linenHamper'].includes(context.station);
  const wash=context.state==='washingUp'||context.state==='cleaningBath';
  const p=cycle(t,wash?3.6:4.9);
  const extend=accent(p,.3,.68,.32,.79),lift=accent(p,1.73,.42,.26,.64);
  const top=low?.62:shelf?1.02:wash?.88:context.workMethod==='pour'?1.06:.93;
  plantStance(actor,-.016+.025*extend,low?.08:.035,low?.48:.17,.04,.01);
  rotate(actor,'Spine',.12+(low?.15:0)+.045*extend,.05*extend);
  rotate(actor,'Neck',.05);rotate(actor,'Head',.18+.055*extend,-.065+.10*lift);
  reach(actor,'Left',.18,top-.045+.018*lift,.30+.05*extend,-.9,-.1,.1);
  reach(actor,'Right',-.15+.12*extend,top+.13*lift,.29+.17*extend,-1.02,.22,-.05);
}

const KNIFE_PREP = /\b(slic|carv|trim|chop|cut|portion)/i;

export function cuttingAtBench(model, pose, context) {
  if (model !== 'artisan-chef' || pose !== 'work' || context.station !== 'prepBench') return false;
  if (context.state !== 'portionDish' && context.state !== 'portionBatch') return false;
  const activity = context.activity || '';
  if (!KNIFE_PREP.test(activity)) return false;
  // Multi-phase prep dishes transition out of knife work in their final finishing phase
  // (drizzling greens dressing, shaping nigiri rice by hand, or layering the sandwich).
  const p = context.actionProgress;
  if (Number.isFinite(p)) {
    if (/greens|trim/i.test(activity) && p >= 0.65) return false;
    if (/fish|nigiri/i.test(activity) && p >= 0.60) return false;
    if (/slic|bread/i.test(activity) && p >= 0.65) return false;
  }
  return true;
}

function chopAtBench(actor, t, context, make) {
  if (!actor.chefKnife) {
    if (!make || (make.has && !make.has('chef-knife'))) return false;
    actor.chefKnife = make('chef-knife', { depth: 0.35 });
    actor.chefKnife.traverse(c => { if (c.isMesh) c.castShadow = false; });
    actor.object.add(actor.chefKnife);
  }
  const knife = actor.chefKnife;
  knife.visible = true;

  const activity = context.activity || '';
  const carving = /carv|roast|joint/i.test(activity);
  const slicing = /slic|bread/i.test(activity);
  const fish = /fish|nigiri/i.test(activity);
  const greens = /greens|trim/i.test(activity);
  const benchY = 0.848 + actor.surfaceOffset;

  let knifeX, knifeY, knifeZ, knifePitch, knifeYaw, knifeRoll;
  let leftX, leftY, leftZ, leanExtra = 0, torsoTwist = 0, headYaw = 0;

  if (carving) {
    // Deliberate bias-angled drawing strokes across the slow-roasted joint on its platter
    // (roast sits at local x=+0.02, z=+0.58, height 0.024..0.123 above bench).
    const p = cycle(t, 3.6);
    const slice1 = accent(p, 0.15, 0.55, 0.25, 0.55);
    const slice2 = accent(p, 1.55, 0.50, 0.20, 0.55);
    const draw = Math.sin((p - 0.15) * 4.4) * (slice1 + slice2);
    const descend = Math.max(slice1, slice2);
    const shift = accent(p, 2.75, 0.28, 0.18, 0.32);

    knifePitch = 0.03 + 0.06 * draw - 0.10 * shift;
    knifeYaw = 0.42 - 0.05 * draw;
    knifeRoll = 0.30;
    const edgeDrop = Math.max(0.174 * Math.sin(knifePitch), -0.056 * Math.sin(knifePitch));
    knifeX = -0.022 + 0.015 * shift + 0.010 * draw;
    knifeY = benchY + 0.132 - 0.062 * descend + 0.024 * shift + edgeDrop;
    knifeZ = 0.518 + 0.036 * draw;
    leftX = 0.132 - 0.008 * shift;
    leftY = benchY + 0.095;
    leftZ = 0.525;
    leanExtra = 0.024 * descend;
    torsoTwist = -0.028 * draw;
    headYaw = -0.04 + 0.05 * shift;
  } else {
    // Crisp culinary rock-chopping / bias-slicing phrase: four rhythmic cuts
    // followed by a brief pause as the guide hand inches along the food.
    const p = cycle(t, 3.4);
    const c0 = accent(p, 0.14, 0.14, 0.04, 0.22);
    const c1 = accent(p, 0.68, 0.14, 0.04, 0.22);
    const c2 = accent(p, 1.22, 0.14, 0.04, 0.22);
    const c3 = accent(p, 1.76, 0.14, 0.04, 0.22);
    const lift = c0 + c1 + c2 + c3;
    const nudge = accent(p, 2.42, 0.26, 0.16, 0.32);
    const cutAdvance = MathUtils.smootherstep(p, 0.14, 2.30) * (1 - nudge);
    // Keep the blade cleanly visible above each dish's actual surface height:
    // sandwich crest (~0.25), greens bowl (~0.16), cedar nigiri board (~0.032).
    const baseY = slicing ? 0.202 : greens ? 0.155 : fish ? 0.046 : 0.018;
    const ampY = slicing ? 0.062 : greens ? 0.060 : 0.058;

    knifePitch = -0.16 * lift + 0.05 * (1 - lift) * (1 - nudge) - 0.08 * nudge;
    knifeYaw = (slicing ? 0.36 : 0.38) - 0.08 * nudge;
    knifeRoll = slicing ? 0.30 : 0.26;
    const edgeDrop = Math.max(0.174 * Math.sin(knifePitch), -0.056 * Math.sin(knifePitch));
    knifeX = -0.026 + 0.016 * cutAdvance - 0.012 * nudge;
    knifeY = benchY + baseY + ampY * lift + 0.030 * nudge + edgeDrop;
    knifeZ = (slicing ? 0.518 : fish ? 0.514 : 0.508) - 0.018 * lift + 0.012 * (1 - lift);
    // Guide hand stays cleanly outside the sandwich/bowl rim and well clear of the blade.
    leftX = (slicing ? 0.150 : greens ? 0.155 : 0.125) + 0.016 * cutAdvance;
    leftY = benchY + (slicing ? 0.162 : greens ? 0.138 : fish ? 0.068 : 0.052) + 0.014 * nudge;
    leftZ = (slicing ? 0.515 : greens ? 0.525 : 0.505) + 0.012;
    leanExtra = 0.016 * (1 - lift);
    torsoTwist = -0.022 * lift;
    headYaw = -0.05 + 0.06 * nudge;
  }

  plantStance(actor, -0.014 + 0.008 * leanExtra, 0.030, 0.18 + leanExtra, 0.03 + torsoTwist, 0.036);
  rotate(actor, 'Spine', 0.12 + leanExtra, 0.03 + torsoTwist, 0.010);
  rotate(actor, 'Chest', 0.020, -0.028 + torsoTwist);
  rotate(actor, 'Neck', -0.04);
  rotate(actor, 'Head', 0.29 + leanExtra * 0.6, headYaw);

  toolAt(actor, knifeX, knifeY, knifeZ, knifePitch, knifeYaw, knifeRoll, knife);
  // Pinch-grip just behind the steel bolster so both the ebony handle butt and gleaming blade read cleanly.
  grip(actor, 'Right', 0, 0.0285, -0.088, -1.04 + knifePitch * 0.75, knifeYaw * 0.85, -0.16 + knifeRoll * 0.35, knife);
  // Left hand curls in a relaxed culinary guide grip beside the food, clear of the steel edge.
  reach(actor, 'Left', leftX, leftY, leftZ, -1.22, -0.20, 0.24);
  return true;
}

export function atToolStation(model,station){
  return (model==='artisan-chef' && station==='kitchen') ||
    (model==='lounge-mixologist-bartender' && ['bar','barNorth','barSouth'].includes(station)) ||
    (model==='front-desk-receptionist' && station==='reception') ||
    (model==='hotel-bellhop-porter' && station==='loading');
}

function readBook(actor,t) {
  const settle = Math.sin(t*1.22)*.006;
  const scan = accent(cycle(t,5.7),.8,1.5,.35,.53);
  rotate(actor,'Spine',.14+settle);
  rotate(actor,'Chest',.06+.35*settle);
  rotate(actor,'Neck',.22);rotate(actor,'Head',.47, .046-.09*scan);
  rotate(actor,'RightShoulder',0,0,.014);rotate(actor,'LeftShoulder',0,0,-.027);
  // The librarian's book opens along its local Y spine. Tip the page spread
  // upward and grip its two outer covers near their lower corners.
  toolAt(actor,.003,.674+settle,.244,0,Math.PI/2,.94+.012*scan);
  actor.tool.rotateY(1.0);
  grip(actor,'Right',.108,.052,-.039,-.71,.23,-.12);
  grip(actor,'Left',-.098,.054,.107,-.70,-.20,.16);
}

function applySocialGaze(actor, context) {
  if (!context.gazeAt || !Number.isFinite(context.x) || !Number.isFinite(context.z)) return;
  const dx = context.gazeAt.x - context.x;
  const dz = context.gazeAt.z - context.z;
  if (Math.hypot(dx, dz) < 0.08) return;
  const desired = Math.atan2(dx, dz);
  const facing = context.facing || 0;
  const yaw = MathUtils.clamp(Math.atan2(Math.sin(desired - facing), Math.cos(desired - facing)), -0.78, 0.78);
  const head = actor.bones.get('Head')?.bone;
  const neck = actor.bones.get('Neck')?.bone;
  if (neck) neck.rotation.y += yaw * 0.35;
  if (head) head.rotation.y += yaw * 0.65;
}

function setDownLoad(actor, t, context) {
  const { y, z, place, release } = carriedLoadOffset(context);
  const lowTarget = context.state === 'stockSpareLinen';
  const lean = place * (1 - release * 0.85);
  const breath = Math.sin(t * 1.4) * 0.008;
  plantStance(actor, -0.012 * lean, 0.02 + (lowTarget ? 0.065 : 0.04) * lean, 0.05 + (lowTarget ? 0.34 : 0.22) * lean, 0, 0.015 * lean);
  rotate(actor, 'Spine', 0.04 + (lowTarget ? 0.22 : 0.15) * lean + breath);
  rotate(actor, 'Chest', 0.02 + 0.06 * lean);
  rotate(actor, 'Neck', -0.04 * lean);
  rotate(actor, 'Head', 0.14 + 0.18 * lean, 0);
  // Keep both palms gripping the sides of the crate/linen bundle as it glides forward
  // onto the bench or trolley, then withdraw hands smoothly as the porter straightens up.
  const gripY = MathUtils.lerp(y + 0.09, 0.84, release);
  const gripZ = MathUtils.lerp(z, 0.22, release);
  const halfW = MathUtils.lerp(0.21, 0.18, release);
  for (const side of sides) {
    const s = side === 'Left' ? 1 : -1;
    reach(actor, side, s * halfW, gripY, gripZ, -1.10 + 0.25 * release, -s * 0.18, s * 0.12);
  }
}

// Folded Juniper House bistro menu card held by solo seated diners while awaiting service.
let menuCardTemplate = null;
function getMenuCard() {
  if (!menuCardTemplate) {
    const g = new T.Group();
    g.name = 'bistro-menu-card';
    const coverMat = new T.MeshStandardMaterial({ color: '#29493f', roughness: 0.72, metalness: 0.04 });
    const pageMat = new T.MeshStandardMaterial({ color: '#f3ebd8', roughness: 0.9 });
    const trimMat = new T.MeshStandardMaterial({ color: '#c7a461', roughness: 0.42, metalness: 0.45 });
    const leftCover = new T.Mesh(new T.BoxGeometry(0.115, 0.165, 0.005), coverMat);
    leftCover.position.set(-0.056, 0, 0.01);
    leftCover.rotation.y = 0.24;
    const rightCover = new T.Mesh(new T.BoxGeometry(0.115, 0.165, 0.005), coverMat);
    rightCover.position.set(0.056, 0, 0.01);
    rightCover.rotation.y = -0.24;
    const leftPage = new T.Mesh(new T.BoxGeometry(0.104, 0.152, 0.002), pageMat);
    leftPage.position.set(-0.054, 0, 0.006);
    leftPage.rotation.y = 0.24;
    const rightPage = new T.Mesh(new T.BoxGeometry(0.104, 0.152, 0.002), pageMat);
    rightPage.position.set(0.054, 0, 0.006);
    rightPage.rotation.y = -0.24;
    const spine = new T.Mesh(new T.BoxGeometry(0.008, 0.167, 0.008), trimMat);
    spine.position.set(0, 0, 0.023);
    g.add(leftCover, rightCover, leftPage, rightPage, spine);
    menuCardTemplate = g;
  }
  return menuCardTemplate.clone();
}

function tableWaiting(actor, t, context) {
  const u = actor.variation;
  const breath = Math.sin(t * (1.1 + u * 0.25)) * 0.01;
  // 1. Seated with a companion across the table -> attentive conversation & gentle hand gestures.
  if (context.companion) {
    const speak = accent(cycle(t, 8.4), 0.7, 0.65, 2.2, 0.75);
    const nod = Math.sin(t * 2.4 + u * 6) * 0.035 * (1 - speak);
    rotate(actor, 'Spine', 0.12 + 0.03 * speak + breath, (u - 0.5) * 0.04);
    rotate(actor, 'Chest', 0.03 * speak, 0.05 * Math.sin(t * 0.7 + u * 5));
    rotate(actor, 'Neck', -0.02 + nod * 0.5);
    rotate(actor, 'Head', 0.04 + nod, 0.08 * Math.sin(t * 0.55 + u * 4));
    for (const side of sides) {
      const s = side === 'Left' ? 1 : -1;
      const gest = side === 'Right' ? speak * Math.sin(t * 3.1) * 0.08 : speak * 0.04;
      rotate(actor, side + 'Shoulder', 0, -0.01 * s, -s * 0.03);
      rotate(actor, side + 'Arm', -0.44 - gest, s * 0.10, s * 0.12);
      rotate(actor, side + 'ForeArm', -0.92 + gest * 1.1, s * 0.06);
      rotate(actor, side + 'Hand', 0.06 * speak, s * 0.08);
    }
    return;
  }
  // 2. Waiting for a friend -> relaxed table posture, glancing toward entrance & checking watch.
  if (/friend/i.test(context.activity || '')) {
    const checkWatch = accent(cycle(t, 13.5), 4.2, 0.7, 1.3, 0.8);
    const lookDoor = accent(cycle(t, 11.2), 0.8, 0.8, 2.1, 0.9);
    rotate(actor, 'Spine', 0.09 + breath, 0.04 * lookDoor);
    rotate(actor, 'Chest', 0.02 * checkWatch, 0.07 * lookDoor);
    rotate(actor, 'Neck', 0.06 * checkWatch, 0.14 * lookDoor);
    rotate(actor, 'Head', 0.18 * checkWatch + 0.04, 0.28 * lookDoor - 0.10 * checkWatch);
    rotate(actor, 'LeftArm', -0.34 - 0.24 * checkWatch, 0.14, 0.12);
    rotate(actor, 'LeftForeArm', -0.88 - 0.34 * checkWatch, 0.12);
    rotate(actor, 'LeftHand', -0.05, 0.15);
    rotate(actor, 'RightArm', -0.32, -0.08, -0.14);
    rotate(actor, 'RightForeArm', -0.82, -0.05);
    rotate(actor, 'RightHand', 0.02, -0.06);
    return;
  }
  // 3. Solo diner waiting for food -> browsing the folded Juniper House bistro menu card.
  let menu = actor.object.getObjectByName('bistro-menu-card');
  if (!menu) {
    menu = getMenuCard();
    actor.object.add(menu);
  }
  menu.visible = true;
  const lift = accent(cycle(t, 11.8), 1.4, 0.9, 4.8, 1.0);
  const scan = Math.sin(t * 0.85 + u * 6) * 0.055 * lift;
  rotate(actor, 'Spine', 0.09 + 0.03 * lift + breath, 0.015 * scan);
  rotate(actor, 'Chest', 0.02 * lift, 0.02 * scan);
  rotate(actor, 'Neck', 0.06 + 0.08 * lift);
  rotate(actor, 'Head', 0.26 + 0.14 * lift, scan);
  const my = 0.89 + 0.08 * lift;
  const mz = 0.31 + 0.05 * lift;
  menu.position.set(0, my, mz);
  menu.rotation.set(-0.32 - 0.14 * lift, scan * 0.6, 0);
  menu.updateMatrixWorld(true);
  for (const side of sides) {
    const s = side === 'Left' ? 1 : -1;
    reach(actor, side, s * 0.108, my - 0.02, mz + 0.01, -0.62, -s * 0.32, s * 0.18);
  }
}

// Forged steel mechanic wrench held by Maintenance Tech during mechanical & fixture inspections.
let wrenchTemplate = null;
function getMechanicWrench() {
  if (!wrenchTemplate) {
    const g = new T.Group();
    g.name = 'mechanic-wrench';
    const steel = new T.MeshStandardMaterial({ color: '#9ba4ac', roughness: 0.34, metalness: 0.78, flatShading: true });
    const gripMat = new T.MeshStandardMaterial({ color: '#c4512d', roughness: 0.72, metalness: 0.05, flatShading: true });
    const shaft = new T.Mesh(new T.BoxGeometry(0.022, 0.012, 0.21), steel);
    shaft.position.set(0, 0, 0.07);
    const sleeve = new T.Mesh(new T.BoxGeometry(0.027, 0.017, 0.095), gripMat);
    sleeve.position.set(0, 0, -0.005);
    const jawL = new T.Mesh(new T.BoxGeometry(0.014, 0.015, 0.044), steel);
    jawL.position.set(-0.016, 0, 0.19);
    jawL.rotation.y = 0.22;
    const jawR = new T.Mesh(new T.BoxGeometry(0.014, 0.015, 0.044), steel);
    jawR.position.set(0.016, 0, 0.19);
    jawR.rotation.y = -0.22;
    const collar = new T.Mesh(new T.BoxGeometry(0.044, 0.015, 0.024), steel);
    collar.position.set(0, 0, 0.168);
    g.add(shaft, sleeve, jawL, jawR, collar);
    wrenchTemplate = g;
  }
  return wrenchTemplate.clone();
}

function useWrenchAtStation(actor, t) {
  let wrench = actor.object.getObjectByName('mechanic-wrench');
  if (!wrench) {
    wrench = getMechanicWrench();
    actor.object.add(wrench);
  }
  wrench.visible = true;
  const turn = Math.sin(t * 2.4) * 0.42;
  const lean = 0.10 + 0.04 * Math.sin(t * 1.1);
  plantStance(actor, 0.012, 0.024, 0.14, 0.03, 0.01);
  rotate(actor, 'Spine', lean, 0.05);
  rotate(actor, 'Chest', 0.02, -0.04);
  rotate(actor, 'Neck', -0.05);
  rotate(actor, 'Head', 0.22, 0.04);
  const wy = 1.02 + actor.surfaceOffset;
  const wz = 0.40;
  wrench.position.set(-0.12, wy, wz);
  wrench.rotation.set(0.18, 0.12, turn);
  wrench.updateMatrixWorld(true);
  reach(actor, 'Right', -0.12, wy - 0.02, wz - 0.04, -0.82, 0.14, -0.25 + turn * 0.4);
  reach(actor, 'Left', 0.11, wy + 0.02, wz + 0.03, -0.68, -0.16, 0.20);
}

// Pocket leatherette server order pad & brass pen used while taking table orders or settling checks.
let orderPadTemplate = null;
function getOrderPad() {
  if (!orderPadTemplate) {
    const g = new T.Group();
    g.name = 'server-order-pad';
    const leather = new T.MeshStandardMaterial({ color: '#2b3b34', roughness: 0.72, flatShading: true });
    const paper = new T.MeshStandardMaterial({ color: '#f6f0e0', roughness: 0.92, flatShading: true });
    const brass = new T.MeshStandardMaterial({ color: '#c7a461', roughness: 0.36, metalness: 0.55, flatShading: true });
    const back = new T.Mesh(new T.BoxGeometry(0.11, 0.16, 0.010), leather);
    const sheet = new T.Mesh(new T.BoxGeometry(0.095, 0.145, 0.004), paper);
    sheet.position.set(0, 0, 0.007);
    const clip = new T.Mesh(new T.BoxGeometry(0.055, 0.014, 0.008), brass);
    clip.position.set(0, 0.072, 0.008);
    const pen = new T.Mesh(new T.CylinderGeometry(0.005, 0.004, 0.125, 6), brass);
    pen.name = 'OrderPen';
    pen.position.set(0.025, 0.015, 0.028);
    pen.rotation.set(0.95, 0, -0.45);
    g.add(back, sheet, clip, pen);
    orderPadTemplate = g;
  }
  return orderPadTemplate.clone();
}

function writeOrderAtTable(actor, t) {
  let pad = actor.object.getObjectByName('server-order-pad');
  if (!pad) {
    pad = getOrderPad();
    actor.object.add(pad);
  }
  pad.visible = true;
  const scribble = Math.sin(t * 7.2) * 0.016;
  const line = Math.sin(t * 1.9) * 0.012;
  // Step half a pace back from the chair rim and hold the order pad close to the chest
  // so the server never crowds a seated guest's shoulder while taking an order.
  plantStance(actor, 0.012, 0.018, -0.18, 0.02, 0.008);
  rotate(actor, 'Spine', 0.05, 0.03);
  rotate(actor, 'Chest', 0.02, -0.02);
  rotate(actor, 'Neck', -0.03);
  rotate(actor, 'Head', 0.14 + 0.05 * Math.sin(t * 1.4), 0.04 * Math.sin(t * 0.9));
  const py = 1.09 + actor.surfaceOffset;
  const pz = 0.08;
  pad.position.set(0.11, py, pz);
  pad.rotation.set(-0.68, 0.26, -0.08);
  pad.updateMatrixWorld(true);
  const pen = pad.getObjectByName('OrderPen');
  if (pen) pen.position.set(0.016 + scribble, 0.01 + line, 0.022);
  reach(actor, 'Left', 0.14, py - 0.03, pz - 0.01, -0.82, -0.18, 0.22);
  reach(actor, 'Right', 0.08 + scribble, py + 0.02 + line, pz + 0.01, -0.78, 0.28, -0.24);
}

function standChat(actor, t) {
  const u = actor.variation;
  const speak = accent(cycle(t, 7.6), 0.6, 0.55, 2.3, 0.7);
  const nod = Math.sin(t * 2.6 + u * 5) * 0.04 * (1 - speak);
  const shift = accent(cycle(t, 11.4), 1.4, 1.1, 2.8, 1.3) - 0.5;
  plantStance(actor, shift * 0.025, 0.018, 0.04 * speak, -shift * 0.025, 0.006);
  rotate(actor, 'Spine', 0.05 + 0.03 * speak, shift * 0.04);
  rotate(actor, 'Chest', 0.01, 0.04 * Math.sin(t * 0.7 + u * 4));
  rotate(actor, 'Neck', -0.02 + nod * 0.4);
  rotate(actor, 'Head', 0.04 + nod, 0.12 * Math.sin(t * 0.65 + u * 3));
  for (const side of sides) {
    const s = side === 'Left' ? 1 : -1;
    const gest = side === 'Right' ? speak * (0.28 + Math.sin(t * 3.4) * 0.12) : speak * 0.16;
    rotate(actor, side + 'Shoulder', 0, -0.012 * s, -s * 0.03);
    rotate(actor, side + 'Arm', -0.18 - gest, s * 0.09, s * 0.14);
    rotate(actor, side + 'ForeArm', -0.45 - gest * 1.15, s * 0.06);
    rotate(actor, side + 'Hand', 0.08 * speak, s * 0.10);
  }
}

export function characterMotion(actor,pose,seconds,context,make) {
  hideCraftProps(actor);
  const menuCard = actor.object.getObjectByName('bistro-menu-card');
  if (menuCard) menuCard.visible = false;
  const wrench = actor.object.getObjectByName('mechanic-wrench');
  if (wrench) wrench.visible = false;
  const orderPad = actor.object.getObjectByName('server-order-pad');
  if (orderPad) orderPad.visible = false;
  const id = context.id ?? actor.object.name;
  if (actor.motionId !== id) {
    actor.motionId = id;
    actor.variation = characterVariation(id);
    actor.stagger = actor.variation<.5 ? -.035 : .035;
  }
  const t = seconds + actor.variation*47;
  if (pose==='sleep') return restOnPillow(actor,context.station,make,t);
  if (reading(pose,context) && actor.tool?.name==='guest-reading-book') { readBook(actor,t); applySocialGaze(actor,context); return; }
  if (pose==='sit' && context.state==='atMeal' && context.station?.startsWith('table')) {
    if (context.tableVisit) {
      quiet(actor,t,true);
      attendToServer(actor,context,1,seconds);
      return;
    }
    tableWaiting(actor, t, context);
    applySocialGaze(actor, context);
    return;
  }
  if (pose==='carry' && context.state==='handoff') { offerTray(actor,t,false); applySocialGaze(actor,context); return; }
  if (pose==='carry' && (context.state==='setDownCrate' || context.state==='stockSpareLinen')) { setDownLoad(actor,t,context); applySocialGaze(actor,context); return; }
  if (pose==='idle' && context.state==='receivingTray') { offerTray(actor,t,true); applySocialGaze(actor,context); return; }
  if (pose==='idle' && (context.workMethod==='barChat' || context.workMethod==='chat' || context.state==='checkTable')) {
    standChat(actor, t);
    applySocialGaze(actor, context);
    return;
  }
  if (pose==='idle' || pose==='sit') { quiet(actor,t,pose==='sit'); applySocialGaze(actor,context); return; }
  if (pose==='carry') {
    const sway = Math.sin(t * 1.2) * 0.014;
    plantStance(actor, sway, 0.02, 0.03, -sway * 0.8, 0);
    rotate(actor, 'Spine', 0.03 + Math.sin(t * 1.1) * 0.01);
    applySocialGaze(actor, context);
    return;
  }
  if (pose!=='work') return;
  // Set both shoulders explicitly, so a random access sample equals continuous playback.
  rotate(actor,'RightShoulder',0,0,.012);rotate(actor,'LeftShoulder',0,0,-.024);
  if(actor.object.name==='housekeeping-attendant' && /room\d+Bed$/.test(context.station))return clean(actor,t,context.station);
  if(cuttingAtBench(actor.object.name,pose,context) && chopAtBench(actor,t,context,make))return;
  if(actor.object.name==='artisan-chef'){
    const act = context.activity || '';
    if(context.station==='prepBench'){
      if(context.state==='portionDish'){
        if(/coffee|tea|grinding|brewing/i.test(act) && brewAtBench(actor,t,context,make))return;
        if(/tart|berr/i.test(act) && fillTartAtBench(actor,t,context,make))return;
        if(/greens|trim/i.test(act) && dressGreensAtBench(actor,t,context,make))return;
        if(/fish|nigiri/i.test(act) && shapeNigiriAtBench(actor,t))return;
        if(/slic|bread/i.test(act) && layerSandwichAtBench(actor,t))return;
      }
      if(context.state==='portionBatch' && /rice|shallow/i.test(act) && seasonRiceAtBench(actor,t,context,make))return;
    }
    if(context.station==='kitchen'){
      if(context.workMethod==='oven' && loadOvenAtRange(actor,t,context,make))return;
      if(context.workMethod==='stockpot' && setStockpotAtRange(actor,t,context,make))return;
    }
    if(context.station==='passShelf' && context.state==='dressPlate' && plateAtPass(actor,t,context,make))return;
  }
  if(actor.object.name==='lounge-mixologist-bartender' && atToolStation(actor.object.name,context.station)){
    if(context.workMethod==='winePrep' && openWineAtBar(actor,t,context,make)){ applySocialGaze(actor,context); return; }
    if(context.workMethod==='pour' && pourWineAtBar(actor,t,context,make)){ applySocialGaze(actor,context); return; }
    if(context.workMethod==='measure' && measureFizzAtBar(actor,t,context,make)){ applySocialGaze(actor,context); return; }
    if((context.state==='wipeTable' || context.workMethod==='polishGlass') && wipeBarStation(actor,t,context,make)){ applySocialGaze(actor,context); return; }
  }
  if(['oven','stockpot','pour','winePrep','polishGlass'].includes(context.workMethod) || (actor.object.name==='lounge-mixologist-bartender' && context.state==='wipeTable')){
    handleAtStation(actor,t,context); applySocialGaze(actor,context); return;
  }
  if(actor.object.name==='formal-dining-waiter' && (context.state==='takeOrder' || context.state==='collectCheck' || context.workMethod==='orderPad')){
    writeOrderAtTable(actor,t);
    applySocialGaze(actor,context);
    return;
  }
  if(actor.object.name==='facility-maintenance-tech'){
    if(context.workMethod==='wrench'){ useWrenchAtStation(actor,t); applySocialGaze(actor,context); return; }
    if(context.state==='atHatch' || context.workMethod==='clipboard'){ receive(actor,t); applySocialGaze(actor,context); return; }
  }
  if(atToolStation(actor.object.name,context.station)){
    switch(actor.object.name){
      case 'artisan-chef': cook(actor,t,context,make); break;
      case 'lounge-mixologist-bartender': mix(actor,t); break;
      case 'front-desk-receptionist': checkIn(actor,t); break;
      case 'hotel-bellhop-porter': receive(actor,t); break;
    }
    applySocialGaze(actor,context);
    return;
  }
  handleAtStation(actor,t,context);
  applySocialGaze(actor,context);
}
