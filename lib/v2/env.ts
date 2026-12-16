/**
 * Shared plumbing for interactive engineering environments: camera stations with
 * eased transitions, orbit controls that never trap page scrolling, part picking,
 * and a controller contract the React overlay renders controls from.
 */
import * as THREE from 'three';
import { LITE, LOOK, setCut, clearCut } from './look';
import { bakeWhenIdle } from './bake-ao';
import { accelerate } from './bvh';
import { applyBakedAO, AO_FILES } from './ao-file';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Stage } from './stage';
import { Assembly, Palette, PALETTES, Part } from './ink';
import { samplePoints } from './framing';
import { contactShadow, ground, GroundKind, lightPool, shadowCatcher, MOODS } from './stagecraft';

export interface Control {
  id: string;
  label: string;
  kind: 'mode' | 'slider' | 'toggle' | 'action';
  /** For mode controls: the choices */
  options?: { id: string; label: string }[];
  min?: number; max?: number; step?: number; value?: number | string | boolean;
  unit?: string;
  /** Short hint for screen readers and the help line */
  hint?: string;
  /** 'explore' puts the control in the always-visible toolbar; others live in the Technical panel */
  tier?: 'explore';
  /** Shown only while another control has one of these values */
  when?: { id: string; is: (string | number | boolean)[] };
}

/**
 * A camera view. `pos` and `target` give the viewing direction; the distance is fitted
 * so that a sphere of `radius` around the target fills the free part of the screen.
 * Without a radius the whole model is framed.
 */
export interface Station { id: string; label: string; pos: [number, number, number]; target: [number, number, number]; radius?: number }

/** Screen area covered by the interface, in CSS pixels; the model is framed in what is left. */
export interface Insets { top: number; right: number; bottom: number; left: number }

export interface Hotspot { id: string; at: () => THREE.Vector3 }

export interface Legend {
  title: string; min: string; max: string; note: string;
  /** Banded colours, low to high; with `ticks` (one more than bands) the legend is drawn the ANSYS way */
  bands?: string[]; ticks?: string[];
  /** Short label for the on-canvas legend, such as "von Mises (MPa)" */
  short?: string;
  /** Categorical legend (colour per class) instead of a scale */
  swatches?: { colour: string; label: string }[];
}

/** A live engineering chart for the laboratory panel: one or more series on shared axes. */
export interface Plot {
  title: string;
  x: { label: string; unit?: string; min: number; max: number; ticks?: number[] };
  y: { label: string; unit?: string; min: number; max: number; ticks?: number[] };
  series: { label: string; points: [number, number][]; dashed?: boolean; /** Mark each point: used where the points are solver values and the line only joins them */ dots?: boolean }[];
  /** A vertical cursor at this x, for the current state (crank angle, time) */
  cursor?: number;
  /** Shaded spans along x, such as valve-open periods */
  bands?: { from: number; to: number; label: string }[];
  note?: string;
}

/** What a scene tells the overlay. Text that visitors read comes from content JSON, not from here. */
export interface SceneController {
  controls: Control[];
  stations: Station[];
  hotspots: Hotspot[];
  set: (id: string, value: number | string | boolean) => void;
  action?: (id: string) => void;
  goTo: (stationId: string) => void;
  /** Live values (e.g. crank angle, torque) shown in the readout panel */
  readout?: () => [string, string][];
  /** Live chart shown in the laboratory panel */
  plot?: () => Plot | null;
  /** Legend shown when a field view is active */
  legend?: () => Legend | null;
  /** Fired when a part is clicked or chosen from the keyboard list */
  onSelect?: (fn: (p: { id: string; label: string } | null) => void) => void;
  parts?: () => { id: string; label: string }[];
  select?: (id: string | null) => void;
  /** Called by the overlay every frame with projected hotspot positions */
  onFrame: (fn: () => void) => void;
  project: (p: THREE.Vector3) => { x: number; y: number; visible: boolean };
  dispose: () => void;
  stage: Stage;
  /** Let one finger rotate (full screen) or scroll the page */
  captureTouch?: (on: boolean) => void;
  /** Tell the scene which parts of the canvas the interface covers */
  setInsets?: (i: Insets, animate?: boolean) => void;
  /** Return to the framing of the current view */
  reset?: () => void;
  /** Fired when the visitor orbits away from the current view, or returns to it */
  onMoved?: (fn: (moved: boolean) => void) => void;
  /** True while the camera is flying between views; hotspot clicks wait for it to land */
  flying?: () => boolean;
  /** Fired when the scene changes a control's value itself (for example a view that opens the cutaway) */
  onValue?: (fn: (id: string, v: number | string | boolean) => void) => void;
  /** Fired whenever the camera is sent to a view, including by an action inside the scene */
  onStation?: (fn: (id: string) => void) => void;
}

export interface EnvOptions {
  palette?: keyof typeof PALETTES;
  stations: Station[];
  fov?: number;
  grid?: { size: number; divisions: number; y: number; opacity?: number } | false;
  /** The surface this environment stands on, drawn instead of the plain grid */
  /** solid: the scene supplies its own floor mesh that receives shadows, so no catcher or light pool is laid over it. */
  ground?: { kind: GroundKind; y: number; size?: number; solid?: boolean; shadow?: { r: number; stretch?: number; x?: number; z?: number } };
  /** Lowest the camera may go; below the horizon is not allowed by default */
  maxPolar?: number;
  minDistance?: number;
  maxDistance?: number;
  autoRotate?: boolean;
}

export function createEnv(host: HTMLElement, o: EnvOptions) {
  const palette: Palette = PALETTES[o.palette ?? 'bone'];
  const stage = new Stage(host, { fov: o.fov ?? 30 });
  const { camera, scene } = stage;
  const first = o.stations[0];
  camera.position.set(...first.pos);
  const controls = new OrbitControls(camera, stage.renderer.domElement);
  controls.target.set(...first.target);
  controls.enableDamping = !stage.reduced;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = o.minDistance ?? 1.5;
  controls.maxDistance = o.maxDistance ?? 14;
  controls.minPolarAngle = 0.08;
  controls.maxPolarAngle = o.maxPolar ?? Math.PI * 0.62;
  controls.zoomToCursor = false;
  controls.autoRotate = false;
  controls.rotateSpeed = 0.7;
  // One finger scrolls the page; two fingers rotate and pinch. Mouse drags rotate.
  controls.touches = { ONE: -1 as unknown as THREE.TOUCH, TWO: THREE.TOUCH.DOLLY_ROTATE };
  // Wheel zoom only while the visitor holds a modifier, so the page keeps scrolling.
  controls.enableZoom = false;
  const el = stage.renderer.domElement;

  /* ---- framing: fit the model inside the part of the screen the interface leaves free ---- */
  const bounds = new THREE.Sphere(new THREE.Vector3(...first.target), 1);
  let insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  let current = first.id;
  let moved = false;
  let movedFns: ((m: boolean) => void)[] = [];
  const setMoved = (m: boolean) => { if (m !== moved) { moved = m; movedFns.forEach((f) => f(m)); } };
  const safe = () => ({ w: Math.max(80, stage.width - insets.left - insets.right), h: Math.max(80, stage.height - insets.top - insets.bottom) });
  const fit = (r: number) => { const s = safe(); return stage.fitDistance(r, s.w, s.h); };
  const applyShift = () => {
    const cx = insets.left + (stage.width - insets.left - insets.right) / 2;
    const cy = insets.top + (stage.height - insets.top - insets.bottom) / 2;
    stage.setShift(Math.round(cx - stage.width / 2), Math.round(cy - stage.height / 2));
  };
  /** Points sampled from the model surface, so framing follows the silhouette rather than the bounding box. */
  const samples: THREE.Vector3[] = [];
  const modelBox = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
  let boundsObj: THREE.Object3D | null = null;
  let spread = 0; // 0 assembled, 1 fully exploded: framing widens to keep every part on screen
  const scratch = new THREE.PerspectiveCamera();
  const corner = new THREE.Vector3();
  /** Smallest distance along dir at which every corner of the box projects inside the free area. */
  const fitBox = (target: THREE.Vector3, dir: THREE.Vector3, b: THREE.Box3, live?: THREE.Vector3[]) => {
    scratch.copy(camera, false);
    // phones keep a clear gutter, so a moving tip (the rover arm reaching for a sample) never touches the edge
    const m = stage.width < 700 ? 24 : 18;
    const x0 = insets.left + m, x1 = stage.width - insets.right - m, y0 = insets.top + m, y1 = stage.height - insets.bottom - m;
    const size = b.getSize(new THREE.Vector3()).length() || 1;
    const c = b.getCenter(new THREE.Vector3());
    const k = live ? 1 : 1 + spread * 0.9;
    const pts = live ?? (samples.length ? samples : null);
    const n = pts ? pts.length : 8;
    const inside = (d: number) => {
      scratch.position.copy(target).addScaledVector(dir, d);
      scratch.lookAt(target);
      scratch.updateMatrixWorld();
      for (let i = 0; i < n; i++) {
        if (pts) corner.copy(pts[i]).sub(c).multiplyScalar(k).add(c);
        else corner.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z);
        corner.project(scratch);
        if (corner.z > 1 || corner.z < -1) return false;
        const px = (corner.x * 0.5 + 0.5) * stage.width, py = (-corner.y * 0.5 + 0.5) * stage.height;
        if (px < x0 || px > x1 || py < y0 || py > y1) return false;
      }
      return true;
    };
    let lo = size * 0.05, hi = size * 40;
    for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (inside(mid)) hi = mid; else lo = mid; }
    return hi;
  };
  const limits = () => {
    const whole = fit(bounds.radius);
    // close-up stations must be reachable, so the zoom limit allows the nearest of them
    const near = Math.min(whole * 0.25, ...o.stations.filter((x) => x.radius !== undefined).map((x) => fit(x.radius! * 1.2) * 0.9));
    controls.minDistance = Math.max(0.2, near);
    controls.maxDistance = whole * 1.6;
  };
  let extra: Station[] = [], viewId: string | null = null;
  const framing = (id: string) => {
    const s = o.stations.find((x) => x.id === id) ?? extra.find((x) => x.id === id) ?? first;
    const centre = modelBox.getCenter(new THREE.Vector3());
    const target = new THREE.Vector3(...s.target);
    const dir = new THREE.Vector3(...s.pos).sub(target).normalize();
    let d: number;
    // while exploded, frame where the parts actually are now, not a guess from the assembled size
    const live = spread > 0.01 && boundsObj ? samplePoints(boundsObj, 48) : undefined;
    const liveBox = live ? new THREE.Box3().setFromPoints(live) : modelBox;
    const liveCentre = liveBox.getCenter(new THREE.Vector3());
    if (s.radius === undefined) {
      // whole-model views: aim at the middle of the model and fit its silhouette exactly
      target.lerp(live ? liveCentre : centre, 0.85);
      d = fitBox(target, dir, liveBox, live);
      // On a tall, narrow screen a wide model reads small from the authored angle, so turn
      // the view about the vertical until the model fills the most of the free area.
      if (stage.width / stage.height < 0.8) {
        const up = new THREE.Vector3(0, 1, 0), base0 = dir.clone();
        for (const a of [-0.55, -0.3, 0.3, 0.55]) {
          const d2 = base0.clone().applyAxisAngle(up, a);
          const dd = fitBox(target, d2, liveBox, live);
          if (dd < d * 0.9) { d = dd; dir.copy(d2); }
        }
      }
    } else if (live) {
      target.lerp(liveCentre, spread);
      d = THREE.MathUtils.lerp(fit(s.radius * 1.2), fitBox(target, dir, liveBox, live), spread);
    } else {
      d = fit(s.radius * 1.2);
    }
    d = THREE.MathUtils.clamp(d, controls.minDistance, controls.maxDistance * 1.2);
    return { pos: target.clone().addScaledVector(dir, d), target };
  };
  const snap = (id: string) => {
    const f = framing(id);
    flight = null;
    camera.position.copy(f.pos); controls.target.copy(f.target); controls.update(); stage.invalidate();
  };
  /*
   * Arrival, the same move as the home page and the sheet transition: the exhibit appears as
   * a pen drawing on its sheet, then a section plane rises through it and leaves the made
   * object behind, its cut glowing in the accent colour. The key light comes up with the
   * plane and the camera settles from a wider, higher bearing onto the first view, so every
   * environment opens on the drawing the sheet transition showed. Skipped for reduced motion
   * and the low tier. `?intro=hold` freezes the first frame (used to capture those drawings).
   */
  const INTRO_DUR = 2.2, INTRO_DELAY = 0.3;
  const introN = new THREE.Vector3(0.22, 1, 0.12).normalize();
  const introHold = typeof location !== 'undefined' && /[?&]intro=hold\b/.test(location.search);
  let introDone = false;
  let intro: { t: number; d0: number; d1: number; key0: number; flown: boolean; dur: number; out?: boolean } | null = null;
  const root = document.documentElement;
  const sheetUp = () => { const v = root.dataset.sheet; return v === 'cover' || v === 'hold'; };
  // tells the sheet transition that the first drawing is on screen, so it can dissolve onto it
  const announce = () => requestAnimationFrame(() => requestAnimationFrame(() => { root.dataset.envDrawn = '1'; window.dispatchEvent(new Event('env:drawn')); }));
  const cutRange = () => {
    let lo = Infinity, hi = -Infinity;
    for (const p of samples) { const v = p.dot(introN); if (v < lo) lo = v; if (v > hi) hi = v; }
    const w = Math.max(0.004, bounds.radius * 0.012);
    LOOK.uCutW.value = w; LOOK.uCutColour.value.set(palette.accent);
    return { d0: lo - w * 3, d1: hi + w * 3 };
  };
  /** Leaving for another environment: the same plane runs back down and the object returns to its drawing. */
  let outroDone = false;
  const startOutro = () => {
    outroDone = true;
    if (stage.reduced || LITE.on || !samples.length || intro) return;
    const { d0, d1 } = cutRange();
    intro = { t: 0, d0: d1, d1: d0, key0: stage.lights.key.intensity, flown: true, dur: 0.55, out: true };
    stage.invalidate();
  };
  const startIntro = () => {
    announce();
    if (stage.reduced || LITE.on || !samples.length) return;
    const { d0, d1 } = cutRange();
    intro = { t: -INTRO_DELAY, d0, d1, key0: stage.lights.key.intensity, flown: false, dur: INTRO_DUR };
    setCut(introN, intro.d0, 1);
    const f = framing(current);
    const sp = new THREE.Spherical().setFromVector3(f.pos.clone().sub(f.target));
    sp.radius *= 1.3; sp.phi = Math.max(0.25, sp.phi - 0.18); sp.theta += 0.28;
    controls.target.copy(f.target);
    camera.position.copy(f.target).add(new THREE.Vector3().setFromSpherical(sp));
    controls.update();
    stage.lights.key.intensity = intro.key0 * 0.3;
    stage.invalidate();
  };
  const stepIntro = (dt: number) => {
    if (!intro) return;
    if (!introHold && (intro.out || !sheetUp())) intro.t += Math.min(dt, 1 / 20);
    const k = THREE.MathUtils.clamp(intro.t / intro.dur, 0, 1);
    const e = intro.out ? 1 - Math.pow(1 - k, 2.2) : k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    if (intro.t >= 0 && !intro.flown && !moved) { intro.flown = true; const f = framing(current); fly(f.pos, f.target, INTRO_DUR * 1.15); }
    setCut(introN, intro.d0 + (intro.d1 - intro.d0) * e, 1);
    stage.lights.key.intensity = intro.key0 * (intro.out ? 1 - 0.6 * e : 0.3 + 0.7 * e);
    // the outro stays on its drawing until the page is gone
    if (k >= 1 && !intro.out) { clearCut(); stage.lights.key.intensity = intro.key0; intro = null; }
    stage.invalidate();
  };
  /** Call once the model is in the scene: measures it for framing and zoom limits. */
  const setBounds = (obj: THREE.Object3D, pad = 1) => {
    boundsObj = obj;
    modelBox.setFromObject(obj);
    if (pad !== 1) { const c = modelBox.getCenter(new THREE.Vector3()); const h = modelBox.getSize(new THREE.Vector3()).multiplyScalar(pad / 2); modelBox.set(c.clone().sub(h), c.clone().add(h)); }
    modelBox.getBoundingSphere(bounds);
    stage.fitShadow(bounds.center, Math.max(0.2, bounds.radius), o.ground?.y ?? modelBox.min.y);
    if (!obj.userData.baked) {
      obj.userData.baked = true;
      // Blender bake where it matches the model, runtime voxel bake for the rest (not on the lightest tier)
      const finger = (m: THREE.Mesh) => /^finger/.test((m.userData.part as { id?: string } | undefined)?.id ?? '');
      // each changes some shaders: compile them in the background rather than on the next frame
      applyBakedAO(obj, AO_FILES, finger).catch(() => new Set<THREE.Mesh>()).then((done) => {
        if (done.size) stage.rewarm(); else stage.invalidate();
        if (!LITE.on) bakeWhenIdle(obj, () => stage.rewarm(), { skip: (m) => finger(m) || done.has(m) });
      });
    }
    stage.setAoRadius(bounds.radius * 0.12);
    if (pool) { pool.scale.setScalar(Math.max(0.3, bounds.radius * 0.75)); pool.position.x = bounds.center.x; pool.position.z = bounds.center.z; }
    samples.length = 0;
    obj.updateWorldMatrix(true, true);
    obj.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh || !mesh.visible) return;
      const pos = mesh.geometry.attributes.position; if (!pos) return;
      const step = Math.max(1, Math.ceil(pos.count / 120));
      for (let i = 0; i < pos.count; i += step) samples.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
    });
    limits();
    snap(current);
    if (!introDone) { introDone = true; startIntro(); }
  };
  /** Exploded views pull the camera back so the separated parts stay in frame. */
  let follow = false;
  const setSpread = (k: number) => { spread = THREE.MathUtils.clamp(k, 0, 1); if (!moved) follow = true; stage.invalidate(); };
  stage.onResize(() => { applyShift(); limits(); if (!moved && !intro) snap(current); });

  const onWheel = (e: WheelEvent) => {
    if (!(e.ctrlKey || e.metaKey || e.altKey)) return;
    e.preventDefault();
    const d = camera.position.clone().sub(controls.target);
    const len = THREE.MathUtils.clamp(d.length() * (1 + Math.sign(e.deltaY) * 0.08), controls.minDistance, controls.maxDistance);
    camera.position.copy(controls.target).addScaledVector(d.normalize(), len);
    setMoved(true);
    stage.invalidate();
  };
  el.addEventListener('wheel', onWheel, { passive: false });
  controls.addEventListener('change', () => stage.invalidate());
  controls.addEventListener('start', () => { flight = null; setMoved(true); });
  controls.update();
  el.style.touchAction = 'pan-y';
  /** In full screen one finger may rotate, because there is no page to scroll. */
  const captureTouch = (on: boolean) => {
    el.style.touchAction = on ? 'none' : 'pan-y';
    controls.touches = { ONE: on ? THREE.TOUCH.ROTATE : (-1 as unknown as THREE.TOUCH), TWO: THREE.TOUCH.DOLLY_ROTATE };
  };

  /* ---- studio mood: light colours and strengths per palette ---- */
  const mood = MOODS[o.palette ?? 'bone'] ?? MOODS.bone;
  const L = stage.lights;
  L.key.color.set(mood.keyCol); L.key.intensity = mood.key;
  L.fill.color.set(mood.fillCol); L.fill.intensity = mood.fill;
  L.rim.color.set(mood.rimCol); L.rim.intensity = mood.rim * (LITE.on ? 0.4 : 1);
  L.hemi.color.set(mood.hemiSky); L.hemi.groundColor.set(mood.hemiGround); L.hemi.intensity = mood.hemi * (LITE.on ? 3 : 1);
  scene.environmentIntensity = mood.env;
  let catcher: THREE.Mesh | null = null, pool: THREE.Mesh | null = null;
  if (o.ground) {
    const gr = ground(o.ground.kind, palette.ink, palette.accent, o.ground.y, o.ground.size ?? 10, palette.paper);
    scene.add(gr);
    // a flat catcher or pool over an uneven floor shows up as patches wherever the floor dips below it
    if (!o.ground.solid) { catcher = shadowCatcher(40, mood.shadow); catcher.position.y = o.ground.y + 0.003; scene.add(catcher); }
    pool = lightPool(4, palette.paper, mood.pool); pool.position.y = o.ground.y + 0.001; if (!o.ground.solid) scene.add(pool);
    // High and ultra blend in linear light before tone mapping, where the same pool reads far
    // brighter than on medium (it washed the floor out to white on Ultra). Scale it to match.
    const poolU = (pool.material as THREE.ShaderMaterial).uniforms.uStrength;
    stage.onFrame(() => { poolU.value = mood.pool * (stage.quality === 'high' || stage.quality === 'ultra' ? 0.3 : 1); });
    const sh = o.ground.shadow;
    if (sh) { const c = contactShadow(sh.r, palette.ink, 0.22, sh.stretch ?? 1); c.position.set(sh.x ?? 0, o.ground.y + 0.004, sh.z ?? 0); scene.add(c); }
  } else if (o.grid !== false) {
    const g = o.grid ?? { size: 8, divisions: 32, y: -0.6 };
    const grid = new THREE.GridHelper(g.size, g.divisions, palette.ink, palette.ink);
    const gm = grid.material as THREE.LineBasicMaterial;
    gm.transparent = true; gm.opacity = g.opacity ?? 0.1; gm.depthWrite = false;
    grid.position.y = g.y;
    scene.add(grid);
  }

  /*
   * Camera flights orbit around the targets instead of cutting straight through: the
   * offset from the target is interpolated in spherical coordinates, and the radius
   * swells mid-flight so the camera clears the model when moving between close views.
   */
  const busy: (() => boolean)[] = [];
  /*
   * Running demonstrations (gears, engine, grip cycle) pause after a spell without any
   * input and pick up again on the next pointer move, touch, key or scroll.
   */
  const PAUSE_AFTER = 15000;
  const debug = /[?&]debug\b/.test(location.search);
  if (debug) Object.assign(window as unknown as object, { __scene: scene, __stage: stage });
  let lastActive = performance.now();
  const wake = () => { const was = performance.now() - lastActive >= PAUSE_AFTER; lastActive = performance.now(); if (was) stage.invalidate(); };
  const wakeEvents = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'scroll', 'touchstart'] as const;
  wakeEvents.forEach((ev) => window.addEventListener(ev, wake, { passive: true }));
  let flight: { s0: THREE.Spherical; s1: THREE.Spherical; tFrom: THREE.Vector3; tTo: THREE.Vector3; t: number; dur: number; boost: number } | null = null;
  const fly = (to: THREE.Vector3, tTo: THREE.Vector3, dur = 1.5) => {
    const s0 = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    const s1 = new THREE.Spherical().setFromVector3(to.clone().sub(tTo));
    let dTheta = s1.theta - s0.theta;
    if (dTheta > Math.PI) s1.theta -= Math.PI * 2; else if (dTheta < -Math.PI) s1.theta += Math.PI * 2;
    dTheta = Math.abs(s1.theta - s0.theta);
    const clear = bounds.radius * 1.15;
    const boost = Math.max(0, clear - Math.min(s0.radius, s1.radius)) * Math.min(1, dTheta / 1.2 + Math.abs(s1.phi - s0.phi));
    flight = { s0, s1, tFrom: controls.target.clone(), tTo: tTo.clone(), t: 0, dur, boost };
  };
  /** A view within the current station (such as one clash of several): it frames like a station but leaves the station unchanged */
  const view = (s: Station) => {
    extra = [s]; viewId = s.id; setMoved(false);
    const f = framing(s.id);
    if (stage.reduced) { camera.position.copy(f.pos); controls.target.copy(f.target); stage.invalidate(); return; }
    fly(f.pos, f.target);
  };
  let stationFns: ((id: string) => void)[] = [];
  const goTo = (id: string) => {
    const s = o.stations.find((x) => x.id === id); if (!s) return;
    current = id; viewId = null;
    stationFns.forEach((f) => f(id));
    setMoved(false);
    const f = framing(id);
    if (stage.reduced) { snap(id); return; }
    fly(f.pos, f.target);
  };
  const setInsets = (i: Insets, animate = false) => {
    insets = i;
    applyShift(); limits();
    if (moved) return;
    const at = viewId ?? current;
    if (animate && !stage.reduced) { const f = framing(at); fly(f.pos, f.target, 0.8); } else snap(at);
  };
  const reset = () => goTo(current);
  const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const sph = new THREE.Spherical();
  stage.onFrame(({ dt }) => {
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.dur);
      const k = inOut(flight.t);
      const { s0, s1 } = flight;
      sph.set(
        Math.exp(Math.log(s0.radius) + (Math.log(s1.radius) - Math.log(s0.radius)) * k) + Math.sin(k * Math.PI) * flight.boost,
        s0.phi + (s1.phi - s0.phi) * k,
        s0.theta + (s1.theta - s0.theta) * k,
      );
      controls.target.copy(flight.tFrom).lerp(flight.tTo, k);
      camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sph));
      if (flight.t >= 1) flight = null;
      stage.invalidate();
    } else if (follow && !moved) {
      const f = framing(current);
      const k = stage.reduced ? 1 : 1 - Math.pow(0.004, dt);
      camera.position.lerp(f.pos, k); controls.target.lerp(f.target, k);
      if (camera.position.distanceTo(f.pos) < 1e-3) follow = false;
      stage.invalidate();
    }
    if (!outroDone && root.dataset.sheet === 'exit') startOutro();
    stepIntro(dt);
    stage.settling = !!intro;
    const changed = controls.update();
    // Render only while something moves: a flight, damping, or an animation a scene reports.
    const awake = performance.now() - lastActive < PAUSE_AFTER;
    stage.idle = !(intro && !(intro.out && intro.t >= intro.dur)) && !flight && !follow && !changed && !(awake && busy.some((f) => f()));
    if (debug) (window as unknown as { __env?: object }).__env = { flight: !!flight, follow, changed, awake, busy: busy.map((f) => f()), dirty: (stage as unknown as { dirty: boolean }).dirty, w: stage.width, h: stage.height };
  });

  // Keyboard orbit when the canvas wrapper has focus
  const onKey = (e: KeyboardEvent) => {
    const step = 0.12;
    const off = camera.position.clone().sub(controls.target);
    const sph = new THREE.Spherical().setFromVector3(off);
    if (e.key === 'ArrowLeft') sph.theta -= step;
    else if (e.key === 'ArrowRight') sph.theta += step;
    else if (e.key === 'ArrowUp') sph.phi = Math.max(0.15, sph.phi - step);
    else if (e.key === 'ArrowDown') sph.phi = Math.min(Math.PI - 0.15, sph.phi + step);
    else if (e.key === '+' || e.key === '=') sph.radius = Math.max(controls.minDistance, sph.radius * 0.9);
    else if (e.key === '-') sph.radius = Math.min(controls.maxDistance, sph.radius * 1.1);
    else return;
    e.preventDefault();
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sph));
    setMoved(true);
    stage.invalidate();
  };
  host.addEventListener('keydown', onKey);

  // Picking
  const ray = new THREE.Raycaster();
  let selectFns: ((p: { id: string; label: string } | null) => void)[] = [];
  let pickables: THREE.Object3D[] = [];
  let stopBvh: () => void = () => {};
  let downAt: [number, number] | null = null;
  el.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  el.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
    const r = el.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObjects(pickables, false).find((h) => h.object.visible && (h.object.userData.part as Part | undefined));
    const part = hit?.object.userData.part as Part | undefined;
    selectFns.forEach((fn) => fn(part ? { id: part.id, label: part.label } : null));
  });
  let hoverPart: Part | null = null;
  // Hover picking: at most one ray per animation frame, against bounding-volume trees, and none
  // while the camera is in flight or the model is being dragged. A brute-force ray through the
  // car's 276,000 triangles on every mouse event was a large share of the lag while hovering.
  let hoverAt: [number, number] | null = null, hoverRaf = 0;
  const hoverPick = () => {
    hoverRaf = 0; if (!hoverAt || flight) return;
    const r = el.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((hoverAt[0] - r.left) / r.width) * 2 - 1, -((hoverAt[1] - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObjects(pickables, false).find((h) => h.object.visible && h.object.userData.part);
    const part = (hit?.object.userData.part as Part | undefined) ?? null;
    if (part !== hoverPart) {
      hoverPart = part;
      el.style.cursor = part ? 'pointer' : 'grab';
      host.dataset.cursorLabel = part ? part.label : 'Drag to rotate';
    }
  };
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    hoverAt = [e.clientX, e.clientY];
    if (!hoverRaf) hoverRaf = requestAnimationFrame(hoverPick);
  });
  el.style.cursor = 'grab';
  host.dataset.cursorLabel = 'Drag to rotate';

  const frameFns: (() => void)[] = [];
  stage.onFrame(() => frameFns.forEach((f) => f()));

  let valueFns: ((id: string, v: number | string | boolean) => void)[] = [];
  const base = {
    stage, palette, controls, goTo, view, captureTouch, setInsets, reset, setBounds, setSpread, bounds,
    onMoved: (fn: (m: boolean) => void) => { movedFns.push(fn); },
    stations: o.stations,
    flying: () => !!flight,
    onStation: (fn: (id: string) => void) => { stationFns.push(fn); },
    onValue: (fn: (id: string, v: number | string | boolean) => void) => { valueFns.push(fn); },
    /** Sets a control from inside the scene and tells the interface, so toggles never fall out of step */
    emitValue: (id: string, v: number | string | boolean) => { valueFns.forEach((f) => f(id, v)); },
    onFrame: (fn: () => void) => { frameFns.push(fn); },
    /** A scene reports when it is animating, so a still scene stops drawing frames. */
    busy: (fn: () => boolean) => { busy.push(fn); },
    onSelect: (fn: (p: { id: string; label: string } | null) => void) => { selectFns.push(fn); },
    setPickables: (list: THREE.Object3D[]) => { pickables = list; stopBvh(); stopBvh = accelerate(list); },
    project: (p: THREE.Vector3) => {
      const v = p.clone().project(camera);
      return { x: (v.x * 0.5 + 0.5) * stage.width, y: (-v.y * 0.5 + 0.5) * stage.height, visible: v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 };
    },
    dispose: () => {
      stopBvh();
      host.removeEventListener('keydown', onKey);
      wakeEvents.forEach((ev) => window.removeEventListener(ev, wake));
      el.removeEventListener('wheel', onWheel);
      controls.dispose();
      // OrbitControls removes its capture keydown listener from the canvas's root node, which is the
      // detached canvas itself once React has removed the page, so the listener (and through it this
      // whole scene) stayed on document after every visit. Remove it from document directly.
      const ic = (controls as unknown as { _interceptControlDown?: EventListener })._interceptControlDown;
      if (ic) document.removeEventListener('keydown', ic, { capture: true });
      if (intro) { if (!intro.out) stage.lights.key.intensity = intro.key0; intro = null; }
      clearCut(); delete root.dataset.envDrawn;
      selectFns = []; movedFns = []; valueFns = []; stationFns = [];
      stage.dispose();
    },
  };
  return base;
}

export type Env = ReturnType<typeof createEnv>;

/** Standard part-selection wiring for an assembly. */
export function wireSelection(env: Env, asm: Assembly) {
  env.setPickables(asm.meshes());
  return {
    parts: () => {
      const seen = new Set<string>();
      return asm.parts.filter((p) => { if (seen.has(p.label)) return false; seen.add(p.label); return true; }).map((p) => ({ id: p.id, label: p.label }));
    },
    select: (id: string | null) => {
      const label = id ? asm.find(id)?.label : null;
      asm.parts.forEach((p) => p.highlight(label && p.label === label ? 1 : 0));
      env.stage.invalidate();
    },
  };
}

export const v3 = (a: [number, number, number]) => new THREE.Vector3(...a);
