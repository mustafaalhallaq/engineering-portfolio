// Controlled performance benchmark, run in an installed browser on real hardware. Not part of the build.
//
//   npm i --no-save playwright-core
//   node scripts/perf-bench.mjs <base-url> <label> [msedge|chrome] > result.json
//   GPU=high ...   asks a hybrid laptop for its discrete GPU (Chromium switch)
//   Q=medium ...   pins a quality tier (stored the way the site's own picker stores it); omit for automatic
//   RUNS=3 ...     repetitions, each in a fresh browser profile (cold cache)
//   FAST=1 ...     home and two environments only
//
// The browser window is 1440 x 900 at the screen's own pixel ratio (no emulation), so the
// numbers include the real fill cost. Every segment reports mean fps, median and 95th-percentile
// frame time from requestAnimationFrame, long animation frames (over 50 ms), draw calls and
// triangles per frame, main-thread busy share, JS heap and, on Windows, 3D-engine GPU use.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';

const [, , base = 'http://localhost:4322', label = 'run', channel = 'msedge'] = process.argv;
const RUNS = +(process.env.RUNS || 3);
const ENVS = process.env.FAST ? ['/projects/rc-car/', '/projects/compressed-air-engine/'] : ['/projects/rc-car/', '/projects/compressed-air-engine/', '/projects/morphing-uav-wing/', '/projects/htu-mars-rover-arm/', '/projects/adaptive-gripper/', '/experience/epsilon/'];

const init = () => {
  const w = window; w.__d = 0; w.__tri = 0; w.__f = []; w.__loaf = []; w.__ev = []; w.__lcp = 0; w.__cls = 0;
  for (const C of [w.WebGL2RenderingContext, w.WebGLRenderingContext]) {
    if (!C) continue;
    const wrap = (f, tri) => { const o = C.prototype[f]; if (!o) return; C.prototype[f] = function (...a) { w.__d++; w.__tri += tri(a); return o.apply(this, a); }; };
    wrap('drawElements', (a) => (a[0] === 4 ? a[1] / 3 : 0)); wrap('drawArrays', (a) => (a[0] === 4 ? a[2] / 3 : 0));
    wrap('drawElementsInstanced', (a) => (a[0] === 4 ? (a[1] / 3) * a[4] : 0)); wrap('drawArraysInstanced', (a) => (a[0] === 4 ? (a[2] / 3) * a[3] : 0));
  }
  let last = 0; const tick = (t) => { if (last) w.__f.push(t - last); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  const ob = (type, fn, o = {}) => { try { new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type, buffered: true, ...o }); } catch { /* unsupported */ } };
  ob('long-animation-frame', (e) => w.__loaf.push(e.duration));
  ob('event', (e) => w.__ev.push(e.duration), { durationThreshold: 16 });
  ob('largest-contentful-paint', (e) => { w.__lcp = e.startTime; });
  ob('layout-shift', (e) => { if (!e.hadRecentInput) w.__cls += e.value; });
};

// GPU 3D-engine utilisation on Windows, sampled once a second for the whole run
let gpuSamples = [];
function gpuMonitor() {
  if (process.platform !== 'win32') return () => {};
  const ps = spawn('typeperf', ['\\GPU Engine(*engtype_3D)\\Utilization Percentage', '-si', '1'], { windowsHide: true });
  let buf = '';
  ps.stdout.on('data', (d) => {
    buf += d.toString(); const lines = buf.split(/\r?\n/); buf = lines.pop();
    for (const ln of lines) {
      if (!/^"\d\d\//.test(ln)) continue;
      const v = ln.split('","').slice(1).map((x) => parseFloat(x.replace(/"/g, ''))).filter((x) => Number.isFinite(x));
      gpuSamples.push({ t: Date.now(), v: v.reduce((a, b) => a + b, 0) });
    }
  });
  return () => ps.kill();
}

const stats = (a) => {
  const s = [...a].sort((x, y) => x - y); const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))] || 0;
  const mean = s.reduce((x, y) => x + y, 0) / (s.length || 1);
  return { frames: s.length, fps: +(1000 / mean).toFixed(1), median: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), p99: +q(0.99).toFixed(1) };
};

async function segment(p, cdp, name, fn) {
  await p.evaluate(() => { window.__f = []; window.__d = 0; window.__tri = 0; window.__loaf = []; window.__ev = []; });
  const m0 = await cdp.send('Performance.getMetrics'); const t0 = Date.now();
  await fn();
  const t1 = Date.now(); const m1 = await cdp.send('Performance.getMetrics');
  const r = await p.evaluate(() => ({ f: window.__f, d: window.__d, tri: window.__tri, loaf: window.__loaf, ev: window.__ev, gfx: document.documentElement.dataset.gfx || '' }));
  const met = (m, k) => m.metrics.find((x) => x.name === k)?.value ?? 0;
  const busy = (met(m1, 'TaskDuration') - met(m0, 'TaskDuration')) / ((t1 - t0) / 1000);
  const g = gpuSamples.filter((x) => x.t >= t0 && x.t <= t1).map((x) => x.v);
  return {
    name, ...stats(r.f), drawsPerFrame: Math.round(r.d / Math.max(1, r.f.length)), trianglesPerFrame: Math.round(r.tri / Math.max(1, r.f.length)),
    longFrames: r.loaf.filter((x) => x > 50).length, longestFrame: Math.round(Math.max(0, ...r.loaf)), slowestEvent: Math.round(Math.max(0, ...r.ev)),
    mainThreadBusy: +busy.toFixed(2), gpu3d: g.length ? Math.round(g.reduce((a, b) => a + b, 0) / g.length) : null,
    heapMB: +(met(m1, 'JSHeapUsedSize') / 1048576).toFixed(1), tier: r.gfx,
  };
}

async function oneRun(i) {
  const b = await chromium.launch({ channel, headless: false, args: ['--window-size=1440,900', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', ...(process.env.GPU === 'high' ? ['--force_high_performance_gpu'] : [])] });
  const ctx = await b.newContext({ viewport: null });
  await ctx.addInitScript(init);
  if (process.env.Q) await ctx.addInitScript((q) => { try { localStorage.setItem('gfx-quality', q); } catch { /* */ } }, process.env.Q);
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p); await cdp.send('Performance.enable');
  const out = { run: i, segments: [] };
  const t0 = Date.now();
  await p.goto(base + '/', { waitUntil: 'load' });
  out.loadMs = Date.now() - t0;
  await p.waitForTimeout(6000);
  const env = await p.evaluate(() => {
    const g = document.createElement('canvas').getContext('webgl'); const e = g && g.getExtension('WEBGL_debug_renderer_info');
    const res = performance.getEntriesByType('resource').concat(performance.getEntriesByType('navigation'));
    return { gpu: e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown', dpr: devicePixelRatio, w: innerWidth, h: innerHeight, lcp: Math.round(window.__lcp), cls: +window.__cls.toFixed(3), transferKB: Math.round(res.reduce((a, r) => a + (r.transferSize || 0), 0) / 1024), requests: res.length };
  });
  Object.assign(out, env);
  await p.mouse.move(720, 450);
  const H = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  out.segments.push(await segment(p, cdp, 'home scroll (100 px per 50 ms)', async () => { for (let y = 0; y < H; y += 100) { await p.mouse.wheel(0, 100); await p.waitForTimeout(50); } await p.waitForTimeout(800); }));
  out.segments.push(await segment(p, cdp, 'home rapid scroll up', async () => { for (let y = 0; y < H; y += 400) { await p.mouse.wheel(0, -400); await p.waitForTimeout(16); } await p.waitForTimeout(800); }));
  out.segments.push(await segment(p, cdp, 'home pointer parallax', async () => { for (let k = 0; k < 120; k++) { await p.mouse.move(400 + k * 6, 300 + Math.sin(k / 9) * 120); await p.waitForTimeout(16); } }));
  await p.waitForTimeout(4500);
  out.segments.push(await segment(p, cdp, 'home idle 3 s', async () => { await p.waitForTimeout(3000); }));
  for (const u of ENVS) {
    await p.goto(base + u, { waitUntil: 'load' }); await p.waitForTimeout(5000);
    const c = await p.locator('.env-canvas').boundingBox();
    if (!c) continue;
    out.segments.push(await segment(p, cdp, `${u} hover`, async () => { for (let k = 0; k < 120; k++) { await p.mouse.move(c.x + c.width * (0.35 + 0.4 * k / 120), c.y + c.height * (0.4 + 0.15 * Math.sin(k / 10))); await p.waitForTimeout(16); } }));
    out.segments.push(await segment(p, cdp, `${u} orbit`, async () => { await p.mouse.move(c.x + c.width * 0.55, c.y + c.height * 0.45); await p.mouse.down(); await p.mouse.move(c.x + c.width * 0.85, c.y + c.height * 0.5, { steps: 90 }); await p.mouse.up(); await p.waitForTimeout(1200); }));
    out.segments.push(await segment(p, cdp, `${u} stations`, async () => { const bs = await p.$$('.env-views button'); for (const btn of bs.slice(0, 4)) { await btn.click().catch(() => {}); await p.waitForTimeout(1600); } }));
    await p.waitForTimeout(16000);
    out.segments.push(await segment(p, cdp, `${u} idle after 16 s`, async () => { await p.waitForTimeout(2000); }));
  }
  // repeated client-side navigation: does memory or frame time creep up?
  await p.goto(base + '/', { waitUntil: 'load' }); await p.waitForTimeout(4000);
  const heap = [];
  for (let k = 0; k < 5; k++) {
    for (const href of ['/projects/rc-car/', '/certificates/', '/projects/compressed-air-engine/', '/']) {
      await p.evaluate((h) => { const a = [...document.querySelectorAll('a[href]')].find((x) => new URL(x.href).pathname.replace(/^\/engineering-portfolio/, '') === h); if (a) a.click(); else location.href = h; }, href);
      await p.waitForTimeout(3500);
      if (href === '/certificates/') { const btn = await p.$('.cred-actions button'); if (btn) { await btn.click(); await p.waitForTimeout(2500); await p.keyboard.press('Escape'); await p.waitForTimeout(800); } }
    }
    await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
    const m = await cdp.send('Performance.getMetrics');
    heap.push(+(m.metrics.find((x) => x.name === 'JSHeapUsedSize').value / 1048576).toFixed(1));
  }
  out.heapAfterEachCycleMB = heap;
  out.segments.push(await segment(p, cdp, 'home scroll after 5 navigation cycles', async () => { const H2 = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight); for (let y = 0; y < Math.min(H2, 3000); y += 100) { await p.mouse.wheel(0, 100); await p.waitForTimeout(50); } await p.waitForTimeout(800); }));
  await b.close();
  return out;
}

const stopGpu = gpuMonitor();
const runs = [];
for (let i = 1; i <= RUNS; i++) runs.push(await oneRun(i));
stopGpu();
console.log(JSON.stringify({ label, base, channel, gpuSwitch: process.env.GPU || 'default', quality: process.env.Q || 'auto', when: new Date().toISOString(), runs }, null, 1));
