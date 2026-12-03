#!/usr/bin/env node
/**
 * Builds the home page's social preview (app/opengraph-image.png, 1200 x 630) from the
 * title-sheet poster frame, with the name and the six exhibits set in the site's own fonts.
 * Run after capture-posters.mjs:  NODE_PATH=$(npm root -g) node scripts/capture-og.mjs
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = new URL('../', import.meta.url);
const b64 = (p) => readFileSync(new URL(p, root)).toString('base64');
const home = JSON.parse(readFileSync(new URL('content/home.json', root), 'utf8'));
const names = { aero: 'Morphing UAV wing', rover: 'Mars rover robotic arm', motorsport: 'Remote-controlled car', gripper: 'Adaptive gripper', engine: 'Compressed-air engine', bim: 'Building services (BIM)' };
const rows = home.chapters.filter((c) => names[c.id]).map((c) => `<li><span>${c.num}</span>${names[c.id]}</li>`).join('');

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: A; src: url(data:font/woff2;base64,${b64('app/fonts/archivo-latin-standard.woff2')}) format('woff2'); font-stretch: 62% 125%; font-weight: 100 900; }
@font-face { font-family: M; src: url(data:font/woff2;base64,${b64('app/fonts/plex-mono-400.woff2')}) format('woff2'); }
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; overflow: hidden; background: #0b0e12; color: #ece8df; font-family: A, sans-serif; position: relative; }
.bg { position: absolute; inset: 0; background: url(data:image/webp;base64,${b64('public/media/home/posters/intro-d.webp')}) 62% 40% / 1400px auto no-repeat; }
.scrim { position: absolute; inset: 0; background: linear-gradient(90deg, #0b0e12 0%, rgba(11,14,18,.86) 34%, rgba(11,14,18,.1) 64%, transparent); }
.t { position: absolute; left: 64px; top: 60px; bottom: 56px; display: flex; flex-direction: column; justify-content: space-between; }
.k { font-family: M, monospace; font-size: 17px; color: #9a9ca1; letter-spacing: .02em; }
h1 { font-size: 104px; line-height: .86; font-weight: 640; font-stretch: 118%; letter-spacing: -0.045em; }
h1 span { display: block; }
.r { font-size: 24px; color: #c6c2b9; margin-top: 22px; }
ol { position: absolute; right: 56px; bottom: 56px; width: 330px; list-style: none; padding: 14px 18px; background: rgba(11,14,18,.72); font-size: 19px; }
ol::before { content: "IN THIS HALL"; display: block; font-family: M, monospace; font-size: 12px; letter-spacing: .1em; color: #9a9ca1; margin-bottom: 8px; }
li { padding: 6px 0; border-top: 1px solid #2b2d31; }
li span { font-family: M, monospace; font-size: 14px; color: #ff6a3d; display: inline-block; width: 38px; }
.bar { position: absolute; left: 0; top: 0; width: 1200px; height: 6px; background: #ff5a2a; }
</style></head><body><div class="bg"></div><div class="scrim"></div><div class="bar"></div>
<div class="t"><p class="k">Engineering portfolio</p><div><h1><span>Mustafa</span><span>Alhallaq</span></h1><p class="r">Mechanical engineering, Al Hussein Technical University</p></div></div>
<ol>${rows}</ol></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: new URL('app/opengraph-image.png', root).pathname, type: 'png' });
await browser.close();
console.log('app/opengraph-image.png');
