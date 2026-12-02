import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bakeModels, REVISION } from './prep-assets.bake.mjs';

const hotel = dirname(dirname(fileURLToPath(import.meta.url)));
const checkout = resolve(process.argv[2] ?? join(hotel, '../3d-maker'));
const scratch = mkdtempSync(join(tmpdir(), 'juniper-foundry-'));
try {
  const source = join(scratch, 'foundry');
  mkdirSync(source);
  const archive = join(scratch, 'foundry.tar');
  execFileSync('git', ['-C', checkout, 'archive', '--output', archive, REVISION]);
  execFileSync('tar', ['-xf', archive, '-C', source]);
  execFileSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: source, stdio: 'inherit' });
  execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--mode', 'sdk-modular'], { cwd: source, stdio: 'inherit' });
  const output = join(scratch, 'models');
  await bakeModels(source, output);
  mkdirSync(join(hotel, 'public', 'models'), { recursive: true });
  cpSync(output, join(hotel, 'public', 'models'), { recursive: true });
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
