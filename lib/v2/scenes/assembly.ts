/**
 * The signature experience on the home page: one continuous drawing office.
 *
 * Six exhibits stand along a gallery. Scrolling cranes the camera from one to the next.
 * Each exhibit is framed to fill the part of the screen its chapter text leaves free,
 * alternating sides so the journey has a rhythm. On arrival an exhibit is drawn in
 * pen, then filled and assembled; as the camera leaves it lifts, separates slightly
 * and dissolves back into line, so nothing ever crosses the text it does not belong to.
 * Dimension lines carry published values only.
 */
import * as THREE from 'three';
import { Stage } from '../stage';
import { PALETTES, Assembly } from '../ink';
import { PRIVATE_PREVIEW } from '../assets';
import { buildWing, loadAircraft, buildArm, buildGearbox, buildGripper, buildEngine, buildBuilding } from '../models';
import { LOOK, LITE, setCut, clearCut } from '../look';
import { flowLines, flowMaterial, airfoilStreamlines } from '../flow';
import { fitPoints, samplePoints, windowShift, type Rect } from '../framing';
import { contactShadow, dimension, shadowCatcher, lightPool, MOODS, type Dimension } from '../stagecraft';

export interface Chapter { id: string; palette: keyof typeof PALETTES }

export const CHAPTERS: Chapter[] = [
  { id: 'intro', palette: 'night' },
  { id: 'aero', palette: 'night' },
  { id: 'rover', palette: 'oxide' },
  { id: 'motorsport', palette: 'graphite' },
  { id: 'gripper', palette: 'bone' },
  { id: 'engine', palette: 'graphite' },
  { id: 'bim', palette: 'blueprint' },
  { id: 'index', palette: 'bone' },
];

interface Exhibit {
  id: string;
  asm: Assembly;
  root: THREE.Group;
  /** chapter index where this exhibit is in focus */
  at: number;
  /** viewing direction from the exhibit towards the camera */
  dir: THREE.Vector3;
  update: (t: number, focus: number) => void;
  points: THREE.Vector3[];
  centre: THREE.Vector3;
  shadow: THREE.Mesh;
  catcher: THREE.Mesh;
  pool: THREE.Mesh;
  radius: number;
  dims: Dimension[];
  baseRot: number;
}

export interface HomeLabel { id: string; text: string; x: number; y: number; o: number }

const SPACING = 8;

/** Fill factor for casings on the home page, so each exhibit reads as a section drawing. */
const GHOST: Record<string, Record<string, number>> = {
  motorsport: { housing: 0.16 },
  engine: { cylinder: 0.32, head: 0.7 },
};

export async function mountAssembly(host: HTMLElement, onLost?: () => void) {
  const stage = new Stage(host, { fov: 26, onLost });
  const { scene, camera } = stage;
  const base = PALETTES.bone;
  const exhibits: Exhibit[] = [];
  const mm = 0.01;

  const add = (id: string, at: number, asm: Assembly, dir: [number, number, number], baseRot: number, update: Exhibit['update'], dims: Dimension[] = [], extra?: THREE.Object3D) => {
    const root = new THREE.Group();
    root.add(asm.root);
    if (extra) asm.root.add(extra);
    root.position.x = at * SPACING;
    asm.root.rotation.y = baseRot;
    scene.add(root);
    asm.setMode('solid');
    dims.forEach((d) => asm.root.add(d.object));
    const pts = samplePoints(asm.root, 90);
    const box = new THREE.Box3().setFromPoints(pts);
    const centre = box.getCenter(new THREE.Vector3());
    const shadow = contactShadow(Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * 0.62, base.ink, 0.22);
    shadow.position.set(centre.x, box.min.y - 0.004, centre.z);
    shadow.userData.y = box.min.y - 0.004;
    scene.add(shadow);
    const radius = box.getBoundingSphere(new THREE.Sphere()).radius;
    const catcher = shadowCatcher(radius * 8, 0.4); catcher.position.set(centre.x, box.min.y - 0.002, centre.z); scene.add(catcher);
    const pool = lightPool(radius * 2.2, base.paper, 0.3); pool.position.set(centre.x, box.min.y - 0.003, centre.z); scene.add(pool);
    exhibits.push({ id, asm, root, at, dir: new THREE.Vector3(...dir).normalize(), update, points: pts, centre, shadow, catcher, pool, radius, dims, baseRot });
  };

  // 1 wing: the hero and the aerospace chapter share it. The original SolidWorks geometry,
  // with the parametric wing as a stand-in if the model cannot be fetched.
  const wing = (PRIVATE_PREVIEW ? await loadAircraft(base, '#c3c7cc').catch(() => null) : null) ?? buildWing(base, '#80868e');
  const thick = (x: number) => 5 * 0.12 * (0.2969 * Math.sqrt(Math.max(0, x)) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
  const fm = flowMaterial('#9fd3ff', 7, 0.8, 0.3);
  const flows = new THREE.Group();
  [0.35, 0.9, 1.4].forEach((zs) => {
    const k = (zs - 0.05) / 1.5, c = 0.4454 + (0.27 - 0.4454) * k;
    const o = flowLines(airfoilStreamlines(thick, [-0.2, -0.1, -0.05, 0.07, 0.12, 0.2, 0.3]), fm);
    o.scale.setScalar(c); o.position.set(0.62 * k, 0.05 * k, zs); flows.add(o);
  });
  wing.asm.root.add(flows);
  add('aero', 1, wing.asm, [-0.32, 0.36, 1], -0.35, (t, f) => {
    fm.uniforms.uOpacity.value = Math.max(0, 1 - Math.abs(f - 1) * 1.6) * 0.8; fm.uniforms.uTime.value = t * 0.6;
    wing.asm.root.rotation.y = -0.35 + Math.sin(t * 0.25) * 0.05;
  }, [
    dimension(new THREE.Vector3(0, -0.06, 0.07), new THREE.Vector3(0.4454, -0.06, 0.07), 'root', 'Root chord 445.40 mm', new THREE.Vector3(0, -1, 0)),
    dimension(new THREE.Vector3(-0.22, -0.09, 0), new THREE.Vector3(0.6708, -0.09, 0), 'body', 'Body chord 890.79 mm', new THREE.Vector3(0, -1, 0)),
  ]);

  // 2 robotic arm (illustrative proportions)
  const arm = buildArm(base);
  arm.setJoints([0.5, -0.5, -1.2, -0.5, 0, 0.5]);
  add('rover', 2, arm.asm, [0.35, 0.3, 1], 0.4, (t) => {
    arm.setJoints([0.4 + Math.sin(t * 0.5) * 0.45, -0.5 + Math.sin(t * 0.7) * 0.16, -1.2 + Math.sin(t * 0.6 + 1) * 0.22, -0.5, t * 0.3, 0.5 + 0.4 * Math.sin(t)]);
  });

  // 3 gear train, the report's tooth counts and centre distances
  const gb = buildGearbox(base, false);
  gb.asm.root.scale.setScalar(3.4);
  add('motorsport', 3, gb.asm, [0.42, 0.45, 1], -0.55, (t) => gb.turn(t * 2.2), [
    dimension(gb.centres.a.clone(), gb.centres.b.clone(), 'ab', 'Centres 26 mm', new THREE.Vector3(0, 1, 0), 0.28),
    dimension(gb.centres.b.clone(), gb.centres.c.clone(), 'bc', '24 mm', new THREE.Vector3(0, -1, 0), 0.24),
  ]);

  // 4 gripper (illustrative geometry from the report's description)
  const gr = buildGripper(base);
  add('gripper', 4, gr.asm, [0.5, 0.18, 1], 0.45, (t) => {
    const k = (Math.sin(t * 0.9) * 0.5 + 0.5);
    gr.setGrip(k > 0.55 ? 1 : k < 0.45 ? 0.1 : 0.1 + (k - 0.45) * 9);
    gr.setRotation(Math.sin(t * 0.3) * 0.3);
  }, [], gr.object);

  // 5 engine, the September report's slider-crank
  const en = buildEngine(base);
  add('engine', 5, en.asm, [0.5, 0.28, 1], 0.55, (t) => en.setAngle(t * 2.4), [
    dimension(new THREE.Vector3(-0.2517, en.deck * mm + 0.18, 0), new THREE.Vector3(0.2517, en.deck * mm + 0.18, 0), 'bore', 'Bore 50.33 mm', new THREE.Vector3(0, 1, 0)),
    dimension(new THREE.Vector3(0.44, (en.l - en.r - 8) * mm, 0), new THREE.Vector3(0.44, (en.l + en.r - 8) * mm, 0), 'stroke', 'Stroke 30 mm', new THREE.Vector3(1, 0, 0)),
  ]);

  // 6 building services (generic and illustrative)
  const bd = buildBuilding(base);
  bd.asm.root.scale.setScalar(0.55);
  bd.clash.marker.visible = false;
  add('bim', 6, bd.asm, [0.75, 0.62, 1], -0.55, () => undefined);

  // the drawing-office floor: a faint sheet grid running under the whole gallery
  const floor = new THREE.GridHelper(SPACING * 9, 9 * 16, base.ink, base.ink);
  const fmat = floor.material as THREE.LineBasicMaterial; fmat.transparent = true; fmat.opacity = 0.05; fmat.depthWrite = false;
  floor.position.set(SPACING * 3.5, -0.9, 0);
  scene.add(floor);

  /* ---- framing: one camera station per chapter, fitted to that chapter's free area ---- */
  let frames: Rect[] = CHAPTERS.map(() => ({ top: 80, right: 40, bottom: 60, left: 520 }));
  let rail: { pos: THREE.Vector3; look: THREE.Vector3; shift: { x: number; y: number } }[] = [];
  let posCurve: THREE.CatmullRomCurve3 | null = null, lookCurve: THREE.CatmullRomCurve3 | null = null;
  const heroDir = new THREE.Vector3(0.18, 0.62, 1).normalize();

  const build = () => {
    const W = stage.width, H = stage.height;
    exhibits.forEach((e) => { e.asm.setExplode(0); });
    rail = CHAPTERS.map((c, i) => {
      const f = frames[i] ?? frames[0];
      const sh = windowShift(W, H, f);
      if (c.id === 'index') {
        const last = rail[i - 1] ?? { pos: new THREE.Vector3(), look: new THREE.Vector3(), shift: sh };
        return { pos: last.pos.clone().add(new THREE.Vector3(SPACING * 0.9, 1.2, 1.5)), look: last.look.clone().add(new THREE.Vector3(SPACING * 0.9, 0, 0)), shift: sh };
      }
      const e = c.id === 'intro' ? exhibits[0] : exhibits.find((x) => x.at === i)!;
      const dir = c.id === 'intro' ? heroDir : e.dir;
      const world = e.points; // sampled in world space at rest
      const centre = e.centre;
      stage.setShift(sh.x, sh.y);
      const d = fitPoints(camera, W, H, world, centre, dir, f, W < 700 ? 6 : 14, 1.04);
      return { pos: centre.clone().addScaledVector(dir, d), look: centre, shift: sh };
    });
    posCurve = new THREE.CatmullRomCurve3(rail.map((r) => r.pos), false, 'centripetal');
    lookCurve = new THREE.CatmullRomCurve3(rail.map((r) => r.look), false, 'centripetal');
    stage.invalidate();
  };
  stage.onResize(build);

  const paper = new THREE.Color(base.paper), ink = new THREE.Color(base.ink), accent = new THREE.Color(base.accent);
  const ca = new THREE.Color(), cb = new THREE.Color();
  let progress = 0; // 0..CHAPTERS.length-1, set by scroll
  let shown = 0;
  let introDraw = stage.reduced ? 1 : 0;
  const labels: HomeLabel[] = [];
  let labelFn: ((l: HomeLabel[]) => void) | null = null;
  const offset = new THREE.Vector3();
  const sm = THREE.MathUtils.smoothstep;

  // Stop drawing once the scene has settled and nobody has touched the page for a while;
  // any pointer, key, wheel, touch or scroll picks it up again on the next frame.
  const SETTLE_AFTER = 3500;
  let lastInput = performance.now();
  const onInput = () => { const was = stage.idle; lastInput = performance.now(); if (was) { stage.idle = false; stage.invalidate(); } };
  const inputEvents = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'scroll', 'touchstart', 'resize'] as const;
  inputEvents.forEach((ev) => window.addEventListener(ev, onInput, { passive: true }));

  // The section plane: ahead of it an exhibit is still a drawing, behind it the made object.
  const cutN = new THREE.Vector3(1, 0.22, 0.32).normalize();
  const L = stage.lights;
  const mixMood = (a: typeof MOODS.bone, b: typeof MOODS.bone, k: number) => {
    const lerp = (x: number, y: number) => x + (y - x) * k;
    const col = (x: string, y: string, c: THREE.Color) => c.set(x).lerp(cb.set(y), k);
    col(a.keyCol, b.keyCol, L.key.color); L.key.intensity = lerp(a.key, b.key);
    col(a.fillCol, b.fillCol, L.fill.color); L.fill.intensity = lerp(a.fill, b.fill);
    col(a.rimCol, b.rimCol, L.rim.color); L.rim.intensity = lerp(a.rim, b.rim) * (LITE.on ? 0.4 : 1);
    col(a.hemiSky, b.hemiSky, L.hemi.color); col(a.hemiGround, b.hemiGround, L.hemi.groundColor); L.hemi.intensity = lerp(a.hemi, b.hemi) * (LITE.on ? 3 : 1);
    scene.environmentIntensity = lerp(a.env, b.env);
    return lerp(a.shadow, b.shadow);
  };
  let shadowFor = -1;
  const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  stage.onFrame(({ t, dt }) => {
    if (!posCurve || !lookCurve || rail.length !== CHAPTERS.length) return;
    stage.idle = shown === progress && introDraw >= 1 && performance.now() - lastInput > SETTLE_AFTER
      && stage.pointer.distanceTo(stage.pointerTarget) < 1e-3;
    if (!Number.isFinite(shown)) shown = progress;
    shown += (progress - shown) * (stage.reduced || dt === 0 ? 1 : 1 - Math.pow(0.0006, dt));
    if (Math.abs(progress - shown) < 1e-4) shown = progress;
    const n = CHAPTERS.length - 1;
    const u = THREE.MathUtils.clamp(shown / n, 0, 1);
    const i0 = THREE.MathUtils.clamp(Math.floor(shown), 0, n - 1), k = THREE.MathUtils.clamp(shown - i0, 0, 1);
    const s0 = rail[i0].shift, s1 = rail[i0 + 1].shift;
    stage.setShift(Math.round(s0.x + (s1.x - s0.x) * k), Math.round(s0.y + (s1.y - s0.y) * k));
    camera.position.copy(posCurve.getPoint(u)).add(offset.set(stage.pointer.x * 0.12, stage.pointer.y * 0.08, 0));
    camera.lookAt(lookCurve.getPoint(u));

    // colour and light of the environment we are in, blended between neighbours
    const a = PALETTES[CHAPTERS[i0].palette], b = PALETTES[CHAPTERS[i0 + 1].palette];
    const kc = sm(k, 0.4, 0.6); // no muddy mid-tones: the sheet changes colour quickly, at mid-travel
    paper.copy(ca.set(a.paper).lerp(cb.set(b.paper), kc));
    ink.copy(ca.set(a.ink).lerp(cb.set(b.ink), kc));
    accent.copy(ca.set(a.accent).lerp(cb.set(b.accent), kc));
    fmat.color.copy(ink);
    const shadowO = mixMood(MOODS[CHAPTERS[i0].palette] ?? MOODS.bone, MOODS[CHAPTERS[i0 + 1].palette] ?? MOODS.bone, kc);

    // section plane position: sweeps through the next exhibit as the camera arrives
    introDraw = Math.min(1, introDraw + dt * 0.55);
    let target: Exhibit | undefined, sweep = 1;
    if (shown <= 1) { target = exhibits.find((e) => e.id === 'aero'); sweep = ease(sm(introDraw, 0.08, 1)); }
    else { const next = Math.min(n - 1, Math.floor(shown) + 1); target = exhibits.find((e) => e.at === next); sweep = shown >= n - 1 ? 1 : sm(k, 0.28, 0.9); if (!target) sweep = 1; }
    if (target) {
      const c = target.centre.clone().add(target.root.position);
      const R = target.radius * 1.15;
      setCut(cutN, cutN.dot(c) + THREE.MathUtils.lerp(-R, R, sweep), 1);
      LOOK.uCutW.value = Math.max(0.006, target.radius * 0.012);
      const fi = exhibits.indexOf(target);
      if (fi !== shadowFor) { shadowFor = fi; stage.fitShadow(c, target.radius); stage.setAoRadius(target.radius * 0.14); }
    } else clearCut();

    labels.length = 0;
    exhibits.forEach((e) => {
      // the wing is in focus for both the title sheet and its own chapter
      const d = e.id === 'aero' && shown < 1 ? 0 : shown - e.at;
      const visible = d > -1 && d < 0.95;
      e.root.visible = visible; e.shadow.visible = visible && stage.quality === 'low'; e.catcher.visible = visible; e.pool.visible = visible;
      if (!visible) return;
      // incoming exhibits are drawn in pen first, then the section plane turns them into the object
      let draw = 1, explode = 0, lift = 0;
      if (d < 0) { const q = -d; draw = 1 - sm(q, 0.45, 0.85); }
      else { explode = sm(d, 0.1, 0.6) * 0.22; lift = sm(d, 0.15, 0.7) * 0.25; }
      if (e.id === 'aero' && shown < 0.6) draw = Math.min(draw, sm(introDraw, 0, 0.25));
      e.asm.setInk(paper, ink, accent);
      e.update(stage.reduced ? 0 : t, shown);
      e.asm.setExplode(explode);
      e.asm.draw(draw);
      e.asm.fill(1);
      // casings are drawn as see-through sections so the mechanism inside reads
      const g = GHOST[e.id];
      if (g) e.asm.parts.forEach((pt) => { const kk = g[pt.id]; if (kk !== undefined) pt.fill(kk); });
      e.root.position.y = lift;
      e.root.rotation.y = -d * 0.5 + stage.pointer.x * 0.04;
      const so = e.shadow.material as THREE.MeshBasicMaterial;
      so.color.copy(ink); so.opacity = 0.2;
      (e.catcher.material as THREE.ShadowMaterial).opacity = shadowO;
      const pm = e.pool.material as THREE.ShaderMaterial;
      (pm.uniforms.uCol.value as THREE.Color).copy(paper).offsetHSL(0, -0.02, paper.getHSL({ h: 0, s: 0, l: 0 }).l < 0.5 ? 0.07 : 0.04);
      const focus = Math.max(0, 1 - Math.abs(d) * 2.2);
      e.dims.forEach((dm) => {
        dm.setColour(ink, accent); dm.setOpacity(focus * draw);
        if (focus * draw > 0.02) {
          const p = stage.project(dm.labelAt());
          if (p) labels.push({ id: `${e.id}-${dm.id}`, text: dm.text, x: p.x, y: p.y, o: focus * draw });
        }
      });
    });
    labelFn?.(labels);
  });

  stage.start();
  build();
  return {
    stage,
    setProgress: (v: number) => { if (!Number.isFinite(v)) return; progress = THREE.MathUtils.clamp(v, 0, CHAPTERS.length - 1); stage.invalidate(); },
    /** Free screen area per chapter, measured by the page from its text layout. */
    setFrames: (f: Rect[]) => { frames = f; build(); },
    onLabels: (fn: (l: HomeLabel[]) => void) => { labelFn = fn; },
    dispose: () => { labelFn = null; clearCut(); inputEvents.forEach((ev) => window.removeEventListener(ev, onInput)); stage.dispose(); },
  };
}
