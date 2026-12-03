// Measures frame times and draw calls during real interaction, in an installed browser
// with the machine's own GPU. Not part of the build.
//
//   npm i --no-save playwright-core
//   node scripts/perf-frames.mjs http://localhost:4322 msedge      (or chrome)
//   GPU=high node scripts/perf-frames.mjs ...   asks a hybrid laptop for its discrete GPU
//   WAIT=7000 ...                      starts measuring after the arrival has finished
//   HOME_ONLY=1 ...                    measures the home scroll only (for A/B runs against another URL)
//   TRACE=1 ...                        also prints where the time went during the home scroll, per thread
//
// Prints one line per page: mean and 95th-percentile frame time while scrolling (home)
// or orbiting (environments), draw calls per frame, and draws while left idle.
import { chromium } from 'playwright-core';

const [, , base = 'http://localhost:4322', channel = 'msedge', w = '1440', h = '900'] = process.argv;
const WAIT = +(process.env.WAIT || 3000); // ms after load before measuring; the arrival takes about 3 s
const ENVS = ['/projects/morphing-uav-wing/', '/projects/htu-mars-rover-arm/', '/projects/rc-car/', '/projects/adaptive-gripper/', '/projects/compressed-air-engine/', '/experience/epsilon/'];

const init = () => {
  window.__draws = 0; window.__frames = [];
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue;
    for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const o = C.prototype[f]; if (!o) continue;
      C.prototype[f] = function (...a) { window.__draws++; return o.apply(this, a); };
    }
  }
  let last = 0; const tick = (t) => { if (last) window.__frames.push(t - last); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
};
const stats = (a) => {
  const s = [...a].sort((x, y) => x - y); const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))] || 0;
  const mean = s.reduce((x, y) => x + y, 0) / (s.length || 1);
  return `mean ${mean.toFixed(1)} ms (${(1000 / mean).toFixed(0)} fps), p95 ${q(0.95).toFixed(1)} ms`;
};

// channel "swiftshader" runs the bundled headless Chromium on the software renderer: frame
// times then mean nothing, but draw calls and idle behaviour are still exact.
const soft = channel === 'swiftshader';
const b = await chromium.launch({ channel: soft ? undefined : channel, headless: soft, args: [...(soft ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []),'--disable-renderer-backgrounding', '--disable-background-timer-throttling', ...(process.env.GPU === 'high' ? ['--force_high_performance_gpu'] : [])] });
const ctx = await b.newContext({ viewport: { width: +w, height: +h } });
await ctx.addInitScript(init);
if (process.env.Q) await ctx.addInitScript((q) => { try { localStorage.setItem('gfx-quality', q); } catch {} }, process.env.Q);
const p = await ctx.newPage();
const tier = async () => p.evaluate(() => document.documentElement.dataset.gfx || '?');
const gpu = await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl'); const e = g && g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
console.log(`GPU: ${gpu}  viewport ${w}x${h}  browser ${channel}`);
await p.goto(base + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(WAIT);
await p.evaluate(() => { window.__frames = []; window.__draws = 0; });
const H = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
if (process.env.TRACE) await b.startTracing(p, { categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8.execute', 'blink', 'cc', 'gpu', 'viz'] });
for (let y = 0; y < H; y += 40) { await p.mouse.wheel(0, 40); await p.waitForTimeout(16); }
let r = await p.evaluate(() => ({ f: window.__frames, d: window.__draws }));
console.log(`home scroll: ${stats(r.f)}, draw calls per frame ${(r.d / r.f.length).toFixed(0)}, tier ${await tier()}, canvas ${await p.evaluate(() => [...document.querySelectorAll('canvas')].map((c) => c.width + 'x' + c.height).join(','))}`);
if (process.env.TRACE) {
  // Busy time per thread, and the ten longest event names on each busy thread (nested events overlap).
  const ev = JSON.parse((await b.stopTracing()).toString()).traceEvents;
  const names = new Map(ev.filter((e) => e.name === 'thread_name').map((e) => [`${e.pid}:${e.tid}`, e.args.name]));
  const top = new Map(), byName = new Map();
  for (const e of ev) {
    if (e.ph !== 'X' || !e.dur) continue;
    const k = `${e.pid}:${e.tid}`; const t = names.get(k) || k;
    if (!byName.has(t)) byName.set(t, new Map());
    byName.get(t).set(e.name, (byName.get(t).get(e.name) || 0) + e.dur);
    if (e.name === 'ThreadControllerImpl::RunTask' || e.name === 'RunTask') top.set(t, (top.get(t) || 0) + e.dur);
  }
  for (const [t, us] of [...top].sort((a, b) => b[1] - a[1]).slice(0, 6)) {
    console.log(`  thread ${t}: ${(us / 1000).toFixed(0)} ms busy`);
    [...byName.get(t)].sort((a, b) => b[1] - a[1]).slice(1, 11).forEach(([n, v]) => console.log(`      ${(v / 1000).toFixed(0).padStart(6)} ms ${n}`));
  }
}
if (process.env.HOME_ONLY) { await b.close(); process.exit(0); }
await p.waitForTimeout(2500); await p.evaluate(() => { window.__draws = 0; }); await p.waitForTimeout(2000);
console.log(`home idle: ${await p.evaluate(() => window.__draws)} draw calls in 2 s`);
for (const u of ENVS) {
  await p.goto(base + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(WAIT);
  const c = await p.locator('.env-canvas').boundingBox();
  await p.evaluate(() => { window.__frames = []; window.__draws = 0; });
  await p.mouse.move(c.x + c.width * 0.85, c.y + c.height * 0.3); await p.mouse.down();
  await p.mouse.move(c.x + c.width * 0.95, c.y + c.height * 0.35, { steps: 90 }); await p.mouse.up();
  await p.waitForTimeout(1200);
  r = await p.evaluate(() => ({ f: window.__frames.slice(0, 150), d: window.__draws, n: window.__frames.length }));
  await p.evaluate(() => { window.__draws = 0; }); await p.waitForTimeout(2000);
  const idle = await p.evaluate(() => window.__draws);
  await p.waitForTimeout(14000); await p.evaluate(() => { window.__draws = 0; }); await p.waitForTimeout(2000);
  const paused = await p.evaluate(() => window.__draws);
  console.log(`${u} orbit: ${stats(r.f)}, draw calls per frame ${(r.d / r.n).toFixed(0)}, draws in 2 s idle ${idle}, after 16 s without input ${paused}, tier ${await tier()}`);
}
await b.close();
