import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { finishServing, prepareDiningGeometry } from './culinary-finishes.mjs';
import { diningParts } from './dining-parts.mjs';
import { gzipSync } from 'node:zlib';
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

export const REVISION = 'b0c29beb6b70b7bd449b474a3a93c703f7339ad7';
const ids = `
  freestanding-soaking-tub modern-canopy-bed folding-luggage-rack modern-writing-desk arched-floor-mirror brass-arc-floor-lamp tufted-foot-bench compact-minibar-fridge
  upholstered-king-bed panel-twin-bed fluted-nightstand-lamp open-wardrobe-closet
  walk-in-rain-shower folded-linen-bundle modern-bidet-toilet double-marble-vanity curved-reception-desk concierge-key-cabinet
  curved-velvet-sofa travertine-coffee-table fluted-palm-planter brass-bellman-cart
  fluted-cocktail-bar-counter velvet-brass-bar-stool architectural-wine-cabinet
  wrought-iron-bistro-table folding-teak-bistro-chair chafing-buffet-counter silver-room-service-cloche
  commercial-front-load-washer hotel-linen-trolley rolling-laundry-hamper room-service-trolley
  cast-iron-gas-range retro-refrigerator slatted-teak-garden-bench mediterranean-olive-urn
  japanese-maple-planter parcel-delivery-van executive-shuttle-minibus vintage-roadster-coupe detachable-supply-crate
  front-desk-receptionist hotel-bellhop-porter housekeeping-attendant facility-maintenance-tech
  formal-dining-waiter lounge-mixologist-bartender artisan-chef summer-resort-vacationer
  formal-evening-gala-guest luxury-first-class-guest business-flyer backpacker-traveller
`.trim().split(/\s+/).sort();

const parts = {
  ...diningParts,
  'chef-skillet': { model:'induction-chef-island', node:'PotRackHook', title:'Copper Skillet', tags:['cookware','kitchen','skillet'] },
  'cocktail-shaker': { model:'lounge-mixologist-bartender', node:'CocktailShaker', title:'Cobbler Cocktail Shaker', tags:['bar','shaker'] },
  'room-key-folio': { model:'front-desk-receptionist', node:'RoomKeyFolio', title:'Room Key Folio', tags:['folio','reception'] },
  'receiving-ledger': { model:'chief-concierge', node:'ConciergeLedger', title:'Receiving Ledger', tags:['ledger','paper','service'] },
  'guest-reading-book': { model:'archivist-librarian', node:'ArchivistLedger', title:'Open Clothbound Book', tags:['book','leisure','reading'] },
  'detachable-supply-crate': { model: 'desert-hover-skiff', node: 'CargoCrate', title: 'Strapped Supply Crate', tags: ['cargo', 'crate', 'supply', 'logistics', 'detachable'] },
  'folded-linen-bundle': { model: 'rolling-laundry-hamper', node: 'LinenBundle', title: 'Folded Linen Bundle', tags: ['linen', 'laundry', 'housekeeping', 'detachable'] },
};

// Each role keeps its catalog wardrobe colors. Proportion is the Foundry recipe’s shoulder-to-height scale.
const uniforms = {
  reception: 'staff service lobby front-desk receptionist jacket uniform',
  porter: 'staff service lobby porter bellhop cap jacket uniform',
  housekeeping: 'staff service housekeeping cleaning apron uniform',
  maintenance: 'staff service maintenance technician cap uniform',
  dining: 'staff service restaurant dining waiter apron serving-tray cloche uniform',
  bar: 'staff service restaurant bar bartender apron waistcoat bow-tie uniform',
  chef: 'staff service restaurant kitchen chef culinary jacket neckerchief toque uniform',
  resort: 'guest traveler resort summer vacation sun-hat casual',
  evening: 'guest formal evening gala skirt shawl',
  leisure: 'guest leisure lounge jacket',
  business: 'guest traveler business suit jacket',
  travel: 'guest traveler backpacker backpack travel casual',
};
const castVariation = 'hotel-cast';
const cast = {
  'front-desk-receptionist': ['reception', 'umber', 'bun', 0.97],
  'hotel-bellhop-porter': ['porter', 'sienna', 'crop', 1.05],
  'housekeeping-attendant': ['housekeeping', 'ebony', 'bun', 1.02],
  'facility-maintenance-tech': ['maintenance', 'peach', 'silver', 1.1],
  'formal-dining-waiter': ['dining', 'olive', 'crop', 0.97],
  'lounge-mixologist-bartender': ['bar', 'sienna', 'curls', 1.06],
  'artisan-chef': ['chef', 'umber', 'crop', 1.11],
  'summer-resort-vacationer': ['resort', 'olive', 'curls', 0.99],
  'formal-evening-gala-guest': ['evening', 'ebony', 'bob', 0.95],
  'luxury-first-class-guest': ['leisure', 'peach', 'silver', 1.06],
  'business-flyer': ['business', 'sienna', 'bun', 1],
  'backpacker-traveller': ['travel', 'umber', 'bob', 1.04],
};

class BinaryReader {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(bytes => {
      this.result = bytes;
      this.onloadend?.();
    });
  }
}

function flattenedModel(source) {
  source.updateMatrixWorld(true);
  let sourceSkin;
  source.traverse(object => { if (object.isSkinnedMesh) sourceSkin = object; });
  const bones = [...(sourceSkin?.skeleton.bones ?? [])];
  // Separately authored rigid accessories can be put away during a shift
  // without another draw call or affecting the rest of the guest's clothing.
  if (sourceSkin) for (const name of ['ServingTray', 'TravelPack', 'ResortHat']) {
    const accessory = source.getObjectByName(name);
    if (accessory) bones.push(accessory);
  }
  const boneIndex = new Map(bones.map((bone, index) => [bone, index]));
  const position = [], normal = [], color = [], joints = [], weights = [];
  const opaque = [], glass = [];
  const point = new T.Vector3(), direction = new T.Vector3(), pigment = new T.Color();
  const normalMatrix = new T.Matrix3(), transform = new T.Matrix4(), instance = new T.Matrix4();
  let originalTriangles = 0, crown = -Infinity;

  function append(mesh, matrix, instanceTint) {
    const geometry = mesh.geometry;
    const attr = geometry.attributes;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const groups = Array.isArray(mesh.material) && geometry.groups.length ? geometry.groups
      : [{ start: 0, count: geometry.index?.count ?? attr.position.count, materialIndex: 0 }];
    let attached = mesh.parent;
    while (attached && !boneIndex.has(attached)) attached = attached.parent;
    normalMatrix.getNormalMatrix(matrix);
    for (const group of groups) {
      const material = materials[group.materialIndex ?? 0];
      if (!material.visible || material.opacity <= 0) continue;
      const indices = material.transparent && material.opacity < 0.8 ? glass : opaque;
      const remap = new Map();
      for (let i = group.start; i < group.start + group.count; i++) {
        const sourceIndex = geometry.index ? geometry.index.getX(i) : i;
        let index = remap.get(sourceIndex);
        if (index === undefined) {
          index = position.length / 3;
          remap.set(sourceIndex, index);
          point.fromBufferAttribute(attr.position, sourceIndex).applyMatrix4(matrix);
          direction.fromBufferAttribute(attr.normal, sourceIndex).applyNormalMatrix(normalMatrix);
          position.push(point.x, point.y, point.z);
          if (sourceSkin && material.name === 'Skin') crown = Math.max(crown, point.y);
          normal.push(direction.x, direction.y, direction.z);
          pigment.copy(material.color);
          if (material.vertexColors && attr.color) pigment.multiply(new T.Color().fromBufferAttribute(attr.color, sourceIndex));
          if (instanceTint) pigment.multiply(instanceTint);
          color.push(...pigment.toArray().map(value => Math.round(T.MathUtils.clamp(value, 0, 1) * 65535)));
          if (sourceSkin) {
            if (mesh.isSkinnedMesh) {
              for (let k = 0; k < 4; k++) {
                joints.push(attr.skinIndex.getComponent(sourceIndex, k));
                weights.push(attr.skinWeight.getComponent(sourceIndex, k));
              }
            } else {
              assert.ok(attached, 'Character accessory is missing an owning joint');
              joints.push(boneIndex.get(attached), 0, 0, 0);
              weights.push(1, 0, 0, 0);
            }
          }
        }
        indices.push(index);
      }
      originalTriangles += group.count / 3;
    }
  }
  source.traverseVisible(mesh => {
    if (!mesh.isMesh) return;
    if (mesh.isInstancedMesh) {
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, instance);
        let tint;
        if (mesh.instanceColor) { tint = new T.Color(); mesh.getColorAt(i, tint); }
        append(mesh, transform.multiplyMatrices(mesh.matrixWorld, instance), tint);
      }
    } else append(mesh, mesh.matrixWorld, null);
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new T.Uint16BufferAttribute(color, 3, true));
  geometry.setIndex([...opaque, ...glass]);
  // The service-character references share a single matte, nonmetallic vertex-color finish.
  const finish = sourceSkin ? { name: 'Matte cloth and skin', roughness: .85, metalness: 0 }
    : { name: 'Foundry finishes', roughness: .76, metalness: .08 };
  const solid = new T.MeshStandardMaterial({ ...finish, vertexColors: true });
  const transparent = new T.MeshStandardMaterial({ name: 'Glazing', vertexColors: true, transparent: true, opacity: 0.46, roughness: 0.22, depthWrite: false });
  const material = glass.length ? [solid, transparent] : solid;
  if (glass.length) {
    geometry.addGroup(0, opaque.length, 0);
    geometry.addGroup(opaque.length, glass.length, 1);
  }

  const root = new T.Group();
  let mesh;
  if (bones.length) {
    geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4));
    geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
    mesh = new T.SkinnedMesh(geometry, material);
    const copies = bones.map(b => { const joint = new T.Bone(); joint.name = b.name; return joint; });
    bones.forEach((b, i) => {
      const parent = boneIndex.get(b.parent);
      if (parent === undefined) {
        b.matrixWorld.decompose(copies[i].position, copies[i].quaternion, copies[i].scale);
        mesh.add(copies[i]);
      } else {
        copies[i].position.copy(b.position);
        copies[i].quaternion.copy(b.quaternion);
        copies[i].scale.copy(b.scale);
        copies[parent].add(copies[i]);
      }
    });
    mesh.updateMatrixWorld(true);
    mesh.bind(new T.Skeleton(copies));
  } else mesh = new T.Mesh(geometry, material);
  mesh.name = 'Model';
  root.add(mesh);
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  const box = new T.Box3().setFromObject(source, true);
  assert.ok(bounds.min.distanceTo(box.min) < 0.002 && bounds.max.distanceTo(box.max) < 0.002,
    'Optimized geometry must reproduce source bounds');
  assert.equal(geometry.index.count / 3, originalTriangles);
  const bodyHeight = sourceSkin ? crown - bounds.min.y : undefined;
  if (sourceSkin) assert.ok(bodyHeight > 0 && Number.isFinite(bodyHeight), 'Missing anatomical crown');
  return { root, bounds, triangles: originalTriangles, joints: bones.length, bodyHeight };
}

// Sample the source walk cycle so the supporting foot stays on the floor at hotel scale.
function contactOffsets(root, clip, floor) {
  const mixer = new T.AnimationMixer(root);
  mixer.clipAction(clip).play();
  const offsets = Array.from({ length: 32 }, (_, i) => {
    mixer.setTime(clip.duration * i / 32);
    root.updateMatrixWorld(true);
    return Math.round((floor - new T.Box3().setFromObject(root, true).min.y) * 1e5) / 1e5;
  });
  mixer.stopAllAction();
  root.updateMatrixWorld(true);
  return offsets;
}

export async function bakeModels(source, output) {
  globalThis.FileReader ??= BinaryReader;
  const sdk = name => pathToFileURL(join(source, 'dist', 'sdk', name + '.js')).href;
  const { catalog, createAsset, registerPack, resolveVariationRecipe } = await import(sdk('core'));
  const loaded = new Set();
  const records = {};
  await mkdir(output, { recursive: true });
  for (const id of [...new Set([...ids, ...Object.keys(parts)])].sort()) {
    const part = parts[id];
    const role = cast[id];
    const sourceId = role ? 'hospitality-person' : part?.model ?? id;
    const entry = catalog.find(item => item.id === sourceId);
    assert.ok(entry, 'Unpublished original: ' + id);
    if (!loaded.has(entry.pack)) {
      const pack = await import(sdk('packs/' + (entry.pack === 'collections-base' ? 'collections' : entry.pack)));
      const definitions = Object.values(pack).find(value => Array.isArray(value) && value.some(asset => asset.id === sourceId));
      assert.ok(definitions);
      registerPack(entry.pack, definitions);
      loaded.add(entry.pack);
    }
    const wardrobe = role ? catalog.find(item => item.id === id) : undefined;
    const recipe = role ? resolveVariationRecipe(sourceId, castVariation) : entry.recipe;
    const appearance = role ? { variation: recipe.variation, params: { ...recipe.params, outfit: role[0], complexion: role[1], hair: role[2] },
      proportion: role[3], primary: wardrobe.recipe.primary, accent: wardrobe.recipe.accent } : undefined;
    const original = createAsset({ ...recipe, ...appearance, quality: 'standard', detail: true });
    let model = original;
    if (part) {
      const [node, ...path] = part.node.split('/');
      const component = path.reduce((parent,name)=>parent?.children.find(c=>c.name===name),original.getObjectByName(node));
      assert.ok(component, 'Missing published detachable: ' + part.node);
      model = component.clone(true);
      model.position.set(0, 0, 0);
      if (part.pick) {
        const [x,y,z,right,top,back]=part.pick;
        for (const child of [...model.children]) {
          const p=child.position;
          if (p.x<x || p.y<y || p.z<z || p.x>right || p.y>top || p.z>back) model.remove(child);
        }
        assert.equal(model.children.length,part.count,'Expected complete source pieces for '+id);
      }
      if(diningParts[id])finishServing(model,id);
      if (id==='guest-reading-book') model.getObjectByName('LedgerCover').rotation.y=1.13;
    }
    // The hotel writing desk doubles as the room-service dining surface.
    if(id==='modern-writing-desk')model.getObjectByName('DeskStationery').removeFromParent();
    if (id==='wrought-iron-bistro-table') {
      // Dress each table from real orders. The catalog original includes a tea service and parasol fitting.
      for(const name of ['CeramicTeaSet','ParasolHub'])model.getObjectByName(name).removeFromParent();
    }
    model = prepareDiningGeometry(model,id,part);
    const moving = [];
    if (id==='silver-room-service-cloche') moving.push(model.getObjectByName('ClocheDome'));
    if (['market-salad','nigiri-board','silver-room-service-cloche'].includes(id)) moving.push(model.getObjectByName('EdiblePortion'));
    const fullBounds = new T.Box3().setFromObject(model,true);
    for (const piece of moving) {
      assert.ok(piece,'Missing movable piece of '+id);
      model.attach(piece); model.remove(piece);
    }
    const body = flattenedModel(model);
    const { root, joints } = body;
    const bounds = body.bounds.clone();
    let triangles = body.triangles;
    for (const piece of moving) {
      const baked = flattenedModel(piece);
      bounds.union(baked.bounds);
      triangles += baked.triangles;
      baked.root.name = piece.name;
      if (piece.name === 'EdiblePortion') {
        const pivot = baked.bounds.getCenter(new T.Vector3());
        pivot.y = baked.bounds.min.y;
        baked.root.children[0].geometry.translate(-pivot.x,-pivot.y,-pivot.z);
        baked.root.position.copy(pivot);
      }
      root.add(baked.root);
    }
    assert.ok(bounds.min.distanceTo(fullBounds.min)<.002 && bounds.max.distanceTo(fullBounds.max)<.002,
      'Separating tableware and food changed the bounds for '+id);
    const clips = joints ? original.animations.filter(clip => ['Idle','Walk'].includes(clip.name)) : [];
    assert.ok(!joints || (entry.tags.includes('human') && clips.length === 2));
    const walk = clips.find(clip => clip.name === 'Walk');
    const walkGround = walk ? contactOffsets(root, walk, bounds.min.y) : undefined;
    const bytes = await new GLTFExporter().parseAsync(root, { binary: true, animations: clips });
    const packed = gzipSync(Buffer.from(bytes), { level: 9 });
    assert.ok(packed.length <= 512 * 1024, 'File budget: ' + id);
    await writeFile(join(output, id + '.glb.gz'), packed);
    records[id] = { title: wardrobe?.recipe.name ?? part?.title ?? entry.recipe.name, code: entry.code,
      ...(part ? { sourceModel: sourceId, sourcePart: part.node, ...(part.pick ? {sourceRegion:part.pick}: {}), ...(part.sourceVertices ? {sourceVertices:part.sourceVertices}: {}) } : {}),
      ...(role ? { sourceModel: sourceId, roleTemplate: id, appearance, bodyHeight: body.bodyHeight } : {}),
      ...(moving.length ? { movableParts: moving.map(piece => piece.name) } : {}),
      tags: role ? ['character', 'hotel', 'hospitality', 'human', 'humanoid', ...uniforms[role[0]].split(' ')].sort()
        : part?.tags ?? entry.tags, pack: entry.pack, triangles, joints,
      bounds: [bounds.min.toArray(), bounds.max.toArray()], ...(walkGround ? { walkGround } : {}), bytes: packed.length,
      sha256: createHash('sha256').update(packed).digest('hex') };
  }
  await writeFile(join(output, 'catalog.json'), JSON.stringify({ source: 'https://github.com/yanfengliu/3d-maker', revision: REVISION,
    license: 'MIT', models: records }, null, 2) + '\n');
  await writeFile(join(output, 'LICENSE.txt'), await readFile(join(source, 'LICENSE')));
  console.log('Baked ' + Object.keys(records).length + ' catalog originals');
}
