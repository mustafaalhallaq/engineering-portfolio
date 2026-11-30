#!/usr/bin/env node
/**
 * Converts an image to the site's media format and records it in the manifest.
 *
 *   npm run media -- <input-image> <slug>/<name>
 *   npm run media -- ~/Desktop/mesh.png rc-car/mesh-detail
 *
 * Writes public/media/<slug>/<name>.webp (longest side up to 1800 px), an -800 variant
 * when the image is wider than 900 px, and updates public/media/manifest.json.
 * The input file is only read, never changed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MEDIA = path.join(ROOT, 'public', 'media');
const MANIFEST = path.join(MEDIA, 'manifest.json');
const KEY_RE = /^[a-z0-9-]+\/[a-z0-9-]+$/;

export async function optimise(input, key, source = path.basename(input)) {
  if (!KEY_RE.test(key)) throw new Error(`Key "${key}" must look like project-slug/figure-name (lowercase, digits, hyphens).`);
  const outBase = path.join(MEDIA, key);
  fs.mkdirSync(path.dirname(outBase), { recursive: true });
  const img = sharp(input, { failOn: 'error' }).rotate();
  const meta = await img.metadata();
  const longest = Math.max(meta.width ?? 0, meta.height ?? 0);
  const scale = longest > 1800 ? 1800 / longest : 1;
  const w = Math.round((meta.width ?? 0) * scale);
  const h = Math.round((meta.height ?? 0) * scale);
  await img.clone().resize(w, h).webp({ quality: 82, effort: 5 }).toFile(`${outBase}.webp`);
  if (w > 900) await img.clone().resize(800).webp({ quality: 80, effort: 5 }).toFile(`${outBase}-800.webp`);
  else if (fs.existsSync(`${outBase}-800.webp`)) fs.unlinkSync(`${outBase}-800.webp`);
  const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {};
  manifest[key] = { w, h, source };
  const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(MANIFEST, JSON.stringify(sorted, null, 1) + '\n');
  return { key, w, h, file: path.relative(ROOT, `${outBase}.webp`) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [input, key] = process.argv.slice(2);
  if (!input || !key) {
    console.error('Usage: npm run media -- <input-image> <slug>/<name>');
    process.exit(1);
  }
  optimise(path.resolve(input), key)
    .then((r) => console.log(`Wrote ${r.file} (${r.w} x ${r.h}). Use "src": "${r.key}" in a figure.`))
    .catch((e) => { console.error(e.message); process.exit(1); });
}
