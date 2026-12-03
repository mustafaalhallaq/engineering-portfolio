'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

export type SheetEntry = { path: string; no: string; title: string; kind: string; scene?: string };

type Phase = 'idle' | 'exit' | 'cover' | 'hold' | 'reveal';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
const EXIT_MS = 340;
const COVER_MS = 700;
const REVEAL_MS = 720;
const WAIT_MAX = 2600;

/** Each environment's own sheet colours, so the sheet already belongs to where it is going. */
const TONE: Record<string, { bg: string; ink: string; muted: string; line: string }> = {
  aero: { bg: '#0d1014', ink: '#e6ebef', muted: '#8b96a0', line: '#232c35' },
  rover: { bg: '#9e4027', ink: '#1a0f0b', muted: '#3a2016', line: '#86361f' },
  motorsport: { bg: '#111215', ink: '#ece8df', muted: '#8f9196', line: '#26282c' },
  gripper: { bg: '#ebe7de', ink: '#16171a', muted: '#5c5f65', line: '#cfcabf' },
  engine: { bg: '#e6dfd1', ink: '#16171a', muted: '#5d5a52', line: '#cbc2b0' },
  bim: { bg: '#0c1a2c', ink: '#e3eef9', muted: '#8aa1b8', line: '#1d3350' },
};

const plateFor = (scene?: string) => (scene && TONE[scene] ? `${BASE}/media/env/drawing/${scene}-${window.innerWidth < 700 ? 'm' : 'd'}.webp` : null);
const loaded = new Set<string>();
const preload = (src: string | null) => { if (!src || loaded.has(src)) return; loaded.add(src); const i = new Image(); i.decoding = 'async'; i.src = src; };

/**
 * The signature move between environments, built on one piece of geometry: the section plane.
 * Leaving an environment, its plane runs back down and the object returns to a pen drawing.
 * A sheet in the next environment's colours rises over it, its title block is ruled in and the
 * next exhibit is plotted onto it as the same pen drawing, framed exactly where the new canvas
 * will draw it. When the new page has drawn that frame, the sheet dissolves onto it (a match
 * cut: the drawing stays put while the paper goes) and the plane rises through the live model.
 * Plain links still work without it; it is skipped for reduced motion, modified clicks, new
 * tabs and back/forward.
 */
export default function SheetTransition({ entries }: { entries: SheetEntry[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [phase, setPhase] = useState<Phase>('idle');
  const [entry, setEntry] = useState<SheetEntry | null>(null);
  const [plate, setPlate] = useState<string | null>(null);
  const target = useRef<string | null>(null);
  const timers = useRef<number[]>([]);

  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };

  // The environment scenes read the phase: 'exit' starts their outro, 'cover'/'hold' keep the next one on its drawing.
  useEffect(() => {
    const r = document.documentElement;
    if (phase === 'idle') delete r.dataset.sheet; else r.dataset.sheet = phase;
  }, [phase]);

  useEffect(() => {
    const byPath = new Map(entries.map((e) => [e.path, e]));
    const norm = (a: HTMLAnchorElement) => {
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.hash) return null;
      let p = url.pathname;
      if (BASE && p.startsWith(BASE)) p = p.slice(BASE.length) || '/';
      if (!p.endsWith('/')) p += '/';
      return p;
    };
    const link = (ev: Event) => (ev.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    const warm = (ev: Event) => { const a = link(ev); const p = a && norm(a); const e = p ? byPath.get(p) : null; if (e) preload(plateFor(e.scene)); };
    const onClick = (ev: MouseEvent) => {
      if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const a = link(ev);
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const p = norm(a);
      const e = p ? byPath.get(p) : null;
      const here = pathname.endsWith('/') ? pathname : pathname + '/';
      if (!p || !e || p === here) return;
      ev.preventDefault();
      ev.stopPropagation();
      clear();
      target.current = p;
      const src = plateFor(e.scene); preload(src);
      setEntry(e); setPlate(src);
      delete document.documentElement.dataset.envDrawn;
      router.prefetch(p);
      // only an environment page has an outro to play before the sheet comes up
      const cv = document.querySelector('.env-canvas canvas, .home-stage canvas')?.getBoundingClientRect();
      const hasEnv = !!cv && cv.bottom > innerHeight * 0.3 && cv.top < innerHeight * 0.7;
      const go = () => { setPhase('cover'); later(() => { setPhase('hold'); router.push(p); }, COVER_MS); };
      if (hasEnv) { setPhase('exit'); later(go, EXIT_MS); } else go();
      // Safety net: never leave the sheet over the page.
      later(() => { setPhase('reveal'); later(() => setPhase('idle'), REVEAL_MS); }, 7000);
    };
    document.addEventListener('click', onClick, true);
    document.addEventListener('pointerover', warm, { passive: true });
    document.addEventListener('focusin', warm);
    document.addEventListener('touchstart', warm, { passive: true });
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('pointerover', warm);
      document.removeEventListener('focusin', warm);
      document.removeEventListener('touchstart', warm);
    };
  }, [entries, pathname, router]);

  useEffect(() => {
    if (!target.current) return;
    const here = pathname.endsWith('/') ? pathname : pathname + '/';
    if (here !== target.current) return;
    target.current = null;
    window.scrollTo(0, 0);
    let done = false;
    const onDrawn = () => later(reveal, 120);
    const reveal = () => {
      if (done) return; done = true;
      window.removeEventListener('env:drawn', onDrawn);
      clear();
      setPhase('reveal');
      later(() => setPhase('idle'), REVEAL_MS);
    };
    if (entry?.scene) {
      // dissolve only once the new environment has drawn its first frame, so the cut lands on the drawing
      if (document.documentElement.dataset.envDrawn) later(reveal, 120);
      else { window.addEventListener('env:drawn', onDrawn); later(reveal, WAIT_MAX); }
    } else {
      requestAnimationFrame(() => requestAnimationFrame(() => later(reveal, 220)));
    }
    return () => window.removeEventListener('env:drawn', onDrawn);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => () => clear(), []);

  if (phase === 'idle' || phase === 'exit' || !entry) return null;
  const tone = entry.scene ? TONE[entry.scene] : undefined;
  const style = tone ? ({ '--band': tone.bg, '--band-ink': tone.ink, '--band-muted': tone.muted, '--band-line': tone.line } as React.CSSProperties) : undefined;
  return (
    <div className={`sheet-tx is-${phase} ${plate ? 'has-plate' : ''}`} aria-hidden="true" style={style}>
      <div className="sheet-tx-paper">
        <div className="sheet-tx-grid" />
        {plate && <img className="sheet-tx-plate" src={plate} alt="" decoding="async" />}
        <div className="sheet-tx-block">
          <span className="sheet-tx-no mono">{entry.no}</span>
          <span className="sheet-tx-rule" />
          <span className="sheet-tx-kind mono">{entry.kind}</span>
          <span className="sheet-tx-title">{entry.title}</span>
        </div>
        <div className="sheet-tx-ticks mono"><span>A</span><span>B</span><span>C</span><span>D</span></div>
      </div>
    </div>
  );
}
