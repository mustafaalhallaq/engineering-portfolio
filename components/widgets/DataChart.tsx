'use client';
import { useState } from 'react';

export interface ChartSpec {
  title: string;
  x: { label: string; unit?: string; min?: number; max?: number };
  y: { label: string; unit?: string; min?: number; max?: number };
  series: { name: string; points: [number, number][]; dashed?: boolean }[];
  /** Shaded x ranges, e.g. a recommended operating window */
  bands?: { from: number; to: number; label: string }[];
  /** Horizontal reference lines, e.g. a limit */
  refs?: { y: number; label: string }[];
  evidence: 'measured' | 'calculated' | 'simulated' | 'design target' | 'reported' | 'from CAD';
  caption: string;
  source?: string;
}

const nice = (lo: number, hi: number, n = 5) => {
  const span = hi - lo || 1; const step0 = span / n; const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0;
  const out: number[] = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
};
const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1).replace(/\.0$/, '') : +v.toFixed(3) + '');

/** A plain, content-driven line chart. Every point comes from project JSON; nothing is interpolated except the drawn line. */
export default function DataChart({ spec }: { spec: ChartSpec }) {
  const all = spec.series.flatMap((s) => s.points);
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const x0 = spec.x.min ?? Math.min(...xs), x1 = spec.x.max ?? Math.max(...xs);
  const y0 = spec.y.min ?? Math.min(0, ...ys), y1 = spec.y.max ?? Math.max(...ys, ...(spec.refs ?? []).map((r) => r.y)) * 1.1;
  const W = 640, H = 320, L = 58, R = 18, T = 20, B = 46;
  const X = (v: number) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R);
  const Y = (v: number) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B);
  const [sel, setSel] = useState<{ s: number; i: number } | null>(null);
  const cur = sel ? spec.series[sel.s].points[sel.i] : null;
  const u = (a?: string) => (a ? ` (${a})` : '');
  return (
    <figure className="widget-interactive m-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full max-w-[900px]" role="img" aria-label={`${spec.title}. ${spec.caption}`}>
        {(spec.bands ?? []).map((b) => (
          <g key={b.label}>
            <rect x={X(b.from)} y={T} width={X(b.to) - X(b.from)} height={H - T - B} fill="var(--paper-3)" />
            <text x={(X(b.from) + X(b.to)) / 2} y={T + 12} textAnchor="middle" fontSize="10" fill="var(--muted)" fontFamily="var(--font-mono)">{b.label}</text>
          </g>
        ))}
        {nice(y0, y1).map((t) => (
          <g key={t}><line x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} stroke="var(--line)" />
            <text x={L - 8} y={Y(t) + 4} textAnchor="end" fontSize="11" fill="var(--muted)" fontFamily="var(--font-mono)">{fmt(t)}</text></g>
        ))}
        {nice(x0, x1, 6).map((t) => (
          <text key={t} x={X(t)} y={H - B + 18} textAnchor="middle" fontSize="11" fill="var(--muted)" fontFamily="var(--font-mono)">{fmt(t)}</text>
        ))}
        {(spec.refs ?? []).map((r) => (
          <g key={r.label}><line x1={L} x2={W - R} y1={Y(r.y)} y2={Y(r.y)} stroke="var(--steel)" strokeDasharray="4 4" />
            <text x={L + 6} y={Y(r.y) - 5} textAnchor="start" fontSize="10" fill="var(--steel)" fontFamily="var(--font-mono)">{r.label}</text></g>
        ))}
        {spec.series.map((s, si) => (
          <g key={s.name}>
            <path d={s.points.map((p, i) => `${i ? 'L' : 'M'}${X(p[0])},${Y(p[1])}`).join(' ')} fill="none"
              stroke={si === 0 ? 'var(--ink)' : 'var(--steel)'} strokeWidth="1.4" strokeDasharray={s.dashed ? '5 4' : undefined} />
            {s.points.map((p, i) => {
              const on = sel?.s === si && sel?.i === i;
              return <circle key={i} cx={X(p[0])} cy={Y(p[1])} r={on ? 6 : 4} fill={on ? 'var(--accent)' : 'var(--paper)'} stroke={on ? 'var(--accent)' : si === 0 ? 'var(--ink)' : 'var(--steel)'} strokeWidth="1.5" />;
            })}
          </g>
        ))}
        <text x={14} y={T + (H - T - B) / 2} transform={`rotate(-90 14 ${T + (H - T - B) / 2})`} textAnchor="middle" fontSize="11" fill="var(--muted)" fontFamily="var(--font-mono)">{spec.y.label}{u(spec.y.unit)}</text>
        <text x={L + (W - L - R) / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--muted)" fontFamily="var(--font-mono)">{spec.x.label}{u(spec.x.unit)}</text>
      </svg>
      <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label={`Data points: ${spec.title}`}>
        {spec.series.map((s, si) => s.points.map((p, i) => (
          <button key={`${si}-${i}`} type="button" aria-pressed={sel?.s === si && sel?.i === i} onClick={() => setSel({ s: si, i })}
            className={`mono border px-2.5 py-1 ${sel?.s === si && sel?.i === i ? 'border-accent text-accent' : 'border-line hover:border-ink'}`}>
            {spec.series.length > 1 ? `${s.name}: ` : ''}{fmt(p[0])} {spec.x.unit} · {fmt(p[1])} {spec.y.unit}
          </button>
        )))}
      </div>
      <p className="mono m-0 mt-2 min-h-[1.4em] text-muted" aria-live="polite">{cur ? `${spec.x.label} ${fmt(cur[0])} ${spec.x.unit ?? ''}, ${spec.y.label} ${fmt(cur[1])} ${spec.y.unit ?? ''}` : 'Select a point to read its value.'}</p>
      <figcaption className="mt-1 text-[0.9rem] leading-snug">
        <span className="ev mr-3" data-ev={spec.evidence}>{spec.evidence}</span>
        <span className="text-ink-2">{spec.caption}</span>{spec.source && <span className="muted"> {spec.source}.</span>}
      </figcaption>
    </figure>
  );
}
