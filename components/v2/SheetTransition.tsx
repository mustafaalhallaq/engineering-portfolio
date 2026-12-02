'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

export type SheetEntry = { path: string; no: string; title: string; kind: string };

type Phase = 'idle' | 'cover' | 'hold' | 'reveal';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
const COVER_MS = 680;
const REVEAL_MS = 640;

/**
 * The signature move between environments: a drawing-office sheet slides over the page,
 * its title block is ruled in with the next environment's number and name, and it lifts
 * away once the new environment has painted. Plain links still work without it, and it is
 * skipped entirely for reduced motion, modified clicks, new tabs and back/forward.
 */
export default function SheetTransition({ entries }: { entries: SheetEntry[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [phase, setPhase] = useState<Phase>('idle');
  const [entry, setEntry] = useState<SheetEntry | null>(null);
  const target = useRef<string | null>(null);
  const timers = useRef<number[]>([]);

  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };

  useEffect(() => {
    const byPath = new Map(entries.map((e) => [e.path, e]));
    const onClick = (ev: MouseEvent) => {
      if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const a = (ev.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.hash) return;
      let p = url.pathname;
      if (BASE && p.startsWith(BASE)) p = p.slice(BASE.length) || '/';
      if (!p.endsWith('/')) p += '/';
      const e = byPath.get(p);
      const here = pathname.endsWith('/') ? pathname : pathname + '/';
      if (!e || p === here) return;
      ev.preventDefault();
      ev.stopPropagation();
      timers.current.forEach(clearTimeout); timers.current = [];
      target.current = p;
      setEntry(e);
      setPhase('cover');
      router.prefetch(p);
      later(() => { setPhase('hold'); router.push(p); }, COVER_MS);
      // Safety net: never leave the sheet over the page.
      later(() => { setPhase('reveal'); later(() => setPhase('idle'), REVEAL_MS); }, 6000);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [entries, pathname, router]);

  useEffect(() => {
    if (!target.current) return;
    const here = pathname.endsWith('/') ? pathname : pathname + '/';
    if (here !== target.current) return;
    target.current = null;
    window.scrollTo(0, 0);
    // Two frames for the new page to paint, plus a beat for the title block to be read.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      later(() => {
        setPhase('reveal');
        later(() => { setPhase('idle'); timers.current.forEach(clearTimeout); timers.current = []; }, REVEAL_MS);
      }, 200);
    }));
  }, [pathname]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  if (phase === 'idle' || !entry) return null;
  return (
    <div className={`sheet-tx is-${phase}`} aria-hidden="true">
      <div className="sheet-tx-paper">
        <div className="sheet-tx-grid" />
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
