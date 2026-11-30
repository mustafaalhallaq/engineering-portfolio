'use client';
import { useState } from 'react';

interface Img { src: string; w: number; h: number; label: string; detail: string }

export default function BeforeAfter({ before, after, source }: { before: Img; after: Img; source: string }) {
  const [pct, setPct] = useState(50);
  return (
    <figure className="widget-interactive m-0">
      <div className="relative select-none overflow-hidden border border-line bg-white" style={{ aspectRatio: `${before.w} / ${before.h}` }}>
        <img src={after.src} alt={`${after.label} mounting part, ${after.detail}`} width={after.w} height={after.h} className="absolute inset-0 h-full w-full object-contain" />
        <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pct}% 0 0)` }}>
          <img src={before.src} alt={`${before.label} mounting part, ${before.detail}`} width={before.w} height={before.h} className="absolute inset-0 h-full w-full object-contain" />
        </div>
        <div className="pointer-events-none absolute inset-y-0 w-px bg-[var(--accent)]" style={{ left: `${pct}%` }} />
        <div className="mono pointer-events-none absolute left-3 top-3 bg-[#17181a] px-2 py-1 text-[#ebe9e3]">{before.label} · {before.detail}</div>
        <div className="mono pointer-events-none absolute right-3 top-3 bg-[#17181a] px-2 py-1 text-[#ebe9e3]">{after.label} · {after.detail}</div>
      </div>
      <label htmlFor="ba" className="sr-only">Comparison divider position</label>
      <input id="ba" type="range" min={0} max={100} value={pct} onChange={(e) => setPct(+e.target.value)} className="mt-3 w-full accent-[var(--accent)]" />
      <figcaption className="mt-1 text-sm"><span className="figure-num mr-2">Comparison</span><span className="text-ink-2">Same view and scale in both screenshots. {source}.</span></figcaption>
    </figure>
  );
}
