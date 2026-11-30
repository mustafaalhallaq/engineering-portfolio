'use client';
import { useState } from 'react';

export default function PressureTorque({ bore, stroke, minBar, maxBar }: { bore: number; stroke: number; minBar: number; maxBar: number }) {
  const [bar, setBar] = useState(3);
  const [rpm, setRpm] = useState(120);
  const A = (Math.PI * bore * bore) / 4;
  const Vs = A * stroke;
  const P = bar * 1e5;
  const F = P * A, W = P * Vs, T = W / (2 * Math.PI), Pm = (W * rpm) / 60;
  const rows: [string, string, string][] = [
    ['Piston force', F.toFixed(0), 'N'],
    ['Work per stroke', W.toFixed(2), 'J'],
    ['Ideal mean torque', T.toFixed(2), 'N·m'],
    ['Ideal power', Pm.toFixed(1), 'W'],
  ];
  return (
    <div className="widget-interactive grid gap-8 md:grid-cols-2">
      <div className="space-y-5">
        <div>
          <label htmlFor="bar" className="mono block text-muted">Supply pressure (gauge): <span className="text-ink">{bar.toFixed(1)} bar</span></label>
          <input id="bar" type="range" min={minBar} max={maxBar} step={0.5} value={bar} onChange={(e) => setBar(+e.target.value)} className="mt-2 w-full accent-[var(--accent)]" />
        </div>
        <fieldset>
          <legend className="mono text-muted">Engine speed</legend>
          <div className="mt-2 flex gap-2">
            {[60, 120, 180].map((r) => (
              <button key={r} type="button" onClick={() => setRpm(r)} aria-pressed={rpm === r}
                className={`mono border px-3 py-1.5 ${rpm === r ? 'border-accent text-accent' : 'border-line hover:border-ink'}`}>{r} rpm</button>
            ))}
          </div>
        </fieldset>
        <p className="text-sm muted">Constant pressure over the whole stroke, one power stroke per revolution, no leakage or friction. Treat every value as an upper bound.</p>
      </div>
      <dl className="grid grid-cols-2 gap-px self-start border border-line bg-line" aria-live="polite">
        {rows.map(([k, v, u]) => (
          <div key={k} className="bg-paper p-4">
            <dt className="figure-num">{k}</dt>
            <dd className="m-0 mt-1"><span className="text-2xl [font-stretch:108%] font-[560]">{v}</span> <span className="mono text-muted">{u}</span></dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
