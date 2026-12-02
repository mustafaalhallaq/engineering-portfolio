#!/usr/bin/env node
/**
 * Private development build, for review on your own machine only. Never deploy its output.
 *
 *   npm run build:private   ->  out-private/
 *
 * It adds the asset lab page and the private CAD exports (kept in the git-ignored
 * private/dev/ folder) to an otherwise normal build, with NEXT_PUBLIC_PRIVATE_PREVIEW=1.
 * The public build (`npm run build` -> out/) never sees either, and check-public enforces it.
 */
import { cpSync, existsSync, rmSync, renameSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const dev = 'private/dev';
if (!existsSync(dev)) { console.error('build-private: private/dev/ is missing (models/ and lab/ live there)'); process.exit(1); }
const lab = existsSync(`${dev}/lab`);
try {
  if (lab) cpSync(`${dev}/lab`, 'app/lab', { recursive: true });
  const r = spawnSync('npx', ['next', 'build'], { stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, NEXT_PUBLIC_PRIVATE_PREVIEW: '1' } });
  if (r.status !== 0) process.exit(r.status ?? 1);
} finally {
  if (lab) rmSync('app/lab', { recursive: true, force: true });
}
rmSync('out-private', { recursive: true, force: true });
renameSync('out', 'out-private');
if (existsSync(`${dev}/models`)) cpSync(`${dev}/models`, 'out-private/models/private', { recursive: true });
console.log('build-private: out-private/ is the PRIVATE package. Do not deploy or share it.');
