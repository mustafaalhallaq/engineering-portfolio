'use client';
import { useState } from 'react';

interface Mode { n: number; f: number; shape: string; src: string; srcSet?: string; w: number; h: number }

export default function ModalChart({ modes }: { modes: Mode[] }) {
  const [sel, setSel] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = 300, L = 52, R = 16, T = 18, B = 40;
  const fMax = 240;
  const x = (i: number) => L + ((i + 0.5) / modes.length) * (W - L - R);
  const y = (f: number) => T + (1 - f / fMax) * (H - T - B);
  const ticks = [0, 50, 100, 150, 200];
  const m = modes[sel];
  const tip = hover !== null ? modes[hover] : null;

  return (
    <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
      <div>
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Natural frequencies of the first ten modes, from 12.855 Hz to 210.7 Hz.">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth="1" />
                <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--muted)" fontFamily="var(--font-mono)">{t}</text>
              </g>
            ))}
            <text x={14} y={T + (H - T - B) / 2} transform={`rotate(-90 14 ${T + (H - T - B) / 2})`} textAnchor="middle" fontSize="11" fill="var(--muted)" fontFamily="var(--font-mono)">Frequency (Hz)</text>
            {modes.map((md, i) => {
              const active = i === sel;
              return (
                <g key={md.n}>
                  <line x1={x(i)} x2={x(i)} y1={y(0)} y2={y(md.f)} stroke={active ? 'var(--accent)' : 'var(--steel)'} strokeWidth={active ? 2 : 1.25} />
                  <circle cx={x(i)} cy={y(md.f)} r={active ? 5.5 : 4} fill={active ? 'var(--accent)' : 'var(--paper)'} stroke={active ? 'var(--accent)' : 'var(--steel)'} strokeWidth="1.5" />
                  <text x={x(i)} y={H - B + 18} textAnchor="middle" fontSize="11" fill={active ? 'var(--ink)' : 'var(--muted)'} fontFamily="var(--font-mono)">{md.n}</text>
                </g>
              );
            })}
            <text x={L + (W - L - R) / 2} y={H - 4} textAnchor="middle" fontSize="11" fill="var(--muted)" fontFamily="var(--font-mono)">Mode</text>
          </svg>
          {/* Accessible hit targets laid over the chart */}
          <div className="absolute inset-0" role="group" aria-label="Select a mode">
            {modes.map((md, i) => (
              <button key={md.n} type="button"
                onClick={() => setSel(i)} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                aria-pressed={i === sel}
                aria-label={`Mode ${md.n}, ${md.f} hertz, ${md.shape}`}
                className="absolute top-0 h-full"
                style={{ left: `${((x(i) - (W - L - R) / modes.length / 2) / W) * 100}%`, width: `${((W - L - R) / modes.length / W) * 100}%` }} />
            ))}
            {tip && (
              <div className="pointer-events-none absolute z-10 border border-line-strong bg-paper px-2.5 py-1.5 text-xs shadow-sm"
                style={{ left: `${(x(hover!) / W) * 100}%`, top: `${(y(tip.f) / H) * 100}%`, transform: 'translate(-50%, -120%)' }}>
                <div className="mono">Mode {tip.n} · {tip.f.toFixed(3)} Hz</div>
                <div className="muted">{tip.shape}</div>
              </div>
            )}
          </div>
        </div>
        <table className="data mt-4">
          <thead><tr><th>Mode</th><th>Frequency</th><th>Dominant behaviour</th></tr></thead>
          <tbody>
            {modes.map((md, i) => (
              <tr key={md.n} className={i === sel ? 'text-accent' : ''}>
                <td className="mono">{md.n}</td><td className="mono">{md.f.toFixed(3)} Hz</td><td>{md.shape}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figure className="m-0 lg:sticky lg:top-24 lg:self-start">
        <div className="border border-line bg-white p-2">
          <img key={m.src} src={m.src} srcSet={m.srcSet} sizes="(min-width:1024px) 45vw, 100vw" width={m.w} height={m.h} alt={`ANSYS mode shape ${m.n} at ${m.f} Hz`} className="block w-full" />
        </div>
        <figcaption className="mt-2 text-sm" aria-live="polite">
          <span className="figure-num mr-2">Mode {m.n}</span>
          <span className="text-ink-2">{m.shape}, {m.f.toFixed(3)} Hz. Prestressed modal analysis, ANSYS Mechanical.</span>
        </figcaption>
      </figure>
    </div>
  );
}
