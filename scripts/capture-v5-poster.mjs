#!/usr/bin/env node
/**
 * Captures the first-paint stills of the V5 test section (public/media/home/v5/) from a
 * running build (npm start). The copy is hidden but keeps its layout, so the wing is framed
 * exactly as the live scene frames it. Reduced motion gives the settled, undeformed state.
 * Usage: node scripts/capture-v5-poster.mjs [http://localhost:3000]
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const sharp = require('sharp');
const url = process.argv[2] || 'http://localhost:3000/';
const out = 'public/media/home/v5';
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const [name, w, h, dsf, q] of [['d', 1440, 900, 1.5, 76], ['m', 390, 844, 2, 74]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, reducedMotion: 'reduce' });
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.waitForSelector('.ts-hero[data-state="live"]', { timeout: 60000 });
  await p.waitForTimeout(1500);
  await p.addStyleTag({ content: '.ts-copy,.ts-hud,.ts-index,.site-header,.home-rail{visibility:hidden!important}.ts-stage::after{display:none!important}' });
  await p.waitForTimeout(300);
  const png = await p.locator('.ts-hero').screenshot();
  await sharp(png).webp({ quality: q, effort: 6 }).toFile(`${out}/test-section-${name}.webp`);
  console.log('wrote', `${out}/test-section-${name}.webp`);
  await p.close();
}
await b.close();
