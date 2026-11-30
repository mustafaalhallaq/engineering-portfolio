'use client';
import { useEffect, useRef } from 'react';

/**
 * A quiet cursor for mouse users: a ring that follows with a little lag, grows over
 * interactive elements and shows a short label from data-cursor-label. It never
 * replaces the system cursor for touch or reduced-motion visitors.
 */
export default function Cursor() {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia('(pointer: coarse), (prefers-reduced-motion: reduce)').matches) return;
    const c = el.current!; const label = c.querySelector('.cursor-label') as HTMLSpanElement; const ring = c.querySelector('.cursor-ring') as HTMLSpanElement; const dot = c.querySelector('.cursor-dot') as HTMLSpanElement;
    let x = -100, y = -100, rx = -100, ry = -100, raf = 0, lastLabel = '';
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      x = e.clientX; y = e.clientY;
      const t = e.target as Element | null;
      const holder = t?.closest?.('[data-cursor-label]') as HTMLElement | null;
      const interactive = t?.closest?.('a, button, input, select, label, [role="application"]');
      const text = holder?.dataset.cursorLabel ?? '';
      if (text !== lastLabel) { label.textContent = text; lastLabel = text; }
      c.classList.toggle('has-label', !!text);
      c.classList.toggle('is-active', !!interactive);
    };
    const tick = () => {
      rx += (x - rx) * 0.2; ry += (y - ry) * 0.2;
      ring.style.transform = `translate(${rx}px, ${ry}px)`;
      label.style.transform = '';
      label.parentElement!.style.setProperty('--x', `${rx}px`);
      dot.style.transform = `translate(${x}px, ${y}px)`;
      label.style.left = `${rx + 22}px`; label.style.top = `${ry + 12}px`;
      raf = requestAnimationFrame(tick);
    };
    const leave = () => { x = y = -100; };
    window.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', leave);
    raf = requestAnimationFrame(tick);
    return () => { window.removeEventListener('pointermove', move); document.removeEventListener('pointerleave', leave); cancelAnimationFrame(raf); };
  }, []);
  return (
    <div ref={el} className="cursor" aria-hidden="true">
      <span className="cursor-ring" /><span className="cursor-dot" /><span className="cursor-label" />
    </div>
  );
}
