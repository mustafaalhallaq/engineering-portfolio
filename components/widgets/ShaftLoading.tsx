'use client';
import { useMemo, useState } from 'react';

interface P { x: number; label: string; R?: number; F?: number }
interface Shaft { length: number; supports: P[]; loads: P[] }

/** Shear and moment for point loads on a simply supported shaft. Reactions up, gear loads down. */
function diagrams(s: Shaft) {
  const events = [...s.supports.map((p) => ({ x: p.x, f: p.R! })), ...s.loads.map((p) => ({ x: p.x, f: -p.F! }))].sort((a, b) => a.x - b.x);
  const V = (x: number) => events.filter((e) => e.x <= x).reduce((a, e) => a + e.f, 0);
  const M = (x: number) => events.filter((e) => e.x <= x).reduce((a, e) => a + e.f * (x - e.x), 0);
  return { V, M, events };
}

export default function ShaftLoading({ shafts }: { shafts: Record<string, Shaft> }) {
  const [id, setId] = useState('B');
  const s = shafts[id];
  const { V, M, events } = useMemo(() => diagrams(s), [s]);
  const [pos, setPos] = useState(15);
  const xs = Array.from({ length: s.length * 4 + 1 }, (_, i) => i / 4);
  const vMax = Math.max(...xs.map((x) => Math.abs(V(x)))) * 1.25;
  const mMax = Math.max(...xs.map((x) => Math.abs(M(x)))) * 1.2;
  const W = 640, L = 40, R = 14;
  const px = (x: number) => L + (x / s.length) * (W - L - R);
  const yV = (v: number) => 150 + 32 - (v / vMax) * 32;
  const yM = (m: number) => 270 - (m / mMax) * 70;
  const vPath = xs.map((x, i) => `${i ? 'L' : 'M'}${px(x)},${yV(V(x))}`).join(' ');
  const mPath = `M${px(0)},${yM(0)} ` + xs.map((x) => `L${px(x)},${yM(M(x))}`).join(' ') + ` L${px(s.length)},${yM(0)} Z`;
  const p = Math.min(pos, s.length);
  const peak = xs.reduce((a, x) => (Math.abs(M(x)) > Math.abs(M(a)) ? x : a), 0);

  return (
    <div className="widget-interactive">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {Object.keys(shafts).map((k) => (
          <button key={k} type="button" onClick={() => { setId(k); setPos(Math.min(pos, shafts[k].length)); }} aria-pressed={id === k}
            className={`mono border px-3 py-1.5 ${id === k ? 'border-accent text-accent' : 'border-line hover:border-ink'}`}>Shaft {k}</button>
        ))}
        <span className="mono ml-auto text-muted">Length {s.length} mm · peak moment {Math.abs(M(peak)).toFixed(1)} N·mm at x = {peak} mm</span>
      </div>
      <svg viewBox={`0 0 ${W} 300`} className="mx-auto block w-full max-w-[980px]" role="img" aria-label={`Loading, shear force and bending moment diagrams for shaft ${id}.`}>
        {/* Shaft and loads */}
        <rect x={px(0)} y={52} width={px(s.length) - px(0)} height={8} fill="var(--paper-3)" stroke="var(--ink)" strokeWidth="1" />
        {s.supports.map((q) => (
          <g key={q.label}>
            <path d={`M${px(q.x)},60 l-8,14 h16 z`} fill="none" stroke="var(--ink)" />
            <line x1={px(q.x)} x2={px(q.x)} y1={100} y2={78} stroke="var(--steel)" strokeWidth="1.5" markerEnd="url(#arr)" />
            <text x={px(q.x)} y={114} textAnchor="middle" fontSize="11" fill="var(--steel)" fontFamily="var(--font-mono)">{q.R} N</text>
            <text x={px(q.x)} y={127} textAnchor="middle" fontSize="10" fill="var(--muted)">{q.label}</text>
          </g>
        ))}
        {s.loads.map((q) => (
          <g key={q.label}>
            <line x1={px(q.x)} x2={px(q.x)} y1={14} y2={48} stroke="var(--accent)" strokeWidth="1.5" markerEnd="url(#arrA)" />
            <text x={px(q.x) + 5} y={14} fontSize="11" fill="var(--accent)" fontFamily="var(--font-mono)">{q.F} N</text>
            <text x={px(q.x) + 5} y={27} fontSize="10" fill="var(--muted)">{q.label}</text>
          </g>
        ))}
        <defs>
          <marker id="arr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--steel)" /></marker>
          <marker id="arrA" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--accent)" /></marker>
        </defs>
        {/* Shear */}
        <text x={4} y={152} fontSize="10" fill="var(--muted)" fontFamily="var(--font-mono)">V (N)</text>
        <line x1={px(0)} x2={px(s.length)} y1={yV(0)} y2={yV(0)} stroke="var(--line-strong)" />
        <path d={vPath} fill="none" stroke="var(--ink)" strokeWidth="1.5" />
        {/* Moment */}
        <text x={4} y={210} fontSize="10" fill="var(--muted)" fontFamily="var(--font-mono)">M (N·mm)</text>
        <line x1={px(0)} x2={px(s.length)} y1={yM(0)} y2={yM(0)} stroke="var(--line-strong)" />
        <path d={mPath} fill="color-mix(in srgb, var(--steel) 22%, transparent)" stroke="var(--steel)" strokeWidth="1.5" />
        {events.map((e, i) => <line key={i} x1={px(e.x)} x2={px(e.x)} y1={135} y2={275} stroke="var(--line)" strokeDasharray="2 3" />)}
        {/* Cursor */}
        <line x1={px(p)} x2={px(p)} y1={40} y2={280} stroke="var(--accent)" strokeWidth="1" />
        <circle cx={px(p)} cy={yM(M(p))} r={4} fill="var(--accent)" />
        <text x={px(0)} y={296} fontSize="10" fill="var(--muted)" fontFamily="var(--font-mono)">0</text>
        <text x={px(s.length)} y={296} textAnchor="end" fontSize="10" fill="var(--muted)" fontFamily="var(--font-mono)">{s.length} mm</text>
      </svg>
      <label htmlFor="xpos" className="mono mt-3 block text-muted">Position along shaft {id}: <span className="text-ink">x = {p.toFixed(1)} mm</span></label>
      <input id="xpos" type="range" min={0} max={s.length} step={0.5} value={p} onChange={(e) => setPos(+e.target.value)} className="mt-2 w-full accent-[var(--accent)]" />
      <dl className="mt-3 grid grid-cols-2 gap-px border border-line bg-line text-sm sm:max-w-md" aria-live="polite">
        <div className="bg-paper p-3"><dt className="figure-num">Shear force</dt><dd className="mono m-0 mt-1">{V(p).toFixed(2)} N</dd></div>
        <div className="bg-paper p-3"><dt className="figure-num">Bending moment</dt><dd className="mono m-0 mt-1">{M(p).toFixed(1)} N·mm</dd></div>
      </dl>
      <p className="mt-2 text-sm muted">Rebuilt from the resultant gear forces and bearing reactions in the report (pp. 31 to 37). Rounding in the reported reactions leaves a residual of under 0.5 N·mm at the far bearing.</p>
    </div>
  );
}
