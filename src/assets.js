import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { atToolStation, characterMotion, reading, workTools, worktopOffset } from './character-motion.js';
import { plantFeet, rotate, seatFeet, sides, toolAt } from './character-pose.js';
import { finishDiningTable } from './dining-finishes.js';
import { applyRoomFinish } from './suite-finishes.js';
import { updateStaffBreak } from './staff-break-props.js';
import { updateServerSetting } from './server-setting.js';
import { updateDining } from './dining-setting.js';
import { groundHeight } from './actor-floor.js';
import { guideCart } from './bell-cart-view.js';
import { holdHandlebar } from './commuter-bikes.js';
import { finishModel } from './model-finishes.js';
export { actorPose } from './character-motion.js';

const base = (import.meta.env?.BASE_URL ?? './') + 'models/';
const loader = new GLTFLoader();
const templates = new Map();
const requests = new Map();
const actors = new WeakMap();
let catalogRequest;

function getCatalog() {
  catalogRequest ??= fetch(base + 'catalog.json').then(response => {
    if (!response.ok) throw new Error('Cannot load hotel model catalog (' + response.status + ')');
    return response.json();
  }).catch(error => { catalogRequest = undefined; throw error; });
  return catalogRequest;
}

async function fetchModel(id) {
  // Start downloading the GLB immediately in parallel with catalog.json so
  // network fetches overlap with synchronous architecture & lighting setup.
  const responsePromise = fetch(base + id + '.glb.gz');
  const [catalog, response] = await Promise.all([getCatalog(), responsePromise]);
  const entry = catalog.models[id];
  if (!entry) throw new Error('Unknown hotel model: ' + id);
  if (!response.ok) throw new Error('Cannot load ' + entry.title + ' (' + response.status + ')');
  const bytes = await response.arrayBuffer();
  // Static hosts may supply Content-Encoding: gzip and decompress the response themselves.
  const raw = new Uint8Array(bytes);
  const binary = raw[0] === 0x1f && raw[1] === 0x8b
    ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : bytes;
  const gltf = await loader.parseAsync(binary, '');
  gltf.scene.traverse(child => {
    if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; finishModel(id,child); }
  });
  templates.set(id, { scene: gltf.scene, clips: gltf.animations, entry });
}

const extraTools = {
  'artisan-chef': [
    'chef-knife', 'culinary-spoon', 'milk-steaming-pitcher-4757b5',
    'serving-tray-a1cf27', 'breakfast-cup', 'water-carafe-6f1774', 'camp-dutch-oven-843dda',
  ],
  'lounge-mixologist-bartender': [
    'wine-bottle-75a822', 'stemmed-wine-glass-a4f002', 'water-carafe-6f1774',
  ],
};

export async function loadModels(ids, onProgress) {
  const unique = [...new Set(Array.from(ids).flatMap(id => [
    id,
    ...(workTools[id] ? [workTools[id][0]] : []),
    ...(extraTools[id] ?? []),
  ]))];
  let loaded = 0;
  await Promise.all(unique.map(async id => {
    if (!templates.has(id)) {
      if (!requests.has(id)) requests.set(id, fetchModel(id).finally(() => requests.delete(id)));
      await requests.get(id);
    }
    onProgress?.({ id, loaded: ++loaded, total: unique.length });
  }));
}

export function hasModel(id) {
  return templates.has(id);
}

export function modelDimensions(id) {
  const template = templates.get(id);
  if (!template) throw new Error('Model must be preloaded: ' + id);
  const [low, high] = template.entry.bounds;
  return { width: high[0] - low[0], height: high[1] - low[1], depth: high[2] - low[2] };
}

// The fitted pivot is independent of the model's pose in the world.
export function fittedDimensions(object) {
  const {width,height,depth}=modelDimensions(object.userData.modelId);
  const {scale}=object.children[0];
  return {width:width*scale.x,height:height*scale.y,depth:depth*scale.z};
}

// Batch repeated static furnishings of the same catalog model into InstancedMeshes,
// cutting draw calls and scene-graph traversal dramatically with identical transforms.
export function makeInstancedProps(id, placements, castShadow = true) {
  const template = templates.get(id);
  if (!template) throw new Error('Model must be preloaded: ' + id);
  const { entry, scene } = template;
  const dimensions = modelDimensions(id);
  const [low, high] = entry.bounds;
  const offsetX = -(high[0] + low[0]) / 2, offsetY = -low[1], offsetZ = -(high[2] + low[2]) / 2;

  scene.updateMatrixWorld(true);
  const parts = [];
  scene.traverse(child => {
    if (child.isMesh) parts.push({ geometry: child.geometry, material: child.material, local: child.matrixWorld.clone() });
  });

  const group = new T.Group();
  group.name = 'Instanced · ' + id;
  const outer = new T.Matrix4(), center = new T.Matrix4().makeTranslation(offsetX, offsetY, offsetZ);
  const quat = new T.Quaternion(), pos = new T.Vector3(), scl = new T.Vector3(), euler = new T.Euler();
  const baseMat = new T.Matrix4(), finalMat = new T.Matrix4();

  for (const part of parts) {
    const inst = new T.InstancedMesh(part.geometry, part.material, placements.length);
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      const specified = ['width', 'height', 'depth'].find(key => p[key] !== undefined);
      const uniform = specified ? p[specified] / dimensions[specified] : 1;
      scl.set(
        p.width === undefined ? uniform : p.width / dimensions.width,
        p.height === undefined ? uniform : p.height / dimensions.height,
        p.depth === undefined ? uniform : p.depth / dimensions.depth,
      );
      pos.set(p.x, p.y || 0.032, p.z);
      quat.setFromEuler(euler.set(0, p.ry || 0, 0));
      outer.compose(pos, quat, scl);
      baseMat.multiplyMatrices(outer, center);
      finalMat.multiplyMatrices(baseMat, part.local);
      inst.setMatrixAt(i, finalMat);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }
  return group;
}

export function makeModel(id, size = {}) {
  const template = templates.get(id);
  if (!template) throw new Error('Model must be preloaded: ' + id);
  const { entry, scene, clips } = template;
  const dimensions = modelDimensions(id);
  const specified = ['width','height','depth'].find(key => size[key] !== undefined);
  // A person's height is measured to the crown. Hats and toques add height above it.
  const fit = entry.bodyHeight ? { ...dimensions, height: entry.bodyHeight } : dimensions;
  const uniform = specified ? size[specified] / fit[specified] : 1;
  const scale = new T.Vector3(
    size.width === undefined ? uniform : size.width / dimensions.width,
    size.height === undefined ? uniform : size.height / fit.height,
    size.depth === undefined ? uniform : size.depth / dimensions.depth,
  );
  const content = entry.joints ? cloneRig(scene) : scene.clone(true);
  const [low, high] = entry.bounds;
  content.position.set(-(high[0] + low[0]) / 2, -low[1], -(high[2] + low[2]) / 2);
  const pivot = new T.Group();
  pivot.scale.copy(scale);
  pivot.add(content);
  const object = new T.Group();
  object.name = id;
  object.userData.modelId = id;
  object.add(pivot);
  if (entry.joints) {
    const bones = new Map();
    content.traverse(child => {
      if (child.isBone) bones.set(child.name, { bone: child, q: child.quaternion.clone(), p: child.position.clone() });
      if (child.isSkinnedMesh) child.frustumCulled = false;
    });
    const mixer = new T.AnimationMixer(content);
    const feet = Object.fromEntries(sides.map(side => [side,bones.get(side+'Foot').bone.getWorldPosition(new T.Vector3())]));
    const kit = workTools[id];
    const tool = kit ? makeModel(kit[0],{height:kit[1]}) : null;
    if (tool) { tool.visible=false; object.add(tool); }
    actors.set(object, { object, pivot, bones, mixer, feet, tool, actions: new Map(clips.map(clip => [clip.name, mixer.clipAction(clip)])),
      pose: '', walkGround: entry.walkGround, height: fit.height * scale.y, depth: dimensions.depth * scale.z });
  }
  applyRoomFinish(object,size);
  if(size.table)finishDiningTable(object,size.table);
  return object;
}
makeModel.has = hasModel;

// Each rig clone owns its skeleton and bone texture. Meshes and materials are shared
// with the catalog template and must stay valid for the next guest.
export function releaseModel(object) {
  object.removeFromParent();
  const actor = actors.get(object);
  if (!actor) return;
  actor.mixer.stopAllAction();
  actor.mixer.uncacheRoot(actor.mixer.getRoot());
  const skeletons = new Set();
  object.traverse(child => {
    if (child.isSkinnedMesh) skeletons.add(child.skeleton);
  });
  for (const skeleton of skeletons) skeleton.dispose();
  actors.delete(object);
}

// The parent object stays at the agent's foot marker. Seated knees point toward +Z,
// and a sleeping figure faces up with its length centered over the mattress marker.
// An optional live presentation clock eases a new standing pose in from the last
// frame. Scrubbers and shift jumps omit it and get the exact pose at that instant.
export function poseModel(object, pose = 'idle', seconds = 0, context = {}, liveClock) {
  const actor = actors.get(object);
  if (!actor) return;
  const walking = pose === 'walk' || pose === 'walk-carry';
  if (liveClock===undefined) actor.transition=null;
  if (actor.pose !== pose) {
    const standing = pose==='idle' || pose==='work';
    if (standing && actor.pose && !['sleep','sit'].includes(actor.pose) && liveClock!==undefined) {
      const upper = [...actor.bones.entries()].filter(([name])=>!/(Leg|Foot|Tray)$/.test(name));
      actor.transition = { start:liveClock, joints:upper.map(([name,item])=>[name,item.bone.quaternion.clone()]),
        hips:actor.bones.get('Hips').bone.position.clone(), tool:actor.tool?.visible ?
          {p:actor.tool.position.clone(),q:actor.tool.quaternion.clone()} : null };
    } else actor.transition=null;
    actor.mixer.stopAllAction();
    for (const { bone, p, q } of actor.bones.values()) { bone.position.copy(p); bone.quaternion.copy(q); }
    actor.pivot.rotation.set(0, 0, 0);
    actor.pivot.position.set(0, 0, 0);
    const dish = actor.bones.get('ServingTray');
    if (dish) dish.bone.scale.setScalar(pose === 'carry' || pose === 'walk-carry' ? 1 : 0);
    actor.bones.get('TravelPack')?.bone.scale.setScalar(pose === 'sit' || pose === 'sleep' ? 0 : 1);
    actor.bones.get('ResortHat')?.bone.scale.setScalar(pose === 'sleep' ? 0 : 1);
    actor.pose = pose;
    actor.seatFootKey = null;
    if (walking) actor.actions.get('Walk')?.reset().play();
    if (pose === 'sit') {
      const hips = actor.bones.get('Hips').bone;
      const thigh = actor.bones.get('LeftLeg').p.y;
      hips.position.y += thigh * (1 - Math.cos(1.42));
      for (const side of ['Left','Right']) {
        rotate(actor, side + 'UpLeg', -1.42);
        rotate(actor, side + 'Leg', 1.42);
        rotate(actor, side + 'Arm', -0.22);
        rotate(actor, side + 'ForeArm', -0.75);
      }
      rotate(actor, 'Spine', 0.09);
      actor.seatedFeet=Object.fromEntries(sides.map(side=>[side,
        object.worldToLocal(actor.bones.get(side+'Foot').bone.getWorldPosition(new T.Vector3()))]));
    }
    if (pose === 'sleep') {
      actor.pivot.rotation.x = -Math.PI / 2;
      actor.pivot.position.set(0, actor.depth * 0.5, actor.height * 0.48);
    }
  }
  if (walking) actor.mixer.setTime(seconds);
  if (walking) {
    const samples = actor.walkGround;
    const duration = actor.actions.get('Walk').getClip().duration;
    const frame = T.MathUtils.euclideanModulo(seconds / duration, 1) * samples.length;
    const low = Math.floor(frame);
    actor.pivot.position.y = T.MathUtils.lerp(samples[low], samples[(low + 1) % samples.length], frame - low) * actor.pivot.scale.y;
  }
  if (pose==='sit' && !context.y && Number.isFinite(context.x) && Number.isFinite(context.z)) {
    const h = groundHeight(context.x,context.z)-.04;
    const key = (context.station ?? '') + '|' + Math.round(h * 10000);
    if (actor.seatFootKey !== key) {
      actor.seatFootKey = key;
      seatFeet(actor, h);
    }
  }
  if (actor.tool) {
    const atRange = context.station==='kitchen', atBar = context.station==='bar';
    const noPrimaryTool = ['oven','stockpot','pour','winePrep','polishGlass','wrench','barChat','chat'].includes(context.workMethod) || context.state==='wipeTable';
    const techClipboard = actor.object.name==='facility-maintenance-tech' && pose==='work' && (context.state==='atHatch' || context.workMethod==='clipboard');
    actor.tool.visible = actor.tool.name==='guest-reading-book' ? reading(pose,context) :
      techClipboard || (atToolStation(actor.object.name,context.station) && !noPrimaryTool && (pose==='work' || (pose==='idle' && (atRange || atBar))));
  }
  actor.surfaceOffset=(pose==='work' || pose==='idle') ? worktopOffset(context) : 0;
  if (actor.tool?.visible && pose==='idle' && context.station==='kitchen') toolAt(actor,-.120,.901+actor.surfaceOffset,.826,-Math.PI/2);
  if (actor.tool?.visible && pose==='idle' && context.station==='bar') toolAt(actor,-.075,.655+actor.surfaceOffset,.473,-.28);
  if (pose === 'carry' || pose === 'walk-carry') {
    if (context.cart) {
      rotate(actor, 'Spine',context.bellCart==='loaded'?-.03:.06);
      rotate(actor, 'Head', 0.04, Math.sin(seconds * 0.8) * 0.06);
    } else {
      for (const side of sides) {
        rotate(actor, side + 'Arm', -0.37);
        rotate(actor, side + 'ForeArm', -0.98);
        if (side === 'Right' && actor.bones.has('ServingTray')) rotate(actor, 'RightHand', 1.35);
      }
      rotate(actor, 'Head', 0.08, Math.sin(seconds * 0.9) * 0.08);
    }
  }
  characterMotion(actor,pose,seconds,context,makeModel);
  if(context.cart && (pose==='carry'||pose==='walk-carry'))guideCart(actor,context);
  if(context.walkingBike)holdHandlebar(actor,context);
  updateServerSetting(actor,pose,context,makeModel);
  updateDining(actor,pose,seconds,context,makeModel);
  updateStaffBreak(actor,pose,seconds,context,makeModel);
  if(context.state==='handingOver' && actor.tool) actor.tool.visible=false;
  if (actor.transition) {
    const {start,joints,hips,tool} = actor.transition;
    const weight=T.MathUtils.smootherstep(liveClock-start,0,.58);
    if (weight===1) {actor.transition=null;return;}
    for (const [name,previous] of joints) actor.bones.get(name).bone.quaternion.slerp(previous,1-weight);
    actor.bones.get('Hips').bone.position.lerp(hips,1-weight);
    plantFeet(actor);
    if (tool && actor.tool.visible) {
      actor.tool.position.lerp(tool.p,1-weight);
      actor.tool.quaternion.slerp(tool.q,1-weight);
    }
  }
}
