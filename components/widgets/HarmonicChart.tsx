'use client';
import { useState } from 'react';

interface Pt { f: number; stressPa: number; src: string; srcSet?: string; w: number; h: number }

export default function HarmonicChart({ points, modes }: { points: Pt[]; modes: { n: number; f: number }[] }) {
  const [sel, setSel] = useState(1);
  const W = 640, H = 320, L = 56, R = 16, T = 26, B = 42;
  const fMax = 320;
  const r2 = (v: number) => Math.round(v * 100) / 100; // identical on server and client
  const x = (f: number) => r2(L + (f / fMax) * (W - L - R));
  // Log scale from 0.1 to 10 MPa
  const lo = Math.log10(0.1), hi = Math.log10(10);
  const y = (mpa: number) => r2(T + (1 - (Math.log10(mpa) - lo) / (hi - lo)) * (H - T - B));
  // Group the paired modes for labelling
  const pairs: { f: number; label: string }[] = [];
  modes.forEach((m) => { const p = pairs.find((q) => Math.abs(q.f - m.f) < 2); if (p) p.label += `, ${m.n}`; else pairs.push({ f: m.f, label: `${m.n}` }); });
  const p = points[sel];
  const path = points.map((q, i) => `${i ? 'L' : 'M'}${x(q.f)},${y(q.stressPa / 1e6)}`).join(' ');

  return (
    <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
      <div>
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Peak harmonic von Mises stress against excitation frequency, with natural frequencies marked.">
          <rect x={x(0)} y={T} width={x(50) - x(0)} height={H - T - B} fill="var(--paper-3)" />
          <text x={x(25)} y={T - 8} textAnchor="middle" fontSize="10" fill="var(--muted)" fontFamily="var(--font-mono)">not swept</text>
          {[0.1, 1, 10].map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--line)" />
              <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--muted)" fontFamily="var(--font-mono)">{t}</text>
            </g>
          ))}
          {[0, 50, 100, 150, 200, 250, 300].map((t) => (
            <text key={t} x={x(t)} y={H - B + 18} textAnchor="middle" fontSize="11" fill="var(--muted)" fontFamily="var(--font-mono)">{t}</text>
          ))}
          {pairs.map((q) => (
            <g key={q.f}>
              <line x1={x(q.f)} x2={x(q.f)} y1={T} y2={H - B} stroke="var(--steel)" strokeDasharray="3 4" />
              <text x={x(q.f) + 3} y={H - B - 6} fontSize="9.5" fill="var(--steel)" fontFamily="var(--font-mono)">{q.label}</text>
            </g>
          ))}
          <path d={path} fill="none" stroke="var(--ink-2)" strokeWidth="1" />
          {points.map((q, i) => (
            <circle key={q.f} cx={x(q.f)} cy={y(q.stressPa / 1e6)} r={i === sel ? 6 : 4.5}
              fill={i === sel ? 'var(--accent)' : 'var(--paper)'} stroke={i === sel ? 'var(--accent)' : 'var(--ink)'} strokeWidth="1.5" />
          ))}
          <text x={14} y={T + (H - T - B) / 2} transform={`rotate(-90 14 ${T + (H - T - B) / 2})`} textAnchor="middle" fontSize="11" fill="var(--muted)" fontFamily="var(--font-mono)">Peak stress (MPa, log)</text>
          <text x={L + (W - L - R) / 2} y={H - 4} textAnchor="middle" fontSize="11" fill="var(--muted)" fontFamily="var(--font-mono)">Excitation frequency (Hz) · dashed lines: natural frequencies by mode number</text>
        </svg>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Select excitation frequency">
          {points.map((q, i) => (
            <button key={q.f} type="button" onClick={() => setSel(i)} aria-pressed={i === sel}
              className={`mono border px-3 py-1.5 ${i === sel ? 'border-accent text-accent' : 'border-line hover:border-ink'}`}>
              {q.f} Hz · {(q.stressPa / 1e6).toFixed(q.stressPa < 1e6 ? 2 : 2)} MPa
            </button>
          ))}
        </div>
      </div>
      <figure className="m-0 lg:sticky lg:top-24 lg:self-start">
        <div className="border border-line bg-white p-2">
          <img key={p.src} src={p.src} srcSet={p.srcSet} sizes="(min-width:1024px) 45vw, 100vw" width={p.w} height={p.h} alt={`Harmonic von Mises stress contour at ${p.f} Hz, maximum ${(p.stressPa / 1e6).toFixed(2)} MPa`} className="block w-full" />
        </div>
        <figcaption className="mt-2 text-sm" aria-live="polite">
          <span className="figure-num mr-2">{p.f} Hz</span>
          <span className="text-ink-2">Equivalent von Mises stress, contour maximum {(p.stressPa / 1e6).toFixed(3)} MPa. Values read from the ANSYS legend.</span>
        </figcaption>
      </figure>
    </div>
  );
}
