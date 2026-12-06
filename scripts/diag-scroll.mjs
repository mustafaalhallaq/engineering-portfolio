// Diagnoses home-scroll stalls on real hardware. Headed Edge, 1440 x 900 window, default GPU.
//   node diag-scroll.mjs > results\diag-scroll.json
// For each build (V4.0 :4401, V5.0 :4402, V5.1 :4403, and V5.1 with CSS smooth scrolling off) it loads the
// home page, waits 8 s, then scrolls exactly like perf-bench (wheel 100 px every 50 ms) while recording:
// every rAF interval with the WebGL draws issued in it, long animation frames with script attribution,
// heavy WebGL calls, and a DevTools trace summarised per thread (top events, and every event over 30 ms).
import { chromium } from 'playwright-core';
const RUNS = +(process.env.RUNS || 2);
const CASES = [
  { name: 'v40', url: 'http://localhost:4401/' },
  { name: 'v50', url: 'http://localhost:4402/' },
  { name: 'v51', url: 'http://localhost:4403/' },
  { name: 'v51-nosmoothcss', url: 'http://localhost:4403/', css: 'html{scroll-behavior:auto!important}' },
];
const init = () => {
  const w = window; w.__ticks = []; w.__d = 0; w.__heavy = {}; w.__loaf = []; w.__on = false;
  for (const C of [w.WebGL2RenderingContext, w.WebGLRenderingContext]) {
    if (!C) continue;
    for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = C.prototype[f]; if (o) C.prototype[f] = function (...a) { w.__d++; return o.apply(this, a); }; }
    for (const f of ['compileShader', 'linkProgram', 'getProgramParameter', 'texImage2D', 'texSubImage2D', 'texStorage2D', 'bufferData', 'readPixels', 'getError', 'renderbufferStorageMultisample', 'finish']) {
      const o = C.prototype[f]; if (!o) continue;
      C.prototype[f] = function (...a) { if (!w.__on) return o.apply(this, a); const t = performance.now(); const r = o.apply(this, a); const e = w.__heavy[f] || (w.__heavy[f] = { n: 0, ms: 0, max: 0 }); const d = performance.now() - t; e.n++; e.ms += d; e.max = Math.max(e.max, d); return r; };
    }
  }
  let last = 0; const tick = (t) => { if (last && w.__on) w.__ticks.push([+(t - last).toFixed(1), w.__d]); w.__d = 0; last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!w.__on) return; w.__loaf.push({ t: Math.round(e.startTime), d: Math.round(e.duration), block: Math.round(e.blockingDuration), render: e.renderStart ? Math.round(e.startTime + e.duration - e.renderStart) : 0, styleLayout: e.styleAndLayoutStart ? Math.round(e.startTime + e.duration - e.styleAndLayoutStart) : 0, scripts: e.scripts.map((s) => ({ d: Math.round(s.duration), inv: s.invoker, type: s.invokerType, src: (s.sourceURL || '').split('/').pop(), fn: s.sourceFunctionName, pos: s.sourceCharPosition, forced: Math.round(s.forcedStyleAndLayoutDuration) })) }); })).observe({ type: 'long-animation-frame', buffered: false }); } catch { /* */ }
};
const out = { when: new Date().toISOString(), cases: [] };
for (const c of CASES) for (let r = 1; r <= RUNS; r++) {
  const b = await chromium.launch({ channel: 'msedge', headless: false, args: ['--window-size=1440,900', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
  const ctx = await b.newContext({ viewport: null });
  await ctx.addInitScript(init);
  if (c.css) await ctx.addInitScript((css) => { document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); }); }, c.css);
  const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
  await p.goto(c.url, { waitUntil: 'load' }); await p.waitForTimeout(8000);
  await p.mouse.move(720, 450);
  const ev = []; cdp.on('Tracing.dataCollected', (d) => { for (const e of d.value) if (e.ph === 'X' || e.ph === 'M') ev.push(e); });
  await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline.frame,gpu,viz,blink,cc,v8.execute', transferMode: 'ReportEvents' });
  await p.evaluate(() => { window.__on = true; });
  const H = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (let y = 0; y < H; y += 100) { await p.mouse.wheel(0, 100); await p.waitForTimeout(50); }
  await p.waitForTimeout(800);
  await p.evaluate(() => { window.__on = false; });
  await cdp.send('Tracing.end'); await new Promise((res) => cdp.once('Tracing.tracingComplete', res));
  const res = await p.evaluate(() => ({ ticks: window.__ticks, loaf: window.__loaf, heavy: window.__heavy, gfx: document.documentElement.dataset.gfx, dpr: devicePixelRatio, w: innerWidth, h: innerHeight }));
  await b.close();
  // trace summary per named thread
  const names = new Map(); for (const e of ev) if (e.ph === 'M' && e.name === 'thread_name') names.set(e.pid + ':' + e.tid, e.args.name);
  const per = {}; const longEv = [];
  for (const e of ev) {
    if (e.ph !== 'X' || !e.dur) continue; const th = names.get(e.pid + ':' + e.tid) || 'other';
    if (!/CrRendererMain|CrGpuMain|VizCompositorThread|Compositor|CrBrowserMain/.test(th)) continue;
    const m = per[th] || (per[th] = {}); const k = e.name; const x = m[k] || (m[k] = [0, 0, 0]); x[0]++; x[1] += e.dur / 1000; x[2] = Math.max(x[2], e.dur / 1000);
    if (e.dur > 30000) longEv.push([th, e.name, Math.round(e.dur / 1000), Math.round(e.ts / 1000)]);
  }
  const top = Object.fromEntries(Object.entries(per).map(([th, m]) => [th, Object.entries(m).sort((a, b) => b[1][1] - a[1][1]).slice(0, 15).map(([k, v]) => [k, v[0], Math.round(v[1]), Math.round(v[2])])]));
  const t = res.ticks.map((x) => x[0]).sort((a, b) => a - b);
  const q = (k) => t[Math.min(t.length - 1, Math.floor(k * t.length))];
  const rendered = res.ticks.filter((x) => x[1] > 0);
  out.cases.push({ case: c.name, run: r, gfx: res.gfx, dpr: res.dpr, view: `${res.w}x${res.h}`,
    frames: t.length, fps: +(1000 / (t.reduce((a, b) => a + b, 0) / t.length)).toFixed(1), median: q(0.5), p95: q(0.95), over50: t.filter((x) => x > 50).length,
    renderedTicks: rendered.length, emptyTicks: res.ticks.length - rendered.length,
    // what the frame before and the frame of each long gap looked like (dt, draws)
    gaps: res.ticks.map((x, i) => [i, x[0], x[1], res.ticks[i - 1]?.[1] ?? null]).filter((x) => x[1] > 50).slice(0, 40),
    heavyGl: res.heavy, loaf: res.loaf.slice(0, 60), longTraceEvents: longEv.slice(0, 80), traceTop: top });
  console.error(`${c.name} run ${r}: ${out.cases.at(-1).fps} fps, p95 ${out.cases.at(-1).p95}, gaps>50 ${out.cases.at(-1).over50}`);
}
console.log(JSON.stringify(out));
