'use client';
/**
 * The V5 opening: a wind-tunnel test section holding the report wing. Name, links and the
 * exhibition index are ordinary HTML and complete before any script runs; a still of the
 * scene stands in until the live view has drawn its first frame.
 */
import { useEffect, useRef, useState } from 'react';
import type { Layer, SectionReading, TestSection } from '@/lib/v5/test-section';
import { withBase } from '@/lib/media';

export interface IndexEntry { id: string; num: string; label: string }

/** The free part of the opening for the wing: right of the copy on desktop, between copy and panel on phones. */
function fitRect(sec: HTMLElement, W: number, H: number) {
  const q = (s: string) => sec.querySelector(s)?.getBoundingClientRect();
  const top0 = sec.getBoundingClientRect().top;
  const copy = q('.ts-copy'), hud = q('.ts-hud'), idx = q('.ts-index');
  if (W < 700) {
    const t = copy ? copy.bottom - top0 + 4 : H * 0.4, b = hud ? hud.top - top0 - 4 : H * 0.85;
    return { left: 4, top: t, right: W - 4, bottom: Math.max(t + 160, b) };
  }
  if (W < 1000) {
    const t = copy ? copy.bottom - top0 : H * 0.45, b = hud ? hud.top - top0 : H * 0.8;
    return { left: 24, top: t, right: W - 24, bottom: Math.max(t + 200, b) };
  }
  const bottom = idx ? idx.top - top0 - 8 : H - 60;
  const hb = hud ? hud.top - top0 - 12 : bottom;
  return { left: W * 0.4, top: 92, right: W - 40, bottom: Math.max(hb, H * 0.5) };
}

const CW = 300, CH = 132, PAD = 26;

function Chart({ r, pMin, pMax }: { r: SectionReading | null; pMin: number; pMax: number }) {
  const x = (k: number) => PAD + k * (CW - PAD - 8);
  if (r && r.layer !== 'pressure') {
    // the section outline, true to scale: y over chord, both from the cut
    const all = [...r.upper, ...r.lower];
    const yMid = all.length ? (Math.max(...all.map((q) => q.y)) + Math.min(...all.map((q) => q.y))) / 2 : 0;
    const sc = (CW - PAD - 8);
    const yy = (y: number) => (CH - 22) / 2 + 4 - ((y - yMid) / Math.max(0.01, r.chord)) * sc;
    const path = (s: SectionReading['upper']) => s.length > 1 ? 'M' + s.map((q) => `${x(q.x).toFixed(1)},${yy(q.y).toFixed(1)}`).join(' L') : '';
    const t = all.length ? (Math.max(...all.map((q) => q.y)) - Math.min(...all.map((q) => q.y))) : 0;
    return (
      <svg className="ts-chart" viewBox={`0 0 ${CW} ${CH}`} role="img" aria-label={`Section outline cut from the mesh at ${r.station.toFixed(2)} metres from the centreline. Chord ${Math.round(r.chord * 1000)} millimetres.`}>
        <line x1={PAD} x2={CW - 8} y1={yy(yMid)} y2={yy(yMid)} className="ts-grid" strokeDasharray="4 3" />
        {[0, 0.25, 0.5, 0.75, 1].map((k) => <g key={k}><line x1={x(k)} x2={x(k)} y1={10} y2={CH - 22} className="ts-grid" /><text x={x(k)} y={CH - 6} textAnchor="middle" className="ts-tick">{k}</text></g>)}
        <text x={CW - 8} y={CH - 16} textAnchor="end" className="ts-tick">x / c</text>
        <text x={PAD} y={12} className="ts-tick">depth {(t * 1000).toFixed(0)} mm, incl. any body or fin</text>
        <path d={path(r.upper)} className="ts-up" />
        <path d={path(r.lower)} className="ts-lo" />
      </svg>
    );
  }
  const y = (p: number) => 8 + (1 - (p - pMin) / Math.max(1, pMax - pMin)) * (CH - 8 - 22);
  const line = (s: SectionReading['upper']) => s.length > 1 ? 'M' + s.map((q) => `${x(q.x).toFixed(1)},${y(q.p).toFixed(1)}`).join(' L') : '';
  const ticks = [pMin, (pMin + pMax) / 2, pMax];
  return (
    <svg className="ts-chart" viewBox={`0 0 ${CW} ${CH}`} role="img" aria-label={r && r.chord > 0 ? `Chordwise imported surface pressure at ${r.station.toFixed(2)} metres from the centreline, between ${Math.round(r.pMin)} and ${Math.round(r.pMax)} pascals.` : 'Chordwise surface pressure chart'}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD} x2={CW - 8} y1={y(t)} y2={y(t)} className="ts-grid" />
          <text x={PAD - 4} y={y(t) + 3} textAnchor="end" className="ts-tick">{Math.round(t)}</text>
        </g>
      ))}
      {[0, 0.25, 0.5, 0.75, 1].map((k) => <text key={k} x={x(k)} y={CH - 6} textAnchor="middle" className="ts-tick">{k}</text>)}
      <text x={CW - 8} y={CH - 16} textAnchor="end" className="ts-tick">x / c</text>
      {r && <path d={line(r.upper)} className="ts-up" />}
      {r && <path d={line(r.lower)} className="ts-lo" />}
    </svg>
  );
}

const LAYER_UI: { id: Layer; label: string }[] = [
  { id: 'mode1', label: 'Mode 1' },
  { id: 'mode3', label: 'Mode 3' },
  { id: 'pressure', label: 'Pressure' },
];
const FREQ: Record<Layer, string> = { mode1: '12.86 Hz', mode3: '78.42 Hz', pressure: '' };

export default function TestSectionHero({ children, index, onReady }: { children: React.ReactNode; index: IndexEntry[]; onReady?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<TestSection | null>(null);
  const [state, setState] = useState<'poster' | 'live' | 'static'>('poster');
  const [reading, setReading] = useState<SectionReading | null>(null);
  const [range, setRange] = useState({ pMin: 106.7, pMax: 937.5, halfSpan: 1.86 });
  const [station, setStation] = useState(0.45);
  const [layer, setLayer] = useState<Layer>('mode1');
  const pick = (l: Layer) => { setLayer(l); api.current?.setLayer(l); };

  useEffect(() => {
    let alive = true;
    const el = host.current!;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ok = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })();
    if (!ok) { setState('static'); onReady?.(); return; }
    let raf = 0;
    (async () => {
      try {
        const { mountTestSection } = await import('@/lib/v5/test-section');
        if (!alive) return;
        const ts = await mountTestSection(el, { reduced, mobile: () => innerWidth < 700, rect: (W, H) => fitRect(el.closest('.ts-hero') as HTMLElement, W, H), onFirstFrame: () => { if (alive) { setState('live'); onReady?.(); } } });
        if (!alive) { ts.dispose(); return; }
        api.current = ts;
        setRange(ts.range);
        ts.onReading((r) => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { setReading(r); setStation(r.station); }); });
      } catch (e) {
        console.error(e);
        if (alive) { setState('static'); onReady?.(); }
      }
    })();
    return () => { alive = false; cancelAnimationFrame(raf); api.current?.dispose(); api.current = null; };
  }, [onReady]);

  const half = range.halfSpan;
  return (
    <section id="ch-intro" className="chapter ts-hero" data-state={state} aria-labelledby="hero-name">
      <div className="ts-stage" aria-hidden="true">
        <picture className="ts-poster">
          <source media="(max-width: 699px)" srcSet={withBase('/media/home/v5/test-section-m.webp')} />
          <img src={withBase('/media/home/v5/test-section-d.webp')} alt="" decoding="async" fetchPriority="high" />
        </picture>
        <div ref={host} className="ts-host" />
      </div>
      <div className="ts-copy">{children}</div>

      <aside className="ts-hud" aria-label="Section through the report wing">
        <div className="ts-hud-head">
          <p className="mono ts-hud-t">Section A-A</p>
          <p className="mono ts-hud-v">z {station.toFixed(2)} m{reading && reading.chord > 0 ? <> · c {Math.round(reading.chord * 1000)} mm</> : null}</p>
        </div>
        <div className="ts-layers" role="radiogroup" aria-label="Surface result">
          {LAYER_UI.map((l) => (
            <button key={l.id} type="button" role="radio" aria-checked={layer === l.id} onClick={() => pick(l.id)} disabled={state !== 'live'}>{l.label}{FREQ[l.id] && <span>{FREQ[l.id]}</span>}</button>
          ))}
        </div>
        <Chart r={reading} pMin={range.pMin} pMax={range.pMax} />
        <p className="ts-key mono"><span className="ts-k-up" /> upper surface <span className="ts-k-lo" /> lower surface</p>
        <label className="ts-slider">
          <span className="mono">Move the light sheet along the span</span>
          <input
            type="range" min={-half * 0.99} max={half * 0.99} step={0.005} defaultValue={-0.45}
            onChange={(e) => api.current?.setStation(parseFloat(e.target.value))}
            onPointerDown={() => api.current?.stopAuto()}
            disabled={state !== 'live'}
            aria-valuetext={`${station.toFixed(2)} metres from the centreline`}
          />
        </label>
        <div className="ts-legend" aria-hidden="true">{layer === 'pressure' ? <><span>{Math.round(range.pMin)}</span><i /><span>{Math.round(range.pMax)} Pa</span></> : <><span>0</span><i /><span>1, relative</span></>}</div>
        <p className="ts-src">{layer === 'pressure'
          ? <>Fluent surface pressure as imported into ANSYS Mechanical for my structural runs. The mapping has known problems, listed in the <a href={withBase('/projects/morphing-uav-wing/')}>wing study</a>.</>
          : <>Mode shape and frequency from my ANSYS modal analysis (Structural Steel, the Workbench default). Colour is relative displacement; the motion is slowed and exaggerated to be visible. The section is cut from the same mesh in your browser.</>}</p>
      </aside>

      <nav className="ts-index" aria-label="Exhibition">
        <ol>
          {index.map((e) => (
            <li key={e.id}><a href={`#ch-${e.id}`}><span className="mono">{e.num}</span>{e.label}</a></li>
          ))}
        </ol>
      </nav>
    </section>
  );
}
