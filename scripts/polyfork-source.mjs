import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const licenseUrl = 'https://creativecommons.org/licenses/by/4.0/';

export function polyforkCredit(spec) {
  return { publisher: 'Polyfork', id: spec.id, title: spec.title, page: 'https://polyfork.dev/asset/' + spec.id,
    download: 'https://polyfork.dev/cdn/' + spec.id + '.glb', sha256: spec.sha256,
    license: 'CC BY 4.0', licenseUrl, modifications: spec.modifications };
}

export async function readPolyforkBytes(spec) {
  const path = new URL('./model-sources/polyfork/' + spec.id + '.glb.gz', import.meta.url);
  const bytes = gunzipSync(await readFile(path));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), spec.sha256, 'Publisher source changed: ' + spec.id);
  return bytes;
}

export async function readPolyforkModel(spec, suppliedBytes) {
  const bytes=suppliedBytes ?? await readPolyforkBytes(spec);
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}

export function creditText(records) {
  const credits = Object.values(records).map(record => record.publisherSource).filter(Boolean);
  return credits.map(s => s.title + ' by ' + s.publisher + ' (' + s.page + '), ' + s.license + ' (' + s.licenseUrl +
    '). Changes: ' + s.modifications + '. Original standard GLB SHA-256 ' + s.sha256 + '.').join('\n');
}
