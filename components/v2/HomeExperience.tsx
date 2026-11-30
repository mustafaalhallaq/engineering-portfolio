'use client';
/**
 * Home page narrative. A fixed canvas behind the text holds the signature assembly;
 * scrolling moves the camera through the environments. All text is ordinary HTML in
 * the document, so it is readable, selectable and indexable with or without 3D.
 */
import { useEffect, useRef } from 'react';

export interface ChapterContent {
  id: string;
  tone: 'light' | 'dark' | 'oxide';
  bg: string;
}

export default function HomeExperience({ chapters, children }: { chapters: ChapterContent[]; children: React.ReactNode }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const homeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = stageRef.current!, home = homeRef.current!;
    let dispose = () => {};
    let setProgress: (v: number) => void = () => {};
    let raf = 0, alive = true;
    const sections = chapters.map((c) => document.getElementById(`ch-${c.id}`)).filter(Boolean) as HTMLElement[];

    const applyTone = (i: number) => {
      const c = chapters[Math.max(0, Math.min(chapters.length - 1, i))];
      host.style.setProperty('--home-bg', c.bg);
      home.style.setProperty('--home-bgc', c.bg);
      home.dataset.tone = c.tone;
      document.documentElement.style.setProperty('--header-tone', c.tone);
    };

    const measure = () => {
      const mid = window.scrollY + window.innerHeight * 0.5;
      const centres = sections.map((s) => s.offsetTop + s.offsetHeight * 0.5);
      let p = 0;
      if (mid <= centres[0]) p = 0;
      else if (mid >= centres[centres.length - 1]) p = centres.length - 1;
      else {
        for (let i = 0; i < centres.length - 1; i++) {
          if (mid >= centres[i] && mid <= centres[i + 1]) {
            const k = (mid - centres[i]) / (centres[i + 1] - centres[i]);
            // hold on each exhibit for a while, then travel: a plateau easing
            const hold = 0.28;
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

    (async () => {
      const { webglAvailable } = await import('@/lib/v2/stage');
      if (!webglAvailable()) { home.classList.add('no-webgl'); applyTone(0); return; }
      try {
        const { mountAssembly } = await import('@/lib/v2/scenes/assembly');
        if (!alive) return;
        const a = mountAssembly(host, () => home.classList.add('no-webgl'));
        setProgress = a.setProgress;
        dispose = a.dispose;
        measure();
      } catch (e) {
        console.error(e);
        home.classList.add('no-webgl');
      }
    })();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    applyTone(0);
    return () => { alive = false; window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); cancelAnimationFrame(raf); dispose(); document.documentElement.style.removeProperty('--header-tone'); };
  }, [chapters]);

  return (
    <>
      <div ref={stageRef} className="home-stage grain" aria-hidden="true" />
      <div ref={homeRef} className="home" data-tone="light">{children}</div>
    </>
  );
}
