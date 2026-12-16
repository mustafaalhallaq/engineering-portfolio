/*
 * Script-driven wheel scrolling for the home hall.
 *
 * The hall is a fixed 3D stage that follows the page's scroll position. With native wheel
 * scrolling the browser animates the page on its compositor thread and presents a new screen
 * image on every display refresh, while the stage can only follow from the main thread. On the
 * test laptop (Intel UHD Graphics, 144 Hz panel) those presents took about 70% of the GPU
 * process's time and the hall fell to 34 fps, with a 60 to 260 ms stall at each wheel step. The
 * same build scrolled from script ran at 93 to 96 fps, because each screen image then carries the
 * page and the scene together.
 *
 * Lenis turns wheel input into that kind of scrolling. Its frame loop runs only while a scroll is
 * in flight, so the render loop still sleeps when nothing moves. Touch, keyboard and scrollbar
 * scrolling stay native, nested scroll areas keep their own wheel, and nothing changes for
 * visitors who ask for reduced motion.
 */
export async function smoothWheel(onScroll: () => void): Promise<() => void> {
  if (window.matchMedia('(prefers-reduced-motion: reduce), (pointer: coarse)').matches) return () => {};
  const { default: Lenis } = await import('lenis');
  const lenis = new Lenis({
    duration: 1.05,
    easing: (t: number) => 1 - Math.pow(1 - t, 3.2),
    // same stopping point as a native anchor jump (html scroll-padding-top)
    anchors: true,
    allowNestedScroll: true,
    autoRaf: false,
  });
  // Lenis advances its animation by the time between two raf() calls, so the clock only runs
  // while the loop does: the first frame after a pause must not count the pause.
  let raf = 0, clock = 0, prev = 0;
  const tick = (now: number) => {
    clock += Math.max(0, now - prev);
    prev = now;
    lenis.raf(clock);
    raf = lenis.isScrolling === 'smooth' ? requestAnimationFrame(tick) : 0;
  };
  const wake = () => { if (raf) return; prev = performance.now(); raf = requestAnimationFrame(tick); };
  const offWheel = lenis.on('virtual-scroll', wake);
  const offScroll = lenis.on('scroll', onScroll);
  // an anchor link starts its smooth scroll from a click; a click that starts none costs one frame
  document.addEventListener('click', wake);
  return () => {
    cancelAnimationFrame(raf);
    offWheel(); offScroll();
    document.removeEventListener('click', wake);
    lenis.destroy();
  };
}
