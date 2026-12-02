// Demo clip recorder. Not part of the build. Needs Playwright (require('playwright')) and ffmpeg.
// Fakes the page clock and steps it 1/30 s per frame, so even software rendering gives a smooth clip.
// Clips show the interactions, not real-time speed. Example:
//   OUT=./clips node scripts/record-demo.mjs engine http://localhost:3200/projects/compressed-air-engine/ 19 '[[1,"click","Cutaway"],[4,"view",2]]'
import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
import { mkdirSync, rmSync } from 'fs'; import { execFileSync } from 'child_process';
const [,, name, url, secs, scriptJson] = process.argv;
const script = JSON.parse(scriptJson || '[]').sort((a, b) => a[0] - b[0]);
const W = +(process.env.W || 1280), H = +(process.env.H || 720), FPS = 30;
const dir = `${process.env.TMPDIR || '/tmp'}/demo-frames/${name}`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
await p.addInitScript((q) => { try { localStorage.setItem('gfx-quality', q); } catch {} }, process.env.Q || 'high');
await p.clock.install();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(url, { waitUntil: 'load', timeout: 120000 });
for (let i = 0; i < 60; i++) { await p.clock.runFor(100); await p.waitForTimeout(120); }
const setRange = (idx, v) => p.evaluate(([idx, v]) => {
  const el = [...document.querySelectorAll('.env-explore input[type=range], .env-tech input[type=range]')][idx];
  if (!el) return; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  const lo = +(el.min || 0), hi = +(el.max || 100); set.call(el, String(lo + (hi - lo) * v)); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
}, [idx, v]);
const ranges = []; // active range tweens: {idx, from, to, t0, t1}
const scrolls = []; // {from, to, t0, t1} as fraction of scrollHeight
let drag = null; // {x0,y0,dx,dy,t0,t1}
const ease = (k) => k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k);
const N = Math.round(+secs * FPS); let si = 0;
for (let f = 0; f < N; f++) {
  const t = f / FPS;
  while (si < script.length && script[si][0] <= t) {
    const [, kind, a, c, d] = script[si++];
    try {
      if (kind === 'view') await p.locator('.env-views button').nth(+a).click({ timeout: 5000 });
      if (kind === 'click') await p.getByRole('button', { name: a, exact: false }).first().click({ timeout: 5000 });
      if (kind === 'range') ranges.push({ idx: a, from: c[0], to: c[1], t0: t, t1: t + d });
      if (kind === 'scroll') scrolls.push({ from: a, to: c, t0: t, t1: t + d });
      if (kind === 'drag') { drag = { x0: W * 0.55, y0: H * 0.55, dx: a, dy: c, t0: t, t1: t + d }; await p.mouse.move(drag.x0, drag.y0); await p.mouse.down(); }
      if (kind === 'js') await p.evaluate(a);
    } catch (e) { errs.push(`${kind} ${a}: ${e.message.split('\n')[0]}`); }
  }
  for (const r of ranges) if (t >= r.t0 && t <= r.t1 + 0.05) await setRange(r.idx, r.from + (r.to - r.from) * ease((t - r.t0) / (r.t1 - r.t0)));
  for (const s of scrolls) if (t >= s.t0 && t <= s.t1 + 0.05) await p.evaluate((y) => window.scrollTo(0, y * (document.documentElement.scrollHeight - innerHeight)), s.from + (s.to - s.from) * ease((t - s.t0) / (s.t1 - s.t0)));
  if (drag) { const k = ease((t - drag.t0) / (drag.t1 - drag.t0)); await p.mouse.move(drag.x0 + drag.dx * k, drag.y0 + drag.dy * k); if (t >= drag.t1) { await p.mouse.up(); await p.mouse.move(W - 4, H - 4); drag = null; } }
  await p.clock.runFor(1000 / FPS);
  await p.screenshot({ path: `${dir}/f${String(f).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 92 });
}
await b.close();
const out = `${process.env.OUT || './clips'}/${name}.mp4`; mkdirSync(out.replace(/\/[^/]+$/, ''), { recursive: true });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', `${dir}/f%05d.jpg`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]);
console.log(name, 'frames', N, 'errors', JSON.stringify(errs.slice(0, 6)));
