'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import ThemeToggle from './ThemeToggle';

export interface NavItem { href: string; label: string }

/** Desktop links with the current section marked, and a compact menu below 900 px. */
export default function NavLinks({ items, cv }: { items: NavItem[]; cv: string }) {
  const path = usePathname() || '/';
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const isCurrent = (href: string) => path === href || (href !== '/' && path.startsWith(href)) || (href === '/experience/' && path.startsWith('/khutwa'));
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  const link = (n: NavItem, cls: string) => (
    <Link href={n.href} onClick={() => setOpen(false)} aria-current={isCurrent(n.href) ? 'page' : undefined}
      className={`${cls} no-underline hover:text-accent ${isCurrent(n.href) ? 'text-ink underline decoration-accent decoration-[1.5px] underline-offset-[0.45em]' : 'text-ink-2'}`}>{n.label}</Link>
  );
  return (
    <>
      <ul className="m-0 hidden list-none items-center p-0 min-[900px]:flex">
        {items.map((n) => <li key={n.href}>{link(n, 'px-3 py-2 text-[0.95rem]')}</li>)}
      </ul>
      <button ref={btn} type="button" className="mono inline-flex h-9 items-center gap-2 border border-line px-2.5 hover:border-ink min-[900px]:hidden"
        aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? 'Close menu' : 'Menu'} onClick={() => setOpen((o) => !o)}>
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d={open ? 'M2 2l10 10M12 2L2 12' : 'M1 3.5h12M1 7h12M1 10.5h12'} stroke="currentColor" strokeWidth="1.3" fill="none" /></svg>
        <span className="hidden min-[400px]:inline">{open ? 'Close' : 'Menu'}</span>
      </button>
      <div id="mobile-nav" hidden={!open} className="absolute inset-x-0 top-full border-b border-line bg-paper min-[900px]:hidden">
        <ul className="wrap m-0 list-none py-2">
          {items.map((n) => <li key={n.href} className="border-b border-line last:border-0">{link(n, 'block py-3 text-lg [font-stretch:106%]')}</li>)}
          <li className="flex items-center justify-between gap-3 py-3"><a href={cv} download className="btn">Download CV</a><ThemeToggle /></li>
        </ul>
      </div>
    </>
  );
}
