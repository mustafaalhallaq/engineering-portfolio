'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * Sticky in-page contents. On wide screens it is a row of numbered sections that keeps the
 * current one in view, with a fade where more sections are off the edge. On phones, where the
 * row could only show one and a half labels, it is a single line naming the current section
 * with its number and a progress rule, and it opens into the full list.
 */
export default function SectionNav({ items }: { items: { id: string; label: string }[] }) {
  const [active, setActive] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const row = useRef<HTMLDivElement>(null);
  // The current section is the last one whose top has passed under the bar. Measured on scroll
  // (once per frame), so a jump straight to the end of the page or a reload half way down still
  // names the right section; before the first section it reads as none.
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter(Boolean) as HTMLElement[];
    let raf = 0;
    const measure = () => {
      raf = 0;
      let cur: string | null = null;
      for (const e of els) if (e.getBoundingClientRect().top <= 140) cur = e.id;
      setActive(cur);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(measure); };
    measure();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); if (raf) cancelAnimationFrame(raf); };
  }, [items]);
  const edge = () => { const r = row.current; if (r) setMore(r.scrollWidth - r.clientWidth - r.scrollLeft > 4); };
  useEffect(() => {
    const a = list.current?.querySelector<HTMLElement>(`[data-id="${active}"]`);
    if (a && row.current) row.current.scrollTo({ left: a.offsetLeft - 16, behavior: 'smooth' });
  }, [active]);
  useEffect(() => { edge(); window.addEventListener('resize', edge); return () => window.removeEventListener('resize', edge); }, []);
  const k = items.findIndex((i) => i.id === active);
  const cur = k >= 0 ? items[k] : undefined;
  const label = (s: string) => s.replace(/^\d+\s+/, '');
  return (
    <nav aria-label="On this page" className="snav no-print sticky top-16 z-30 border-b border-line bg-paper/95 backdrop-blur-sm">
      {/* phones: current section, progress and the full list on demand */}
      <div className="snav-m wrap">
        <button type="button" className="snav-btn" aria-expanded={open} aria-controls="snav-list" onClick={() => setOpen((o) => !o)}>
          <span className="mono snav-no">§ {String(Math.max(0, k + 1)).padStart(2, '0')}<span className="snav-of">/{String(items.length).padStart(2, '0')}</span></span>
          <span className="snav-cur">{cur ? label(cur.label) : 'Contents'}</span>
          <span className="snav-chev" aria-hidden="true">{open ? '−' : '+'}</span>
        </button>
        <span className="snav-prog" aria-hidden="true"><i style={{ width: `${(Math.max(0, k + 1) / items.length) * 100}%` }} /></span>
        {open && (
          <ol id="snav-list" className="snav-list">
            {items.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} aria-current={active === s.id ? 'location' : undefined} onClick={() => setOpen(false)}>
                  <span className="mono">{String(i + 1).padStart(2, '0')}</span>{label(s.label)}
                </a>
              </li>
            ))}
          </ol>
        )}
      </div>
      {/* wider screens: the full row */}
      <div ref={row} onScroll={edge} data-more={more} className="snav-row wrap overflow-x-auto [scrollbar-width:none]">
        <ul ref={list} className="mono m-0 flex list-none gap-5 whitespace-nowrap p-0 py-3">
          {items.map((s) => (
            <li key={s.id} data-id={s.id}>
              <a href={`#${s.id}`} aria-current={active === s.id ? 'location' : undefined}
                className={`no-underline hover:text-accent ${active === s.id ? 'text-accent' : 'text-muted'}`}>{s.label}</a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
