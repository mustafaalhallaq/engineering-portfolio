'use client';
/**
 * The interactive environment at the top of a project page.
 *
 * Two levels of interaction share one canvas:
 *  - Explore: camera views, a few visual tools and the numbered markers on the model.
 *  - Laboratory: a drawer with every parameter, live values and the part list.
 *
 * The overlay measures what it covers and tells the scene, which frames the model in
 * the space that is left, so text and controls never sit on top of the subject.
 * Without WebGL a still image and the same text are shown.
 */
import { reloadIfStale } from '@/lib/v2/stale';
import QualityPicker from './QualityPicker';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { EnvironmentContent, Evidence } from '@/lib/types';
import type { SceneController, Control, Legend, Insets, Plot } from '@/lib/v2/env';
import LivePlot from './LivePlot';
import { Icon } from './Icons';
import { withBase } from '@/lib/media';

/**
 * The optional Blender film of the model. Nothing is downloaded until the visitor asks for it
 * (preload none), the 3D view stops drawing while it plays, playback pauses when it scrolls out
 * of view, and with reduced motion it waits for the play button instead of starting itself.
 */
function Film({ film, onClose }: { film: NonNullable<EnvironmentContent['film']>; onClose: () => void }) {
  const v = useRef<HTMLVideoElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = v.current!;
    const io = new IntersectionObserver(([e]) => { if (!e.isIntersecting) el.pause(); });
    io.observe(el);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) el.play().catch(() => undefined);
    close.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => { io.disconnect(); window.removeEventListener('keydown', key); el.pause(); el.removeAttribute('src'); el.load(); };
  }, [onClose]);
  return (
    <div className="env-film" role="dialog" aria-label="Film of the model">
      <video ref={v} src={withBase(film.src)} poster={withBase(film.poster)} controls muted playsInline preload="none" width={1280} height={720} />
      <div className="env-film-foot">
        <p><span className="mono env-film-k">Blender film · 5 seconds · no sound</span> {film.caption}</p>
        <button ref={close} type="button" className="mono" onClick={onClose}>Back to the 3D model</button>
      </div>
    </div>
  );
}

const LOADERS: Record<EnvironmentContent['scene'], () => Promise<{ mount: (h: HTMLElement, ctx: { data?: Record<string, unknown> }) => Promise<SceneController> }>> = {
  aero: () => import('@/lib/v2/scenes/aero'),
  rover: () => import('@/lib/v2/scenes/rover'),
  motorsport: () => import('@/lib/v2/scenes/motorsport'),
  gripper: () => import('@/lib/v2/scenes/gripper'),
  engine: () => import('@/lib/v2/scenes/engine'),
  bim: () => import('@/lib/v2/scenes/bim'),
};

/** Where the title block sits; each environment has its own composition. */
const LAYOUT: Record<EnvironmentContent['scene'], 'left' | 'right' | 'top'> = {
  aero: 'left', rover: 'right', motorsport: 'left', gripper: 'right', engine: 'left', bim: 'right',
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
const fmt = (c: Control, v: unknown) => typeof v === 'number' ? `${Number(v).toFixed((c.step ?? 1) < 1 ? 2 : 0)}${c.unit ? `${c.unit === '%' || c.unit === '°' ? '' : ' '}${c.unit}` : ''}` : '';

export default function Environment(p: EnvironmentProps) {
  const host = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const techRef = useRef<HTMLElement>(null);
  // a fade on the right edge says the station strip scrolls, until its end is reached
  const viewsRef = useRef<HTMLElement>(null);
  const viewsEdge = () => { const n = viewsRef.current; if (n) n.dataset.more = String(n.scrollWidth - n.clientWidth - n.scrollLeft > 4); };
  useEffect(() => { viewsEdge(); window.addEventListener('resize', viewsEdge); return () => window.removeEventListener('resize', viewsEdge); });
  const ctl = useRef<SceneController | null>(null);
  const qualityNow = useCallback(() => ctl.current?.stage.quality, []);
  const hotWrap = useRef<HTMLDivElement>(null);
  const pendingHot = useRef<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const hotRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const lineRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const noteRef = useRef<HTMLDivElement>(null);
  const blockers = useRef<DOMRect[]>([]);
  const hotRef = useRef<string | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'fallback'>('idle');
  const [controls, setControls] = useState<Control[]>([]);
  const [values, setValues] = useState<Record<string, number | string | boolean>>({});
  const [station, setStation] = useState<string>('');
  // keep the current station visible in the strip on narrow screens
  useEffect(() => { const n = viewsRef.current; const b = n?.querySelector<HTMLElement>('button[aria-pressed="true"]'); if (n && b) n.scrollTo({ left: Math.max(0, b.offsetLeft - n.clientWidth / 2 + b.offsetWidth / 2), behavior: 'smooth' }); viewsEdge(); }, [station]);
  const stationRef = useRef('');
  stationRef.current = station;
  const [stations, setStations] = useState<{ id: string; label: string }[]>([]);
  const [readout, setReadout] = useState<[string, string][]>([]);
  const [legend, setLegend] = useState<Legend | null>(null);
  const [plot, setPlot] = useState<Plot | null>(null);
  const [hot, setHot] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ id: string; label: string } | null>(null);
  const [tech, setTech] = useState(false);
  const techOpen = useRef(false);
  techOpen.current = tech;
  // opening the laboratory shows current values at once, even while the scene is idle
  useEffect(() => { if (tech && ctl.current) { setReadout(ctl.current.readout?.() ?? []); setPlot(ctl.current.plot?.() ?? null); } }, [tech]);
  const [full, setFull] = useState(false);
  const [film, setFilm] = useState(false);
  const closeFilm = useCallback(() => setFilm(false), []);
  // the 3D view draws nothing while the film holds the screen
  useEffect(() => { const s = ctl.current?.stage; if (!s) return; if (film) s.pause(); else s.resume(); }, [film]);
  const [moved, setMoved] = useState(false);
  const [figOpen, setFigOpen] = useState(false);
  const [hotIds, setHotIds] = useState<string[]>([]);
  const layout = LAYOUT[p.env.scene];
  hotRef.current = hot;

  /* Measure the overlay and frame the model in the free space. */
  const measure = useCallback((animate = false) => {
    const sec = wrap.current, c = ctl.current; if (!sec) return;
    const R = sec.getBoundingClientRect();
    const W = R.width, H = R.height;
    const rel = (el: Element | null) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      return new DOMRect(r.left - R.left, r.top - R.top, r.width, r.height);
    };
    // On a short window the text column can reach the control row. It then tightens (shorter intro, no
    // station label) and stays tight until the window itself changes size, so it never flickers.
    const size = `${Math.round(W)}x${Math.round(H)}`;
    if (sec.dataset.size !== size) { sec.dataset.size = size; delete sec.dataset.crowd; }
    const hd0 = rel(headRef.current), dk0 = rel(dockRef.current);
    if (W >= 700 && hd0 && dk0 && hd0.bottom > dk0.top - 16 && !sec.dataset.crowd) sec.dataset.crowd = 'true';
    const head = rel(headRef.current), dock = rel(dockRef.current), drawer = tech ? rel(techRef.current) : null;
    if (head) sec.style.setProperty('--head-b', `${Math.round(head.bottom)}px`);
    blockers.current = [head, dock, drawer].filter(Boolean) as DOMRect[];
    if (!c?.setInsets) return;
    const gap = W < 700 ? 8 : 28;
    const base: Insets = { top: W < 700 ? 8 : 24, right: gap, bottom: (dock ? H - dock.top : 0) + gap * 0.6, left: gap };
    if (drawer && W >= 700) { if (drawer.left < W / 2) base.left = Math.max(base.left, drawer.right + gap); else base.right = Math.max(base.right, W - drawer.left + gap); }
    if (drawer && W < 700) base.bottom = Math.max(base.bottom, H - drawer.top + gap);
    let best = base, score = -1;
    const cands: Insets[] = head ? [
      { ...base, left: Math.max(base.left, head.right + gap) },
      { ...base, top: Math.max(base.top, head.bottom + gap * 0.5) },
      { ...base, right: Math.max(base.right, W - head.left + gap) },
    ] : [base];
    for (const k of cands) {
      const w = W - k.left - k.right, h = H - k.top - k.bottom;
      const s = Math.min(w, h * 1.25);
      if (w > 120 && h > 120 && s > score) { score = s; best = k; }
    }
    c.setInsets(best, animate);
  }, [tech]);

  const load = useCallback(async () => {
    if (ctl.current || !host.current) return;
    let webglAvailable: () => boolean;
    try { ({ webglAvailable } = await import('@/lib/v2/stage')); } catch (e) { if (!reloadIfStale(e)) setState('fallback'); return; }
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
      c.onMoved?.((m) => setMoved(m));
      c.onValue?.((id, v) => setValues((s) => ({ ...s, [id]: v })));
      c.onStation?.((id) => setStation(id));
      let frame = 0, lastRead = "", lastPlot = "";
      const pts: { id: string; ax: number; ay: number; x: number; y: number; vis: boolean }[] = [];
      c.onFrame(() => {
        // a hotspot pressed mid-flight opens once the camera has landed, so the note never chases a moving marker
        const fl = !!c.flying?.();
        if (hotWrap.current) hotWrap.current.dataset.flying = fl ? 'true' : 'false';
        if (!fl && pendingHot.current) { const id = pendingHot.current; pendingHot.current = null; setHot(id); }
        pts.length = 0;
        const allow = p.env.stations?.[stationRef.current]?.hotspots;
        c.hotspots.forEach((h) => {
          if (!hotRefs.current[h.id]) return;
          const pr = c.project(h.at());
          pts.push({ id: h.id, ax: pr.x, ay: pr.y, x: pr.x, y: pr.y - 26, vis: pr.visible && (!allow || allow.includes(h.id) || hotRef.current === h.id) });
        });
        // where anchors crowd together, the earlier marker wins and the rest wait for a closer view
        for (let i = 0; i < pts.length; i++) {
          if (!pts[i].vis) continue;
          for (let j = i + 1; j < pts.length; j++) {
            if (pts[j].vis && hotRef.current !== pts[j].id && Math.hypot(pts[j].ax - pts[i].ax, pts[j].ay - pts[i].ay) < 30) pts[j].vis = false;
          }
        }
        for (let i = pts.length - 1; i >= 0; i--) if (!pts[i].vis) { const q = pts[i]; const el = hotRefs.current[q.id], ln = lineRefs.current[q.id]; if (el) el.dataset.hidden = 'true'; if (ln) ln.dataset.hidden = 'true'; pts.splice(i, 1); }
        // keep markers apart so numbers never stack on top of each other
        for (let it = 0; it < 4; it++) {
          for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
            const a = pts[i], b = pts[j];
            let dx = b.x - a.x, dy = b.y - a.y; const d = Math.hypot(dx, dy);
            if (d < 34) { if (d < 0.01) { dx = 1; dy = 0; } const push = (34 - d) / 2 / (d || 1); a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push; }
          }
        }
        const bl = blockers.current;
        pts.forEach((q) => {
          const el = hotRefs.current[q.id], ln = lineRefs.current[q.id]; if (!el) return;
          const blocked = bl.some((r) => q.x > r.left - 16 && q.x < r.right + 16 && q.y > r.top - 16 && q.y < r.bottom + 16);
          const show = q.vis && !blocked;
          el.style.transform = `translate(${q.x}px, ${q.y}px)`;
          el.dataset.hidden = show ? 'false' : 'true';
          if (ln) {
            const dx = q.ax - q.x, dy = q.ay - q.y;
            ln.style.transform = `translate(${q.x}px, ${q.y}px) rotate(${Math.atan2(dy, dx)}rad)`;
            ln.style.width = `${Math.max(0, Math.hypot(dx, dy) - 13)}px`;
            ln.dataset.hidden = el.dataset.hidden;
          }
          if (hotRef.current === q.id && noteRef.current) {
            const n = noteRef.current, sec = wrap.current!;
            if (sec.clientWidth >= 700) {
              const w = n.offsetWidth, h = n.offsetHeight;
              let x = q.x + 24, y = q.y - 12;
              if (x + w > sec.clientWidth - 16) x = q.x - 24 - w;
              // keep clear of the control row and station strip: open above the label when there is no room below
              const floor = sec.clientHeight - h - 140;
              if (y > floor) y = q.y - h - 28;
              y = Math.min(Math.max(16, y), floor);
              n.style.transform = `translate(${Math.max(16, x)}px, ${y}px)`;
            } else n.style.transform = '';
          }
        });
        // the legend is a stored object, so this is cheap and React skips unchanged ones
        setLegend(c.legend?.() ?? null);
        // live values only matter while the laboratory panel is open; unchanged values do not re-render
        if (++frame % 12 === 0 && techOpen.current) {
          const r = c.readout?.() ?? []; const rk = JSON.stringify(r);
          if (rk !== lastRead) { lastRead = rk; setReadout(r); }
          const pl = c.plot?.() ?? null; const pk = JSON.stringify(pl);
          if (pk !== lastPlot) { lastPlot = pk; setPlot(pl); }
        }
      });
      setReadout(c.readout?.() ?? []);
      setState('ready');
    } catch (e) {
      if (reloadIfStale(e)) return;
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

  // Without 3D the still image sits just under the text column, so phones show no empty band above it.
  useEffect(() => {
    if (state !== 'fallback') return;
    const sec = wrap.current, hd = headRef.current; if (!sec || !hd) return;
    const set = () => sec.style.setProperty('--head-b', `${Math.round(hd.getBoundingClientRect().bottom - sec.getBoundingClientRect().top)}px`);
    set(); const ro = new ResizeObserver(set); ro.observe(hd); ro.observe(sec);
    return () => ro.disconnect();
  }, [state]);

  // Re-frame when the layout changes: ready, drawer, full screen, resize, orientation.
  useLayoutEffect(() => { if (state === 'ready') measure(false); }, [state, measure, full]);
  useEffect(() => { if (state === 'ready') measure(true); }, [tech, measure, state]);
  useEffect(() => {
    if (state !== 'ready') return;
    const ro = new ResizeObserver(() => measure(false));
    [wrap.current, headRef.current, dockRef.current].forEach((e) => e && ro.observe(e));
    return () => ro.disconnect();
  }, [state, measure]);

  useEffect(() => {
    const onFs = () => { const on = document.fullscreenElement === wrap.current; setFull(on); ctl.current?.captureTouch?.(on); };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    if (!tech && !hot) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (hot) setHot(null); else setTech(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tech, hot]);

  const set = (id: string, v: number | string | boolean) => {
    setValues((s) => ({ ...s, [id]: v })); ctl.current?.set(id, v);
    // an idle scene draws no frames, so refresh the live values straight after a change
    setTimeout(() => { setReadout(ctl.current?.readout?.() ?? []); setLegend(ctl.current?.legend?.() ?? null); setPlot(ctl.current?.plot?.() ?? null); }, 0);
  };
  useEffect(() => { if (hot) setPendingId(null); }, [hot]);
  const go = (id: string) => { pendingHot.current = null; setPendingId(null); setStation(id); setFigOpen(false); ctl.current?.goTo(id); setHot(null); setTimeout(() => setReadout(ctl.current?.readout?.() ?? []), 0); };
  const toggleFull = () => {
    const el = wrap.current; if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else if (el.requestFullscreen) el.requestFullscreen().catch(() => { setFull((f) => !f); ctl.current?.captureTouch?.(!full); });
    else { setFull((f) => !f); ctl.current?.captureTouch?.(!full); }
  };

  const st = p.env.stations?.[station];
  const stFig = st?.figure ? p.stationFigures?.[st.figure] : undefined;
  const hotInfo = hot ? p.env.hotspots?.[hot] : null;
  const viewMode = controls.find((c) => c.id === 'view');
  const explore = controls.filter((c) => c.tier === 'explore');
  const modes = controls.filter((c) => c.kind === 'mode');
  const rest = controls.filter((c) => c.kind !== 'mode' && (!c.when || c.when.is.includes(values[c.when.id] as string)));

  const renderControl = (c: Control, compact = false) => {
    if (c.kind === 'slider') return (
      <label key={c.id} className={`env-slider ${compact ? 'is-compact' : ''}`}>
        <span className="mono"><span>{c.label}</span><output>{fmt(c, values[c.id])}</output></span>
        <input type="range" aria-label={c.label} aria-valuetext={fmt(c, values[c.id]) || undefined} min={c.min} max={c.max} step={c.step} value={Number(values[c.id] ?? c.min)} onChange={(e) => set(c.id, Number(e.target.value))}
          style={{ ['--k' as string]: `${((Number(values[c.id] ?? c.min) - (c.min ?? 0)) / ((c.max ?? 1) - (c.min ?? 0))) * 100}%` }} />
      </label>
    );
    if (c.kind === 'toggle') return compact ? (
      <button key={c.id} type="button" className="env-chip" aria-pressed={!!values[c.id]} onClick={() => set(c.id, !values[c.id])} data-tip={c.hint && !c.hint.startsWith('#') ? c.hint : undefined}>
        <i aria-hidden="true" style={c.hint?.startsWith('#') ? { background: c.hint } : undefined} />{c.label}
      </button>
    ) : (
      <label key={c.id} className="env-toggle">
        <input type="checkbox" checked={!!values[c.id]} onChange={(e) => set(c.id, e.target.checked)} />
        {c.hint?.startsWith('#') && <i style={{ background: c.hint }} aria-hidden="true" />}
        <span>{c.label}</span>
      </label>
    );
    if (c.kind === 'mode') return null;
    return <button key={c.id} type="button" className={compact ? 'env-chip is-action' : 'env-action'} onClick={() => ctl.current?.action?.(c.id)}>{compact && <Icon name="play" />}{c.label}</button>;
  };

  return (
    <section ref={wrap} className={`env env-${p.env.scene} ${full ? 'is-full' : ''} ${tech ? 'is-tech' : ''}`} data-layout={layout} aria-labelledby="env-title" data-env={p.env.scene}>
      <div ref={host} className="env-canvas" tabIndex={state === 'ready' ? 0 : -1}
        aria-label="Interactive 3D model. Drag to rotate, or use the arrow keys when focused. Plus and minus zoom." role="application" />
      {(state !== 'ready') && p.fallback && (
        <img className="env-fallback" src={p.fallback.src} width={p.fallback.width} height={p.fallback.height} alt={p.fallback.alt} />
      )}
      <p className="mono env-number" aria-hidden="true">{p.number}</p>
      {film && p.env.film && <Film film={p.env.film} onClose={closeFilm} />}

      <div className="env-hud">
        <div ref={headRef} className="env-head">
          <p className="mono env-kicker">{p.env.kicker}</p>
          <h1 id="env-title" className="env-title">{p.title}{p.subtitle && <span className="env-subtitle">{p.subtitle}</span>}</h1>
          <p className="env-intro">{p.env.intro}</p>
          <details className="env-basis">
            <summary><span className="mono">What is real here</span>{[...new Set(p.env.basis.map((b) => b.kind))].map((k) => <em key={k} data-kind={k} className="mono">{MARK[k]}</em>)}</summary>
            <ul aria-label="What this model is">
              {p.env.basis.map((b) => <li key={b.text} data-kind={b.kind}><span className="mono">{MARK[b.kind]}</span> {b.text}</li>)}
            </ul>
          </details>
          {state === 'ready' && values.geometry === 'july' && (
            <div className="env-caption" aria-live="polite">
              <p className="mono env-caption-k">July 2026 revision · geometry only</p>
              <p>My later SolidWorks half wing with a curved winglet, a separate design from the study on this page. None of this page's results belong to it, and its own first CFD run did not converge, so no results are shown.<span className="ev ml-2" data-ev="from CAD">from CAD</span></p>
            </div>
          )}
          {state === 'ready' && st && values.geometry !== 'july' && (
            <div className="env-caption" aria-live="polite">
              <p className="mono env-caption-k">{String(stations.findIndex((s) => s.id === station) + 1).padStart(2, '0')} · {stations.find((s) => s.id === station)?.label}</p>
              <p>{st.caption}{st.evidence && <span className="ev ml-2" data-ev={st.evidence}>{st.evidence}</span>}</p>
              {stFig && (
                <figure className={`env-result ${figOpen ? 'open' : ''}`}>
                  <button type="button" className="env-result-btn" aria-expanded={figOpen} onClick={() => setFigOpen((o) => !o)}>
                    <img src={stFig.src} width={stFig.width} height={stFig.height} alt={st.figureCaption ?? ''} loading="lazy" />
                    <span className="mono"><span className="env-tag">Actual result</span>{figOpen ? 'Hide' : 'Enlarge'}</span>
                  </button>
                  {st.figureCaption && <figcaption className="mono">{st.figureCaption}</figcaption>}
                </figure>
              )}
            </div>
          )}
        </div>

        {state === 'loading' && <p className="mono env-status" role="status"><span className="env-spinner" aria-hidden="true" />Drawing the model</p>}
        {state === 'fallback' && <p className="mono env-status" role="status">3D is not available in this browser, so a still image is shown. Everything below works without it.{p.env.film && <> <button type="button" className="env-film-open" onClick={() => setFilm(true)}>Watch a short film of the model</button></>}</p>}

        {state === 'ready' && (
          <>
            <div ref={hotWrap} className="env-hotspots" aria-label="Annotations">
              {hotIds.map((id) => <span key={`l-${id}`} ref={(el) => { lineRefs.current[id] = el; }} className="env-hot-line" aria-hidden="true" />)}
              {hotIds.map((id, i) => (
                <button key={id} ref={(el) => { hotRefs.current[id] = el; }} type="button" className="env-hot" aria-expanded={hot === id}
                  aria-busy={pendingId === id || undefined}
                  onClick={() => {
                    if (ctl.current?.flying?.()) { pendingHot.current = id; setPendingId(id); ctl.current.stage.invalidate(); return; }
                    setHot((h) => (h === id ? null : id));
                  }}>
                  <span className="mono env-hot-n">{String(i + 1).padStart(2, '0')}</span><span className="env-hot-t">{p.env.hotspots![id].title}</span>
                </button>
              ))}
            </div>
            {hotInfo && (
              <div ref={noteRef} className="env-note" role="dialog" aria-label={hotInfo.title}>
                <p className="mono env-note-t">{String(hotIds.indexOf(hot!) + 1).padStart(2, '0')} · {hotInfo.title}</p>
                <p>{hotInfo.text}</p>
                <p className="env-note-foot">{hotInfo.evidence ? <span className="ev" data-ev={hotInfo.evidence as Evidence}>{hotInfo.evidence}</span> : <span />}<button type="button" className="mono" onClick={() => setHot(null)}>Close</button></p>
              </div>
            )}
            {legend?.swatches && !tech && (
              <div className="env-legend-float" aria-label={`Legend: ${legend.title}`}>
                <p className="mono">{legend.short ?? legend.title}</p>
                <Swatches legend={legend} />
              </div>
            )}
            {legend?.bands && legend.ticks && !tech && (
              <div className="env-legend-float" aria-label={`Legend: ${legend.title}`}>
                <p className="mono">{legend.short ?? legend.title}</p>
                <BandLegend legend={legend} />
              </div>
            )}
            {selected && !hotInfo && <p className="env-selected mono" role="status">{selected.label}<button type="button" aria-label="Clear selection" onClick={() => { setSelected(null); ctl.current?.select?.(null); }}>×</button></p>}

            <div ref={dockRef} className="env-dock">
              {explore.length > 0 && <div className="env-explore" aria-label="Explore">{explore.map((c) => renderControl(c, true))}</div>}
              <div className="env-dock-row">
                <nav className="env-views" aria-label="Camera views" onScroll={viewsEdge} ref={viewsRef}>
                  {stations.map((s, i) => (
                    <button key={s.id} type="button" aria-pressed={station === s.id} onClick={() => go(s.id)}>
                      <span className="mono">{String(i + 1).padStart(2, '0')}</span> {s.label}
                    </button>
                  ))}
                </nav>
                <div className="env-tools" role="toolbar" aria-label="View tools">
                  {viewMode && (
                    <button type="button" className="env-icon" data-tip={values.view === 'line' ? 'Show solid' : 'Show line drawing'} aria-label={values.view === 'line' ? 'Show solid' : 'Show line drawing'}
                      aria-pressed={values.view === 'line'} onClick={() => set('view', values.view === 'line' ? 'solid' : 'line')}><Icon name="drawing" /></button>
                  )}
                  {p.env.film && <button type="button" className="env-icon" data-tip="Watch a short film of the model" aria-label="Watch a short film of the model" aria-pressed={film} onClick={() => setFilm((f) => !f)}><Icon name="play" /></button>}
                  <button type="button" className="env-icon" data-tip="Reset view" aria-label="Reset view" disabled={!moved} onClick={() => { ctl.current?.reset?.(); }}><Icon name="reset" /></button>
                  <button type="button" className="env-icon" data-tip={full ? 'Exit full screen' : 'Full screen'} aria-label={full ? 'Exit full screen' : 'Full screen'} onClick={toggleFull}><Icon name={full ? 'shrink' : 'expand'} /></button>
                  <button type="button" className="env-tech-btn mono" aria-expanded={tech} aria-controls="env-tech" onClick={() => setTech((t) => !t)}><Icon name="sliders" /><span>Laboratory</span></button>
                </div>
              </div>
            </div>

            <aside ref={techRef} id="env-tech" className="env-tech" hidden={!tech} aria-label="Engineering laboratory: controls, live values and components">
              <header><p className="mono m-0">Engineering laboratory</p><button type="button" className="env-icon" aria-label="Close laboratory panel" onClick={() => setTech(false)}><Icon name="close" /></button></header>
              <div className="env-tech-body">
                <QualityPicker current={qualityNow} />
                {modes.map((c) => (
                  <fieldset key={c.id} className="env-seg">
                    <legend className="mono">{c.label}</legend>
                    <div>{c.options!.map((o) => <button key={o.id} type="button" aria-pressed={values[c.id] === o.id} onClick={() => set(c.id, o.id)}>{o.label}</button>)}</div>
                  </fieldset>
                ))}
                {rest.map((c) => renderControl(c))}
                {plot && <LivePlot plot={plot} />}
                {(readout.length > 0 || legend) && (
                  <section className="env-readout" aria-label="Live values">
                    {readout.length > 0 && <dl>{readout.map(([k, v]) => <div key={k}><dt className="mono">{k}</dt><dd>{v}</dd></div>)}</dl>}
                    {legend && (
                      <div className="env-legend">
                        <p className="mono">{legend.title}</p>
                        {legend.swatches ? <Swatches legend={legend} /> : legend.bands && legend.ticks ? <BandLegend legend={legend} /> : (
                          <>
                            <div className="env-legend-bar" aria-hidden="true" />
                            <div className="mono env-legend-ends"><span>{legend.min}</span><span>{legend.max}</span></div>
                          </>
                        )}
                        <p className="env-legend-note">{legend.note}</p>
                      </div>
                    )}
                  </section>
                )}
                {ctl.current?.parts && (
                  <fieldset className="env-parts">
                    <legend className="mono">Components</legend>
                    <ul>
                      {ctl.current.parts().map((x) => (
                        <li key={x.id}><button type="button" aria-pressed={selected?.id === x.id} onClick={() => { const on = selected?.id === x.id; const part = on ? null : x; setSelected(part); ctl.current?.select?.(part?.id ?? null); }}>{x.label}</button></li>
                      ))}
                    </ul>
                  </fieldset>
                )}
              </div>
            </aside>
          </>
        )}
        <a className="mono env-skip" href={`#${p.next}`}>Skip to the project details</a>
      </div>
    </section>
  );
}

/** A banded result legend drawn the way ANSYS draws it: maximum at the top, one label per band boundary. */
function BandLegend({ legend }: { legend: Legend }) {
  const bands = legend.bands!, ticks = legend.ticks!;
  return (
    <div className="env-bands" role="img" aria-label={`${legend.title}, from ${ticks[0]} to ${ticks[ticks.length - 1]}`}>
      <div className="env-bands-bar">{[...bands].reverse().map((c, i) => <i key={i} style={{ background: c }} />)}</div>
      <ol className="mono env-bands-ticks">{[...ticks].reverse().map((t, i) => <li key={i}>{t}</li>)}</ol>
    </div>
  );
}

/** A categorical legend: one colour per class. */
function Swatches({ legend }: { legend: Legend }) {
  return <ul className="env-swatches mono">{legend.swatches!.map((s) => <li key={s.label}><i style={{ background: s.colour }} aria-hidden="true" />{s.label}</li>)}</ul>;
}
