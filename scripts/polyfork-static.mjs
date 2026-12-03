import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { Box3 } from 'three';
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
