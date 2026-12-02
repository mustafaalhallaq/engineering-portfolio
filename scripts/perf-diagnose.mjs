// Finds where slow frames come from on a real machine. Not part of the build.
//
//   npm i --no-save playwright-core
//   node scripts/perf-diagnose.mjs http://localhost:3200 msedge [pages...]
//
// For each page it orbits the model for about five seconds under several switches and
// prints mean and p95 frame time for each:
//   base       as shipped
//   noshadow   shadow map no longer re-rendered every frame
//   nolabels   hotspot labels and leader lines hidden (DOM and layout cost)
//   dpr075     canvas rendered at 0.75 pixel ratio (fill-rate cost)
//   noaa       same as base, in a page opened with antialiasing off (MSAA cost)
// It also lists long animation frames (over 33 ms) with the scripts the browser blames,
// which separates main-thread stalls from GPU-bound frames.
import { chromium } from 'playwright-core';

const [, , base = 'http://localhost:3200', channel = 'msedge', ...pages] = process.argv;
const PAGES = pages.length ? pages : ['/projects/adaptive-gripper/', '/projects/compressed-air-engine/', '/projects/rc-car/'];

const init = () => {
  window.__frames = []; window.__loaf = [];
  let last = 0; const tick = (t) => { if (last) window.__frames.push(t - last); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration > 33) window.__loaf.push({ d: Math.round(e.duration), b: Math.round(e.blockingDuration || 0), render: Math.round((e.renderStart && e.startTime) ? e.startTime + e.duration - e.renderStart : 0), scripts: (e.scripts || []).map((s) => `${s.invoker || ''} ${s.sourceFunctionName || ''} ${(s.sourceURL || '').split('/').pop()}:${Math.round(s.duration)}ms`) }); }).observe({ type: 'long-animation-frame', buffered: false });
  } catch { /* older browser */ }
  if (/[?&]noaa\b/.test(location.search)) {
    const o = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, a) { return o.call(this, t, t.startsWith('webgl') ? { ...(a || {}), antialias: false } : a); };
  }
};
const stats = (a) => {
  const s = [...a].sort((x, y) => x - y); const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))] || 0;
  const mean = s.reduce((x, y) => x + y, 0) / (s.length || 1);
  return `mean ${mean.toFixed(1)} ms (${(1000 / mean).toFixed(0)} fps), p50 ${q(0.5).toFixed(1)}, p95 ${q(0.95).toFixed(1)}, max ${q(1).toFixed(0)} ms, frames over 33 ms: ${s.filter((x) => x > 33).length}/${s.length}`;
};
const TOGGLES = {
  base: () => {},
  noshadow: () => { window.__stage.renderer.shadowMap.autoUpdate = false; window.__stage.renderer.shadowMap.needsUpdate = true; },
  nolabels: () => { const st = document.createElement('style'); st.textContent = '.env-hotspots,.env-hot,.env-hot-line{display:none!important}'; document.head.appendChild(st); },
  dpr075: () => { const s = window.__stage; s.renderer.setPixelRatio(0.75); s.renderer.setSize(s.width, s.height, false); s.dpr = 0.75; s.maxDpr = 0.75; },
};

const b = await chromium.launch({ channel, headless: false, args: ['--disable-renderer-backgrounding', '--disable-background-timer-throttling', ...(process.env.GPU === 'high' ? ['--force_high_performance_gpu'] : [])] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(init);
if (process.env.Q) await ctx.addInitScript((q) => { try { localStorage.setItem('gfx-quality', q); } catch {} }, process.env.Q);
const p = await ctx.newPage();
const gpu = await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl'); const e = g && g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
console.log(`GPU: ${gpu}  browser ${channel}  quality ${process.env.Q || 'auto'}`);
for (const u of PAGES) {
  for (const t of [...Object.keys(TOGGLES), 'noaa']) {
    await p.goto(`${base}${u}?debug${t === 'noaa' ? '&noaa' : ''}`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(7000); // past shader compilation and the one-off occlusion bake
    if (t !== 'noaa') await p.evaluate(TOGGLES[t]);
    await p.waitForTimeout(500);
    const c = await p.locator('.env-canvas').boundingBox();
    await p.evaluate(() => { window.__frames = []; window.__loaf = []; });
    await p.mouse.move(c.x + c.width * 0.6, c.y + c.height * 0.5); await p.mouse.down();
    for (let i = 0; i < 300; i++) await p.mouse.move(c.x + c.width * (0.6 + 0.25 * Math.sin(i / 300 * Math.PI * 2)), c.y + c.height * 0.5, { steps: 1 });
    await p.mouse.up();
    const r = await p.evaluate(() => ({ f: window.__frames, l: window.__loaf, tier: document.documentElement.dataset.gfx || '?' }));
    console.log(`${u} ${t.padEnd(8)} ${stats(r.f)}, tier ${r.tier}`);
    if (t === 'base') {
      const top = {}; for (const e of r.l) for (const s of e.scripts) { const k = s.replace(/:\d+ms$/, ''); top[k] = (top[k] || 0) + +s.match(/:(\d+)ms$/)[1]; }
      console.log(`   long frames ${r.l.length}; mean ${(r.l.reduce((a, e) => a + e.d, 0) / (r.l.length || 1)).toFixed(0)} ms, of which rendering ${(r.l.reduce((a, e) => a + e.render, 0) / (r.l.length || 1)).toFixed(0)} ms`);
      for (const [k, v] of Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 6)) console.log(`   script ${v} ms  ${k}`);
    }
  }
}
await b.close();
