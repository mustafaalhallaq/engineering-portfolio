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
    let x = -100, y = -100, rx = -100, ry = -100, raf = 0, lastLabel = '', lastActive = false, lastHas = false;
    // The ring eases towards the pointer and the loop stops once it has caught up, so a still
    // mouse costs nothing. Only transforms and translate are written: no layout per frame.
    const tick = () => {
      rx += (x - rx) * 0.2; ry += (y - ry) * 0.2;
      if (Math.abs(x - rx) < 0.3 && Math.abs(y - ry) < 0.3) { rx = x; ry = y; }
      ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      label.style.translate = `${rx + 22}px ${ry + 12}px`;
      raf = rx === x && ry === y ? 0 : requestAnimationFrame(tick);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      x = e.clientX; y = e.clientY;
      dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      const t = e.target as Element | null;
      const holder = t?.closest?.('[data-cursor-label]') as HTMLElement | null;
      const interactive = !!t?.closest?.('a, button, input, select, label, [role="application"]');
      const text = holder?.dataset.cursorLabel ?? '';
      if (text !== lastLabel) { label.textContent = text; lastLabel = text; }
      if (!!text !== lastHas) { lastHas = !!text; c.classList.toggle('has-label', lastHas); }
      if (interactive !== lastActive) { lastActive = interactive; c.classList.toggle('is-active', interactive); }
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const leave = () => { x = y = -100; if (!raf) raf = requestAnimationFrame(tick); };
    window.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', leave);
    return () => { window.removeEventListener('pointermove', move); document.removeEventListener('pointerleave', leave); cancelAnimationFrame(raf); };
  }, []);
  return (
    <div ref={el} className="cursor" aria-hidden="true">
      <span className="cursor-ring" /><span className="cursor-dot" /><span className="cursor-label" />
    </div>
  );
}
