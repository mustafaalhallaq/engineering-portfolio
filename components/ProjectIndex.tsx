'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';

export interface IndexItem {
  slug: string; number: string; title: string; shortTitle: string; summary: string;
  categories: string[]; status: string; period: string; thumb?: { src: string; alt: string };
  keywords: string;
}

export default function ProjectIndex({ items, categories }: { items: IndexItem[]; categories: string[] }) {
  const [cat, setCat] = useState<string>('All');
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return items.filter((p) => (cat === 'All' || p.categories.includes(cat)) && (!t || p.keywords.includes(t)));
  }, [items, cat, q]);

  return (
    <div>
      <div className="flex flex-col gap-5 border-b border-line pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div role="group" aria-label="Filter by discipline" className="flex flex-wrap gap-x-5 gap-y-2">
          {['All', ...categories].map((c) => (
            <button key={c} type="button" onClick={() => setCat(c)} aria-pressed={cat === c}
              className={`border-b py-1 text-[0.95rem] ${cat === c ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'}`}>{c}</button>
          ))}
        </div>
        <div className="w-full lg:w-72">
          <label htmlFor="q" className="figure-num block">Search projects</label>
          <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. modal, gearbox, TPU"
            className="mt-1 w-full border-b border-line-strong bg-transparent py-2 outline-none placeholder:text-muted focus:border-accent" />
        </div>
      </div>
      <p className="mono mt-3 text-muted" aria-live="polite">{shown.length} of {items.length} projects</p>
      <ol className="m-0 mt-4 list-none p-0">
        {shown.map((p) => (
          <li key={p.slug} className="border-b border-line">
            <Link href={`/projects/${p.slug}/`} className="group grid grid-cols-[3rem_1fr] gap-x-4 gap-y-3 py-7 no-underline md:grid-cols-[4rem_1fr_220px] md:gap-x-8">
              <span className="mono pt-1 text-muted">{p.number}</span>
              <div>
                <h2 className="m-0 text-[clamp(1.35rem,1rem+1.2vw,2rem)] leading-tight [font-stretch:108%] font-[560] tracking-[-0.015em] group-hover:text-accent">{p.shortTitle}</h2>
                <p className="m-0 mt-2 max-w-[62ch] text-ink-2">{p.summary}</p>
                <div className="mono mt-3 flex flex-wrap gap-x-4 text-muted"><span>{p.period}</span><span>{p.status}</span><span>{p.categories.join(', ')}</span></div>
              </div>
              {p.thumb ? (
                <img src={p.thumb.src} alt="" loading="lazy" className="col-start-2 aspect-[4/3] w-full max-w-[280px] border border-line bg-white object-contain p-1 md:col-start-3 md:row-start-1" />
              ) : (
                <div aria-hidden="true" className="hairline-grid col-start-2 hidden aspect-[4/3] w-full max-w-[280px] border border-line md:col-start-3 md:row-start-1 md:block" />
              )}
            </Link>
          </li>
        ))}
      </ol>
      {shown.length === 0 && <p className="mt-8 text-muted">No projects match that search.</p>}
    </div>
  );
}
