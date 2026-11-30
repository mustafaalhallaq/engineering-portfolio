/**
 * Shared plumbing for interactive engineering environments: camera stations with
 * eased transitions, orbit controls that never trap page scrolling, part picking,
 * and a controller contract the React overlay renders controls from.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Stage } from './stage';
import { Assembly, Palette, PALETTES, Part } from './ink';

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
}

export interface Station { id: string; label: string; pos: [number, number, number]; target: [number, number, number] }

export interface Hotspot { id: string; at: () => THREE.Vector3 }

export interface Legend { title: string; min: string; max: string; note: string }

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
}

export interface EnvOptions {
  palette?: keyof typeof PALETTES;
  stations: Station[];
  fov?: number;
  grid?: { size: number; divisions: number; y: number } | false;
  minDistance?: number;
  maxDistance?: number;
  autoRotate?: boolean;
  /** Framing offset so the model clears the text column */
  offsetX?: number;
}

export function createEnv(host: HTMLElement, o: EnvOptions) {
  const palette: Palette = PALETTES[o.palette ?? 'bone'];
  const stage = new Stage(host, { fov: o.fov ?? 30 });
  stage.setOffset(o.offsetX ?? 0.13);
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
  controls.zoomToCursor = false;
  controls.autoRotate = !!o.autoRotate && !stage.reduced;
  controls.autoRotateSpeed = 0.35;
  // One finger scrolls the page; two fingers rotate and pinch. Mouse drags rotate.
  controls.touches = { ONE: -1 as unknown as THREE.TOUCH, TWO: THREE.TOUCH.DOLLY_ROTATE };
  // Wheel zoom only while the visitor holds a modifier, so the page keeps scrolling.
  controls.enableZoom = false;
  const el = stage.renderer.domElement;
  const onWheel = (e: WheelEvent) => {
    if (!(e.ctrlKey || e.metaKey || e.altKey)) return;
    e.preventDefault();
    const d = camera.position.clone().sub(controls.target);
    const len = THREE.MathUtils.clamp(d.length() * (1 + Math.sign(e.deltaY) * 0.08), controls.minDistance, controls.maxDistance);
    camera.position.copy(controls.target).addScaledVector(d.normalize(), len);
    stage.invalidate();
  };
  el.addEventListener('wheel', onWheel, { passive: false });
  controls.addEventListener('change', () => stage.invalidate());
  controls.addEventListener('start', () => { flight = null; });
  controls.update();
  el.style.touchAction = 'pan-y';
  /** In full screen one finger may rotate, because there is no page to scroll. */
  const captureTouch = (on: boolean) => {
    el.style.touchAction = on ? 'none' : 'pan-y';
    controls.touches = { ONE: on ? THREE.TOUCH.ROTATE : (-1 as unknown as THREE.TOUCH), TWO: THREE.TOUCH.DOLLY_ROTATE };
  };

  if (o.grid !== false) {
    const g = o.grid ?? { size: 8, divisions: 32, y: -0.6 };
    const grid = new THREE.GridHelper(g.size, g.divisions, palette.ink, palette.ink);
    const gm = grid.material as THREE.LineBasicMaterial;
    gm.transparent = true; gm.opacity = 0.12; gm.depthWrite = false;
    grid.position.y = g.y;
    scene.add(grid);
  }

  let flight: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; t: number; dur: number } | null = null;
  const goTo = (id: string) => {
    const s = o.stations.find((x) => x.id === id); if (!s) return;
    const to = new THREE.Vector3(...s.pos), tTo = new THREE.Vector3(...s.target);
    if (stage.reduced) { camera.position.copy(to); controls.target.copy(tTo); controls.update(); stage.invalidate(); return; }
    flight = { from: camera.position.clone(), to, tFrom: controls.target.clone(), tTo, t: 0, dur: 1.4 };
  };
  const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  stage.onFrame(({ dt }) => {
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.dur);
      const k = inOut(flight.t);
      // arc the camera slightly so transitions read as a crane move, not a slide
      const p = flight.from.clone().lerp(flight.to, k);
      p.y += Math.sin(k * Math.PI) * 0.35;
      camera.position.copy(p);
      controls.target.copy(flight.tFrom.clone().lerp(flight.tTo, k));
      if (flight.t >= 1) flight = null;
    }
    controls.update();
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
    stage.invalidate();
  };
  host.addEventListener('keydown', onKey);

  // Picking
  const ray = new THREE.Raycaster();
  let selectFns: ((p: { id: string; label: string } | null) => void)[] = [];
  let pickables: THREE.Object3D[] = [];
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
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const r = el.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObjects(pickables, false).find((h) => h.object.visible && h.object.userData.part);
    const part = (hit?.object.userData.part as Part | undefined) ?? null;
    if (part !== hoverPart) {
      hoverPart = part;
      el.style.cursor = part ? 'pointer' : 'grab';
      host.dataset.cursorLabel = part ? part.label : 'Drag to rotate';
    }
  });
  el.style.cursor = 'grab';
  host.dataset.cursorLabel = 'Drag to rotate';

  const frameFns: (() => void)[] = [];
  stage.onFrame(() => frameFns.forEach((f) => f()));

  const base = {
    stage, palette, controls, goTo, captureTouch,
    stations: o.stations,
    onFrame: (fn: () => void) => { frameFns.push(fn); },
    onSelect: (fn: (p: { id: string; label: string } | null) => void) => { selectFns.push(fn); },
    setPickables: (list: THREE.Object3D[]) => { pickables = list; },
    project: (p: THREE.Vector3) => {
      const v = p.clone().project(camera);
      return { x: (v.x * 0.5 + 0.5) * stage.width, y: (-v.y * 0.5 + 0.5) * stage.height, visible: v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 };
    },
    dispose: () => {
      host.removeEventListener('keydown', onKey);
      el.removeEventListener('wheel', onWheel);
      controls.dispose();
      selectFns = [];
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
