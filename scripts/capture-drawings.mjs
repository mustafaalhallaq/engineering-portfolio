// Captures the pen drawing each environment opens on, for the sheet transition's match cut.
// Not part of the build. Needs Playwright and sharp (NODE_PATH=$(npm root -g) is fine).
// Run against a local server (dev or the static export):
//
//   node scripts/capture-drawings.mjs http://localhost:3100
//
// Each page is opened with ?intro=hold, which freezes the arrival on its first frame: the whole
// exhibit drawn in pen, camera on its wider opening bearing. Everything but the canvas is hidden
// and the environment's box is saved as public/media/env/drawing/<scene>-d.webp (1440 x 900
// window) and <scene>-m.webp (390 x 844 window at 2x). The sheet shows that image in the same
// box, so when it dissolves the live canvas is already drawing the same picture underneath.
import { createRequire } from 'module';
import { mkdirSync } from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const sharp = require('sharp');

const base = process.argv[2] || 'http://localhost:3100';
const PAGES = { aero: '/projects/morphing-uav-wing/', rover: '/projects/htu-mars-rover-arm/', motorsport: '/projects/rc-car/', gripper: '/projects/adaptive-gripper/', engine: '/projects/compressed-air-engine/', bim: '/experience/epsilon/' };
const SIZES = { d: { width: 1440, height: 900, scale: 1 }, m: { width: 390, height: 844, scale: 2 } };
const out = 'public/media/env/drawing'; mkdirSync(out, { recursive: true });

const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const [k, s] of Object.entries(SIZES)) {
  const ctx = await b.newContext({ viewport: { width: s.width, height: s.height }, deviceScaleFactor: s.scale, reducedMotion: 'no-preference' });
  await ctx.addInitScript(() => { try { localStorage.setItem('gfx-quality', 'high'); } catch { /* private mode */ } });
  const p = await ctx.newPage();
  for (const [scene, path] of Object.entries(PAGES)) {
    await p.goto(`${base}${path}?intro=hold`, { waitUntil: 'load', timeout: 120000 });
    await p.waitForFunction(() => document.documentElement.dataset.envDrawn === '1', null, { timeout: 120000 });
    await p.addStyleTag({ content: '.env > :not(.env-canvas), .env-canvas > :not(canvas) { visibility: hidden !important; } .env { border-bottom: 0 !important; } .cursor, [class*="cursor"] { display: none !important; }' });
    await p.mouse.move(1, 1);
    await p.waitForTimeout(2500);
    const box = await p.locator('.env').boundingBox();
    const buf = await p.screenshot({ clip: box });
    await sharp(buf).webp({ quality: 76, effort: 6 }).toFile(`${out}/${scene}-${k}.webp`);
    console.log(scene, k, Math.round(box.width), 'x', Math.round(box.height));
  }
  await ctx.close();
}
await b.close();
