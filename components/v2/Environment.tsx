'use client';
/**
 * The interactive environment at the top of a project page. It loads its scene only
 * when it comes into view, renders every control the scene declares, and keeps the
 * engineering basis of the model visible at all times. Without WebGL it shows a
 * still image and the same text.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { EnvironmentContent, Evidence } from '@/lib/types';
import type { SceneController, Control, Legend } from '@/lib/v2/env';

const LOADERS: Record<EnvironmentContent['scene'], () => Promise<{ mount: (h: HTMLElement, ctx: { data?: Record<string, unknown> }) => Promise<SceneController> }>> = {
  aero: () => import('@/lib/v2/scenes/aero'),
  rover: () => import('@/lib/v2/scenes/rover'),
  motorsport: () => import('@/lib/v2/scenes/motorsport'),
  gripper: () => import('@/lib/v2/scenes/gripper'),
  engine: () => import('@/lib/v2/scenes/engine'),
  bim: () => import('@/lib/v2/scenes/bim'),
};

export interface EnvironmentProps {
  env: EnvironmentContent;
  title: string;
  /** Full title shown under the short display title */
  subtitle?: string;
  number: string;
  data?: Record<string, unknown>;
  /** Resolved still images */
  fallback?: { src: string; width: number; height: number; alt: string };
  stationFigures?: Record<string, { src: string; width: number; height: number }>;
  /** id of the section after the environment, for the skip link */
  next: string;
}

const MARK: Record<string, string> = { parametric: 'Parametric', illustrative: 'Illustrative', actual: 'Actual result' };

export default function Environment(p: EnvironmentProps) {
  const host = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLElement>(null);
  const ctl = useRef<SceneController | null>(null);
  const hotRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'fallback'>('idle');
  const [controls, setControls] = useState<Control[]>([]);
  const [values, setValues] = useState<Record<string, number | string | boolean>>({});
  const [station, setStation] = useState<string>('');
  const [stations, setStations] = useState<{ id: string; label: string }[]>([]);
  const [readout, setReadout] = useState<[string, string][]>([]);
  const [legend, setLegend] = useState<Legend | null>(null);
  const [hot, setHot] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ id: string; label: string } | null>(null);
  const [panel, setPanel] = useState(false);
  const [full, setFull] = useState(false);
  const [hotIds, setHotIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    if (ctl.current || !host.current) return;
    const { webglAvailable } = await import('@/lib/v2/stage');
    if (!webglAvailable()) { setState('fallback'); return; }
    setState('loading');
    try {
      const mod = await LOADERS[p.env.scene]();
      const c = await mod.mount(host.current, { data: p.data });
      ctl.current = c;
      setControls(c.controls);
      setValues(Object.fromEntries(c.controls.filter((x) => x.value !== undefined).map((x) => [x.id, x.value!])));
      setStations(c.stations.map((s) => ({ id: s.id, label: s.label })));
      setStation(c.stations[0]?.id ?? '');
      const ids = c.hotspots.map((h) => h.id).filter((id) => p.env.hotspots?.[id]);
      setHotIds(ids);
      c.onSelect?.((part) => { setSelected(part); c.select?.(part?.id ?? null); });
      let frame = 0;
      c.onFrame(() => {
        c.hotspots.forEach((h) => {
          const el = hotRefs.current[h.id]; if (!el) return;
          const pr = c.project(h.at());
          el.style.transform = `translate(${pr.x}px, ${pr.y}px)`;
          el.style.opacity = pr.visible ? '1' : '0';
        });
        if (++frame % 10 === 0) { setReadout(c.readout?.() ?? []); setLegend(c.legend?.() ?? null); }
      });
      setReadout(c.readout?.() ?? []);
      setState('ready');
    } catch (e) {
      console.error(e);
      setState('fallback');
    }
  }, [p.env, p.data]);

  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const io = new IntersectionObserver((en) => { if (en[0].isIntersecting) { load(); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(el);
    return () => { io.disconnect(); ctl.current?.dispose(); ctl.current = null; };
  }, [load]);

  useEffect(() => {
    const onFs = () => { const on = document.fullscreenElement === wrap.current; setFull(on); (ctl.current as unknown as { captureTouch?: (b: boolean) => void })?.captureTouch?.(on); };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const set = (id: string, v: number | string | boolean) => { setValues((s) => ({ ...s, [id]: v })); ctl.current?.set(id, v); };
  const go = (id: string) => { setStation(id); ctl.current?.goTo(id); setHot(null); };
  const toggleFull = () => {
    const el = wrap.current; if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen(); else el.requestFullscreen?.().catch(() => setFull((f) => !f));
  };

  const st = p.env.stations?.[station];
  const stFig = st?.figure ? p.stationFigures?.[st.figure] : undefined;
  const hotInfo = hot ? p.env.hotspots?.[hot] : null;
  const modes = controls.filter((c) => c.kind === 'mode');
  const rest = controls.filter((c) => c.kind !== 'mode');

  return (
    <section ref={wrap} className={`env env-${p.env.scene} ${full ? 'is-full' : ''}`} aria-labelledby="env-title" data-env={p.env.scene}>
      <div ref={host} className="env-canvas" tabIndex={state === 'ready' ? 0 : -1}
        aria-label={`Interactive 3D model. Drag to rotate, or use the arrow keys when focused. Plus and minus zoom.`} role="application" />
      {(state !== 'ready') && p.fallback && (
        <img className="env-fallback" src={p.fallback.src} width={p.fallback.width} height={p.fallback.height} alt={p.fallback.alt} />
      )}

      <div className="env-hud">
        <header className="env-head">
          <p className="mono env-kicker">{p.env.kicker}</p>
          <h1 id="env-title" className="env-title">{p.title}{p.subtitle && <span className="env-subtitle">{p.subtitle}</span>}</h1>
          <p className="env-intro">{p.env.intro}</p>
          <details className="env-basis">
            <summary><span className="mono">What is real here</span>{[...new Set(p.env.basis.map((b) => b.kind))].map((k) => <em key={k} data-kind={k} className="mono">{MARK[k]}</em>)}</summary>
            <ul aria-label="What this model is">
              {p.env.basis.map((b) => <li key={b.text} data-kind={b.kind}><span className="mono">{MARK[b.kind]}</span> {b.text}</li>)}
            </ul>
          </details>
        </header>

        {state === 'loading' && <p className="mono env-status" role="status">Preparing the model</p>}
        {state === 'fallback' && <p className="mono env-status" role="status">3D is not available in this browser, so a still image is shown. Everything below works without it.</p>}

        {state === 'ready' && (
          <>
            <nav className="env-stations" aria-label="Camera views">
              {stations.map((s, i) => (
                <button key={s.id} type="button" aria-pressed={station === s.id} onClick={() => go(s.id)} data-cursor-label={s.label}>
                  <span className="mono">{String(i + 1).padStart(2, '0')}</span> {s.label}
                </button>
              ))}
            </nav>
            {st && (
              <div className="env-caption" aria-live="polite">
                <p>{st.caption}{st.evidence && <span className="ev ml-2" data-ev={st.evidence}>{st.evidence}</span>}</p>
                {stFig && (
                  <figure className="env-result">
                    <img src={stFig.src} width={stFig.width} height={stFig.height} alt={st.figureCaption ?? ''} loading="lazy" />
                    <figcaption className="mono"><span className="env-tag">Actual result</span> {st.figureCaption}</figcaption>
                  </figure>
                )}
              </div>
            )}

            <div className={`env-panel ${panel ? 'open' : ''}`}>
              <button type="button" className="env-panel-toggle mono" aria-expanded={panel} onClick={() => setPanel((o) => !o)}>{panel ? 'Hide controls' : 'Controls'}</button>
              <div className="env-panel-body">
                {modes.map((c) => (
                  <fieldset key={c.id} className="env-seg">
                    <legend className="mono">{c.label}</legend>
                    <div>
                      {c.options!.map((o) => (
                        <button key={o.id} type="button" aria-pressed={values[c.id] === o.id} onClick={() => set(c.id, o.id)}>{o.label}</button>
                      ))}
                    </div>
                  </fieldset>
                ))}
                {rest.map((c) => {
                  if (c.kind === 'slider') return (
                    <label key={c.id} className="env-slider">
                      <span className="mono">{c.label}<output>{typeof values[c.id] === 'number' ? `${Number(values[c.id]).toFixed((c.step ?? 1) < 1 ? 2 : 0)}${c.unit ? ` ${c.unit}` : ''}` : ''}</output></span>
                      <input type="range" min={c.min} max={c.max} step={c.step} value={Number(values[c.id] ?? c.min)} onChange={(e) => set(c.id, Number(e.target.value))} />
                    </label>
                  );
                  if (c.kind === 'toggle') return (
                    <label key={c.id} className="env-toggle">
                      <input type="checkbox" checked={!!values[c.id]} onChange={(e) => set(c.id, e.target.checked)} />
                      {c.hint && <i style={{ background: c.hint }} aria-hidden="true" />}
                      <span>{c.label}</span>
                    </label>
                  );
                  return <button key={c.id} type="button" className="env-action" onClick={() => ctl.current?.action?.(c.id)}>{c.label}</button>;
                })}
                {ctl.current?.parts && (
                  <label className="env-slider">
                    <span className="mono">Highlight a component</span>
                    <select value={selected?.id ?? ''} onChange={(e) => { const id = e.target.value || null; const part = ctl.current?.parts?.().find((x) => x.id === id) ?? null; setSelected(part); ctl.current?.select?.(id); }}>
                      <option value="">None</option>
                      {ctl.current.parts().map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                    </select>
                  </label>
                )}
              </div>
            </div>

            {(readout.length > 0 || legend) && (
              <div className="env-readout" aria-live="off" tabIndex={0} aria-label="Live readout">
                {readout.length > 0 && (
                  <dl>{readout.map(([k, v]) => <div key={k}><dt className="mono">{k}</dt><dd>{v}</dd></div>)}</dl>
                )}
                {legend && (
                  <div className="env-legend">
                    <p className="mono">{legend.title}</p>
                    <div className="env-legend-bar" aria-hidden="true" />
                    <div className="mono env-legend-ends"><span>{legend.min}</span><span>{legend.max}</span></div>
                    <p className="env-legend-note">{legend.note}</p>
                  </div>
                )}
              </div>
            )}

            <div className="env-hotspots" aria-label="Annotations">
              {hotIds.map((id, i) => (
                <button key={id} ref={(el) => { hotRefs.current[id] = el; }} type="button" className="env-hot" aria-expanded={hot === id}
                  onClick={() => setHot((h) => (h === id ? null : id))} data-cursor-label={p.env.hotspots![id].title}>
                  <span className="mono">{String(i + 1).padStart(2, '0')}</span><span className="sr-only">{p.env.hotspots![id].title}</span>
                </button>
              ))}
            </div>
            {hotInfo && (
              <div className="env-note" role="dialog" aria-label={hotInfo.title}>
                <p className="mono">{hotInfo.title}{hotInfo.evidence && <span className="ev ml-2" data-ev={hotInfo.evidence as Evidence}>{hotInfo.evidence}</span>}</p>
                <p>{hotInfo.text}</p>
                <button type="button" className="mono" onClick={() => setHot(null)}>Close</button>
              </div>
            )}
            {selected && !hotInfo && <p className="env-selected mono">Selected: {selected.label}</p>}
          </>
        )}

        <div className="env-tools">
          <a className="mono" href={`#${p.next}`}>Skip to the project details</a>
          {state === 'ready' && <button type="button" className="mono" onClick={toggleFull}>{full ? 'Exit full screen' : 'Full screen'}</button>}
        </div>
      </div>
      <p className="mono env-number" aria-hidden="true">{p.number}</p>
    </section>
  );
}
