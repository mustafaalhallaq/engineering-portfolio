'use client';
import { useEffect, useRef, useState } from 'react';

/** Sticky in-page contents that marks the section being read and keeps it scrolled into view. */
export default function SectionNav({ items }: { items: { id: string; label: string }[] }) {
  const [active, setActive] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setActive(vis[0].target.id);
    }, { rootMargin: '-120px 0px -60% 0px' });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [items]);
  useEffect(() => {
    const a = list.current?.querySelector<HTMLElement>(`[data-id="${active}"]`);
    if (a && list.current) list.current.parentElement!.scrollTo({ left: a.offsetLeft - 16, behavior: 'smooth' });
  }, [active]);
  return (
    <nav aria-label="On this page" className="no-print sticky top-16 z-30 border-b border-line bg-paper/95 backdrop-blur-sm">
      <div className="wrap overflow-x-auto [scrollbar-width:none]">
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
