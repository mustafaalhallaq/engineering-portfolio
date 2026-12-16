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
import { PALETTES, Assembly, type Part } from '../ink';
import { buildArmV4 } from '../arm-v4';
import { buildWing, buildGearbox, buildGripper, buildEngine, buildBuilding } from '../models';
import { LOOK, LITE, setCut, clearCut } from '../look';
import { loadFea, ReportWing } from '../fea';
import { airflow } from '../airflow';
import { plate, type Plate } from '../plates';
import { bakeAO } from '../bake-ao';
import { applyBakedAO } from '../ao-file';
import { fitPoints, samplePoints, windowShift, type Rect } from '../framing';
import { contactShadow, dimension, shadowCatcher, lightPool, MOODS, type Dimension } from '../stagecraft';
import { plinth, datum, suspension, type Plinth } from '../hall';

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
  /** points the camera keeps in frame: the exhibit and the top of its plinth */
  framePts: THREE.Vector3[];
  /** how far the exhibit has receded into the sheet, 0 to 1 (shared with its light pools) */
  hz: { v: number };
  centre: THREE.Vector3;
  shadow: THREE.Mesh;
  catcher: THREE.Mesh;
  pool: THREE.Mesh;
  radius: number;
  dims: Dimension[];
  baseRot: number;
  plinth: Plinth;
  /** parts hidden while the exhibit is not in focus */
  small: Part[];
  /** further parts left out while the exhibit has receded into the sheet (a distant level of detail) */
  mid: Part[];
}

export interface HomeLabel { id: string; text: string; x: number; y: number; o: number }

const SPACING = 3.4;
/** The hall's centre aisle runs away from the viewer; exhibits stand either side of it, alternating. */
const ROW = new THREE.Vector3(0, 0, -1);
const AISLE = 1.3;
/** The wing hangs over the aisle, as aircraft do in an aerospace hall; the others stand either side. */
const hallPos = (at: number) => at === 1 ? new THREE.Vector3(0.2, 1.7, -3.4) : new THREE.Vector3(0.55 + (at % 2 === 0 ? AISLE : -AISLE), 0, -(at - 0.8) * SPACING);
/** Floor of the hall, in scene units. */
const FLOOR = -0.9;
const PLACARD: Record<string, [string, string]> = {
  aero: ['01', 'Aerospace'], rover: ['02', 'Planetary robotics'], motorsport: ['03', 'Vehicle drivetrain'],
  gripper: ['04', 'Additive manufacturing'], engine: ['05', 'Energy conversion'], bim: ['06', 'Building services'],
};

/** Fill factor for casings on the home page, so each exhibit reads as a section drawing. */
const GHOST: Record<string, Record<string, number>> = {
  motorsport: { housing: 0.16 },
  engine: { cylinder: 0.32, head: 0.7 },
};

/** Parts whose geometry is rebuilt while running keep the cheap occlusion only. */
const noBake = (m: THREE.Mesh) => /^finger/.test((m.userData.part as { id?: string } | undefined)?.id ?? '');

export async function mountAssembly(host: HTMLElement, onLost?: () => void) {
  const stage = new Stage(host, { fov: 26, onLost });
  stage.usePointer = true;
  const { scene, camera } = stage;
  const base = PALETTES.bone;
  const exhibits: Exhibit[] = [];
  const mm = 0.01;

  const add = (id: string, at: number, asm: Assembly, dir: [number, number, number], baseRot: number, update: Exhibit['update'], dims: Dimension[] = [], extra?: THREE.Object3D) => {
    const root = new THREE.Group();
    root.add(asm.root);
    if (extra) asm.root.add(extra);
    root.position.copy(hallPos(at));
    asm.root.rotation.y = baseRot;
    scene.add(root);
    asm.setMode('solid');
    dims.forEach((d) => asm.root.add(d.object));
    const pts = samplePoints(asm.root, 90);
    const box = new THREE.Box3().setFromPoints(pts);
    const centre = box.getCenter(new THREE.Vector3());
    const shadow = contactShadow(Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * 0.62, base.ink, 0.22);
    // the wing is held on a sting, so its shadow falls on the base plate below it
    const gy = id === 'aero' ? FLOOR : box.min.y;
    shadow.position.set(centre.x, gy - 0.004, centre.z);
    shadow.userData.y = gy - 0.004;
    scene.add(shadow);
    const radius = box.getBoundingSphere(new THREE.Sphere()).radius;
    const catcher = shadowCatcher(radius * 8, 0.4); catcher.position.set(centre.x, gy - 0.002, centre.z); scene.add(catcher);
    const pool = lightPool(radius * 2.2, base.paper, 0.3); pool.position.set(centre.x, gy - 0.003, centre.z); scene.add(pool);
    // light pools fade with the exhibit when it recedes into the hall
    const hz = { v: 0 };
    { const u = (pool.material as THREE.ShaderMaterial).uniforms.uStrength; stage.onFrame(() => { u.value = 0.3 * (stage.quality === 'high' || stage.quality === 'ultra' ? 0.3 : 1) * (1 - hz.v * 0.85); }); }
    const sting = id === 'aero';
    const fw = sting ? 1.0 : Math.max(0.8, Math.min(1.9, (box.max.x - box.min.x) * 0.92)), fd = sting ? 0.62 : Math.max(0.8, Math.min(1.7, (box.max.z - box.min.z) * 0.92));
    const [num, name] = PLACARD[id] ?? ['', id];
    asm.root.updateWorldMatrix(true, true);
    const toLocal = (v: THREE.Vector3) => asm.root.worldToLocal(v);
    const pl = sting
      ? suspension([new THREE.Vector3(box.min.x + (box.max.x - box.min.x) * 0.3, box.max.y - 0.02, box.min.z + (box.max.z - box.min.z) * 0.25), new THREE.Vector3(box.min.x + (box.max.x - box.min.x) * 0.3, box.max.y - 0.02, box.max.z - (box.max.z - box.min.z) * 0.25), new THREE.Vector3(box.max.x - (box.max.x - box.min.x) * 0.25, box.max.y - 0.02, centre.z)].map(toLocal), 6)
      : plinth(centre.x, centre.z, box.min.y - 0.004, FLOOR, fw, fd, num, name);
    (sting ? asm.root : scene).add(pl.group);
    // framing keeps the top of the plinth and its placard in view, so an exhibit never stands on a
    // cut-off block. Measured before the floor's light pool joins the group, and in proportion to the
    // exhibit, so a small model is not framed as if it were its whole plinth.
    const drop = Math.min(0.32, (box.max.y - box.min.y) * 0.3);
    const framePts = sting ? pts : pts.concat(samplePoints(pl.group, 40).filter((q) => q.y > box.min.y - drop));
    if (!sting) { const floorPool = lightPool(Math.max(fw, fd) * 1.5, base.paper, 0.5); floorPool.position.set(centre.x, FLOOR + 0.001, centre.z); pl.group.add(floorPool); const u = (floorPool.material as THREE.ShaderMaterial).uniforms.uStrength; stage.onFrame(() => { u.value = 0.5 * (1 - hz.v * 0.85); }); }
    // parts too small to read from the next plinth (screws, pins, LEDs) are left out of the hall view
    const ws = asm.root.getWorldScale(new THREE.Vector3()).x;
    const small = asm.parts.filter((pt) => { pt.mesh.geometry.computeBoundingSphere(); return (pt.mesh.geometry.boundingSphere?.radius ?? 1) * ws < radius * 0.05; });
    const mid = asm.parts.filter((pt) => !small.includes(pt) && (pt.mesh.geometry.boundingSphere?.radius ?? 1) * ws < radius * 0.14);
    exhibits.push({ id, asm, root, at, dir: new THREE.Vector3(...dir).normalize(), update, points: pts, framePts, centre, shadow, catcher, pool, radius, dims, baseRot, plinth: pl, small, mid, hz });
  };

  // 1 wing: the hero and the aerospace chapter share it. It is the surface of the structural
  // mesh from the report's ANSYS project; if that file cannot be fetched in time, the
  // parametric wing drawn from the report's published values stands in.
  const report = await Promise.race([
    loadFea('uav-report-geom.bin').then((f) => new ReportWing(f)),
    new Promise<null>((r) => setTimeout(() => r(null), 8000)),
  ]).catch(() => null);
  let wingAsm: Assembly;
  if (report) {
    wingAsm = new Assembly(base);
    wingAsm.add('wing', 'UAV wing and body, report mesh (ANSYS)', report.geometry, { base: '#80868e', finish: 'satin', edges: report.featureEdges });
  } else wingAsm = buildWing(base, '#80868e').asm;
  const y0 = report ? -0.012 : -0.06;
  // illustrative airflow streaks around the hero wing (labelled on the page; not CFD)
  const air = airflow({ count: stage.quality === 'low' ? 1200 : 2600 });
  const flows = new THREE.Group(); flows.add(air.object);
  wingAsm.root.add(flows);
  add('aero', 1, wingAsm, [-0.32, 0.36, 1], -0.35, (t, f) => {
    air.setOpacity(f <= 1 ? 0.08 + 0.92 * THREE.MathUtils.smoothstep(f, 0.3, 0.95) : Math.max(0, 1 - (f - 1) * 1.4)); air.setTime(stage.reduced ? 0 : t);
    // in the hall the wing turns its planform to the aisle; it swings round as the camera walks in
    const hallRot = -0.9;
    const kw = THREE.MathUtils.smoothstep(f, 0.15, 0.95), tilt = 0.6;
    wingAsm.root.rotation.y = THREE.MathUtils.lerp(hallRot, -0.35, kw) + Math.sin(t * 0.25) * 0.05;
    // hung nose-down and banked a little, so the planform faces the visitor walking in
    wingAsm.root.rotation.z = -tilt * (1 - kw); wingAsm.root.rotation.x = 0.12 * (1 - kw);
  }, report ? [
    dimension(new THREE.Vector3(0.1062, 0.0, 0.45), new THREE.Vector3(0.5516, 0.0, 0.45), 'root', 'Wing chord 445.40 mm', new THREE.Vector3(0, -1, 0)),
    dimension(new THREE.Vector3(-0.2204, y0 - 0.05, 0), new THREE.Vector3(0.6704, y0 - 0.05, 0), 'body', 'Body chord 890.79 mm', new THREE.Vector3(0, -1, 0)),
  ] : [
    dimension(new THREE.Vector3(0, -0.06, 0.07), new THREE.Vector3(0.4454, -0.06, 0.07), 'root', 'Root chord 445.40 mm', new THREE.Vector3(0, -1, 0)),
    dimension(new THREE.Vector3(-0.22, -0.09, 0), new THREE.Vector3(0.6708, -0.09, 0), 'body', 'Body chord 890.79 mm', new THREE.Vector3(0, -1, 0)),
  ]);

  // 2 robotic arm (illustrative proportions)
  const arm = buildArmV4(base, { deck: true });
  arm.setJoints([0.5, -0.5, -1.2, -0.5, 0, 0.5]);
  // a sample pick-and-place loop solved with the arm's own inverse kinematics (illustrative)
  const rockGeo = new THREE.DodecahedronGeometry(0.075, 1);
  { const pa = rockGeo.attributes.position as THREE.BufferAttribute; for (let i = 0; i < pa.count; i++) { const k = 1 + 0.18 * Math.sin(pa.getX(i) * 41 + pa.getY(i) * 23) * Math.cos(pa.getZ(i) * 37); pa.setXYZ(i, pa.getX(i) * k, pa.getY(i) * k * 0.8, pa.getZ(i) * k); } rockGeo.computeVertexNormals(); }
  const rock = new THREE.Mesh(rockGeo, arm.asm.material('#8a5a44', { finish: 'regolith' }));
  rock.castShadow = true; arm.asm.root.add(rock);
  const spots = [new THREE.Vector3(0.78, 0, 0.32), new THREE.Vector3(0.42, 0, -0.72)];
  const solve = (p: THREE.Vector3, y: number) => arm.ik(p.clone().setY(y)) ?? arm.ik(p.clone().setY(y), Math.PI / 3);
  const poses = spots.map((p) => ({ above: solve(p, 0.48), grab: solve(p, 0.115) }));
  const stow = [0.1, -0.35, -1.5, -0.7, 0, 0.6];
  const qa = [0, 0, 0, 0, 0, 0];
  const lerpQ = (a: number[], b: number[], k: number) => { const e = k * k * (3 - 2 * k); for (let i = 0; i < 6; i++) qa[i] = a[i] + (b[i] - a[i]) * e; return qa; };
  const withGrip = (q: number[] | null, g: number) => { const c = (q ?? stow).slice(); c[5] = g; return c; };
  const rockLocal = new THREE.Vector3();
  add('rover', 2, arm.asm, [0.35, 0.3, 1], 0.4, (t) => {
    const T = 10, cyc = Math.floor(t / T), u = t - cyc * T;
    const from = poses[cyc % 2], to = poses[(cyc + 1) % 2], src = spots[cyc % 2], dst = spots[(cyc + 1) % 2];
    const O = 0.9, C = 0.1;
    const keys: [number, number[]][] = [
      [0, withGrip(stow, O)], [1.4, withGrip(from.above, O)], [2.4, withGrip(from.grab, O)], [2.9, withGrip(from.grab, C)],
      [3.9, withGrip(from.above, C)], [5.6, withGrip(to.above, C)], [6.6, withGrip(to.grab, C)], [7.1, withGrip(to.grab, O)],
      [8.1, withGrip(to.above, O)], [T, withGrip(stow, O)],
    ];
    let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
    const [ta, qa0] = keys[i], [tb, qb] = keys[i + 1];
    arm.setJoints(lerpQ(qa0, qb, THREE.MathUtils.clamp((u - ta) / (tb - ta), 0, 1)).slice());
    // the sample rides in the jaws between grab and release, otherwise it rests on the ground
    if (u > 2.9 && u < 7.1) { arm.asm.root.updateWorldMatrix(true, true); rockLocal.copy(arm.tcp()); arm.asm.root.worldToLocal(rockLocal); rock.position.copy(rockLocal).add(new THREE.Vector3(0, -0.06, 0)); }
    else rock.position.copy(u <= 2.9 ? src : dst).setY(0.06);
  });

  // 3 gear train, the report's tooth counts and centre distances
  const gb = buildGearbox(base, false);
  gb.asm.root.scale.setScalar(2.3);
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
  add('bim', 6, bd.asm, [0.75, 0.42, 1], -0.55, () => undefined);

  // evidence plates: the project's own figures and solver exports, hung beside each object
  const PLATES: Record<string, Plate> = {
    aero: plate({ src: 'morphing-uav-wing/fluent-pressure-pathlines-800', video: 'morphing-uav-wing/fluent-pressure-pathlines.mp4', aspect: 800 / 487, width: 1, caption: 'ANSYS Fluent: pathlines coloured by static pressure, from the report' }),
    motorsport: plate({ src: 'rc-car/drawing-gearbox-800', aspect: 800 / 583, width: 1, caption: 'Gearbox housing drawing, from the report' }),
    gripper: plate({ src: 'adaptive-gripper/finger-strain-800', aspect: 800 / 324, width: 1, caption: 'ANSYS: equivalent elastic strain of the TPU finger' }),
    engine: plate({ src: 'compressed-air-engine/torque-angle-chart-800', aspect: 800 / 398, width: 1, caption: 'Crank torque against crank angle at 2, 4 and 6 bar, from the report' }),
  };
  Object.values(PLATES).forEach((pl) => { pl.object.visible = false; scene.add(pl.object); });
  const mobilePlates = () => stage.width < 700;
  // the gripper fills its side of the screen, so its plate hangs high on the text side instead
  const PLATE_AT: Record<string, { x: number; y: number }> = { gripper: { x: 1.0, y: 0.85 }, motorsport: { x: 0.45, y: 0.8 }, engine: { x: 0.62, y: 0.78 }, aero: { x: 0.35, y: 0.45 } };

  // the drawing-office floor: a faint sheet grid running under the whole gallery
  const floor = new THREE.GridHelper(SPACING * 9, 9 * 16, base.ink, base.ink);
  const fmat = floor.material as THREE.LineBasicMaterial; fmat.transparent = true; fmat.opacity = 0.05; fmat.depthWrite = false;
  floor.position.set(0, FLOOR, -SPACING * 2.5);
  scene.add(floor);
  const line = datum(ROW, -SPACING * 0.9, SPACING * 6.2, FLOOR + 0.002, 0, exhibits.map((e) => e.centre.dot(ROW)));
  scene.add(line.group);
  let hover = '';
  const hoverK = new Map<string, number>();

  /* ---- atmosphere: dust motes drifting through the light and a soft overhead shaft ---- */
  const dustN = stage.quality === 'low' ? 0 : 700;
  const dustGeo = new THREE.BufferGeometry();
  const dp = new Float32Array(dustN * 3); for (let i = 0; i < dustN; i++) { const a = (Math.random() - 0.1) * SPACING * 8, b = (Math.random() - 0.5) * 6; dp[i * 3] = ROW.x * a - ROW.z * b; dp[i * 3 + 1] = Math.random() * 4 - 1; dp[i * 3 + 2] = ROW.z * a + ROW.x * b; }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dustMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uCol: { value: new THREE.Color('#ffffff') }, uO: { value: 0.5 }, uPx: { value: stage.pixelRatio } },
    vertexShader: `uniform float uTime, uPx; varying float vA; void main(){ vec3 p = position; float s = fract(sin(dot(p.xz, vec2(12.9, 78.2))) * 437.5);
      p.y += sin(uTime * 0.13 + s * 6.28) * 0.18; p.x += sin(uTime * 0.07 + s * 3.1) * 0.25;
      vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; float d = -mv.z;
      gl_PointSize = uPx * (1.2 + 2.4 * s) * clamp(6.0 / d, 0.4, 3.0); vA = (0.25 + 0.75 * s) * smoothstep(0.6, 2.5, d) * (1.0 - smoothstep(9.0, 16.0, d)); }`,
    fragmentShader: `uniform vec3 uCol; uniform float uO; varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(c)); gl_FragColor = vec4(uCol, a * vA * uO); }`,
  });
  const dust = new THREE.Points(dustGeo, dustMat); dust.frustumCulled = false; if (dustN) scene.add(dust);
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCol: { value: new THREE.Color('#ffffff') }, uO: { value: 0.12 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uCol; uniform float uO; varying vec2 vUv; void main(){ float edge = sin(vUv.x * 3.14159); float fall = pow(vUv.y, 1.6); gl_FragColor = vec4(uCol, edge * edge * fall * uO); }',
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.6, 6, 40, 1, true), shaftMat);
  shaft.visible = stage.quality !== 'low'; scene.add(shaft);

  /* ---- framing: one camera station per chapter, fitted to that chapter's free area ---- */
  let frames: Rect[] = CHAPTERS.map(() => ({ top: 80, right: 40, bottom: 60, left: 520 }));
  let rail: { pos: THREE.Vector3; look: THREE.Vector3; shift: { x: number; y: number } }[] = [];
  let posCurve: THREE.CatmullRomCurve3 | null = null, lookCurve: THREE.CatmullRomCurve3 | null = null;

  const build = () => {
    const W = stage.width, H = stage.height;
    exhibits.forEach((e) => { e.asm.setExplode(0); });
    rail = CHAPTERS.map((c, i) => {
      const f = frames[i] ?? frames[0];
      const sh = windowShift(W, H, f);
      if (c.id === 'index') {
        const last = rail[i - 1] ?? { pos: new THREE.Vector3(), look: new THREE.Vector3(), shift: sh };
        return { pos: last.pos.clone().addScaledVector(ROW, SPACING * 0.9).add(new THREE.Vector3(0, 1.2, 1.5)), look: last.look.clone().addScaledVector(ROW, SPACING * 0.9), shift: sh };
      }
      if (c.id === 'intro') {
        // The establishing shot: the wing hung in the free part of the sheet, the rest of the hall
        // receding behind it into the sheet's colour, so the first exhibit has the frame to itself.
        stage.setShift(sh.x, sh.y);
        const wing = exhibits.find((x) => x.id === 'aero')!;
        // [dx, dy, dz, size]: direction from the wing to the camera, and how much room it keeps
        const P = (W < H ? [0.05, 0.14, 1, 1.08] : [0.06, 0.1, 1, 1.05]);
        const dir = new THREE.Vector3(P[0], P[1], P[2]).normalize();
        // fit the wing as it hangs on the title sheet (turned and banked), not in its rest pose
        wing.update(0, 0);
        // the wing's own surfaces only: the hanger wires run up out of the frame by design
        const hung = wing.asm.parts.flatMap((pt) => samplePoints(pt.mesh, 90));
        wing.update(0, 1);
        // aimed at the middle of the hung wing, so it sits centred in its window
        const mid = new THREE.Box3().setFromPoints(hung).getCenter(new THREE.Vector3());
        const dist = fitPoints(camera, W, H, hung, mid, dir, f, W < 700 ? 10 : 28, P[3]);
        return { pos: mid.clone().addScaledVector(dir, dist), look: mid, shift: sh };
      }
      const e = exhibits.find((x) => x.at === i)!;
      const dir = e.dir;
      const centre = e.centre;
      stage.setShift(sh.x, sh.y);
      // the opening shot is framed tighter so the wing fills its side of the screen
      // a margin of free sheet around every exhibit, wider on large screens
      const d = fitPoints(camera, W, H, e.framePts, centre, dir, f, W < 700 ? 12 : 34, 1.05);
      return { pos: centre.clone().addScaledVector(dir, d), look: centre, shift: sh };
    });
    // hang each plate behind and to the side of its object, turned to face its station
    exhibits.forEach((e) => {
      const pl = PLATES[e.id]; const st = rail[e.at]; if (!pl || !st) return;
      const c = e.centre.clone(); // already in world space
      const fwd = c.clone().sub(st.pos).normalize();
      const right = fwd.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
      const R = e.radius, small = mobilePlates();
      // on the side away from the text column, set back and raised like a print on the cell wall
      const fr = frames[e.at] ?? frames[0], away = fr.left >= fr.right ? 1 : -1;
      const tune = PLATE_AT[e.id] ?? { x: 0.35 * away, y: 0.55 };
      const at = c.clone().addScaledVector(fwd, R * (small ? 1.6 : 1.5)).addScaledVector(right, small ? 0 : tune.x * R).add(new THREE.Vector3(0, small ? R * 1.1 : R * tune.y, 0));
      pl.object.position.copy(at);
      pl.object.scale.setScalar(R * (small ? 1.5 : 0.85));
      pl.object.lookAt(st.pos);
      pl.object.updateMatrixWorld(true);
    });
    // Between two stations the camera cranes up and back, like a jib move, instead of
    // sliding straight along the gallery. Mid points sit at odd indices of the curve.
    const pos: THREE.Vector3[] = [], look: THREE.Vector3[] = [];
    rail.forEach((r, i) => {
      pos.push(r.pos); look.push(r.look);
      const nx = rail[i + 1]; if (!nx) return;
      const mid = r.pos.clone().lerp(nx.pos, 0.5);
      const away = mid.clone().sub(r.look.clone().lerp(nx.look, 0.5)).setY(0).normalize();
      const lift = i === 0 ? 0.25 : Math.min(2.2, r.pos.distanceTo(nx.pos) * 0.16);
      pos.push(mid.add(new THREE.Vector3(0, lift, 0)).addScaledVector(away, lift * 0.8));
      look.push(r.look.clone().lerp(nx.look, 0.5));
    });
    posCurve = new THREE.CatmullRomCurve3(pos, false, 'centripetal');
    lookCurve = new THREE.CatmullRomCurve3(look, false, 'centripetal');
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
  const focus0 = (d: number) => Math.max(0, 1 - Math.abs(d) * 2.2);

  // Stop drawing once the scene has settled and nobody has touched the page for a while;
  // any pointer, key, wheel, touch or scroll picks it up again on the next frame.
  const SETTLE_AFTER = 3500;
  let lastInput = performance.now();
  const onInput = () => { const was = stage.idle; lastInput = performance.now(); if (was) { stage.idle = false; stage.invalidate(); } };
  const inputEvents = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'scroll', 'touchstart', 'resize'] as const;
  inputEvents.forEach((ev) => window.addEventListener(ev, onInput, { passive: true }));

  // The section plane: ahead of it an exhibit is still a drawing, behind it the made object.
  const cutN = new THREE.Vector3(1, 0.22, 0.32).normalize();
  // on the title sheet the plane travels down the aisle instead
  const hallN = new THREE.Vector3(0.18, 0.2, -1).normalize();
  const cutTmp = new THREE.Vector3();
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

  // Leaving for an environment (the sheet transition's exit phase): the exhibit in view runs back
  // into its drawing, the same move every environment makes on the way out.
  const root = document.documentElement;
  let exitT = -1;
  let lastWall = 0;
  stage.onFrame(({ t, dt }) => {
    if (!posCurve || !lookCurve || rail.length !== CHAPTERS.length) return;
    const sheet = root.dataset.sheet;
    if (exitT < 0 && sheet === 'exit' && !stage.reduced && !LITE.on) exitT = 0;
    else if (exitT >= 0 && !sheet) exitT = -1;
    if (exitT >= 0) exitT = Math.min(1, exitT + dt / 0.5);
    stage.idle = exitT < 0 && shown === progress && introDraw >= 1 && performance.now() - lastInput > SETTLE_AFTER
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
    // opening shot: the camera starts wide and low and settles in as the drawing resolves
    if (shown < 1 && !stage.reduced) {
      const k0 = 1 - ease(Math.min(1, introDraw)), w = (1 - shown) * k0;
      const lk = lookCurve.getPoint(u);
      camera.position.sub(lk).applyAxisAngle(new THREE.Vector3(0, 1, 0), w * 0.12).multiplyScalar(1 + w * 0.12).add(lk).add(offset.set(0, -w * 0.2, 0));
    }
    camera.lookAt(lookCurve.getPoint(u));

    // colour and light of the environment we are in, blended between neighbours
    const a = PALETTES[CHAPTERS[i0].palette], b = PALETTES[CHAPTERS[i0 + 1].palette];
    const kc = sm(k, 0.4, 0.6); // no muddy mid-tones: the sheet changes colour quickly, at mid-travel
    paper.copy(ca.set(a.paper).lerp(cb.set(b.paper), kc));
    ink.copy(ca.set(a.ink).lerp(cb.set(b.ink), kc));
    accent.copy(ca.set(a.accent).lerp(cb.set(b.accent), kc));
    fmat.color.copy(ink);
    line.setColours(ink, accent, 1 - sm(shown, 0.35, 0.95) * 0.94);
    const shadowO = mixMood(MOODS[CHAPTERS[i0].palette] ?? MOODS.bone, MOODS[CHAPTERS[i0 + 1].palette] ?? MOODS.bone, kc);

    // section plane position: sweeps through the next exhibit as the camera arrives
    // the opening reveal runs on wall-clock time, so a slow device does not stretch it out
    const nowMs = performance.now(), wall = lastWall ? Math.min(0.25, (nowMs - lastWall) / 1000) : 0; lastWall = nowMs;
    introDraw = Math.min(1, introDraw + (dt === 0 ? 0 : wall) * 0.22);
    stage.settling = introDraw < 1 || exitT >= 0;
    let target: Exhibit | undefined, sweep = 1;
    if (shown <= 1) { target = exhibits.find((e) => e.id === 'aero'); sweep = ease(sm(introDraw, 0.04, 1)); }
    else { const next = Math.min(n - 1, Math.floor(shown) + 1); target = exhibits.find((e) => e.at === next); sweep = shown >= n - 1 ? 1 : sm(k, 0.28, 0.9); if (!target) sweep = 1; }
    if (exitT >= 0) {
      const here = Math.round(shown);
      target = here <= 1 ? exhibits.find((e) => e.id === 'aero') : exhibits.find((e) => e.at === here) ?? target;
      sweep = 1 - (1 - Math.pow(1 - exitT, 2.2));
    }
    if (target) {
      const c = target.centre.clone(); c.y += target.root.position.y - hallPos(target.at).y; // centre is sampled in world space, at rest
      const R = target.radius * 1.15;
      // on the title sheet the section plane carries on down the whole hall, so the drawings
      // become objects one after another, wing first
      const far = shown < 1 && exitT < 0 ? (1 - sm(shown, 0.3, 0.9)) * SPACING * 6.4 : 0;
      // between chapters the plane travels from the exhibit being left towards the next one, so the
      // exhibit in view is always on the finished side, whichever aisle each one stands in
      let n = far > 0 ? hallN : cutN;
      const prev = exitT < 0 && shown > 1 ? exhibits.find((e) => e.at === target!.at - 1) : undefined;
      if (prev && far === 0) {
        n = cutTmp.copy(target.centre).sub(prev.centre).setY(0).normalize();
        n.y = 0.2; n.normalize();
      }
      setCut(n, n.dot(c) + THREE.MathUtils.lerp(-R, R + far, sweep), 1);
      LOOK.uCutW.value = Math.max(0.006, target.radius * 0.012);
      const fi = exhibits.indexOf(target);
      if (fi !== shadowFor) { shadowFor = fi; stage.fitShadow(c, target.radius, target.catcher.position.y); stage.setAoRadius(target.radius * 0.14); }
    } else clearCut();

    dustMat.uniforms.uTime.value = t; dustMat.uniforms.uPx.value = stage.pixelRatio;
    const darkSheet = paper.getHSL({ h: 0, s: 0, l: 0 }).l < 0.4;
    (dustMat.uniforms.uCol.value as THREE.Color).copy(darkSheet ? ca.set('#ffe9d6') : ca.set('#ffffff'));
    dustMat.uniforms.uO.value = darkSheet ? 0.55 : 0.12;
    if (exitT >= 0) {
      const here = Math.round(shown);
      target = here <= 1 ? exhibits.find((e) => e.id === 'aero') : exhibits.find((e) => e.at === here) ?? target;
      sweep = 1 - (1 - Math.pow(1 - exitT, 2.2));
    }
    if (target) {
      const c = target.centre.clone(); c.y += target.root.position.y - hallPos(target.at).y; // centre is sampled in world space, at rest
      shaft.position.set(c.x - 0.3, c.y + 3.0, c.z - 0.6); shaft.rotation.z = 0.16;
      shaftMat.uniforms.uO.value = darkSheet ? 0.1 : 0.03;
      (shaftMat.uniforms.uCol.value as THREE.Color).copy(L.key.color);
    }

    labels.length = 0;
    exhibits.forEach((e) => {
      // the wing is in focus for both the title sheet and its own chapter
      const d = e.id === 'aero' && shown < 1 ? 0 : shown - e.at;
      // in the hall (title sheet) every exhibit stands on its plinth; they clear as the camera walks in
      const hall = e.id === 'aero' ? 0 : 1 - sm(shown, 0.05, 0.8);
      const visible = (d > -1 && d < 0.95) || hall > 0.01;
      e.plinth.group.visible = visible;
      e.root.visible = visible; e.shadow.visible = visible && (stage.quality === 'low' || hall > 0.01); e.pool.visible = visible;
      // the key light's shadow map is fitted to the exhibit in focus, so only its catcher can receive
      // a shadow; the others (large transparent floor planes) would cost fill rate and show nothing
      e.catcher.visible = visible && e === target && stage.quality !== 'low';
      if (!visible) return;
      const near = Math.abs(d) < 0.6;
      e.small.forEach((pt) => { pt.group.visible = near; });
      // incoming exhibits are drawn in pen first, then the section plane turns them into the object
      let draw = 1, explode = 0, lift = 0;
      if (d < 0) { const q = -d; draw = Math.max(1 - sm(q, 0.45, 0.85), hall); }
      else { explode = sm(d, 0.1, 0.6) * 0.22; lift = sm(d, 0.15, 0.7) * 0.25; }
      if (shown < 0.6) draw = Math.min(draw, sm(introDraw, e.id === 'aero' ? 0 : 0.1 + e.at * 0.05, e.id === 'aero' ? 0.25 : 0.4 + e.at * 0.06));
      const hk = hoverK.get(e.id) ?? 0, ht = hover === e.id ? 1 : 0;
      const hn = stage.reduced ? ht : hk + (ht - hk) * Math.min(1, dt * 8); hoverK.set(e.id, hn);
      if (Math.abs(ht - hn) > 1e-3) stage.invalidate();
      e.plinth.setHighlight(hn);
      // further down the hall an exhibit recedes into the sheet, so the one in focus has the frame to itself
      const dh = e.id === 'aero' && shown < 1 ? 0 : Math.abs(d);
      const haze = Math.max(e.id === 'aero' ? 0 : hall * Math.min(0.9, 0.78 + 0.03 * (e.at - 2)), sm(dh, 0.35, 1.0) * 0.6);
      e.plinth.setColours(paper, ink, accent, e.id === 'aero' ? 1 - sm(shown, 0.25, 0.85) : focus0(d), haze);
      e.asm.setInk(paper, ink, accent);
      e.asm.parts.forEach((pt) => { pt.material.uniforms.uHaze.value = haze; if (haze > 0) pt.edgeMaterial.color.lerp(paper, Math.min(1, haze * 1.15)); });
      e.hz.v = haze;
      e.update(stage.reduced ? 0 : t, shown);
      e.asm.setExplode(explode);
      // the exhibit being left is lowered into its plinth by a falling section line before the
      // camera walks past it, so it never fills the frame on the way to the next plinth. It uses
      // the clip plane, not opacity: toggling transparency would compile new shader variants mid-scroll
      const leave = d > 0 && exitT < 0 ? 1 - sm(d, 0.1, 0.4) : 1;
      e.root.visible = leave > 0.01;
      e.asm.draw(Math.min(draw, 0.15 + 0.85 * leave) * (leave > 0.01 ? 1 : 0));
      e.asm.fill(1);
      const clipTop = e.centre.y + e.radius * 1.1 + lift, clipLow = e.centre.y - e.radius * 1.1;
      const clipY = leave >= 1 ? 1e6 : THREE.MathUtils.lerp(clipLow, clipTop, leave);
      e.asm.parts.forEach((pt) => { pt.material.uniforms.uClipY.value = clipY; });
      // casings are drawn as see-through sections so the mechanism inside reads
      const g = GHOST[e.id];
      if (g) e.asm.parts.forEach((pt) => { const kk = g[pt.id]; if (kk !== undefined) pt.fill(kk); });
      // Distant level of detail. An exhibit that has receded into the sheet keeps only its large
      // parts, and once its pen lines have faded into the paper they are not drawn at all. On the
      // title sheet this removes most of the hall's triangles and line segments at no visible cost.
      e.mid.forEach((pt) => { pt.group.visible = haze < 0.55; });
      const inked = haze < 0.8;
      e.asm.parts.forEach((pt) => { pt.edges.visible = inked; });
      e.root.position.y = hallPos(e.at).y + lift;
      e.root.rotation.y = -d * 0.5 + stage.pointer.x * 0.04;
      const so = e.shadow.material as THREE.MeshBasicMaterial;
      so.color.copy(ink); so.opacity = 0.2 * (1 - e.hz.v * 0.7);
      (e.catcher.material as THREE.ShadowMaterial).opacity = shadowO;
      const pm = e.pool.material as THREE.ShaderMaterial;
      (pm.uniforms.uCol.value as THREE.Color).copy(paper).offsetHSL(0, -0.02, paper.getHSL({ h: 0, s: 0, l: 0 }).l < 0.5 ? 0.07 : 0.04);
      // the wing hangs over the title sheet too, but its dimensions belong to its own chapter
      const dp = e.id === 'aero' ? shown - 1 : d;
      const focus = Math.max(0, 1 - Math.abs(dp) * 2.2);
      const pl = PLATES[e.id];
      if (pl) {
        // phones have no free area beside the object, so the plates stay in the project pages there
        const po = mobilePlates() ? 0 : Math.max(0, 1 - Math.abs(dp) * 2.6) * draw;
        if (po > 0 || (!mobilePlates() && dp > -1.2 && dp < 1)) pl.load(stage.quality === 'high' || stage.quality === 'ultra');
        pl.setOpacity(po, ink); pl.setPlaying(po > 0.05 && !stage.reduced);
        if (po > 0.05) {
          const p = stage.project(pl.captionAt());
          if (p) labels.push({ id: `plate-${e.id}`, text: pl.caption, x: p.x, y: p.y, o: po });
        }
      }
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
  // baked crevice shading, one exhibit per idle slot, hero first
  // The Blender bake (public/models/v5) is used where it matches the model; anything it does not
  // cover falls back to the runtime voxel bake, which is skipped on the lightest tier.
  // Both give a material a new shader and the runtime bake is a long task, so each step waits
  // until nobody is using the page (stage.idle) and the new shaders compile in the background:
  // applied mid-scroll, they cost a 50 to 75 ms stall on the laptop's Intel GPU.
  let aoStopped = false;
  {
    const AO_FOR: Record<string, string[]> = { aero: ['wing-report', 'wing'], rover: ['arm'], motorsport: ['gearbox'], gripper: ['gripper'], engine: ['engine'], bim: ['building'] };
    const queue = exhibits.slice();
    const quiet = () => new Promise<void>((res) => { const go = () => { if (aoStopped) return; if (stage.idle) res(); else window.setTimeout(go, 400); }; go(); });
    const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const bakeQuietly = (root: THREE.Object3D, skip: (m: THREE.Mesh) => boolean, then: () => void) => {
      const run = () => {
        if (aoStopped) return;
        if (!stage.idle) { quiet().then(schedule); return; }
        try { bakeAO(root, { skip }); } catch { /* best effort: the exhibit simply keeps the cheap occlusion */ }
        then();
      };
      const schedule = () => { if (ric) ric(run, { timeout: 2500 }); else window.setTimeout(run, 200); };
      quiet().then(schedule);
    };
    const next = () => {
      const e = queue.shift(); if (!e || aoStopped) return;
      applyBakedAO(e.asm.root, AO_FOR[e.id] ?? [], noBake, undefined, quiet).catch(() => new Set<THREE.Mesh>()).then((done) => {
        if (aoStopped) return;
        if (done.size) stage.rewarm(); else stage.invalidate();
        if (LITE.on) { next(); return; }
        bakeQuietly(e.asm.root, (m) => noBake(m) || done.has(m), () => { stage.rewarm(); next(); });
      });
    };
    next();
  }
  return {
    stage,
    setProgress: (v: number) => { if (!Number.isFinite(v)) return; progress = THREE.MathUtils.clamp(v, 0, CHAPTERS.length - 1); stage.invalidate(); },
    /** Free screen area per chapter, measured by the page from its text layout. */
    setFrames: (f: Rect[]) => { frames = f; build(); },
    onLabels: (fn: (l: HomeLabel[]) => void) => { labelFn = fn; },
    /** Name an exhibit (from the hero index) so its plinth lights up in the hall. */
    setHover: (id: string) => { hover = id; lastInput = performance.now(); stage.idle = false; stage.invalidate(); },
    dispose: () => { aoStopped = true; labelFn = null; Object.values(PLATES).forEach((pl) => pl.dispose()); clearCut(); inputEvents.forEach((ev) => window.removeEventListener(ev, onInput)); stage.dispose(); },
  };
}
