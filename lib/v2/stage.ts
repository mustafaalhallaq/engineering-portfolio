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
 * A first guess at device capability. Every device with a usable GPU starts at medium
 * (balanced): baked occlusion from Blender, one shadow map refreshed only when something
 * moves, no post-processing. Slow, software or data-saving devices start at low. A discrete
 * card is not a reason to start higher: high is reached only after the frame monitor has
 * measured sustained headroom, and ultra only when the visitor asks for it.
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
  void coarse;
  // a tier the frame monitor settled on earlier in this visit, so pages do not each re-learn it
  const auto = autoTier(); if (auto) return auto;
  return 'medium';
}

/** The tier chosen automatically earlier in this visit (session only). */
const AKEY = 'gfx-auto';
function autoTier(): Quality | null {
  try { const v = sessionStorage.getItem(AKEY); return v === 'high' || v === 'medium' || v === 'low' ? v : null; } catch { return null; }
}
function rememberAuto(q: Quality) { try { sessionStorage.setItem(AKEY, q); } catch { /* private mode */ } }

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
  /** The rAF loop stopped because nothing changed; any invalidate() starts it again. */
  private sleeping = false;
  /** Scenes that use the pointer for parallax set this, so mouse movement redraws. */
  usePointer = false;
  private frameNo = 0;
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
    // screen-space occlusion only on ultra: the other tiers use the baked occlusion instead
    if (this.quality !== 'ultra') return;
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
    this.shadowSig = NaN; // the new map has to be drawn
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
    const target = this.tierDpr(q);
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
    LOOK.uAoK.value = this.quality === 'ultra' ? 0.35 : 1; // only ultra has screen-space AO as well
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
    this.dpr = this.tierDpr(this.quality);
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
    // shadows are re-rendered by draw() only on frames that need them, not on every frame
    this.renderer.shadowMap.autoUpdate = false;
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
    canvas.addEventListener('webglcontextrestored', () => { this.dirty = true; this.shadowSig = NaN; this.start(); }, false);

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
    if (this.usePointer) this.invalidate();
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
  invalidate() {
    this.dirty = true;
    if (this.paused) return;
    if (this.sleeping) { if (this.visible && !document.hidden) this.start(); return; }
    if (!this.running && this.visible && !this.rendering) this.renderOnce();
  }

  /** Paused while something else holds the screen (a film over the model): no frames at all. */
  private paused = false;
  pause() { this.paused = true; this.stop(); }
  resume() { if (!this.paused) return; this.paused = false; this.dirty = true; this.start(); }

  start() {
    if (this.running || this.disposed || this.paused || document.hidden) return;
    this.sleeping = false;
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
      // nothing changed: stop asking for frames until something calls invalidate()
      if (this.idle && !this.dirty) { this.running = false; this.sleeping = true; cancelAnimationFrame(this.raf); return; }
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

  stop() { this.running = false; this.sleeping = false; cancelAnimationFrame(this.raf); }

  /*
   * Shader warm-up: before the first frame every material is compiled with compileAsync, which
   * uses KHR_parallel_shader_compile where the browser has it, so compiling does not block the
   * page. Frames are held back until it finishes, and again whenever new meshes arrive.
   */
  private warmCount = -1;
  private warming = false;
  private warmTick = 0;
  private warmAgain = false;
  /**
   * A material has changed its shader (a baked-AO define, for instance): compile it in the
   * background before it is drawn, instead of stalling the page on the next frame.
   */
  rewarm() { this.warmAgain = true; this.invalidate(); }
  private needsWarm(): boolean {
    if (this.warmCount >= 0 && !this.warming && !this.warmAgain && (this.warmTick++ % 30) !== 0) return false;
    let n = 0; this.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh || (o as THREE.LineSegments).isLineSegments) n++; });
    if (n === this.warmCount && this.tierApplied === this.quality && !this.warmAgain) return false;
    if (!this.warming) {
      this.warmAgain = false;
      this.applyTierMaterials();
      this.warming = true;
      const target = n;
      this.renderer.compileAsync(this.scene, this.camera).catch(() => undefined).finally(() => {
        this.warming = false; this.warmCount = target; if (!this.disposed) this.invalidate();
      });
    }
    return true;
  }

  /*
   * The shadow map is a second render of every caster. It only changes when a caster or the key
   * light moves, appears, goes or changes shape, so it is redrawn only then: orbiting or zooming
   * the camera reuses it. The signature is read from last frame's world matrices, so a moving
   * shadow trails by one frame. Medium also caps moving shadows at every other frame.
   */
  private shadowSig = NaN;
  private shadowSignature(): number {
    let h = 0, n = 0;
    this.scene.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (!m.castShadow || !m.isMesh) return;
      const e = m.matrixWorld.elements; n++;
      const g = m.geometry, inst = (o as THREE.InstancedMesh).instanceMatrix;
      h += n * (e[0] + 2 * e[1] + 3 * e[2] + 5 * e[4] + 7 * e[5] + 11 * e[6] + 13 * e[8] + 17 * e[9] + 19 * e[10] + 23 * e[12] + 29 * e[13] + 31 * e[14])
        + 1e-3 * n * (g.id + ((g.attributes.position as THREE.BufferAttribute | undefined)?.version ?? 0) + (g.drawRange.count === Infinity ? 0 : g.drawRange.count) + (inst ? inst.version : 0));
    });
    const k = this.lights.key.matrixWorld.elements, t = this.lights.key.target.matrixWorld.elements;
    return h + n + 37 * (k[12] + 2 * k[13] + 3 * k[14]) + 41 * (t[12] + 2 * t[13] + 3 * t[14]);
  }

  private draw() {
    if (this.needsWarm()) { this.dirty = true; return; }
    LOOK.uTime.value = this.elapsed;
    const sm = this.renderer.shadowMap;
    if (sm.enabled) {
      const sig = this.shadowSignature();
      const moved = sig !== this.shadowSig;
      if (this.lights.key.shadow.needsUpdate || (moved && (this.quality !== 'medium' || (this.frameNo++ & 1) === 0))) { sm.needsUpdate = true; this.shadowSig = sig; }
    }
    // three.js 0.170 tags each geometry upload with info.render.frame, which it increments between
    // the object pass and the shadow pass. The next frame's object pass reuses the shadow pass's
    // number and skips those geometries, so an attribute added in between (the baked occlusion) is
    // not uploaded before its first draw; the cached vertex layout then leaves it unbound for good
    // and the exhibit draws as if fully occluded. A fresh number for every frame avoids that.
    this.renderer.info.render.frame++;
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  renderOnce() {
    if (this.disposed || this.rendering || this.paused) return;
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

  /*
   * Automatic quality, tuned for steady frame times rather than the highest frame rate.
   * Each window is 45 frames. The pixel ratio moves first, because that needs no shader
   * recompile: down a step after two slow windows, up a step only after three fast ones, and
   * never back above a ratio it had to leave. A tier changes at most once in each direction
   * per visit, only while nobody is interacting, and the result is kept for the rest of the
   * visit, so the switch (and its recompile) never repeats from page to page.
   */
  private fastRuns = 0;
  private ceiling = Infinity;
  private pendingTier: Quality | null = null;
  private adapt(_cpuMs: number, dt: number) {
    if (dt <= 0) return;
    if (this.pendingTier && this.idle) { const q = this.pendingTier; this.pendingTier = null; this.setQuality(q); return; }
    if (this.settling) { this.samples.length = 0; return; }
    this.samples.push(dt * 1000);
    if (this.samples.length < 45) return;
    const s = this.samples.slice().sort((x, y) => x - y);
    const avg = this.samples.reduce((x, y) => x + y, 0) / this.samples.length;
    const p90 = s[Math.floor(s.length * 0.9)];
    this.samples.length = 0;
    this.hud(avg);
    if (this.pinned) return;
    const floor = Math.min(0.75, this.maxDpr);
    if (avg > 24 || p90 > 33) {
      this.fast = 0; this.fastRuns = 0;
      if (++this.slow < 2) return;
      this.slow = 0;
      if (this.dpr > floor + 0.01) { this.ceiling = this.dpr; this.setDpr(Math.max(floor, this.dpr - 0.25)); return; }
      // already at the lowest ratio: one tier down, once per visit
      if (!this.lowered && this.quality !== 'low') {
        this.lowered = true;
        const q: Quality = this.quality === 'ultra' ? 'high' : this.quality === 'high' ? 'medium' : 'low';
        rememberAuto(q); this.pendingTier = q;
      }
      return;
    }
    this.slow = 0;
    if (avg < 12 && p90 < 16) {
      if (++this.fast < 3) return;
      this.fast = 0;
      const top = Math.min(this.maxDpr, this.tierDpr(this.quality), this.ceiling - 0.25);
      if (this.dpr + 0.01 < top) { this.setDpr(Math.min(top, this.dpr + 0.25)); return; }
      // sustained headroom at the tier's full ratio: one step from medium to high, once per visit
      if (++this.fastRuns >= 2 && this.quality === 'medium' && !this.lowered && !this.raised && this.ceiling === Infinity && !integratedGpu()) {
        this.raised = true; rememberAuto('high'); this.pendingTier = 'high';
      }
    } else { this.fast = 0; }
  }

  private setDpr(next: number) {
    if (Math.abs(next - this.dpr) < 0.01) return;
    this.dpr = next;
    this.renderer.setPixelRatio(next);
    this.renderer.setSize(this.width, this.height, false);
    this.composer?.setPixelRatio(next); this.composer?.setSize(this.width, this.height);
    this.dirty = true;
  }

  get pixelRatio() { return this.dpr; }
  /** Pixel ratio a tier starts at: fill rate is the main cost on laptop screens. */
  private tierDpr(q: Quality) { return Math.min(this.maxDpr, q === 'low' ? 1 : q === 'medium' ? 1.25 : q === 'high' ? 1.5 : 2); }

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
    // Textures too, including module-level shared ones (contact shadow, hall cards, ink look): their
    // Source objects outlive this stage, and the renderer's per-Source cache would otherwise keep
    // this WebGL context, its canvas and the whole scene alive after navigation. Disposing only
    // frees this renderer's copy; the next stage uploads them again.
    const tex = new Set<THREE.Texture>();
    const grab = (v: unknown) => { if (v instanceof THREE.Texture) tex.add(v); else if (v && typeof v === 'object' && 'value' in v && (v as { value: unknown }).value instanceof THREE.Texture) tex.add((v as { value: THREE.Texture }).value); };
    const each = (x: THREE.Material) => {
      Object.values(x).forEach(grab);
      const u = (x as THREE.ShaderMaterial).uniforms; if (u) Object.values(u).forEach(grab);
      x.dispose();
    };
    if (this.scene.background instanceof THREE.Texture) tex.add(this.scene.background);
    if (this.scene.environment) tex.add(this.scene.environment);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach(each); else if (mat) each(mat);
    });
    tex.forEach((t) => t.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
