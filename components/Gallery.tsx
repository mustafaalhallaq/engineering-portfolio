'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

export interface GalleryItem {
  src: string; srcSet?: string; width: number; height: number;
  alt: string; caption: string; source?: string; credit?: string; num: string; video?: string;
}

interface Props {
  items: GalleryItem[];
  layout?: 'grid' | 'wide' | 'pair' | 'strip';
}

export default function Gallery({ items, layout = 'grid' }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const lastTrigger = useRef<HTMLButtonElement | null>(null);

  const show = (i: number, el: HTMLButtonElement) => { lastTrigger.current = el; setOpen(i); };
  const close = useCallback(() => setOpen(null), []);
  const step = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + items.length) % items.length)), [items.length]);

  useEffect(() => {
    const d = dlg.current; if (!d) return;
    if (open !== null && !d.open) d.showModal();
    if (open === null && d.open) { d.close(); lastTrigger.current?.focus(); }
  }, [open]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, step]);

  const grid =
    layout === 'wide' ? 'grid-cols-1' :
    layout === 'pair' ? 'grid-cols-1 md:grid-cols-2' :
    layout === 'strip' ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5' :
    'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  const cur = open !== null ? items[open] : null;
  // Boxes take the median shape of the set, so wide simulation screenshots are not letterboxed into 4:3.
  const ratios = items.map((it) => it.width / it.height).sort((a, b) => a - b);
  const ratio = Math.min(2.4, Math.max(0.75, ratios[Math.floor(ratios.length / 2)] || 4 / 3));

  return (
    <>
      <div className={`grid gap-x-6 gap-y-8 ${grid}`}>
        {items.map((it, i) => (
          <figure key={it.src + i} className="m-0">
            {it.video ? (
              <video controls muted loop playsInline preload="none" poster={it.src} width={it.width} height={it.height}
                style={{ aspectRatio: String(ratio) }} className="block w-full border border-line bg-black object-contain" aria-label={it.alt}>
                <source src={it.video} type="video/mp4" />
              </video>
            ) : (
            <button type="button" onClick={(e) => show(i, e.currentTarget)}
              className="group block w-full cursor-zoom-in border border-line bg-white p-2 text-left transition-colors hover:border-ink"
              aria-label={`Enlarge figure ${it.num}: ${it.caption}`}>
              <img src={it.src} srcSet={it.srcSet} sizes={layout === 'wide' ? '(min-width: 1100px) 1100px, 100vw' : '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw'}
                width={it.width} height={it.height} alt={it.alt} loading="lazy" decoding="async"
                style={layout === 'wide' ? undefined : { aspectRatio: String(ratio) }}
                className={`mx-auto block w-full object-contain ${layout === 'wide' ? 'max-h-[620px]' : ''}`} />
            </button>
            )}
            <figcaption className="mt-2 text-[0.9rem] leading-snug">
              <span className="figure-num mr-2">Fig. {it.num}</span>
              <span className="text-ink-2">{it.caption}</span>
              {it.credit && <span className="muted"> Credit: {it.credit}.</span>}
            </figcaption>
          </figure>
        ))}
      </div>

      <dialog ref={dlg} onClose={close} onClick={(e) => { if (e.target === dlg.current) close(); }}
        className="m-auto h-full max-h-none w-full max-w-none bg-transparent p-0 backdrop:bg-black/85"
        aria-label={cur ? `Figure ${cur.num}` : 'Figure viewer'}>
        {cur && (
          <div className="flex h-full flex-col text-[#ebe9e3]">
            <div className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="mono">Fig. {cur.num} · {open! + 1} of {items.length}</span>
              <div className="flex gap-2">
                <button type="button" className="mono border border-[#55585e] px-3 py-1.5 hover:border-white" onClick={() => step(-1)} aria-label="Previous figure">Prev</button>
                <button type="button" className="mono border border-[#55585e] px-3 py-1.5 hover:border-white" onClick={() => step(1)} aria-label="Next figure">Next</button>
                <button type="button" autoFocus className="mono border border-[#55585e] px-3 py-1.5 hover:border-white" onClick={close} aria-label="Close viewer">Close</button>
              </div>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center px-2" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
              <img src={cur.src} alt={cur.alt} width={cur.width} height={cur.height} className="max-h-full w-auto max-w-full bg-white object-contain" />
            </div>
            <div className="px-4 py-3 text-sm">
              <p className="m-0 max-w-[80ch]">{cur.caption}</p>
              {cur.source && <p className="mono m-0 mt-1 text-[#9b9ea3]">Source: {cur.source}</p>}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
