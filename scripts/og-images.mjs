#!/usr/bin/env node
/**
 * Social preview images for project pages. LinkedIn and some other sites do not accept WebP,
 * so each project's cover is placed on a 1200 x 630 JPEG at public/media/og/<slug>.jpg.
 * Runs automatically before every build (npm "prebuild"); unchanged covers are skipped.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(ROOT, 'content', 'projects');
const out = path.join(ROOT, 'public', 'media', 'og');
fs.mkdirSync(out, { recursive: true });
let made = 0;
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json') && !x.startsWith('_'))) {
  const p = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  if (!p.cover) continue;
  const src = path.join(ROOT, 'public', 'media', `${p.cover.src}.webp`);
  const dest = path.join(out, `${p.slug}.jpg`);
  if (!fs.existsSync(src)) continue;
  if (fs.existsSync(dest) && fs.statSync(dest).mtimeMs > fs.statSync(src).mtimeMs) continue;
  const inner = await sharp(src).resize(1120, 550, { fit: 'contain', background: '#ffffff' }).toBuffer();
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#f2f1ec' } })
    .composite([{ input: await sharp({ create: { width: 1136, height: 566, channels: 3, background: '#ffffff' } }).png().toBuffer(), left: 32, top: 32 },
      { input: inner, left: 40, top: 40 }])
    .jpeg({ quality: 84, mozjpeg: true }).toFile(dest);
  made++;
}
console.log(`Social preview images: ${made} written to public/media/og/`);
