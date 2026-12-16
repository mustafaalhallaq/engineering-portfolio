'use client';
/**
 * Home page narrative. A fixed canvas behind the text holds the signature assembly;
 * scrolling moves the camera through the environments. All text is ordinary HTML in
 * the document, so it is readable, selectable and indexable with or without 3D.
 *
 * The page measures where each chapter's text sits and hands the scene the free part of
 * the screen for that chapter, so every exhibit is framed as large as the layout allows
 * and never under its text, on any screen size or orientation.
 */
import { reloadIfStale } from '@/lib/v2/stale';
import { smoothWheel } from '@/lib/v2/smooth-wheel';
import { useEffect, useRef, useState } from 'react';
import type { HomeLabel } from '@/lib/v2/scenes/assembly';
import { withBase } from '@/lib/media';

/** Chapters with a captured poster frame (scripts/capture-posters.mjs). The SVG drawing on the title sheet is only for browsers without WebGL. */
const POSTERS = new Set(['intro', 'aero', 'rover', 'motorsport', 'gripper', 'engine', 'bim']);

export interface ChapterContent {
  id: string;
  tone: 'light' | 'dark' | 'oxide';
  bg: string;
  /** Short name for the progress rail */
  label?: string;
}

type Rect = { top: number; right: number; bottom: number; left: number };

function frameFor(id: string, W: number, H: number): Rect {
  const sec = document.getElementById(`ch-${id}`);
  const mobile = W < 700;
  const header = mobile ? 60 : 76;
  if (!sec) return { top: header, right: 24, bottom: 40, left: 24 };
  if (id === 'intro') {
    const low = sec.querySelector('.hero-low') as HTMLElement | null;
    const lowH = low ? low.getBoundingClientRect().height : H * 0.4;
    const kick = sec.querySelector('.hero-kicker') as HTMLElement | null;
    const kickB = kick ? kick.getBoundingClientRect().bottom + window.scrollY - sec.offsetTop : header + 28;
    if (mobile) {
      const name = sec.querySelector('.hero-name') as HTMLElement | null;
      const nameT = name ? name.getBoundingClientRect().top + window.scrollY - sec.offsetTop : H - lowH;
      return { top: Math.max(header + 20, kickB + 6), right: 8, bottom: Math.max(H * 0.3, H - nameT + 10), left: 8 };
    }
    if (W >= 1100) {
      // the right edge of what is actually drawn on the left (name, lead, buttons, title block),
      // not of the column that holds them, so the wing can use all the empty sheet beside them
      let lowR = W * 0.5;
      if (low) {
        lowR = 0;
        const rg = document.createRange();
        low.querySelectorAll('.hero-name > span, .hero-line, a, .title-block').forEach((el) => {
          if (el.closest('.hall-index')) return;
          // text is measured by its glyphs, boxes by their border
          if (el.matches('a, .title-block')) { const b = el.getBoundingClientRect(); if (b.width > 0) lowR = Math.max(lowR, b.right); return; }
          rg.selectNodeContents(el); const b = rg.getBoundingClientRect(); if (b.width > 0) lowR = Math.max(lowR, b.right);
        });
        lowR = (lowR || low.getBoundingClientRect().right) + 40;
      }
      // the hall's key runs along the lower edge on the right: the exhibits stand above it
      const key = sec.querySelector('.hall-index') as HTMLElement | null;
      const keyT = key && key.offsetParent ? key.getBoundingClientRect().top + window.scrollY - sec.offsetTop : H - 64;
      return { top: header + 24, right: 150, bottom: Math.max(64, H - keyT + 20), left: Math.min(W * 0.6, Math.max(W * 0.46, lowR)) };
    }
    return { top: header + 36, right: 32, bottom: Math.min(H * 0.6, lowH + 48), left: 32 };
  }
  const copy = sec.querySelector('.chapter-copy') as HTMLElement | null;
  if (!copy) return { top: header, right: 24, bottom: 40, left: 24 };
  const r = copy.getBoundingClientRect();
  // a phone held sideways: text on the left, exhibit beside it
  if (H < 520 && W > H) return { top: header + 8, right: 16, bottom: 16, left: Math.min(W * 0.6, r.right + 16) };
  if (mobile || W < 900) {
    return { top: header + 42, right: 10, bottom: Math.min(H * 0.6, Math.max(H * 0.36, r.height + 16)), left: 10 };
  }
  const side = sec.dataset.side === 'right' ? 'right' : 'left';
  return side === 'left'
    ? { top: header + 12, right: W >= 1100 ? 150 : 64, bottom: 48, left: r.right + 48 }
    : { top: header + 12, right: W - r.left + 48, bottom: 48, left: 40 };
}

export default function HomeExperience({ chapters, children }: { chapters: ChapterContent[]; children: React.ReactNode }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const homeRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    // Chapter copy arrives like film titles: each line rises in, staggered, when its chapter
    // enters. Content is fully visible without JavaScript or with reduced motion.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const root = document.documentElement; root.dataset.reveal = '1';
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) e.target.classList.add('in-view'); }), { threshold: 0.18 });
    document.querySelectorAll('.chapter').forEach((el) => { const r = el.getBoundingClientRect(); if (r.top < innerHeight * 0.9) el.classList.add('in-view'); io.observe(el); });
    return () => { io.disconnect(); delete root.dataset.reveal; };
  }, []);
  useEffect(() => {
    const host = stageRef.current!, home = homeRef.current!, labelHost = labelsRef.current!;
    let dispose = () => {};
    let setProgress: (v: number) => void = () => {};
    let setFrames: (f: Rect[]) => void = () => {};
    let raf = 0, alive = true, lastActive = -1, lastTone = -1;
    // chapter centres in document coordinates, measured on load and resize only: reading
    // offsetTop on every scroll frame forced a style and layout pass each time
    let centres: number[] = [];
    const measureCentres = () => { centres = sections.map((s) => s.offsetTop + s.offsetHeight * 0.5); };
    const sections = chapters.map((c) => document.getElementById(`ch-${c.id}`)).filter(Boolean) as HTMLElement[];

    const applyTone = (i: number) => {
      // custom properties on the root element restyle the whole document, so only on a change
      if (i === lastTone) return; lastTone = i;
      const c = chapters[Math.max(0, Math.min(chapters.length - 1, i))];
      host.style.setProperty('--home-bg', c.bg);
      home.style.setProperty('--home-bgc', c.bg);
      document.documentElement.style.setProperty('--home-now', c.bg);
      home.dataset.tone = c.tone;
      document.documentElement.dataset.homeTone = c.tone;
      if (i !== lastActive) { lastActive = i; setActive(i); }
    };

    const measure = () => {
      const mid = window.scrollY + window.innerHeight * 0.5;
      if (!centres.length) measureCentres();
      let p = 0;
      if (mid <= centres[0]) p = 0;
      else if (mid >= centres[centres.length - 1]) p = centres.length - 1;
      else {
        for (let i = 0; i < centres.length - 1; i++) {
          if (mid >= centres[i] && mid <= centres[i + 1]) {
            const k = (mid - centres[i]) / (centres[i + 1] - centres[i]);
            // hold on each exhibit for a while, then travel: a plateau easing
            const hold = 0.26;
            const kk = k < hold ? 0 : k > 1 - hold ? 1 : (k - hold) / (1 - 2 * hold);
            p = i + (kk < 0.5 ? 2 * kk * kk : 1 - Math.pow(-2 * kk + 2, 2) / 2);
            break;
          }
        }
      }
      setProgress(p);
      applyTone(Math.round(p));
    };
    const onScroll = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure); };
    const reframe = () => {
      const W = window.innerWidth, H = window.innerHeight;
      measureCentres();
      setFrames(chapters.map((c) => frameFor(c.id, W, H)));
      measure();
    };
    let rt = 0;
    const onResize = () => { clearTimeout(rt); rt = window.setTimeout(reframe, 120); onScroll(); };

    // Dimension labels: a fixed pool of spans moved every frame, no React re-render.
    const pool = new Map<string, HTMLSpanElement>();
    const widths = new Map<string, number>();
    const showLabels = (list: HomeLabel[]) => {
      const seen = new Set<string>();
      // dimension labels are centred on their lines; where two would touch, they part vertically
      const dims = list.filter((l) => !l.id.startsWith('plate-'));
      const wd = (l: HomeLabel) => widths.get(l.id) ?? l.text.length * 7 + 12;
      for (let i = 0; i < dims.length; i++) for (let j = i + 1; j < dims.length; j++) {
        const a = dims[i], b = dims[j];
        const need = 28 - Math.abs(b.y - a.y);
        if (Math.abs(b.x - a.x) < (wd(a) + wd(b)) / 2 + 8 && need > 0) { const s = b.y >= a.y ? 1 : -1; a.y -= (s * need) / 2; b.y += (s * need) / 2; }
      }
      list.forEach((l) => {
        let el = pool.get(l.id);
        const cap = l.id.startsWith('plate-');
        if (!el) { el = document.createElement('span'); el.className = cap ? 'home-plate-cap mono' : 'home-dim mono'; el.textContent = l.text; labelHost.appendChild(el); pool.set(l.id, el); if (!cap) widths.set(l.id, el.offsetWidth); }
        el.style.transform = cap ? `translate(${l.x.toFixed(1)}px, ${l.y.toFixed(1)}px) translateY(-100%)` : `translate(${l.x.toFixed(1)}px, ${l.y.toFixed(1)}px) translate(-50%, -50%)`;
        el.style.opacity = l.o.toFixed(2);
        seen.add(l.id);
      });
      pool.forEach((el, id) => { if (!seen.has(id)) el.style.opacity = '0'; });
    };

    (async () => {
      let webglAvailable: () => boolean;
      try { ({ webglAvailable } = await import('@/lib/v2/stage')); } catch (e) { if (!reloadIfStale(e)) home.classList.add('no-webgl'); return; }
      if (!webglAvailable()) { home.classList.add('no-webgl'); applyTone(0); return; }
      try {
        const { mountAssembly } = await import('@/lib/v2/scenes/assembly');
        if (!alive) return;
        const a = await mountAssembly(host, () => home.classList.add('no-webgl'));
        if (!alive) { a.dispose(); return; }
        setProgress = a.setProgress;
        setFrames = a.setFrames;
        a.onLabels(showLabels);
        // naming an exhibit in the hero index lights its plinth in the hall
        const onHall = (ev: Event) => { const t = (ev.target as HTMLElement | null)?.closest?.('[data-hall]') as HTMLElement | null; a.setHover(ev.type === 'pointerout' || ev.type === 'focusout' ? '' : t?.dataset.hall ?? ''); };
        ['pointerover', 'pointerout', 'focusin', 'focusout'].forEach((t) => home.addEventListener(t, onHall));
        const prevDispose = a.dispose;
        a.dispose = () => { ['pointerover', 'pointerout', 'focusin', 'focusout'].forEach((t) => home.removeEventListener(t, onHall)); prevDispose(); };
        dispose = a.dispose;
        reframe();
        document.fonts?.ready.then(() => alive && reframe());
        home.classList.add('has-stage');
        // wheel scrolling driven from script, so the page and the hall move in the same frame
        smoothWheel(measure).then((stop) => { if (!alive) { stop(); return; } const d = dispose; dispose = () => { stop(); d(); }; }, () => undefined);
      } catch (e) {
        if (reloadIfStale(e)) return;
        console.error(e);
        home.classList.add('no-webgl');
      }
    })();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    applyTone(0);
    return () => {
      alive = false;
      window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onResize);
      cancelAnimationFrame(raf); clearTimeout(rt); dispose();
      pool.forEach((el) => el.remove());
      delete document.documentElement.dataset.homeTone;
      document.documentElement.style.removeProperty('--home-now');
    };
  }, [chapters]);

  const rail = chapters.filter((c) => c.label);
  return (
    <>
      <div ref={stageRef} className="home-stage grain" aria-hidden="true" style={{ ['--home-bg' as string]: chapters[0]?.bg }}>
        {/* poster frames: a still of each exhibit, shown while the live scene loads, so a chapter is never empty */}
        <div className="home-posters">
          {chapters.map((c, i) => POSTERS.has(c.id) && (
            <picture key={c.id} data-on={active === i || undefined}>
              <source media="(max-width: 699px)" srcSet={withBase(`/media/home/posters/${c.id}-m.webp`)} />
              <img src={withBase(`/media/home/posters/${c.id}-d.webp`)} alt="" decoding="async" fetchPriority={i <= 1 ? 'high' : 'low'} />
            </picture>
          ))}
        </div>
        <div ref={labelsRef} className="home-labels" />
      </div>
      <nav className="home-rail" aria-label="Chapters" data-off={chapters[active]?.id === "index" || undefined}>
        <ol>
          {rail.map((c) => {
            const i = chapters.indexOf(c);
            return (
              <li key={c.id}>
                <a href={`#ch-${c.id}`} aria-current={active === i ? 'step' : undefined}><span className="mono">{String(i).padStart(2, '0')}</span><span className="home-rail-t">{c.label}</span></a>
              </li>
            );
          })}
        </ol>
      </nav>
      <div ref={homeRef} className="home" data-tone={chapters[0]?.tone ?? 'light'} style={{ ['--home-bgc' as string]: chapters[0]?.bg }}>{children}</div>
    </>
  );
}
