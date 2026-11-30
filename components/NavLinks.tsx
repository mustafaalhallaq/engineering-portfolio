'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

export interface NavItem { href: string; label: string }

/** Desktop links with the current section marked, and a compact menu below 640 px. */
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
      <ul className="m-0 hidden list-none items-center p-0 sm:flex">
        {items.map((n) => <li key={n.href}>{link(n, 'px-3 py-2 text-[0.95rem]')}</li>)}
      </ul>
      <button ref={btn} type="button" className="mono inline-flex h-9 items-center border border-line px-3 hover:border-ink sm:hidden"
        aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen((o) => !o)}>{open ? 'Close' : 'Menu'}</button>
      <div id="mobile-nav" hidden={!open} className="absolute inset-x-0 top-full border-b border-line bg-paper sm:hidden">
        <ul className="wrap m-0 list-none py-2">
          {items.map((n) => <li key={n.href} className="border-b border-line last:border-0">{link(n, 'block py-3 text-lg [font-stretch:106%]')}</li>)}
          <li className="py-3"><a href={cv} download className="btn">Download CV</a></li>
        </ul>
      </div>
    </>
  );
}
