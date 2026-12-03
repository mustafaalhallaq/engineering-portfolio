/**
 * Stage: one WebGL renderer, one scene, one camera, with the housekeeping every
 * environment needs. It pauses when off screen or in a background tab, adapts its
 * pixel ratio to the measured frame time, recovers from a lost context, and frees
 * GPU memory on dispose. Scenes never create their own renderer.
 */
import * as THREE from 'three';
import { studioEnvironment } from './studio-env';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { LOOK, LITE, setGround } from './look';
import { storedQuality, type Quality } from './quality';
export { storedQuality, storeQuality, type Quality } from './quality';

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

/**
 * A first guess at device capability, refined by measured frame times. Phones and
 * small tablets start at medium (no post-processing), slow or data-saving devices at
 * low, desktops at high. Ultra is only ever chosen by the visitor.
 */
let gpuName: string | null = null;
function rendererName(): string {
  if (gpuName !== null) return gpuName;
  gpuName = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    gpuName = ext && gl ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* unknown */ }
  return gpuName;
}
/** True when WebGL runs on the CPU (SwiftShader, llvmpipe, Microsoft Basic Render): those get the low tier. */
export function softwareRenderer(): boolean {
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(rendererName());
}
/**
 * True for integrated laptop graphics (Intel UHD and Iris, AMD's shared "Radeon Graphics") and
 * mobile GPUs. Measured on an Intel UHD laptop, the high tier ran at about 30 fps, so these start
 * at medium with a pixel ratio of at most 1. Intel Arc is a discrete card and is excluded.
 */
/** Automatic medium to high step for integrated GPUs; off, see adapt(). */
const RAISE_INTEGRATED = false;

export function integratedGpu(): boolean {
  const n = rendererName();
  if (/\barc\b/i.test(n)) return false;
  return /intel|radeon\(tm\) graphics|radeon graphics|vega \d+ graphics|mali|adreno|powervr/i.test(n);
}

/** Discrete desktop and laptop cards (GeForce RTX and GTX 16 or newer, Radeon RX, Intel Arc). */
export function discreteGpu(): boolean {
  const n = rendererName();
  return /rtx|gtx 16|radeon rx|\barc\b|quadro rtx|rtx a\d/i.test(n);
}

export function initialQuality(): Quality {
  if (typeof navigator === 'undefined') return 'medium';
  const stored = storedQuality(); if (stored) return stored;
  if (softwareRenderer()) return 'low';
  if (integratedGpu()) return 'medium';
  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
  const conn = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  if (conn?.saveData || cores <= 2 || mem <= 2) return 'low';
  if (coarse || cores <= 4) return 'medium';
  // a discrete card gets the full look straight away; the frame monitor still steps down if needed
  if (discreteGpu() && cores >= 6) return 'ultra';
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
  /** True while a scene plays its arrival or exit: those first seconds also carry shader compiles
   *  and one-off bakes, so they are not sampled for the automatic quality and resolution choice. */
  settling = false;

  private frameFns = new Set<FrameFn>();
  private raf = 0;
  private running = false;
  private visible = true;
  private last = 0;
  private elapsed = 0;
  private dpr: number;
  private maxDpr: number;
  private samples: number[] = [];
  private slow = 0;
  private fast = 0;
  private lowered = false;
  private raised = false;
  private ro: ResizeObserver;
  private io: IntersectionObserver;
  private disposed = false;
  private dirty = true;
  /** Frames per second ceiling, 0 for none */
  private frameCap = 0;
  private alpha = true;
  private composer: EffectComposer | null = null;
  private gtao: GTAOPass | null = null;
  /** Studio lights shared by every exhibit; scenes may re-aim or tint them. */
  readonly lights = {
    key: new THREE.DirectionalLight(0xffffff, 2.2),
    fill: new THREE.DirectionalLight(0xdfe8ff, 0.5),
    rim: new THREE.DirectionalLight(0xffffff, 1.4),
    hemi: new THREE.HemisphereLight(0xffffff, 0x30302c, 0.35),
  };
  private envTex: THREE.Texture | null = null;

  private setupLighting() {
    const { key, fill, rim, hemi } = this.lights;
    key.position.set(3.5, 6, 4.5);
    key.castShadow = this.quality !== 'low';
    const sz = this.quality === 'ultra' ? 4096 : this.quality === 'high' ? 2048 : 1024;
    key.shadow.mapSize.set(sz, sz);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 6;
    const sc = key.shadow.camera as THREE.OrthographicCamera;
    sc.left = -4; sc.right = 4; sc.top = 4; sc.bottom = -4; sc.near = 0.5; sc.far = 30;
    fill.position.set(-5, 2.5, 3);
    rim.position.set(-2, 4, -6);
    this.scene.add(key, key.target, fill, rim, hemi);
    // the low tier skips the reflection environment (six renders and a blur at start-up)
    if (LITE.on) return;
    this.envTex = studioEnvironment(this.renderer);
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.55;
  }

  /** Fits the key light's shadow camera around a model, so shadows stay sharp at any scale. */
  fitShadow(centre: THREE.Vector3, radius: number, groundY?: number) {
    setGround(groundY ?? centre.y - radius * 0.8, radius * 0.5);
    const { key } = this.lights;
    const dir = key.position.clone().sub(key.target.position).normalize();
    key.target.position.copy(centre);
    key.position.copy(centre).addScaledVector(dir, radius * 4);
    const sc = key.shadow.camera as THREE.OrthographicCamera;
    const r = radius * 1.4;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = radius * 0.5; sc.far = radius * 9;
    // bias in proportion to the exhibit, so thin skins (the wing) do not self-shadow in dots
    key.shadow.normalBias = Math.max(0.02, radius * 0.03); key.shadow.bias = -0.0008;
    sc.updateProjectionMatrix();
    key.shadow.needsUpdate = true;
    this.dirty = true;
  }

  private buildComposer() {
    this.composer?.dispose(); this.composer = null; this.gtao = null;
    if (this.quality !== 'high' && this.quality !== 'ultra') return;
    const gl = this.renderer.getContext();
    const isGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: isGL2 ? 4 : 0 });
    const c = new EffectComposer(this.renderer, rt);
    c.addPass(new RenderPass(this.scene, this.camera));
    const g = new GTAOPass(this.scene, this.camera, this.width, this.height);
    g.output = GTAOPass.OUTPUT.Default;
    g.blendIntensity = this.quality === 'ultra' ? 1 : 0.85;
    g.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1, thickness: 1, scale: 1, samples: this.quality === 'ultra' ? 16 : 12 });
    g.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, rings: 2, samples: 16 });
    c.addPass(g);
    c.addPass(new OutputPass());
    // lens finish after tone mapping: soft vignette and fine animated film grain
    const lens = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTime: LOOK.uTime, uGrain: { value: this.quality === 'ultra' ? 0.028 : 0.022 }, uVig: { value: 0.0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uGrain, uVig; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){ vec4 c = texture2D(tDiffuse, vUv); vec2 d = vUv - 0.5;
          float v = 1.0 - uVig * smoothstep(0.25, 0.85, length(d * vec2(1.15, 1.0)));
          float n = h(vUv * 1024.0 + fract(uTime * 0.37) * 97.0) - 0.5;
          c.rgb = c.rgb * v + n * uGrain * c.a; gl_FragColor = c; }`,
    });
    c.addPass(lens);
    c.setPixelRatio(this.dpr);
    c.setSize(this.width, this.height);
    this.composer = c; this.gtao = g;
  }
  /** Ambient-occlusion radius in world units; scenes set it from their model size. */
  setAoRadius(r: number) { this.gtao?.updateGtaoMaterial({ radius: r }); this.aoRadius = r; }
  private aoRadius = 0.35;
  setQuality(q: Quality) {
    if (q === this.quality) return;
    this.quality = q;
    this.renderer.shadowMap.enabled = q !== 'low';
    this.renderer.shadowMap.type = q === 'medium' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.lights.key.castShadow = q !== 'low';
    const sz = q === 'ultra' ? 4096 : q === 'high' ? 2048 : 1024;
    this.lights.key.shadow.map?.dispose(); this.lights.key.shadow.map = null as unknown as THREE.WebGLRenderTarget;
    this.lights.key.shadow.mapSize.set(sz, sz);
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
    const target = q === 'low' ? Math.min(1, this.maxDpr) : q === 'medium' ? Math.min(1.5, this.maxDpr) : q === 'ultra' ? this.maxDpr : Math.min(1.75, this.maxDpr);
    this.dpr = target; this.renderer.setPixelRatio(target); this.renderer.setSize(this.width, this.height, false);
    this.buildComposer(); this.setAoRadius(this.aoRadius);
    // recompile in the background (frames hold the last image) instead of stalling the next frame
    this.warmCount = -1; this.tierApplied = null;
    this.dirty = true; this.invalidate();
  }
  /*
   * Medium and low drop the costly material layers (clearcoat, sheen, anisotropy): on integrated
   * graphics they are a large share of the per-pixel cost. The original values are kept on the
   * material so a return to high restores them.
   */
  private tierApplied: Quality | null = null;
  private applyTierMaterials() {
    const lean = this.quality === 'medium' || this.quality === 'low';
    LOOK.uAoK.value = lean ? 1 : 0.35; // high and ultra have screen-space AO as well
    this.scene.traverse((o) => {
      const mats = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!mats) return;
      for (const m of Array.isArray(mats) ? mats : [mats]) {
        const p = m as THREE.MeshPhysicalMaterial;
        if (!p.isMeshPhysicalMaterial) continue;
        const ud = p.userData as { full?: { clearcoat: number; sheen: number; anisotropy: number } };
        if (lean) {
          if (!ud.full) ud.full = { clearcoat: p.clearcoat, sheen: p.sheen, anisotropy: p.anisotropy };
          // medium keeps the clearcoat lobe (the long highlights on paint and carbon); low drops it
          p.clearcoat = this.quality === 'medium' ? ud.full.clearcoat : 0; p.sheen = 0; p.anisotropy = 0;
        } else if (ud.full) {
          p.clearcoat = ud.full.clearcoat; p.sheen = ud.full.sheen; p.anisotropy = ud.full.anisotropy;
          delete ud.full;
        }
      }
    });
    this.tierApplied = this.quality;
    if (typeof document !== "undefined") document.documentElement.dataset.gfx = this.quality;
  }
  /** Quality was chosen by the visitor, so do not change it automatically. */
  private pinned = false;

  constructor(host: HTMLElement, opts: StageOptions = {}) {
    this.host = host;
    LITE.on = this.quality === 'low';
    if (softwareRenderer()) { this.frameCap = 30; opts = { ...opts, maxDpr: Math.min(opts.maxDpr ?? 2, 0.75) }; }
    // laptop integrated GPUs drive large screens, so they stay at 1; phones have small, dense
    // screens where 1 looks soft, so they start at 1.5 and the frame monitor lowers it if needed
    else if (integratedGpu()) opts = { ...opts, maxDpr: Math.min(opts.maxDpr ?? 2, window.matchMedia('(pointer: coarse)').matches ? 1.5 : 1) };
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
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMap.enabled = this.quality !== 'low';
    this.renderer.shadowMap.type = this.quality === 'medium' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.alpha = opts.alpha ?? true;
    const canvas = this.renderer.domElement;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'pan-y';
    host.appendChild(canvas);

    this.camera = new THREE.PerspectiveCamera(opts.fov ?? 32, 1, 0.01, 200);
    this.setupLighting();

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
    this.pinned = !!storedQuality();
    this.buildComposer();
    window.addEventListener('gfx-quality', this.onQuality);
  }

  private onQuality = () => { const q = storedQuality(); this.pinned = !!q; this.setQuality(q ?? initialQuality()); };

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
    this.composer?.setSize(w, h);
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
      // software renderers draw at most 30 frames a second, so the page stays responsive
      if (this.frameCap && now - this.last < 1000 / this.frameCap - 2) return;
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.pointer.lerp(this.pointerTarget, this.reduced ? 1 : 1 - Math.pow(0.001, dt));
      if (this.idle && !this.dirty) return;
      this.elapsed += dt;
      const t0 = performance.now();
      this.rendering = true;
      try {
        for (const fn of this.frameFns) fn({ t: this.elapsed, dt, stage: this });
        this.draw();
      } finally { this.rendering = false; }
      this.dirty = false;
      this.adapt(performance.now() - t0, dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() { this.running = false; cancelAnimationFrame(this.raf); }

  /*
   * Shader warm-up: before the first frame every material is compiled with compileAsync, which
   * uses KHR_parallel_shader_compile where the browser has it, so compiling does not block the
   * page. Frames are held back until it finishes, and again whenever new meshes arrive.
   */
  private warmCount = -1;
  private warming = false;
  private warmTick = 0;
  private needsWarm(): boolean {
    if (this.warmCount >= 0 && !this.warming && (this.warmTick++ % 30) !== 0) return false;
    let n = 0; this.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh || (o as THREE.LineSegments).isLineSegments) n++; });
    if (n === this.warmCount && this.tierApplied === this.quality) return false;
    if (!this.warming) {
      this.applyTierMaterials();
      this.warming = true;
      const target = n;
      this.renderer.compileAsync(this.scene, this.camera).catch(() => undefined).finally(() => {
        this.warming = false; this.warmCount = target; if (!this.disposed) this.invalidate();
      });
    }
    return true;
  }

  private draw() {
    if (this.needsWarm()) { this.dirty = true; return; }
    LOOK.uTime.value = this.elapsed;
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  renderOnce() {
    if (this.disposed || this.rendering) return;
    this.rendering = true;
    try {
      for (const fn of this.frameFns) fn({ t: this.elapsed, dt: 0, stage: this });
      this.draw();
    } finally { this.rendering = false; }
  }

  /** `?hud` in the address shows tier, pixel ratio and frame rate, for testing on a real phone. */
  private hudEl: HTMLElement | null | undefined;
  private hud(avgMs: number) {
    if (this.hudEl === undefined) {
      this.hudEl = null;
      if (/[?&]hud\b/.test(location.search)) {
        const el = document.createElement('div');
        el.setAttribute('aria-hidden', 'true');
        el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;padding:4px 8px;font:11px/1.4 ui-monospace,monospace;background:rgba(0,0,0,.72);color:#fff;border-radius:4px;pointer-events:none;white-space:pre';
        document.body.appendChild(el); this.hudEl = el;
      }
    }
    if (!this.hudEl) return;
    const gl = this.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)).slice(0, 48) : 'gpu hidden';
    this.hudEl.textContent = `${this.quality} · dpr ${this.dpr.toFixed(2)} · ${Math.round(1000 / avgMs)} fps · ${avgMs.toFixed(1)} ms\n${gpu}`;
  }

  /** Lowers the pixel ratio when frames are slow and raises it again when there is headroom. */
  private adapt(_cpuMs: number, dt: number) {
    if (dt <= 0) return;
    if (this.settling) { this.samples.length = 0; return; }
    this.samples.push(dt * 1000);
    if (this.samples.length < 45) return;
    const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    this.samples.length = 0;
    this.hud(avg);
    let next = this.dpr;
    if (avg > 24 && this.dpr > 0.75) next = Math.max(0.75, this.dpr - 0.25);
    else if (avg < 14 && this.dpr < this.maxDpr) next = Math.min(this.maxDpr, this.dpr + 0.25);
    // Below about 55 fps, step down one tier at a time: ultra, high, medium, low.
    // Still below about 45 fps on medium: drop shadows and go to low.
    const down = this.quality === 'ultra' || this.quality === 'high' ? 18 : this.quality === 'medium' ? 22 : Infinity;
    if (avg > down && !this.pinned) {
      this.slow++;
      if (this.slow >= 2) {
        this.slow = 0; this.lowered = true;
        this.setQuality(this.quality === 'ultra' ? 'high' : this.quality === 'high' ? 'medium' : 'low');
      }
      return;
    } else this.slow = 0;
    // An integrated GPU starts at medium and stays there unless the visitor chooses otherwise.
    // Raising it automatically was measured on an Intel UHD laptop: medium ran the gripper and
    // engine at about 7 ms a frame, so they were raised to high, which then ran at 40 ms and
    // was stepped back down seconds later. Both switches recompile every shader, and the slow
    // high frames in between were the stalls (p95 42 ms) seen in the first seconds of a visit.
    if (RAISE_INTEGRATED && this.quality === 'medium' && !this.pinned && !this.lowered && !this.raised && avg < 9 && this.dpr >= Math.min(1, this.maxDpr)) {
      this.fast++;
      if (this.fast >= 2) { this.fast = 0; this.raised = true; this.setQuality('high'); return; }
    } else this.fast = 0;
    if (next !== this.dpr) {
      this.dpr = next;
      this.renderer.setPixelRatio(next);
      this.renderer.setSize(this.width, this.height, false);
      this.composer?.setPixelRatio(next); this.composer?.setSize(this.width, this.height);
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
    window.removeEventListener('gfx-quality', this.onQuality);
    this.composer?.dispose();
    this.envTex?.dispose();
    this.lights.key.shadow.map?.dispose();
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
