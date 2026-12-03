#!/usr/bin/env node
/**
 * Encodes the Blender output for the site.
 *
 *   node scripts/blender/encode.mjs stills <renderDir> <name> [<exhibit>]   PNG stills -> public/media/v5/renders/<name>-d.webp, -m.webp
 *   node scripts/blender/encode.mjs clip <frameDir> <name> [<exhibit>]      PNG frames -> public/media/v5/films/<name>.mp4 and <name>-poster.webp
 *   node scripts/blender/encode.mjs sheet <out.jpg> <a-d.webp> ...          contact sheet of stills, two columns
 *
 * `exhibit` is the dump name when it differs from the published name (wing-report -> wing).
 * Stills: WebP quality 82. Clips: H.264 High, CRF 26, yuv420p, faststart, no audio, 24 fps; the
 * poster is the clip's first frame, so the video starts on the image already shown.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..', '..');
const sharp = createRequire(import.meta.url)('sharp');
const [cmd, src, name, exhibit = name] = process.argv.slice(2);
const kb = (p) => `${(statSync(p).size / 1024).toFixed(0)} KB`;

if (cmd === 'stills') {
  const out = join(ROOT, 'public/media/v5/renders');
  mkdirSync(out, { recursive: true });
  for (const k of ['d', 'm']) {
    const from = join(src, `${exhibit}-${k}.png`), to = join(out, `${name}-${k}.webp`);
    await sharp(from).webp({ quality: 82, effort: 6, smartSubsample: true }).toFile(to);
    console.log(`${to} ${kb(to)}`);
  }
} else if (cmd === 'clip') {
  const out = join(ROOT, 'public/media/v5/films');
  mkdirSync(out, { recursive: true });
  const frames = readdirSync(src).filter((f) => new RegExp(`^${exhibit}-\\d{4}\\.png$`).test(f)).sort();
  if (!frames.length) throw new Error(`no frames for ${exhibit} in ${src}`);
  const mp4 = join(out, `${name}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '24', '-start_number', String(Number(frames[0].slice(-8, -4))), '-i', join(src, `${exhibit}-%04d.png`),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', mp4], { stdio: 'inherit' });
  const poster = join(out, `${name}-poster.webp`);
  await sharp(join(src, frames[0])).webp({ quality: 82, effort: 6 }).toFile(poster);
  console.log(`${mp4} ${kb(mp4)} (${frames.length} frames)\n${poster} ${kb(poster)}`);
} else if (cmd === 'sheet') {
  const files = process.argv.slice(4).filter((f) => existsSync(f));
  const cols = files.every((f) => /-m\.webp$/.test(f)) ? 3 : 2, W = 1200;
  const tiles = await Promise.all(files.map(async (f) => sharp(f).resize({ width: W / cols }).toBuffer({ resolveWithObject: true })));
  const rowH = [];
  tiles.forEach((t, i) => { const r = Math.floor(i / cols); rowH[r] = Math.max(rowH[r] ?? 0, t.info.height); });
  const H = rowH.reduce((a, b) => a + b, 0);
  const comp = tiles.map((t, i) => { const r = Math.floor(i / cols); return { input: t.data, left: (i % cols) * (W / cols), top: rowH.slice(0, r).reduce((a, b) => a + b, 0) }; });
  mkdirSync(dirname(src), { recursive: true });
  await sharp({ create: { width: W, height: H, channels: 3, background: '#111111' } }).composite(comp).jpeg({ quality: 86 }).toFile(src);
  console.log(`${src} ${kb(src)}`);
} else {
  console.error('usage: encode.mjs stills|clip|sheet ...');
  process.exit(1);
}
