#!/usr/bin/env node
/**
 * Captures the home page's poster frames: one still of the 3D stage per chapter, with
 * the page text hidden, at a desktop and a phone size. The posters are shown while
 * WebGL loads, so the page is never blank, and fade out when the live scene is ready.
 *
 * Run against a local build or dev server after any change to the home exhibits:
 *   node scripts/capture-posters.mjs http://localhost:3100/
 * Needs Playwright (global install is fine: NODE_PATH=$(npm root -g)) and sharp. SwiftShader is slow, so the waits are long.
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const sharp = require('sharp');

const url = process.argv[2] || 'http://localhost:3100/';
const out = new URL('../public/media/home/posters/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const sizes = [{ key: 'd', w: 1440, h: 900, ow: 1440 }, { key: 'm', w: 390, h: 844, ow: 780 }];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const s of sizes) {
  const page = await browser.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: s.ow / s.w });
  await page.addInitScript(() => { try { localStorage.setItem('gfx-quality', 'high'); } catch {} });
  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  await page.waitForSelector('.home.has-stage', { timeout: 120000 });
  await page.addStyleTag({ content: 'nextjs-portal, .home, .home-rail, .site-header, header, .home-labels, .cursor, [class*="quick"] { visibility: hidden !important; } .home-posters { display: none !important; }' });
  const ids = await page.evaluate(() => [...document.querySelectorAll('.chapter')].map((e) => e.id.replace(/^ch-/, '')));
  for (const id of ids) {
    if (id === 'index') continue;
    await page.evaluate((id) => { const e = document.getElementById(`ch-${id}`); window.scrollTo(0, e.offsetTop + e.offsetHeight / 2 - innerHeight / 2); }, id);
    // the title sheet draws the hall in over a few seconds of wall-clock time
    await page.waitForTimeout(id === 'intro' ? 9000 : 6500);
    const buf = await page.screenshot({ type: 'png' });
    await sharp(buf).webp({ quality: 74 }).toFile(`${out}${id}-${s.key}.webp`);
    console.log('poster', id, s.key);
  }
  await page.close();
}
await browser.close();
