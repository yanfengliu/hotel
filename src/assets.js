import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';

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
  const entry = (await getCatalog()).models[id];
  if (!entry) throw new Error('Unknown hotel model: ' + id);
  const response = await fetch(base + id + '.glb.gz');
  if (!response.ok) throw new Error('Cannot load ' + entry.title + ' (' + response.status + ')');
  const bytes = await response.arrayBuffer();
  // Static hosts may supply Content-Encoding: gzip and decompress the response themselves.
  const raw = new Uint8Array(bytes);
  const binary = raw[0] === 0x1f && raw[1] === 0x8b
    ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : bytes;
  const gltf = await loader.parseAsync(binary, '');
  gltf.scene.traverse(child => {
    if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; }
  });
  templates.set(id, { scene: gltf.scene, clips: gltf.animations, entry });
}

export async function loadModels(ids, onProgress) {
  const unique = [...new Set(ids)];
  let loaded = 0;
  await Promise.all(unique.map(async id => {
    if (!templates.has(id)) {
      if (!requests.has(id)) requests.set(id, fetchModel(id).finally(() => requests.delete(id)));
      await requests.get(id);
    }
    onProgress?.({ id, loaded: ++loaded, total: unique.length });
  }));
}

export function modelDimensions(id) {
  const template = templates.get(id);
  if (!template) throw new Error('Model must be preloaded: ' + id);
  const [low, high] = template.entry.bounds;
  return { width: high[0] - low[0], height: high[1] - low[1], depth: high[2] - low[2] };
}

export function makeModel(id, size = {}) {
  const template = templates.get(id);
  if (!template) throw new Error('Model must be preloaded: ' + id);
  const { entry, scene, clips } = template;
  const dimensions = modelDimensions(id);
  const specified = ['width','height','depth'].find(key => size[key] !== undefined);
  const uniform = specified ? size[specified] / dimensions[specified] : 1;
  const scale = new T.Vector3(
    size.width === undefined ? uniform : size.width / dimensions.width,
    size.height === undefined ? uniform : size.height / dimensions.height,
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
    actors.set(object, { pivot, bones, mixer, actions: new Map(clips.map(clip => [clip.name, mixer.clipAction(clip)])),
      pose: '', walkGround: entry.walkGround, height: dimensions.height * scale.y, depth: dimensions.depth * scale.z });
  }
  return object;
}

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

function rotate(actor, joint, x, y = 0, z = 0) {
  const item = actor.bones.get(joint);
  if (item) item.bone.rotation.set(x, y, z);
}

// The parent object stays at the agent's foot marker. Seated knees point toward +Z,
// and a sleeping figure faces up with its length centered over the mattress marker.
export function poseModel(object, pose = 'idle', seconds = 0) {
  const actor = actors.get(object);
  if (!actor) return;
  const walking = pose === 'walk' || pose === 'walk-carry';
  if (actor.pose !== pose) {
    actor.mixer.stopAllAction();
    for (const { bone, p, q } of actor.bones.values()) { bone.position.copy(p); bone.quaternion.copy(q); }
    actor.pivot.rotation.set(0, 0, 0);
    actor.pivot.position.set(0, 0, 0);
    const dish = actor.bones.get('ServingTray');
    if (dish) dish.bone.scale.setScalar(pose === 'carry' || pose === 'walk-carry' ? 1 : 0);
    actor.pose = pose;
    if (walking || pose === 'idle') actor.actions.get(walking ? 'Walk' : 'Idle')?.reset().play();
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
    }
    if (pose === 'sleep') {
      actor.pivot.rotation.x = -Math.PI / 2;
      actor.pivot.position.set(0, actor.depth * 0.5, actor.height * 0.48);
    }
  }
  if (walking || pose === 'idle') actor.mixer.setTime(seconds);
  if (walking) {
    const samples = actor.walkGround;
    const duration = actor.actions.get('Walk').getClip().duration;
    const frame = T.MathUtils.euclideanModulo(seconds / duration, 1) * samples.length;
    const low = Math.floor(frame);
    actor.pivot.position.y = T.MathUtils.lerp(samples[low], samples[(low + 1) % samples.length], frame - low) * actor.pivot.scale.y;
  }
  if (pose === 'carry' || pose === 'walk-carry' || pose === 'work') {
    for (const [i, side] of ['Left','Right'].entries()) {
      const reach = pose === 'work' ? 0.22 * Math.sin(seconds * 2.8 + i * 2.5) : 0;
      rotate(actor, side + 'Arm', -0.37 - reach);
      rotate(actor, side + 'ForeArm', -0.98 + reach);
      if (side === 'Right' && actor.bones.has('ServingTray')) rotate(actor, 'RightHand', 1.35);
    }
    rotate(actor, 'Head', 0.08, Math.sin(seconds * 0.9) * 0.08);
  }
}
