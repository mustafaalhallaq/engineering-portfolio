'use client';
import { useEffect, useRef, useState } from 'react';

interface Stage { id: string; name: string; gears: string; rpm: number; omega: number; torqueNmm: number }

/** Simple spur gear outline: N trapezoidal teeth on a pitch circle of radius r (module 1, so r = N/2). */
function gearPath(N: number, r: number) {
  const ra = r + 1, rd = r - 1.25;
  const pts: string[] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, s = (Math.PI * 2) / N;
    const p = (ang: number, rad: number) => `${(Math.cos(ang) * rad).toFixed(3)},${(Math.sin(ang) * rad).toFixed(3)}`;
    pts.push(p(a, rd), p(a + s * 0.12, rd), p(a + s * 0.25, ra), p(a + s * 0.5, ra), p(a + s * 0.63, rd), p(a + s, rd));
  }
  return `M${pts.join('L')}Z`;
}

export default function GearTrain({ stages }: { stages: Stage[] }) {
  const [sel, setSel] = useState('B');
  const [input, setInput] = useState(7400);
  const [playing, setPlaying] = useState(false);
  const [angle, setAngle] = useState(0);
  const raf = useRef<number | null>(null);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduce) setPlaying(true);
  }, []);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const tick = (t: number) => {
      // Display rotation is slowed: 7400 rpm input shown as 0.5 rev/s. Ratios between shafts are exact.
      const dt = (t - last) / 1000; last = t;
      setAngle((a) => (a + dt * 360 * 0.5 * (input / 7400)) % 360000);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); };
  }, [playing, input]);

  const r1 = 34 / 18, r2 = 30 / 18;
  const nB = input / r1, nC = nB / r2;
  const D = 0.065;
  const v = (nC * Math.PI * D) / 60;
  const aA = angle, aB = -angle / r1, aC = angle / (r1 * r2);
  // Positions in mm (centre distances 26 and 24)
  const A = { x: 20, y: 40 }, B = { x: 46, y: 40 }, C = { x: 70, y: 40 };
  const cur = stages.find((s) => s.id === sel)!;
  const shaftBtn = (id: string, label: string) => (
    <button type="button" onClick={() => setSel(id)} aria-pressed={sel === id}
      className={`mono border px-3 py-1.5 ${sel === id ? 'border-accent text-accent' : 'border-line hover:border-ink'}`}>{label}</button>
  );

  return (
    <div className="widget-interactive grid gap-8 lg:grid-cols-[1.2fr_1fr]">
      <div>
        <svg viewBox="0 0 92 80" className="block w-full max-w-[640px]" role="img"
          aria-label="Schematic of the two-stage gear train: an 18-tooth pinion drives a 34-tooth gear, which shares a shaft with an 18-tooth pinion driving a 30-tooth gear.">
          <defs>
            <pattern id="hatch" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="2" stroke="var(--line-strong)" strokeWidth="0.4" />
            </pattern>
          </defs>
          {/* Gear 1 (34T) on shaft B, behind */}
          <g transform={`translate(${B.x} ${B.y}) rotate(${aB + 360 / 68})`} onClick={() => setSel('B')} className="cursor-pointer">
            <path d={gearPath(34, 17)} fill={sel === 'B' ? 'color-mix(in srgb, var(--accent) 14%, var(--paper))' : 'var(--paper-2)'} stroke="var(--ink)" strokeWidth="0.35" />
            <line x1="0" y1="0" x2="15" y2="0" stroke="var(--muted)" strokeWidth="0.3" />
          </g>
          {/* Pinion 2 (18T) on shaft B, in front plane, drawn dashed */}
          <g transform={`translate(${B.x} ${B.y}) rotate(${aB})`} onClick={() => setSel('B')} className="cursor-pointer">
            <path d={gearPath(18, 9)} fill="url(#hatch)" stroke="var(--ink)" strokeWidth="0.35" strokeDasharray="1 0.6" />
          </g>
          {/* Gear 2 (30T) on shaft C, meshes with pinion 2 */}
          <g transform={`translate(${C.x} ${C.y}) rotate(${aC + 6})`} onClick={() => setSel('C')} className="cursor-pointer">
            <path d={gearPath(30, 15)} fill={sel === 'C' ? 'color-mix(in srgb, var(--accent) 14%, var(--paper))' : 'var(--paper-2)'} stroke="var(--ink)" strokeWidth="0.35" opacity="0.92" />
            <line x1="0" y1="0" x2="13" y2="0" stroke="var(--muted)" strokeWidth="0.3" />
          </g>
          {/* Pinion 1 (18T) on motor shaft A */}
          <g transform={`translate(${A.x} ${A.y}) rotate(${aA})`} onClick={() => setSel('A')} className="cursor-pointer">
            <path d={gearPath(18, 9)} fill={sel === 'A' ? 'color-mix(in srgb, var(--accent) 14%, var(--paper))' : 'var(--paper-2)'} stroke="var(--ink)" strokeWidth="0.35" />
            <line x1="0" y1="0" x2="7.5" y2="0" stroke="var(--muted)" strokeWidth="0.3" />
          </g>
          {[A, B, C].map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="1.25" fill="var(--ink)" />)}
          {/* Centre-distance dimensions */}
          <g stroke="var(--line-strong)" strokeWidth="0.25" fill="var(--muted)" fontSize="2.6" fontFamily="var(--font-mono)">
            <line x1={A.x} x2={B.x} y1="66" y2="66" /><line x1={A.x} x2={A.x} y1="64.5" y2="67.5" /><line x1={B.x} x2={B.x} y1="64.5" y2="67.5" />
            <line x1={B.x} x2={C.x} y1="66" y2="66" /><line x1={C.x} x2={C.x} y1="64.5" y2="67.5" />
            <text x={(A.x + B.x) / 2} y="64.6" textAnchor="middle" stroke="none">26</text>
            <text x={(B.x + C.x) / 2} y="64.6" textAnchor="middle" stroke="none">24</text>
          </g>
          <g fontSize="2.8" fontFamily="var(--font-mono)" fill="var(--ink-2)">
            <text x={A.x} y="14" textAnchor="middle">A · 18 T</text>
            <text x={B.x} y="14" textAnchor="middle">B · 34 T + 18 T</text>
            <text x={C.x} y="14" textAnchor="middle">C · 30 T</text>
          </g>
          <text x="2" y="77" fontSize="2.4" fontFamily="var(--font-mono)" fill="var(--muted)">Schematic, module 1 mm, centre distances in mm. Rotation slowed for display; speed ratios to scale.</text>
        </svg>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {shaftBtn('A', 'Shaft A')}{shaftBtn('B', 'Shaft B')}{shaftBtn('C', 'Shaft C')}
          <button type="button" onClick={() => setPlaying((p) => !p)} className="mono ml-auto border border-line px-3 py-1.5 hover:border-ink" aria-pressed={playing}>
            {playing ? 'Pause rotation' : 'Play rotation'}
          </button>
        </div>
      </div>
      <div className="space-y-6">
        <div>
          <label htmlFor="rpm" className="mono block text-muted">Motor speed: <span className="text-ink">{Math.round(input)} rpm</span></label>
          <input id="rpm" type="range" min={0} max={7400} step={100} value={input} onChange={(e) => setInput(+e.target.value)} className="mt-2 w-full accent-[var(--accent)]" />
          <dl className="mt-3 grid grid-cols-3 gap-px border border-line bg-line text-sm">
            {[['Shaft B', `${Math.round(nB)} rpm`], ['Shaft C', `${Math.round(nC)} rpm`], ['Road speed', `${v.toFixed(2)} m/s`]].map(([k, val]) => (
              <div key={k} className="bg-paper p-3"><dt className="figure-num">{k}</dt><dd className="mono m-0 mt-1 text-ink">{val}</dd></div>
            ))}
          </dl>
          <p className="mt-2 text-sm muted">Kinematics only, assuming no wheel slip on 65 mm wheels. 7400 rpm is the motor's no-load speed, so 8 m/s is an upper design target, not a measured speed.</p>
        </div>
        <div className="border-t border-line pt-4" aria-live="polite">
          <div className="h-sub">{cur.name}</div>
          <div className="muted text-sm">{cur.gears}</div>
          <table className="data mt-3">
            <tbody>
              <tr><td>Speed</td><td className="mono">{cur.rpm.toLocaleString('en-GB')} rpm</td></tr>
              <tr><td>Angular velocity</td><td className="mono">{cur.omega} rad/s</td></tr>
              <tr><td>Transmitted torque</td><td className="mono">{cur.torqueNmm} N·mm</td></tr>
            </tbody>
          </table>
          <p className="mt-2 text-sm muted">From the report's gear tables at no-load motor speed and 19.26 W, the 3° incline case.</p>
        </div>
      </div>
    </div>
  );
}
