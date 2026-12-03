import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { polyforkCredit, readPolyforkBytes, readPolyforkModel } from './polyfork-source.mjs';

const models = [
  { id: 'coffee-grinder-6f962a', title: 'Coffee Grinder', kit: 'modern-restaurant-cafe-01ea4c',
    sha256: 'fdd98c2de0ba1539208aaa67b2534a04d5e9e063597adbd1b00ce59f5d287e64',
    tags: ['appliance', 'coffee', 'hotel', 'kitchen', 'restaurant'] },
  { id: 'espresso-machine-a2db84', title: 'Espresso Machine', kit: 'modern-restaurant-cafe-01ea4c',
    sha256: '7305a81ed64815705af4873bbb47116ffd6acce23e2f911e10f25789571b76b7',
    tags: ['appliance', 'coffee', 'hotel', 'kitchen', 'restaurant'] },
  { id: 'stainless-prep-table-5254d2', title: 'Stainless Prep Table', kit: 'modern-restaurant-cafe-01ea4c',
    sha256: '12ba954cdb6e76dfaf0e46d4a5b965a559543700fb6078cae1209510d4a7faa9',
    tags: ['furniture', 'hotel', 'kitchen', 'prep', 'table'] },
  { id: 'wire-shelving-rack-799aec', title: 'Wire Shelving Rack', kit: 'modern-restaurant-cafe-01ea4c',
    sha256: '2966f593fc4ddd9e13366a32a784268724885b275aa8288c6d024a2218d75bda',
    tags: ['dry-store', 'furniture', 'kitchen', 'shelf', 'storage'] },
  { id: 'muffin-e3bd16', title: 'Muffin', gameId: 'chocolate-muffin', gameTitle: 'Chocolate Chip Muffin',
    sha256: 'bf846d12a8fed377eaf8db6ba94ffc0b0335e03c33cc49f9ffc6a3e003474a2d',
    tags: ['bakery', 'breakfast', 'chocolate', 'food', 'muffin'] },
  { id: 'croissant-758d69', title: 'Croissant', gameId: 'butter-croissant', gameTitle: 'Butter Croissant',
    sha256: 'fdf682bcbe3614bf5951e1343e408a35d8f8229341000a001dab906a56d4f52d',
    tags: ['bakery', 'breakfast', 'food', 'pastry'] },
  { id: 'moat-bridge-4fbcd9', title: 'Moat Bridge', kit: 'medieval-japan-cb01ad',
    sha256: '36e49b0d51eacac6404462d0376d3739f78e622165189ca9ceda21263bc620ea',
    tags: ['bridge', 'creek', 'exterior', 'footbridge', 'garden', 'landscape', 'pedestrian', 'timber'] },
  { id: 'harbour-lamp-post-3d8032', title: 'Harbour Lamp Post', kit: 'mediterranean-island-village-4ac936',
    sha256: 'e023a60ab917bceb64cd6b23b8e6e236d5e7382803df36ce0f81cdc6112711d2',
    tags: ['curb', 'exterior', 'iron', 'lamp', 'lantern', 'lighting', 'prop', 'street'] },
  { id: 'alcove-bookcase-83894d', title: 'Alcove Bookcase', kit: 'open-plan-b2ebd3',
    sha256: 'd7080400d4ed9c2a8695fea69c9fc85052a2038314e76cdf091c7975f42ae83f',
    tags: ['bedroom', 'bookcase', 'books', 'furniture', 'interior', 'library', 'prop', 'storage', 'suite'] },
  { id: 'spinner-suitcase-1a55f1', title: 'Spinner Suitcase', kit: 'casino-3dd029',
    sha256: '88ea3d70511fb04212e9ae135730507756cb1fc29746365e64cfcf00a1541483',
    tags: ['baggage', 'guest', 'hotel', 'luggage', 'prop', 'suitcase', 'travel'] },
  { id: 'suitcase-6c392f', title: 'Suitcase', kit: 'racing-cars-kit-660d53',
    sha256: '74bdfc5f28d3e41876d6a66b7aa1f978075eacc91c84ba0163f346f0c4fcf0f5',
    tags: ['baggage', 'guest', 'hotel', 'luggage', 'prop', 'suitcase', 'travel'] },
  { id: 'table-candle-lantern-a7b5af', title: 'Table Candle Lantern', kit: 'modern-restaurant-cafe-01ea4c',
    sha256: '0307ab0e3cc44426858573181ffb4d769571a52749429234d50aba649e20d7e1',
    tags: ['candle', 'dining', 'evening', 'hotel', 'lantern', 'lighting', 'prop', 'restaurant'] },
  { id: 'camp-dutch-oven-843dda', title: 'Camp Dutch Oven', kit: 'campground-lake-ad32b0',
    sha256: '5889109ff40c1d77e533ec19706633080b570f9ac03d882adefe040cb57ae07c',
    tags: ['cookware', 'dutch-oven', 'hotel', 'kitchen', 'pot', 'prop'] },
  { id: 'compact-hatchback-386417', title: 'Compact Hatchback', kit: 'nyc-city-kit-fbca88',
    sha256: 'df79f331e89d597ea4748fb87bcdebd4c4c9e0f7f7f6789ea861f747ecac2cd8',
    tags: ['automobile', 'car', 'exterior', 'street', 'traffic', 'vehicle'] },
  { id: 'city-taxi-eefa91', title: 'City Taxi', kit: 'japanese-suburban-city-street-baa482',
    sha256: '41a25d7aa7e8e15722cbe08dd6e18bc0a5b2e0df678283de30e077f9ba4b2d01',
    tags: ['automobile', 'car', 'exterior', 'street', 'taxi', 'traffic', 'vehicle'] },
  { id: 'bicycle-parking-rack-282058', title: 'Bicycle Parking Rack', kit: 'japanese-suburban-city-street-baa482',
    sha256: '587f06f7fca423ffb8831d1394c7dd093e01abc2ce8ca94029188bb1db55d451',
    tags: ['bicycle', 'commute', 'exterior', 'hotel', 'prop', 'rack', 'street'] },
  { id: 'city-bicycle-5b67d1', title: 'City Bicycle', kit: 'japanese-suburban-city-street-baa482',
    sha256: '478db923c3b539500688e6cc3ec33f51da8428ec2af0aa5749dfdaa1e1cf0a1d',
    tags: ['bicycle', 'commute', 'exterior', 'hotel', 'prop', 'street', 'vehicle'] },
  { id: 'illuminated-bollard-9af752', title: 'Illuminated Bollard', kit: 'hospital-kit-2ebfcb',
    sha256: '95bd783ecd376220df0a4360f3a2323a6a8f85fb8adddf1f3eae9e48155b8ade',
    tags: ['bollard', 'exterior', 'garden', 'lamp', 'lighting', 'path', 'prop'] },
  { id: 'wine-bottle-75a822', title: 'Wine Bottle', kit: 'modern-restaurant-cafe-01ea4c',
    sha256: '88743c94d3cfd54e49b3dd41e9959ae93cafaa3522ead9574589be9e95087910',
    tags: ['bar', 'bottle', 'dining', 'drink', 'hotel', 'prop', 'restaurant', 'wine'] },
  { id: 'stemmed-wine-glass-a4f002', title: 'Stemmed Wine Glass', kit: 'modern-restaurant-cafe-01ea4c',
    sha256: 'b415623f4cdfcf0c779c37676af6b617c8861d9cd23e565cf6c78c141d51abbc',
    tags: ['bar', 'dining', 'drink', 'glass', 'hotel', 'prop', 'restaurant', 'tableware', 'wine'] },
  { id: 'milk-steaming-pitcher-4757b5', title: 'Milk Steaming Pitcher', kit: 'modern-restaurant-cafe-01ea4c',
    sha256: '6731e687d06d4fc991dd63d3d275bd614bdb5e24d7c7f53e75be891b0041cefe',
    tags: ['barista', 'coffee', 'hotel', 'kitchen', 'pitcher', 'prep', 'prop', 'restaurant'] },
  { id: 'water-carafe-6f1774', title: 'Water Carafe', kit: 'modern-restaurant-cafe-01ea4c',
    sha256: '3687579656f5a7ed1f784f2f3557c75c260ee438d1cf2340ef0af5a8fb2a8b3e',
    tags: ['bar', 'carafe', 'dining', 'drink', 'hotel', 'kitchen', 'prep', 'prop', 'restaurant'] },
  { id: 'serving-tray-a1cf27', title: 'Serving Tray', kit: 'modern-restaurant-cafe-01ea4c',
    sha256: '2c0c9864182bd95e8d36957d0181cfeea84ed11e392eb7be9abdb32a45a8bb3e',
    tags: ['baking', 'hotel', 'kitchen', 'prep', 'prop', 'restaurant', 'tray'] },
];

const chefKnifeSource = {
  id: 'carving-chef-102bf5',
  title: 'Carving Chef',
  kit: 'casino-3dd029',
  sha256: 'c7e451105bba6d768d3b09a511950aa67f2e54b3eb7b6cb2394c218c82f216b2',
};

// Extract the handheld carving knife authored with Polyfork's Carving Chef
// (attach-righthand-mesh), align it into canonical worktop coordinates
// (+Z pommel->tip, -Y sharp edge resting on y=0, X blade thickness), and give
// the steel blade a crisp satin metallic finish distinct from the matte grip.
export async function bakeChefKnife(output) {
  globalThis.FileReader ??= class {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then(bytes => {
        this.result = bytes;
        this.onloadend?.();
      });
    }
  };
  const { scene } = await readPolyforkModel(chefKnifeSource);
  scene.updateMatrixWorld(true);
  const mesh = scene.getObjectByName('attach-righthand-mesh');
  if (!mesh) throw new Error('Missing attach-righthand-mesh in carving-chef-102bf5');
  const g = mesh.geometry;
  const posAttr = g.attributes.position, colAttr = g.attributes.color;
  const count = g.index?.count ?? posAttr.count;
  const v = new T.Vector3(), c = new T.Color();

  // Collect world-space triangle vertices separated into steel blade/bolster vs dark handle.
  const tris = [];
  const gripUniq = new Map(), steelUniq = new Map();
  for (let i = 0; i < count; i += 3) {
    const pts = [], cols = [];
    let isSteel = false;
    for (let k = 0; k < 3; k++) {
      const idx = g.index ? g.index.getX(i + k) : i + k;
      mesh.localToWorld(mesh.getVertexPosition(idx, v));
      c.fromBufferAttribute(colAttr, idx);
      const p = v.clone();
      pts.push(p);
      cols.push(c.clone());
      if (c.r > 0.3) isSteel = true;
      const key = p.x.toFixed(5) + ',' + p.y.toFixed(5) + ',' + p.z.toFixed(5);
      (c.r > 0.3 ? steelUniq : gripUniq).set(key, p);
    }
    tris.push({ pts, cols, isSteel });
  }

  const uGrip = [...gripUniq.values()], uSteel = [...steelUniq.values()];
  const mean = pts => pts.reduce((a, p) => a.add(p), new T.Vector3()).divideScalar(pts.length);
  const mg = mean(uGrip), ms = mean(uSteel);
  const cov = (pts, m) => {
    const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const p of pts) {
      const d = [p.x - m.x, p.y - m.y, p.z - m.z];
      for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) C[r][k] += d[r] * d[k];
    }
    return C;
  };
  const power = (C, init) => {
    let x = init.clone().normalize();
    for (let it = 0; it < 50; it++) {
      x = new T.Vector3(
        C[0][0] * x.x + C[0][1] * x.y + C[0][2] * x.z,
        C[1][0] * x.x + C[1][1] * x.y + C[1][2] * x.z,
        C[2][0] * x.x + C[2][1] * x.y + C[2][2] * x.z,
      ).normalize();
    }
    return x;
  };

  // Symmetric handle PCA gives the exact longitudinal (+Z) axis; blade width PCA gives spine (+Y).
  const zAxis = power(cov(uGrip, mg), ms.clone().sub(mg));
  if (zAxis.dot(ms.clone().sub(mg)) < 0) zAxis.negate();
  const perpSteel = uSteel.map(p => {
    const d = p.clone().sub(ms);
    return d.addScaledVector(zAxis, -d.dot(zAxis));
  });
  let yAxis = power(cov(perpSteel, new T.Vector3()), new T.Vector3(1, 0, 0));
  yAxis.addScaledVector(zAxis, -yAxis.dot(zAxis)).normalize();
  let xAxis = new T.Vector3().crossVectors(yAxis, zAxis).normalize();
  let minY = Infinity, maxY = -Infinity;
  for (const p of perpSteel) { const y = p.dot(yAxis); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  let thMin = 0, nMin = 0, thMax = 0, nMax = 0;
  for (const p of perpSteel) {
    const y = p.dot(yAxis), x = Math.abs(p.dot(xAxis));
    if (y < minY + 0.004) { thMin += x; nMin++; }
    if (y > maxY - 0.004) { thMax += x; nMax++; }
  }
  if (thMin / nMin > thMax / nMax) { yAxis.negate(); xAxis.crossVectors(yAxis, zAxis).normalize(); }
  const rot = new T.Matrix4().makeBasis(xAxis, yAxis, zAxis).transpose();

  const rawBounds = new T.Box3();
  for (const { pts } of tris) for (const p of pts) {
    p.applyMatrix4(rot);
    rawBounds.expandByPoint(p);
  }
  const shift = new T.Vector3(
    -(rawBounds.min.x + rawBounds.max.x) / 2,
    -rawBounds.min.y,
    -(rawBounds.min.z + rawBounds.max.z) / 2,
  );

  // Order steel triangles first, then handle triangles, for two crisp PBR material groups.
  const ordered = [...tris.filter(t => t.isSteel), ...tris.filter(t => !t.isSteel)];
  const steelVerts = tris.filter(t => t.isSteel).length * 3;
  const positions = [], colors = [];
  for (const { pts, cols, isSteel } of ordered) {
    for (let k = 0; k < 3; k++) {
      const p = pts[k].add(shift);
      positions.push(p.x, p.y, p.z);
      if (isSteel) colors.push(0.86, 0.89, 0.92);
      else colors.push(cols[k].r, cols[k].g, cols[k].b);
    }
  }
  const outGeo = new T.BufferGeometry();
  outGeo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  outGeo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  outGeo.computeVertexNormals();
  outGeo.addGroup(0, steelVerts, 0);
  outGeo.addGroup(steelVerts, positions.length / 3 - steelVerts, 1);
  outGeo.computeBoundingBox();

  const materials = [
    new T.MeshStandardMaterial({ name: 'Brushed steel', vertexColors: true, roughness: 0.24, metalness: 0.48 }),
    new T.MeshStandardMaterial({ name: 'Ebony handle', vertexColors: true, roughness: 0.72, metalness: 0.05 }),
  ];
  const outMesh = new T.Mesh(outGeo, materials);
  outMesh.name = 'ChefKnife';
  const root = new T.Group();
  root.name = 'chef-knife';
  root.add(outMesh);

  const bytes = Buffer.from(await new GLTFExporter().parseAsync(root, { binary: true }));
  const packed = gzipSync(bytes, { level: 9 });
  const id = 'chef-knife';
  await writeFile(join(output, id + '.glb.gz'), packed);
  const bounds = outGeo.boundingBox;
  return {
    [id]: {
      title: 'Chef’s Carving Knife',
      sourceModel: chefKnifeSource.id,
      sourcePart: 'attach-righthand-mesh',
      tags: ['chef', 'cutlery', 'kitchen', 'knife', 'prep', 'tool', 'utensil'],
      pack: chefKnifeSource.kit,
      triangles: ordered.length,
      joints: 0,
      bounds: [bounds.min.toArray(), bounds.max.toArray()],
      bytes: packed.length,
      sha256: createHash('sha256').update(packed).digest('hex'),
      publisherSource: polyforkCredit({
        ...chefKnifeSource,
        modifications: 'Handheld carving knife detached from attach-righthand-mesh, aligned to canonical worktop coordinates with brushed steel blade and matte handle finish, repackaged with gzip',
      }),
    },
  };
}

// Parametric low-poly chef's basting & plating spoon built in PolyFork's
// faceted loftClosed + chamfered-section craft (+Z handle->bowl, y>=0).
export async function bakeCulinarySpoon(output) {
  globalThis.FileReader ??= class {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then(bytes => {
        this.result = bytes;
        this.onloadend?.();
      });
    }
  };
  const rect = (rx, ry, c) => [
    [rx - c, ry], [rx, ry - c], [rx, -(ry - c)], [rx - c, -ry],
    [-(rx - c), -ry], [-rx, -(ry - c)], [-rx, ry - c], [-(rx - c), ry],
  ];
  const loftZ = (rings, outPos, outCol, rgb) => {
    const pushTri = (a, b, c) => {
      outPos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      for (let k = 0; k < 3; k++) outCol.push(rgb[0], rgb[1], rgb[2]);
    };
    const ring3 = r => r.pts.map(([x, y]) => [x, y + (r.yOff ?? 0), r.z]);
    const list = rings.map(ring3);
    const n = list[0].length;
    for (let i = 0; i < list.length - 1; i++) {
      const P = list[i], Q = list[i + 1];
      for (let j = 0; j < n; j++) {
        const j2 = (j + 1) % n;
        pushTri(P[j], Q[j], Q[j2]);
        pushTri(P[j], Q[j2], P[j2]);
      }
    }
    const first = list[0], last = list[list.length - 1];
    for (let j = 1; j < n - 1; j++) {
      pushTri(first[0], first[j + 1], first[j]);
      pushTri(last[0], last[j], last[j + 1]);
    }
  };

  // Bowl + neck (brushed stainless steel) and ergonomic handle (warm walnut).
  const steelPos = [], steelCol = [], woodPos = [], woodCol = [];
  const steelRgb = [0.84, 0.87, 0.90];
  const woodRgb = [0.42, 0.24, 0.12];

  // Scooped oval spoon bowl (8-point concave U cross-section lofted along +Z).
  const scoop = (hw, depth, th) => [
    [-hw, depth], [-hw * 0.52, th], [0, 0], [hw * 0.52, th], [hw, depth],
    [hw * 0.52, th + 0.003], [0, 0.0035], [-hw * 0.52, th + 0.003],
  ];
  loftZ([
    { z: 0.032, yOff: 0.015, pts: scoop(0.007, 0.004, 0.001) },
    { z: 0.056, yOff: 0.006, pts: scoop(0.022, 0.014, 0.003) },
    { z: 0.092, yOff: 0.000, pts: scoop(0.030, 0.017, 0.004) },
    { z: 0.122, yOff: 0.004, pts: scoop(0.022, 0.013, 0.003) },
    { z: 0.136, yOff: 0.012, pts: scoop(0.008, 0.004, 0.001) },
  ], steelPos, steelCol, steelRgb);
  // Forged steel neck & bolster connecting handle to bowl.
  loftZ([
    { z: -0.028, yOff: 0.020, pts: rect(0.0075, 0.0055, 0.0022) },
    { z: 0.015, yOff: 0.019, pts: rect(0.0062, 0.0045, 0.0018) },
    { z: 0.036, yOff: 0.017, pts: rect(0.0068, 0.0042, 0.0016) },
  ], steelPos, steelCol, steelRgb);
  // Warm walnut grip handle along -Z.
  loftZ([
    { z: -0.136, yOff: 0.021, pts: rect(0.0085, 0.0065, 0.0030) },
    { z: -0.126, yOff: 0.021, pts: rect(0.0108, 0.0080, 0.0036) },
    { z: -0.042, yOff: 0.020, pts: rect(0.0098, 0.0074, 0.0032) },
    { z: -0.024, yOff: 0.020, pts: rect(0.0082, 0.0062, 0.0026) },
  ], woodPos, woodCol, woodRgb);

  const positions = [...steelPos, ...woodPos];
  const colors = [...steelCol, ...woodCol];
  const outGeo = new T.BufferGeometry();
  outGeo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  outGeo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  outGeo.computeVertexNormals();
  const steelVerts = steelPos.length / 3;
  outGeo.addGroup(0, steelVerts, 0);
  outGeo.addGroup(steelVerts, woodPos.length / 3, 1);
  outGeo.computeBoundingBox();

  const materials = [
    new T.MeshStandardMaterial({ name: 'Brushed steel', vertexColors: true, roughness: 0.26, metalness: 0.48 }),
    new T.MeshStandardMaterial({ name: 'Walnut handle', vertexColors: true, roughness: 0.76, metalness: 0.04 }),
  ];
  const mesh = new T.Mesh(outGeo, materials);
  mesh.name = 'CulinarySpoon';
  const root = new T.Group();
  root.name = 'culinary-spoon';
  root.add(mesh);

  const bytes = Buffer.from(await new GLTFExporter().parseAsync(root, { binary: true }));
  const packed = gzipSync(bytes, { level: 9 });
  const id = 'culinary-spoon';
  await writeFile(join(output, id + '.glb.gz'), packed);
  const bounds = outGeo.boundingBox;
  return {
    [id]: {
      title: 'Chef’s Basting & Plating Spoon',
      tags: ['chef', 'cutlery', 'kitchen', 'plating', 'prep', 'spoon', 'tool', 'utensil'],
      pack: 'hotel-culinary',
      triangles: positions.length / 9,
      joints: 0,
      bounds: [bounds.min.toArray(), bounds.max.toArray()],
      bytes: packed.length,
      sha256: createHash('sha256').update(packed).digest('hex'),
    },
  };
}

// The game can load these publisher scenes as delivered. Keep their authored
// vertex colors, material response and complete glTF hierarchy in the release.
export async function bakeStaticModels(output) {
  const records = {};
  for (const spec of models) {
    const id = spec.gameId ?? spec.id;
    const bytes = await readPolyforkBytes(spec);
    const { scene } = await readPolyforkModel(spec, bytes);
    const bounds = new T.Box3().setFromObject(scene, true);
    let triangles = 0;
    scene.traverse(part => {
      if (part.isMesh) triangles += (part.geometry.index?.count ?? part.geometry.attributes.position.count) / 3;
    });
    const packed = gzipSync(bytes, {level: 9});
    await writeFile(join(output, id + '.glb.gz'), packed);
    records[id] = {
      title: spec.gameTitle ?? spec.title, tags: spec.tags, ...(spec.kit ? {pack: spec.kit} : {}), triangles, joints: 0,
      bounds: [bounds.min.toArray(), bounds.max.toArray()], bytes: packed.length,
      sha256: createHash('sha256').update(packed).digest('hex'),
      publisherSource: polyforkCredit({...spec, modifications: 'Original standard GLB, repackaged with gzip'}),
    };
  }
  Object.assign(records, await bakeChefKnife(output), await bakeCulinarySpoon(output));
  return records;
}
