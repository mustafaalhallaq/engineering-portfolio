/**
 * A small engineering chart drawn as SVG: axes with units, ticks, one or more series,
 * an optional cursor for the current state and shaded spans. It has a text summary for
 * screen readers, so the chart is never the only place a value appears.
 */
import type { Plot } from '@/lib/v2/env';

const W = 300, H = 170, L = 40, R = 10, T = 12, B = 30;
const COLS = ['var(--accent)', 'var(--plot-2, #4f86b8)', 'var(--plot-3, #3fa45b)'];

function ticks(min: number, max: number, n = 4) {
  const span = max - min; if (span <= 0) return [min];
  const raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = []; for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) out.push(+v.toFixed(6));
  return out;
}
const fmt = (v: number) => (Math.abs(v) >= 100 || Number.isInteger(v) ? String(Math.round(v)) : v.toFixed(Math.abs(v) < 1 ? 2 : 1));

export default function LivePlot({ plot }: { plot: Plot }) {
  const { x, y } = plot;
  const sx = (v: number) => L + ((v - x.min) / (x.max - x.min || 1)) * (W - L - R);
  const sy = (v: number) => H - B - ((v - y.min) / (y.max - y.min || 1)) * (H - T - B);
  const xt = x.ticks ?? ticks(x.min, x.max), yt = y.ticks ?? ticks(y.min, y.max);
  const summary = plot.series.map((s) => {
    const ys = s.points.map((p) => p[1]);
    return ys.length ? `${s.label}: ${fmt(Math.min(...ys))} to ${fmt(Math.max(...ys))}${y.unit ? ` ${y.unit}` : ''}` : s.label;
  }).join('; ');
  return (
    <figure className="env-plot">
      <figcaption className="mono">{plot.title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${plot.title}. ${summary}.`}>
        {plot.bands?.map((b, i) => (
          <g key={i}><rect x={sx(b.from)} y={T} width={Math.max(0, sx(b.to) - sx(b.from))} height={H - T - B} className="env-plot-band" /><text x={(sx(b.from) + sx(b.to)) / 2} y={T + 10} textAnchor="middle" className="env-plot-bandt">{b.label}</text></g>
        ))}
        {yt.map((v) => <g key={`y${v}`}><line x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} className="env-plot-grid" /><text x={L - 5} y={sy(v) + 3} textAnchor="end">{fmt(v)}</text></g>)}
        {xt.map((v) => <g key={`x${v}`}><line x1={sx(v)} x2={sx(v)} y1={H - B} y2={H - B + 3} className="env-plot-axis" /><text x={sx(v)} y={H - B + 13} textAnchor="middle">{fmt(v)}</text></g>)}
        <line x1={L} x2={W - R} y1={H - B} y2={H - B} className="env-plot-axis" />
        <line x1={L} x2={L} y1={T} y2={H - B} className="env-plot-axis" />
        {plot.series.map((s, i) => (
          <polyline key={s.label} fill="none" stroke={COLS[i % COLS.length]} strokeWidth={1.6} strokeDasharray={s.dashed ? '4 3' : undefined}
            points={s.points.filter((p) => Number.isFinite(p[1])).map((p) => `${sx(Math.min(x.max, Math.max(x.min, p[0]))).toFixed(1)},${sy(Math.min(y.max, Math.max(y.min, p[1]))).toFixed(1)}`).join(' ')} />
        ))}
        {plot.series.map((s, i) => s.dots && s.points.filter((p) => Number.isFinite(p[1])).map((p, k) => (
          <circle key={`${s.label}-${k}`} cx={sx(p[0])} cy={sy(Math.min(y.max, Math.max(y.min, p[1])))} r={2.6} fill={COLS[i % COLS.length]} />
        )))}
        {plot.cursor !== undefined && <line x1={sx(plot.cursor)} x2={sx(plot.cursor)} y1={T} y2={H - B} className="env-plot-cursor" />}
        <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" className="env-plot-lab">{x.label}{x.unit ? ` (${x.unit})` : ''}</text>
        <text x={10} y={(T + H - B) / 2} textAnchor="middle" className="env-plot-lab" transform={`rotate(-90 10 ${(T + H - B) / 2})`}>{y.label}{y.unit ? ` (${y.unit})` : ''}</text>
      </svg>
      {plot.series.length > 1 && <ul className="env-plot-key mono">{plot.series.map((s, i) => <li key={s.label}><i style={{ background: COLS[i % COLS.length] }} />{s.label}</li>)}</ul>}
      {plot.note && <p className="env-plot-note">{plot.note}</p>}
    </figure>
  );
}
