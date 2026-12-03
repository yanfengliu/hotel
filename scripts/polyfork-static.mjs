import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { Box3 } from 'three';
import { polyforkCredit, readPolyforkBytes, readPolyforkModel } from './polyfork-source.mjs';

const models = [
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
];

// The game can load these publisher scenes as delivered. Keep their authored
// vertex colors, material response and complete glTF hierarchy in the release.
export async function bakeStaticModels(output) {
  const records = {};
  for (const spec of models) {
    const id = spec.gameId ?? spec.id;
    const bytes = await readPolyforkBytes(spec);
    const { scene } = await readPolyforkModel(spec, bytes);
    const bounds = new Box3().setFromObject(scene, true);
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
  return records;
}
