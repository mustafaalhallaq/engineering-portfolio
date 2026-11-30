/**
 * Stage: one WebGL renderer, one scene, one camera, with the housekeeping every
 * environment needs. It pauses when off screen or in a background tab, adapts its
 * pixel ratio to the measured frame time, recovers from a lost context, and frees
 * GPU memory on dispose. Scenes never create their own renderer.
 */
import * as THREE from 'three';

export type Quality = 'high' | 'medium' | 'low';

export interface StageOptions {
  /** Upper bound on the device pixel ratio. */
  maxDpr?: number;
  /** Field of view in degrees. */
  fov?: number;
  /** Transparent canvas so the page background shows through. */
  alpha?: boolean;
  /** Called if the WebGL context is lost and cannot be restored. */
  onLost?: () => void;
}

export interface FrameInfo { t: number; dt: number; stage: Stage }
type FrameFn = (f: FrameInfo) => void;

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A rough first guess at device capability, refined by measured frame times. */
export function initialQuality(): Quality {
  if (typeof navigator === 'undefined') return 'medium';
  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  if (cores <= 4 || mem <= 2) return 'low';
  if (coarse || cores <= 6) return 'medium';
  return 'high';
}

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly host: HTMLElement;
  readonly reduced = prefersReducedMotion();
  quality: Quality = initialQuality();
  width = 1;
  height = 1;
  /** Pointer in normalised device coordinates, -1..1, smoothed. */
  pointer = new THREE.Vector2();
  pointerTarget = new THREE.Vector2();
  /** Set by scenes when nothing is animating so frames can be skipped. */
  idle = false;

  private frameFns = new Set<FrameFn>();
  private raf = 0;
  private running = false;
  private visible = true;
  private last = 0;
  private elapsed = 0;
  private dpr: number;
  private maxDpr: number;
  private samples: number[] = [];
  private ro: ResizeObserver;
  private io: IntersectionObserver;
  private disposed = false;
  private dirty = true;

  constructor(host: HTMLElement, opts: StageOptions = {}) {
    this.host = host;
    this.maxDpr = Math.min(opts.maxDpr ?? 2, window.devicePixelRatio || 1);
    this.dpr = this.quality === 'low' ? Math.min(1, this.maxDpr) : this.quality === 'medium' ? Math.min(1.5, this.maxDpr) : this.maxDpr;
    this.renderer = new THREE.WebGLRenderer({
      antialias: this.quality !== 'low',
      alpha: opts.alpha ?? true,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
    });
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
    const canvas = this.renderer.domElement;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'pan-y';
    host.appendChild(canvas);

    this.camera = new THREE.PerspectiveCamera(opts.fov ?? 32, 1, 0.01, 200);

    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.stop(); opts.onLost?.(); }, false);
    canvas.addEventListener('webglcontextrestored', () => { this.dirty = true; this.start(); }, false);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.io = new IntersectionObserver((entries) => {
      this.visible = entries[0]?.isIntersecting ?? true;
      if (this.visible) this.start(); else this.stop();
    }, { rootMargin: '120px' });
    this.io.observe(host);
    document.addEventListener('visibilitychange', this.onVis);
    window.addEventListener('pointermove', this.onPointer, { passive: true });
    this.resize();
  }

  /** True while the renderer is animating frames. */
  get isRunning() { return this.running; }

  private onVis = () => { if (document.hidden) this.stop(); else if (this.visible) this.start(); };
  private onPointer = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    this.pointerTarget.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    this.dirty = true;
  };

  /** Horizontal framing offset as a fraction of the width; positive moves the subject right. Applied on wide screens only. */
  offsetX = 0;
  offsetMinWidth = 900;
  setOffset(fx: number) { this.offsetX = fx; this.resize(); }
  /** Pixel shift of the subject from the centre of the canvas, used to frame models inside a safe area. */
  shift = { x: 0, y: 0 };
  setShift(x: number, y: number) { if (x === this.shift.x && y === this.shift.y) return; this.shift = { x, y }; this.applyView(); this.dirty = true; }
  private applyView() {
    const w = this.width, h = this.height;
    const sx = (w >= this.offsetMinWidth ? this.offsetX * w : 0) + this.shift.x;
    const sy = this.shift.y;
    if (sx || sy) this.camera.setViewOffset(w, h, -sx, -sy, w, h); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }
  private resizeFns = new Set<() => void>();
  onResize(fn: () => void) { this.resizeFns.add(fn); return () => this.resizeFns.delete(fn); }

  resize() {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    const changed = w !== this.width || h !== this.height;
    this.width = w; this.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.applyView();
    this.dirty = true;
    if (changed) this.resizeFns.forEach((f) => f());
    if (!this.running) this.renderOnce();
  }

  /** Distance at which a sphere of radius r fills a w × h pixel window of the canvas. */
  fitDistance(r: number, w = this.width, h = this.height, margin = 1.08) {
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    const t = Math.tan(fov / 2);
    const halfV = Math.atan(t * Math.max(0.05, h / this.height));
    const halfH = Math.atan(t * this.camera.aspect * Math.max(0.05, w / this.width));
    return (r * margin) / Math.sin(Math.min(halfV, halfH));
  }

  onFrame(fn: FrameFn) { this.frameFns.add(fn); return () => this.frameFns.delete(fn); }
  private rendering = false;
  invalidate() { this.dirty = true; if (!this.running && this.visible && !this.rendering) this.renderOnce(); }

  start() {
    if (this.running || this.disposed || document.hidden) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.pointer.lerp(this.pointerTarget, this.reduced ? 1 : 1 - Math.pow(0.001, dt));
      if (this.idle && !this.dirty) return;
      this.elapsed += dt;
      const t0 = performance.now();
      this.rendering = true;
      try {
        for (const fn of this.frameFns) fn({ t: this.elapsed, dt, stage: this });
        this.renderer.render(this.scene, this.camera);
      } finally { this.rendering = false; }
      this.dirty = false;
      this.adapt(performance.now() - t0, dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() { this.running = false; cancelAnimationFrame(this.raf); }

  renderOnce() {
    if (this.disposed || this.rendering) return;
    this.rendering = true;
    try {
      for (const fn of this.frameFns) fn({ t: this.elapsed, dt: 0, stage: this });
      this.renderer.render(this.scene, this.camera);
    } finally { this.rendering = false; }
  }

  /** Lowers the pixel ratio when frames are slow and raises it again when there is headroom. */
  private adapt(_cpuMs: number, dt: number) {
    if (dt <= 0) return;
    this.samples.push(dt * 1000);
    if (this.samples.length < 45) return;
    const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    this.samples.length = 0;
    let next = this.dpr;
    if (avg > 24 && this.dpr > 0.75) next = Math.max(0.75, this.dpr - 0.25);
    else if (avg < 14 && this.dpr < this.maxDpr) next = Math.min(this.maxDpr, this.dpr + 0.25);
    if (next !== this.dpr) {
      this.dpr = next;
      this.renderer.setPixelRatio(next);
      this.renderer.setSize(this.width, this.height, false);
      this.quality = next <= 1 ? 'low' : next < 1.75 ? 'medium' : 'high';
    }
  }

  get pixelRatio() { return this.dpr; }

  /** Projects a world point to CSS pixels inside the host. Returns null when behind the camera. */
  project(p: THREE.Vector3, out = new THREE.Vector2()): THREE.Vector2 | null {
    const v = p.clone().project(this.camera);
    if (v.z > 1) return null;
    return out.set((v.x * 0.5 + 0.5) * this.width, (-v.y * 0.5 + 0.5) * this.height);
  }

  dispose() {
    this.disposed = true;
    this.stop();
    this.ro.disconnect();
    this.io.disconnect();
    document.removeEventListener('visibilitychange', this.onVis);
    window.removeEventListener('pointermove', this.onPointer);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose?.();
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
