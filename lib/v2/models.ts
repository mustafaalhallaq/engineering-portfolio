/**
 * Models of the portfolio projects, built from published values only.
 * Each builder returns an Assembly plus the handles its scene animates.
 *
 *  - wing:     NACA 4412 sections, root chord 445.40 mm, tip plane 1500 mm, body chord 890.79 mm (report).
 *              Tip chord, sweep and winglets are approximated from the published CAD views.
 *  - gearbox:  module 1 spur gears 18/34 and 18/30, centre distances 26 and 24 mm,
 *              housing 78.5 x 47 x 35 mm, 65 mm wheels (machine design report and drawing).
 *  - engine:   bore 50.33 mm, piston 50 mm, crank radius 15 mm, rod 66.67 mm (September report).
 *  - arm:      ILLUSTRATIVE. Generic proportions, not the HTU team design.
 *  - gripper:  ILLUSTRATIVE fin-ray fingers and housing following the report's description.
 *  - building: ILLUSTRATIVE generic building, no project information.
 */
import * as THREE from 'three';
import { Assembly, Palette } from './ink';
import { LITE } from './look';
import { ductFlanges, trapeze, pipeFittings, valve, diffuser, sprinkler, trayRungs, mergeAll } from './bim-detail';
import { ballBearing, capScrew, screwsAt, screwCircle, hexBolt, hexNut, plate, pcb, batteryPack, canMotor, spring, gauge, hose, merge as mergeP } from './parts';
import { loftAirfoil, sectionPoint, type LoftSection, treadTyre, circleEdges, joinLines, ringY, rimGeometry, gearGeometry, rod, roundedBox, lathe, pipe, duct, finger, mergeGeometries, boltCircle, actuator, tubeEnd, cable } from './geometry';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/* ------------------------------------------------------------------ wing */
export interface WingModel {
  asm: Assembly;
  /** Deform the wings: bending (m at tip), twist (rad at tip). */
  deform: (bend: number, twist: number, torsionMode?: number) => void;
  anchors: Record<string, THREE.Vector3>;
  span: number;
}

export function buildWing(palette: Palette, base = palette.paper): WingModel {
  const asm = new Assembly(palette);
  const S = 1; // metres
  const rootChord = 0.4454, tipChord = 0.27, span = 1.5, sweep = 0.62, dihedral = 0.05;
  const half = 0.05;
  const body = loftAirfoil('4412', [
    { z: -half * 1.25, chord: 0.8908 * 0.94, x: -0.22 + 0.8908 * 0.03, y: 0, thick: 0.55 },
    { z: -half, chord: 0.8908, x: -0.22, y: 0 },
    { z: 0, chord: 0.8908, x: -0.22, y: 0.0, thick: 1.08 },
    { z: half, chord: 0.8908, x: -0.22, y: 0 },
    { z: half * 1.25, chord: 0.8908 * 0.94, x: -0.22 + 0.8908 * 0.03, y: 0, thick: 0.55 },
  ], 140);
  asm.add('body', 'Central body', body, { base, explode: V(0, 0.25, 0) });
  // fine loft: 48 stations root to tip, then a rounded tip that closes over 7 stations
  const nSec = 48;
  const station = (k: number) => ({ chord: rootChord + (tipChord - rootChord) * k, x: sweep * k, y: dihedral * k });
  const wingSecs = (side: number) => {
    const out: LoftSection[] = Array.from({ length: nSec + 1 }, (_, i) => { const k = i / nSec; return { z: side * (half + k * span), ...station(k) }; });
    const tip = station(1), r = 0.022;
    for (let j = 1; j <= 7; j++) {
      const a = (j / 7) * (Math.PI / 2) * 0.96;
      out.push({ z: side * (half + span + r * Math.sin(a)), chord: tip.chord * (1 - 0.06 * (1 - Math.cos(a))), x: tip.x + tip.chord * 0.03 * (1 - Math.cos(a)), y: tip.y, thick: Math.cos(a) });
    }
    return out;
  };
  const right = asm.add('wing-r', 'Right wing', loftAirfoil('4412', wingSecs(1), 120), { base, explode: V(0.15, 0, 0.55) });
  const left = asm.add('wing-l', 'Left wing', loftAirfoil('4412', wingSecs(-1).reverse(), 120), { base, explode: V(0.15, 0, -0.55) });
  // winglets: a fine loft along z, rounded at the top, then rotated upright
  const wlSecs: LoftSection[] = Array.from({ length: 13 }, (_, i) => { const k = i / 12; return { z: 0.16 * k, chord: tipChord * (1 - 0.38 * k), x: 0.12 * k, y: 0 }; });
  for (let j = 1; j <= 5; j++) { const a = (j / 5) * (Math.PI / 2) * 0.95; wlSecs.push({ z: 0.16 + 0.012 * Math.sin(a), chord: tipChord * 0.62, x: 0.12 + 0.006 * (1 - Math.cos(a)), y: 0, thick: Math.cos(a) }); }
  const wl = loftAirfoil('0010', wlSecs, 72);
  const wlR = wl.clone(); wlR.rotateX(-Math.PI / 2); wlR.translate(sweep, dihedral, half + span);
  const wlL = wl.clone(); wlL.rotateX(-Math.PI / 2); wlL.translate(sweep, dihedral, -(half + span));
  asm.add('winglet-r', 'Winglet', wlR, { base, explode: V(0.2, 0.25, 0.8) });
  asm.add('winglet-l', 'Winglet', wlL, { base, explode: V(0.2, 0.25, -0.8) });
  const finSecs: LoftSection[] = Array.from({ length: 11 }, (_, i) => { const k = i / 10; return { z: 0.22 * k, chord: 0.3 - 0.14 * k, x: 0.2 * k, y: 0 }; });
  for (let j = 1; j <= 5; j++) { const a = (j / 5) * (Math.PI / 2) * 0.95; finSecs.push({ z: 0.22 + 0.01 * Math.sin(a), chord: 0.16, x: 0.2 + 0.005 * (1 - Math.cos(a)), y: 0, thick: Math.cos(a) }); }
  const fin = loftAirfoil('0010', finSecs, 72);
  fin.rotateX(-Math.PI / 2); fin.translate(0.38, 0.04, 0);
  asm.add('fin', 'Fin', fin, { base, explode: V(0.1, 0.45, 0) });

  // Panel lines: an illustrative elevon hinge at 75 % chord over the outer span and its side
  // edges, drawn on both surfaces. They read as surface detail and are hidden while the wing deforms.
  const panelPts: number[] = [];
  const addPanel = (side: number) => {
    const k0 = 0.3, k1 = 0.94, steps = 24;
    for (const upper of [true, false]) {
      for (let i = 0; i < steps; i++) {
        const ka = k0 + ((k1 - k0) * i) / steps, kb = k0 + ((k1 - k0) * (i + 1)) / steps;
        const a = sectionPoint('4412', { z: side * (half + ka * span), ...station(ka) }, 0.75, upper);
        const b = sectionPoint('4412', { z: side * (half + kb * span), ...station(kb) }, 0.75, upper);
        panelPts.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
      for (const k of [k0, k1]) {
        for (let j = 0; j < 8; j++) {
          const xa = 0.75 + 0.25 * (j / 8), xb = 0.75 + 0.25 * ((j + 1) / 8);
          const a = sectionPoint('4412', { z: side * (half + k * span), ...station(k) }, xa, upper);
          const b = sectionPoint('4412', { z: side * (half + k * span), ...station(k) }, Math.min(0.999, xb), upper);
          panelPts.push(a.x, a.y, a.z, b.x, b.y, b.z);
        }
      }
    }
  };
  addPanel(1); addPanel(-1);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(panelPts, 3));
  const panels = new THREE.LineSegments(pg, new THREE.LineBasicMaterial({ color: palette.ink, transparent: true, opacity: 0.45, depthWrite: false }));
  panels.name = 'panel-lines';
  asm.root.add(panels);
  asm.root.scale.setScalar(S);

  const baseR = (right.mesh.geometry.attributes.position.array as Float32Array).slice();
  const baseL = (left.mesh.geometry.attributes.position.array as Float32Array).slice();
  const wlRBase = (asm.find('winglet-r')!.mesh.geometry.attributes.position.array as Float32Array).slice();
  const wlLBase = (asm.find('winglet-l')!.mesh.geometry.attributes.position.array as Float32Array).slice();

  const bendAt = (zAbs: number, bend: number, twist: number, torsionMode: number) => {
    const k = Math.max(0, (zAbs - half) / span);
    return { dy: bend * k * k * (1 + 0.15 * torsionMode * Math.sin(k * Math.PI * 2)), tw: twist * k };
  };
  const apply = (geo: THREE.BufferGeometry, src: Float32Array, bend: number, twist: number, tm: number) => {
    const p = geo.attributes.position as THREE.BufferAttribute;
    const a = p.array as Float32Array;
    for (let i = 0; i < a.length; i += 3) {
      const x = src[i], y = src[i + 1], z = src[i + 2];
      const { dy, tw } = bendAt(Math.abs(z), bend, twist, tm);
      const k = Math.max(0, (Math.abs(z) - half) / span);
      const xc = sweep * k + 0.11; // approx quarter chord line
      const c = Math.cos(tw), s = Math.sin(tw);
      const lx = x - xc, ly = y - dihedral * k;
      a[i] = xc + lx * c + ly * s;
      a[i + 1] = dihedral * k - lx * s + ly * c + dy;
      a[i + 2] = z;
    }
    p.needsUpdate = true;
    geo.computeVertexNormals();
  };
  const deform = (bend: number, twist: number, tm = 0) => {
    panels.visible = Math.abs(bend) + Math.abs(twist) < 1e-4;
    apply(right.mesh.geometry, baseR, bend, twist, tm);
    apply(left.mesh.geometry, baseL, bend, twist, tm);
    apply(asm.find('winglet-r')!.mesh.geometry, wlRBase, bend, twist, tm);
    apply(asm.find('winglet-l')!.mesh.geometry, wlLBase, bend, twist, tm);
    // edges are not recomputed every frame; they follow by hiding during motion
  };

  asm.finishes({ '*': ['composite'] });
  return {
    asm, deform, span,
    anchors: {
      root: V(0.05, 0.05, half + 0.02),
      tip: V(sweep + 0.1, dihedral + 0.02, half + span),
      body: V(0.2, 0.08, 0),
      le: V(0.02, 0.02, 0.6),
      fin: V(0.5, 0.22, 0),
    },
  };
}

/* --------------------------------------------------------------- gearbox */
export interface GearboxModel {
  asm: Assembly;
  gears: { a: THREE.Object3D; b: THREE.Object3D; c: THREE.Object3D };
  /** Rotate the train: angle of the motor shaft in radians. */
  turn: (thetaA: number) => void;
  anchors: Record<string, THREE.Vector3>;
  housing: THREE.Object3D;
  wheels: THREE.Object3D[];
  /** Shaft centres A, B, C in model units, for dimensions */
  centres: { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3 };
  body?: THREE.Object3D;
  chassis?: THREE.Object3D;
  /** Front wheel groups (steered) and the steering rack, when the car is built */
  front?: THREE.Object3D[];
  rack?: THREE.Object3D;
  /** Wheelbase and track in scene units (approximate, from the drawing) */
  wheelbase?: number; track?: number;
  /** How each part is made, for the manufacturing view */
  process: (id: string) => Process;
}

export type Process = 'sla' | 'fdm' | 'bought' | 'stock' | 'unstated';
export const PROCESS: Record<Process, { label: string; colour: string }> = {
  sla: { label: 'SLA resin print', colour: '#8f969e' },
  fdm: { label: 'FDM PLA print', colour: '#e0602c' },
  bought: { label: 'Bought-in component', colour: '#3e7fd6' },
  stock: { label: 'Stainless rod or steel stock', colour: '#d9dde1' },
  unstated: { label: 'Process not stated in the report', colour: '#4a4d52' },
};

/**
 * Scene units: 1 = 100 mm. Tooth counts, module and the 26 and 24 mm centre distances
 * are from the report. The two meshes are laid out as a dog-leg (20 degrees each way)
 * so the train fits inside the published 78.5 × 47 mm housing; the exact shaft positions
 * in the team's housing are not published, so this arrangement is illustrative.
 */
export function buildGearbox(palette: Palette, withCar = false): GearboxModel {
  const asm = new Assembly(palette);
  const mm = 0.01;
  const w = 15; // face width, mm (report: module 1, 20 degree pressure angle, 15 mm face width)
  const accent = palette.accent;
  const al = (20 * Math.PI) / 180;
  const A = new THREE.Vector2(-23.5, -4.5);
  const B = A.clone().add(new THREE.Vector2(Math.cos(al), Math.sin(al)).multiplyScalar(26));
  const C = B.clone().add(new THREE.Vector2(Math.cos(al), -Math.sin(al)).multiplyScalar(24));
  const zP1 = -7.9, zG1 = -7.9, zP2 = 7.9, zG2 = 7.9; // two planes of meshing, 15 mm faces inside the 31 mm cavity
  const mk = (teeth: number, c: THREE.Vector2, zOff: number, id: string, label: string, base?: string) => {
    const g = gearGeometry(teeth, 1, w, 5.3);
    g.scale(mm, mm, mm);
    return asm.add(id, label, g, { base, at: V(c.x * mm, c.y * mm, zOff * mm), explode: V(0, 0, (zOff > 0 ? 1 : -1) * 0.5 + (c.x * mm) * 0.2), edgeAngle: 40 });
  };
  const p1 = mk(18, A, zP1, 'pinion-1', 'Pinion 1, 18 teeth', accent);
  const g1 = mk(34, B, zG1, 'gear-1', 'Gear 1, 34 teeth');
  const p2 = mk(18, B, zP2, 'pinion-2', 'Pinion 2, 18 teeth', accent);
  const g2 = mk(30, C, zG2, 'gear-2', 'Gear 2, 30 teeth');
  // Phase so a tooth of each driver sits in a gap of its driven gear on the line of centres.
  const oP1 = al, oG1 = al + Math.PI + Math.PI / 34, oP2 = -al, oG2 = -al + Math.PI + Math.PI / 30;
  // shafts, 5.3 mm holes in the drawing; bearings at the housing walls
  const shaft = (c: THREE.Vector2, len: number, z0: number, id: string, label: string) => {
    const g = rod(V(0, 0, z0 * mm), V(0, 0, (z0 + len) * mm), 2.5 * mm, 14);
    return asm.add(id, label, g, { at: V(c.x * mm, c.y * mm, 0), explode: V(0, 0.35, 0), base: '#9aa0a6' });
  };
  shaft(A, 30, -15, 'shaft-a', 'Shaft A, motor');
  shaft(B, 34, -17, 'shaft-b', 'Shaft B, intermediate');
  shaft(C, withCar ? 130 : 40, withCar ? -65 : -20, 'shaft-c', 'Shaft C, output');
  const hw = 78.5, hh = 47, hd = 35, t = 2;
  const cx = (A.x - 10 + C.x + 16) / 2, cy = 1.3;
  // 625ZZ deep-groove bearings (5 mm bore, 16 mm outside, 5 mm wide, from the report), seated in bosses on both housing walls
  [A, B, C].forEach((c, i) => {
    const g = mergeP([-1, 1].map((sd) => ballBearing(2.5, 8, 5, 8).rotateX(Math.PI / 2).translate(c.x * mm / mm, c.y, sd * 17.75)));
    g.scale(mm, mm, mm);
    asm.add(`bearing-${i}`, '625ZZ bearing, 5 × 16 × 5 mm', g, { base: '#c7cacd', explode: V(0, 0, -0.35) });
  });
  // housing 78.5 x 47 x 35, shown as an open shell with mounting bosses
  const shell = mergeGeometries([
    new THREE.BoxGeometry(hw * mm, t * mm, hd * mm).translate(0, -hh / 2 * mm, 0),
    new THREE.BoxGeometry(t * mm, hh * mm, hd * mm).translate(-hw / 2 * mm, 0, 0),
    new THREE.BoxGeometry(t * mm, hh * mm, hd * mm).translate(hw / 2 * mm, 0, 0),
    new THREE.BoxGeometry(hw * mm, hh * mm, t * mm).translate(0, 0, -hd / 2 * mm),
    // front wall and lid close the box; the cutaway view sections them away
    new THREE.BoxGeometry(hw * mm, hh * mm, t * mm).translate(0, 0, hd / 2 * mm),
    new THREE.BoxGeometry(hw * mm, t * mm, hd * mm).translate(0, hh / 2 * mm, 0),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => new THREE.CylinderGeometry(3.2 * mm, 3.2 * mm, 4 * mm, 14).translate(sx * (hw / 2 - 5) * mm, (-hh / 2 - 2) * mm, sz * (hd / 2 - 5) * mm)),
    // bearing seats: a boss on the outside of each wall around every shaft, bored to the 16 mm bearing outside diameter
    ...[A, B, C].flatMap((c) => [-1, 1].map((sd) => ringY(8 * mm, 10.5 * mm, 2.5 * mm, 28).rotateX(Math.PI / 2).translate((c.x - cx) * mm, (c.y - cy) * mm, sd * (hd / 2 + 1.25) * mm))),
  ]);
  const housing = asm.add('housing', 'Gearbox housing, 78.5 × 47 × 35 mm', shell, { at: V(cx * mm, cy * mm, 0), explode: V(0, -0.7, -0.2), opacity: 0.35, hatch: 0.3 });
  // drive motor on a printed mount plate held by four M3 screws (motor proportions illustrative)
  const motor = canMotor(14, 30, 1.6, 8); motor.rotateX(Math.PI / 2); motor.translate(0, 0, 0);
  motor.scale(mm, mm, mm); motor.translate(A.x * mm, A.y * mm, -(hd / 2 + 4 + 31) * mm);
  asm.add('motor', 'Drive motor, 1000 KV', motor, { explode: V(-0.2, 0, -0.6), base: '#6e7379' });
  const mountG = mergeP([
    roundedBox(34, 34, 3, 4).translate(0, 0, 0),
    ...[[-11, -11], [11, -11], [-11, 11], [11, 11]].map(([x, y]) => capScrew(2.6, 6, 10).rotateX(-Math.PI / 2).translate(x, y, -1.5)),
  ]);
  mountG.scale(mm, mm, mm); mountG.translate(A.x * mm, A.y * mm, -(hd / 2 + 4) * mm);
  asm.add('motor-mount', 'Motor mount plate and M3 screws', mountG, { explode: V(-0.1, 0, -0.42), base: '#d9d6ce' });
  // M3 screws into the four housing bosses
  const bossScrews = mergeP([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => capScrew(2.6, 8, 10).rotateX(Math.PI).translate(sx * (hw / 2 - 5), -hh / 2 - 4, sz * (hd / 2 - 5))));
  bossScrews.scale(mm, mm, mm);
  asm.add('screws-housing', 'Housing screws, M3', bossScrews, { at: V(cx * mm, cy * mm, 0), explode: V(0, -0.95, -0.2), base: '#2b2d31' });
  const xC = C.x;

  const wheels: THREE.Object3D[] = [];
  let body: THREE.Object3D | undefined, chassis: THREE.Object3D | undefined;
  let front: THREE.Object3D[] | undefined, rack: THREE.Object3D | undefined;
  if (withCar) {
    /*
     * Layout after the published dimension drawing and CAD render (front to the left in the
     * drawing, -x here): wheelbase about 256 mm, track about 130 mm, a 157 mm wide, 46.5 mm
     * tall box body with a notch for the steering servo, a separate cover over the rear
     * gearbox and a swan-neck rear wing. Overall sizes follow the drawing; details are approximate.
     */
    const xR = xC * mm; // rear axle, on output shaft C
    const yG = C.y * mm - 0.325; // ground under 65 mm wheels
    const tyreGeo = () => { const g = treadTyre(32.5, 26, 10, 26, LITE.on); g.scale(mm, mm, mm); return g; };
    const rimGeo = (side: number) => { const g = rimGeometry(22.8, 22, 12); if (side < 0) g.rotateY(Math.PI); g.scale(mm, mm, mm); return g; };
    const trackHalf = 0.65, wb = 2.56;
    const pts: [number, number, string][] = [[xR, trackHalf, 'rl'], [xR, -trackHalf, 'rr'], [xR - wb, trackHalf, 'fl'], [xR - wb, -trackHalf, 'fr']];
    pts.forEach(([x, z, id]) => {
      const tg = tyreGeo();
      // sidewall circles plus only the steepest tread walls, so the pattern reads without a mesh of lines
      const tyreEdges = joinLines([circleEdges([[32.2, 9.5], [32.2, -9.5], [23.6, 12.6], [23.6, -12.6]]).scale(mm, mm, mm), new THREE.EdgesGeometry(tg, 72)]);
      const pt = asm.add(`wheel-${id}`, 'Wheel, 65 mm diameter', tg, { at: V(x, C.y * mm, z), explode: V(0, 0, z > 0 ? 0.6 : -0.6), base: '#2b2d31', edges: tyreEdges });
      const rim = asm.add(`rim-${id}`, 'Wheel rim (approximate)', rimGeo(z > 0 ? 1 : -1), { at: V(x, C.y * mm, z), explode: V(0, 0, 0), base: '#1f2023' });
      pt.group.add(rim.group); rim.rest.set(0, 0, 0); rim.group.position.set(0, 0, 0);
      wheels.push(pt.group);
    });
    // top-view outline in (x, lateral) extruded upwards; ExtrudeGeometry runs along z, so rotate it up
    const slab = (outline: [number, number][], y0: number, h: number, bevel = 0.012) => {
      const sh = new THREE.Shape(); outline.forEach(([x, z], i) => (i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)));
      const g = new THREE.ExtrudeGeometry(sh, { depth: h - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });
      g.rotateX(-Math.PI / 2); g.translate(0, y0 + bevel, 0);
      return g.toNonIndexed();
    };
    const X = (v: number) => xR + v * mm; // mm from the rear axle
    // chassis plate, 4.5 mm PLA (report), with the narrow front tongue that carries the steering
    const plateGeo = slab([[X(-212), -0.8], [X(26), -0.8], [X(26), 0.8], [X(-212), 0.8], [X(-212), 0.34], [X(-282), 0.34], [X(-282), -0.34], [X(-212), -0.34]], yG + 0.11, 0.045, 0.006);
    const ch = asm.add('chassis', 'Chassis plate, 4.5 mm PLA (outline approximate)', plateGeo, { explode: V(0, -0.5, 0), base: '#2a2c30' });
    chassis = ch.group;
    // front steering: axle beam, knuckles, stub axles, MG995 servo and tie rod (approximate)
    const yA = C.y * mm;
    const steerGeo = mergeGeometries([
      roundedBox(0.12, 0.15, 0.92, 0.02).translate(X(-256), yA + 0.02, 0),
      ...[-1, 1].map((sd) => new THREE.CylinderGeometry(0.05, 0.05, 0.22, 16).translate(X(-256), yA, sd * 0.46)),
      ...[-1, 1].map((sd) => rod(V(X(-256), yA, sd * 0.46), V(X(-256), yA, sd * 0.63), 0.025, 12)),
      ...[-1, 1].map((sd) => new THREE.BoxGeometry(0.16, 0.03, 0.05).translate(X(-246), yA + 0.1, sd * 0.43)),
    ].map((g) => g.index ? g.toNonIndexed() : g))!;
    asm.add('steer', 'Front axle and steering knuckles (approximate)', steerGeo, { explode: V(-0.4, 0, 0), base: '#d23a2c' });
    const servoGeo = mergeGeometries([
      roundedBox(0.2, 0.38, 0.4, 0.015).translate(X(-198), yG + 0.155 + 0.19, 0),
      new THREE.BoxGeometry(0.26, 0.02, 0.5).translate(X(-198), yG + 0.155 + 0.28, 0),
      new THREE.CylinderGeometry(0.03, 0.03, 0.05, 12).rotateZ(Math.PI / 2).translate(X(-219), yG + 0.155 + 0.3, 0),
    ].map((g) => g.index ? g.toNonIndexed() : g))!;
    asm.add('servo', 'Steering servo, MG995', servoGeo, { explode: V(-0.2, 0.4, 0), base: '#1d1e21' });
    // rack and pinion (the report's steering type); tooth pitch and rack length are illustrative
    const rackG = mergeP([
      new THREE.BoxGeometry(0.06, 0.05, 0.9),
      ...Array.from({ length: 22 }, (_, i) => new THREE.BoxGeometry(0.05, 0.022, 0.018).translate(0, 0.034, -0.2 + i * 0.019)),
      ...[-1, 1].map((sd) => rod(V(0, 0, sd * 0.45), V(0.0, 0, sd * 0.43 + sd * 0.0), 0.02, 10)),
      ...[-1, 1].map((sd) => new THREE.SphereGeometry(0.028, 12, 8).translate(0, 0, sd * 0.46)),
    ]);
    const rackP = asm.add('rack', 'Steering rack and tie rods', rackG, { at: V(X(-240), yA + 0.1, 0), explode: V(-0.35, 0.25, 0), base: '#c9ccd0' });
    const pin = gearGeometry(12, 0.019, 0.05, 0.01); pin.rotateY(Math.PI / 2);
    asm.add('steer-pinion', 'Steering pinion on the servo', pin, { at: V(X(-240), yA + 0.1 + 0.034 + 12 * 0.019 / 2, 0), explode: V(-0.35, 0.45, 0), base: '#8f969e' });
    // electronics, packed on the chassis plate: ESP32 controller, 30 A ESC and the 7.4 V pack (positions illustrative)
    const yTop = yG + 0.155;
    asm.add('esp32', 'ESP32 controller board', pcb(0.52, 0.28, 3), { at: V(X(-150), yTop + 0.045, -0.42), explode: V(0, 0.6, -0.4), base: '#1f5f3a', finish: 'pcb' });
    const escG = mergeP([roundedBox(0.45, 0.14, 0.3, 0.03).translate(0, 0.07, 0), ...Array.from({ length: 7 }, (_, i) => new THREE.BoxGeometry(0.42, 0.04, 0.012).translate(0, 0.16, -0.12 + i * 0.04))]);
    asm.add('esc', 'Speed controller (ESC), 30 A', escG, { at: V(X(-110), yTop, 0.38), explode: V(0, 0.65, 0.45), base: '#2a2c30' });
    const bat = batteryPack(0.7, 0.35, 0.18); bat.translate(0, 0.09, 0);
    asm.add('battery', 'Battery pack, 7.4 V', bat, { at: V(X(-128), yTop, -0.02), explode: V(0, 0.8, 0), base: '#2f62a8' });
    const wire = (pts: THREE.Vector3[], r = 0.012) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, r, 6, false);
    const looms = mergeP([
      wire([V(X(-93), yTop + 0.12, 0.05), V(X(-80), yTop + 0.2, 0.25), V(X(-100), yTop + 0.18, 0.38)]),
      wire([V(X(-88), yTop + 0.08, 0.42), V(X(-60), yTop + 0.16, 0.2), V(xR - 0.24, C.y * mm, -0.25)]),
      wire([V(X(-150), yTop + 0.05, -0.28), V(X(-180), yTop + 0.25, -0.15), V(X(-198), yTop + 0.38, -0.1)], 0.008),
      wire([V(X(-125), yTop + 0.05, -0.42), V(X(-112), yTop + 0.18, 0.0), V(X(-110), yTop + 0.16, 0.3)], 0.008),
    ]);
    asm.add('wiring', 'Wiring loom (routing illustrative)', looms, { explode: V(0, 0.7, 0), base: '#c23a2a' });
    if (!LITE.on) {
      // V5 hardware (generic, positions illustrative): M3 standoffs under the controller, chassis and servo
      // screws, kingpin nuts, a battery strap, a second (black) conductor on each lead and the plugs
      const S = (x: number, y: number, z: number, d = 0.026, len = 0.05) => capScrew(d, len, 10).translate(x, y, z);
      const fix: THREE.BufferGeometry[] = [];
      [[-0.23, -0.11], [0.23, -0.11], [-0.23, 0.11], [0.23, 0.11]].forEach(([dx, dz]) => {
        fix.push(new THREE.CylinderGeometry(0.018, 0.018, 0.045, 6).translate(X(-150) + dx, yTop + 0.0225, -0.42 + dz));
        fix.push(S(X(-150) + dx, yTop + 0.045 + 0.012, -0.42 + dz, 0.022, 0.03));
      });
      for (let x = -200; x <= 0; x += 50) [-0.74, 0.74].forEach((z) => fix.push(S(X(x), yG + 0.155, z)));
      [[-0.1, -0.2], [0.1, -0.2], [-0.1, 0.2], [0.1, 0.2]].forEach(([dx, dz]) => fix.push(S(X(-198) + dx, yG + 0.155 + 0.29, dz, 0.022, 0.04)));
      [-1, 1].forEach((sd) => [1, -1].forEach((up) => fix.push(hexNut(0.03).translate(X(-256), yA + up * 0.122, sd * 0.46))));
      [[-0.17, -0.12], [0.17, -0.12], [-0.17, 0.12], [0.17, 0.12]].forEach(([dx, dz]) => fix.push(S(X(-110) + dx, yTop + 0.01, 0.38 + dz, 0.02, 0.03)));
      asm.add('fixings-car', 'M3 screws, standoffs and nuts', mergeP(fix), { explode: V(0, 0.35, 0), base: '#3a3d42' });
      const strap = mergeP([-0.2, 0.2].flatMap((dx) => [
        new THREE.BoxGeometry(0.06, 0.008, 0.37).translate(X(-128) + dx, yTop + 0.184, -0.02),
        ...[-1, 1].map((sd) => new THREE.BoxGeometry(0.06, 0.18, 0.008).translate(X(-128) + dx, yTop + 0.09, -0.02 + sd * 0.181)),
      ]));
      asm.add('strap', 'Battery strap (illustrative)', strap, { explode: V(0, 0.85, 0), base: '#18191c' });
      const neg = mergeP([
        wire([V(X(-93), yTop + 0.12, 0.08), V(X(-78), yTop + 0.2, 0.27), V(X(-100), yTop + 0.18, 0.41)]),
        wire([V(X(-88), yTop + 0.08, 0.45), V(X(-58), yTop + 0.16, 0.23), V(xR - 0.24, C.y * mm, -0.22)]),
      ]);
      asm.add('wiring-b', 'Negative leads', neg, { explode: V(0, 0.7, 0), base: '#18191c' });
      const plugs = mergeP([
        roundedBox(0.09, 0.05, 0.07, 0.012).translate(X(-79), yTop + 0.2, 0.26),
        roundedBox(0.06, 0.03, 0.035, 0.006).translate(X(-181), yTop + 0.25, -0.155),
        ...[-0.22, -0.25].map((z) => new THREE.CylinderGeometry(0.013, 0.013, 0.07, 10).rotateZ(Math.PI / 2).translate(xR - 0.31, C.y * mm + 0.02, z)),
      ]);
      asm.add('plugs', 'Battery, motor and servo connectors (illustrative)', plugs, { explode: V(0, 0.75, 0), base: '#e2b23a' });
    }
    front = [wheels[2], wheels[3]]; rack = rackP.group;
    wheels.forEach((w) => { w.rotation.order = 'YXZ'; });

    // body: main box with the servo notch and side arms past the gearbox, plus the gearbox cover
    const y0 = yG + 0.155, top = y0 + 0.465;
    const main = slab([
      [X(-207), -0.785], [X(-36), -0.785], [X(-36), -0.52], [X(-62), -0.52], [X(-62), 0.52], [X(-36), 0.52], [X(-36), 0.785],
      [X(-207), 0.785], [X(-207), 0.29], [X(-178), 0.29], [X(-178), -0.29], [X(-207), -0.29],
    ], y0, 0.465);
    const cover = slab([[X(-66), -0.51], [X(24), -0.51], [X(24), 0.51], [X(-66), 0.51]], y0, 0.49);
    const pads = [[-40, -0.2], [-6, 0.18]].map(([x, z]) => roundedBox(0.24, 0.16, 0.05, 0.02).rotateX(Math.PI / 2).translate(X(x), y0 + 0.49 + 0.025, z).toNonIndexed());
    // M3 screw heads on the lids
    const screws = [[-200, -0.72], [-200, 0.72], [-120, -0.72], [-120, 0.72], [-44, -0.72], [-44, 0.72], [-150, 0], [-90, 0], [-60, -0.44], [-60, 0.44], [18, -0.44], [18, 0.44]]
      .map(([x, z]) => new THREE.CylinderGeometry(0.028, 0.028, 0.012, 12).translate(X(x), (x > -62 && Math.abs(z) < 0.5 ? y0 + 0.49 : top) + 0.006, z).toNonIndexed());
    const shellGeo = mergeGeometries([main, cover, ...pads, ...screws])!;
    const b = asm.add('body', 'Body and gearbox cover, after the published drawing (approximate)', shellGeo, { explode: V(0, 1.2, 0), base: '#d23a2c', opacity: 1 });
    body = b.group;
    // rear wing on swan-neck struts, as on the CAD render; section and size approximate
    const wingGeo = (() => {
      const plane = (chord: number, x: number, y: number, tw: number) => {
        const g = loftAirfoil('6412', Array.from({ length: 11 }, (_, i) => ({ z: -0.74 + (1.48 * i) / 10, chord, x: 0, y: 0, twist: 0 })), 48);
        g.scale(1, -1, 1); g.rotateZ(-tw); g.translate(x, y, 0); return g.toNonIndexed();
      };
      const parts: THREE.BufferGeometry[] = [plane(0.26, -0.12, 0.2, 0.08), plane(0.12, 0.1, 0.24, 0.42)];
      [-0.755, 0.755].forEach((z) => {
        const sh = new THREE.Shape(); sh.moveTo(-0.16, 0.12); sh.lineTo(0.2, 0.13); sh.quadraticCurveTo(0.25, 0.2, 0.21, 0.3); sh.lineTo(-0.12, 0.27); sh.quadraticCurveTo(-0.18, 0.2, -0.16, 0.12);
        const ep = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1 }); ep.translate(0, 0, z - 0.006); parts.push(ep.toNonIndexed());
      });
      [-0.3, 0.3].forEach((z) => {
        const neck = [V(-0.5, 0.03, z), V(-0.44, 0.14, z), V(-0.34, 0.25, z), V(-0.2, 0.3, z), V(-0.06, 0.27, z), V(0, 0.215, z)];
        parts.push(cable(neck, 0.014).toNonIndexed());
      });
      return mergeGeometries(parts)!;
    })();
    const rw = asm.add('body-wing', 'Rear wing (approximate)', wingGeo, { at: V(X(62), y0 + 0.46, 0), explode: V(0.2, 1.5, 0), base: '#1c1d20' });
    b.group.add(rw.group); rw.rest.sub(b.rest); rw.group.position.copy(rw.rest);
  }
  // Exact ratios: shaft B turns at -18/34 of the motor, shaft C at +(18/34)(18/30); 3.15 : 1 overall.
  const turn = (th: number) => {
    const rB = -th * 18 / 34;
    const rC = -rB * 18 / 30;
    const spin = (pt: typeof p1, r: number) => { pt.mesh.rotation.z = r; pt.edges.rotation.z = r; };
    spin(p1, oP1 + th); spin(g1, oG1 + rB); spin(p2, oP2 + rB); spin(g2, oG2 + rC);
    wheels.forEach((wh) => { wh.rotation.z = rC; });
  };
  turn(0);
  asm.finishes({ '*': ['pla'], pinion: ['satin', '#8f969e'], gear: ['satin', '#9aa0a6'], 'steer-pinion': ['satin', '#8f969e'], rack: ['steel', '#c9ccd0'], 'motor-mount': ['pla', '#d9d6ce'], screws: ['steel', '#3a3d42'], esp32: ['pcb', '#1f5f3a'], 'fixings-car': ['steel', '#3a3d42'], strap: ['rubber', '#18191c'], 'wiring-b': ['rubber', '#18191c'], plugs: ['polymer', '#e2b23a'], esc: ['anodised', '#2a2c30'], battery: ['polymer', '#2f62a8'], wiring: ['rubber', '#c23a2a'], shaft: ['steel'], bearing: ['steel', '#c9ccd0'], motor: ['anodised', '#55595f'], wheel: ['rubber', '#2e3034'], rim: ['polymer', '#1f2023'], chassis: ['pla', '#2a2c30'], steer: ['pla', '#d23a2c'], servo: ['polymer', '#1d1e21'], body: ['pla', '#d23a2c'], 'body-wing': ['pla', '#1c1d20'], housing: ['pla', '#d9d6ce'] });
  return {
    asm, turn, housing: housing.group, wheels, body, chassis, front, rack, wheelbase: 2.56, track: 1.3,
    process: (id: string): Process => /^(pinion|gear|steer-pinion)/.test(id) ? 'sla' : /^(shaft|rack)/.test(id) ? 'stock' : /^(wheel|rim)/.test(id) ? 'unstated' : /^(bearing|motor$|servo|esp32|esc|battery|wiring|screws|fixings|strap|plugs)/.test(id) ? 'bought' : 'fdm',
    gears: { a: p1.group, b: g1.group, c: g2.group },
    centres: { a: V(A.x * mm, A.y * mm, 0.2), b: V(B.x * mm, B.y * mm, 0.2), c: V(C.x * mm, C.y * mm, 0.2) },
    anchors: {
      p1: V(A.x * mm, A.y * mm + 0.1, zP1 * mm), g1: V(B.x * mm, B.y * mm + 0.18, zG1 * mm), p2: V(B.x * mm, B.y * mm - 0.09, zP2 * mm), g2: V(C.x * mm, C.y * mm + 0.16, zG2 * mm),
      housing: V((cx - hw / 2) * mm, 0.2, 0.17), motor: V(A.x * mm, A.y * mm, -0.6),
    },
  };
}

/**
 * A generic touring-car style shell lofted from superellipse sections: wheel arches,
 * a raised cabin and a tapered nose. Purely illustrative.
 */
function bodyShell(len: number, width: number, height: number) {
  const nx = 64, nt = 28;
  const pos: number[] = [], idx: number[] = [];
  const arch = (x: number) => { let k = 0; for (const c of [-0.58, 0.58]) { const d = (x / (len / 2) - c) / 0.17; if (Math.abs(d) < 1) k = Math.max(k, Math.sqrt(1 - d * d)); } return k; };
  for (let i = 0; i <= nx; i++) {
    const u = i / nx, x = (u - 0.5) * len;
    const taper = Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.08 + 0.0)), 0.35) * (u > 0.5 ? 1 : 0.92 + 0.08 * u * 2);
    const cabin = Math.exp(-Math.pow((u - 0.46) / 0.16, 2));
    const hw = (width / 2) * Math.max(0.12, taper);
    const hh = height * (0.42 + 0.34 * taper + 0.55 * cabin) * Math.max(0.1, taper);
    for (let j = 0; j <= nt; j++) {
      const t = (j / nt) * Math.PI; // 0..pi across the top
      const c = Math.cos(t), s = Math.sin(t);
      const n = 4;
      const z = hw * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
      let y = hh * Math.pow(s, 2 / n);
      if (Math.abs(c) > 0.85) y -= arch(x) * 0.09 * (Math.abs(c) - 0.85) / 0.15;
      pos.push(x, Math.max(0, y), z);
    }
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nt; j++) {
    const a = i * (nt + 1) + j, b = a + nt + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/* ---------------------------------------------------------------- engine */
export interface EngineModel {
  asm: Assembly;
  /** Set the crank angle, radians, 0 = top dead centre. */
  setAngle: (theta: number) => void;
  /** Piston displacement from TDC (m) and the rod obliquity for a crank angle. */
  kinematics: (theta: number) => { x: number; phi: number };
  anchors: Record<string, THREE.Vector3>;
  r: number; l: number; bore: number; deck: number;
}

/** Scene units: 1 = 100 mm. Vertical cylinder above the crank, as in the September design. */
export function buildEngine(palette: Palette, opts: { detail?: boolean } = {}): EngineModel {
  const asm = new Assembly(palette);
  const mm = 0.01;
  const r = 15, l = 66.67, bore = 50.33, piston = 50;
  const brass = '#c9a86a', steel = '#a7adb3';
  const deck = r + l + 25; // cylinder top above crank centre
  // cylinder: tube from y = l - r - 4 to deck, outer 30 mm radius
  // tube with a collar at each end, so the glass reads as a fitted part
  const y0 = l - r - 6;
  const cyl = lathe([[bore / 2, y0], [34, y0], [34, y0 + 4], [31, y0 + 5], [31, deck - 5], [34, deck - 4], [34, deck], [bore / 2, deck]], 64);
  cyl.scale(mm, mm, mm);
  asm.add('cylinder', 'Cylinder, 50.33 mm bore', cyl, { explode: V(0, 0.9, 0), opacity: 0.32, hatch: 0.25 });
  // head: rounded block with a gasket step and four hex head bolts (bolt pattern illustrative)
  const hex = (x: number, z: number, y: number) => new THREE.CylinderGeometry(3.6, 3.6, 3, 6).translate(x, y, z);
  const washer = (x: number, z: number, y: number) => new THREE.CylinderGeometry(4.6, 4.6, 0.8, 20).translate(x, y, z);
  const headG = mergeGeometries([
    roundedBox(70, 11, 70, 3).translate(0, deck + 6.5, 0),
    roundedBox(64, 1.2, 64, 1).translate(0, deck + 0.6, 0),
    ...[[-26, -26], [26, -26], [-26, 26], [26, 26]].flatMap(([x, z]) => [washer(x, z, deck + 12.4), hex(x, z, deck + 14.2)]),
    // valve guides on the head top, and two pillow blocks carrying the camshaft (illustrative)
    ...[-12, 12].map((z) => lathe([[2.1, deck + 12], [3.4, deck + 12], [3.4, deck + 15.4], [2.9, deck + 16], [2.1, deck + 16]], 18).translate(0, 0, z)),
    ...[-24, 24].flatMap((z) => [
      roundedBox(18, 10, 7, 1.5).translate(0, deck + 17, z),
      ringY(4.2, 8.5, 7, 28).rotateX(Math.PI / 2).translate(0, deck + 22, z),
      ...[-6.5, 6.5].map((x) => new THREE.CylinderGeometry(1.6, 1.6, 1.6, 6).translate(x, deck + 22.8, z)),
    ]),
    // port bosses where the inlet and exhaust pipes leave the head
    ...[-1, 1].map((sd) => new THREE.CylinderGeometry(6.5, 6.5, 3, 20).rotateX(Math.PI / 2).translate(0, deck + 6, sd * 36.5)),
  ]);
  headG.scale(mm, mm, mm);
  const head = headG;
  asm.add('head', 'Cylinder head and valves', head, { explode: V(0, 1.5, 0), base: '#d7d2c6' });
  // piston with three ring grooves and a domed crown (groove spacing illustrative)
  const pr = piston / 2;
  const pistonGeo = lathe([[0, 0], [pr - 1, 0], [pr, 1], [pr, 13], [pr - 1, 13.4], [pr - 1, 14.6], [pr, 15], [pr, 17], [pr - 1, 17.4], [pr - 1, 18.6], [pr, 19], [pr, 20.4], [pr - 1, 20.8], [pr - 1, 21.6], [pr, 22], [pr, 23.2], [pr - 2, 24], [0, 24.6]], 64);
  pistonGeo.scale(mm, mm, mm);
  const pistonPart = asm.add('piston', 'Piston, 50 mm', pistonGeo, { base: brass, explode: V(0, 0.55, 0) });
  // connecting rod: I-section shank between two eyes (section proportions illustrative)
  const ibeam = new THREE.Shape();
  ibeam.moveTo(-4, -2.5); ibeam.lineTo(4, -2.5); ibeam.lineTo(4, -1.6); ibeam.lineTo(1.2, -1.2); ibeam.lineTo(1.2, 1.2); ibeam.lineTo(4, 1.6); ibeam.lineTo(4, 2.5);
  ibeam.lineTo(-4, 2.5); ibeam.lineTo(-4, 1.6); ibeam.lineTo(-1.2, 1.2); ibeam.lineTo(-1.2, -1.2); ibeam.lineTo(-4, -1.6); ibeam.closePath();
  const shank = new THREE.ExtrudeGeometry(ibeam, { depth: l - 14, bevelEnabled: false }); shank.rotateX(-Math.PI / 2); shank.translate(0, 7, 0);
  const eye = (rad: number, hole: number, y: number) => { const sh = new THREE.Shape(); sh.absarc(0, 0, rad, 0, Math.PI * 2, false); const h = new THREE.Path(); h.absarc(0, 0, hole, 0, Math.PI * 2, true); sh.holes.push(h); return new THREE.ExtrudeGeometry(sh, { depth: 6, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.5, bevelSegments: 1, curveSegments: 28 }).translate(0, y, -3); };
  const rodGeo = mergeGeometries([shank, eye(8, 4.2, 0), eye(6, 3, l)]);
  rodGeo.scale(mm, mm, mm);
  const rodPart = asm.add('rod', 'Connecting rod, 66.67 mm', rodGeo, { base: steel, explode: V(0.55, 0.2, 0.3) });
  // Crank web with a counterweight, overhung on the shaft (shape illustrative, 15 mm throw from the report)
  const web = new THREE.Shape();
  web.absarc(0, 0, 13, Math.PI * 0.15, Math.PI * 0.85, true);
  web.lineTo(-6, r); web.absarc(0, r, 6, Math.PI, 0, true); web.lineTo(13 * Math.cos(Math.PI * 0.15), 13 * Math.sin(Math.PI * 0.15));
  const webGeo = new THREE.ExtrudeGeometry(web, { depth: 5, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -2.5);
  const crankGeo = mergeGeometries([
    webGeo,
    new THREE.CylinderGeometry(4, 4, 18, 16).rotateX(Math.PI / 2).translate(0, r, 6),
  ]);
  crankGeo.scale(mm, mm, mm);
  const crankPart = asm.add('crank', 'Crank, 15 mm radius', crankGeo, { at: V(0, 0, -6 * mm), base: steel, explode: V(-0.2, -0.35, -0.5) });
  // Spoked rim flywheel, 58.33 mm diameter (report); rim section, hub, key and set screw illustrative
  const RF = 58.33 / 2;
  const flyRim = lathe([[RF - 5, -3.2], [RF - 0.8, -4], [RF, -3.2], [RF, 3.2], [RF - 0.8, 4], [RF - 5, 3.2]], 64);
  flyRim.rotateX(Math.PI / 2);
  const hub = lathe([[4, -6], [8.5, -6], [9.5, -5], [9.5, 5], [8.5, 6], [4, 6]], 32); hub.rotateX(Math.PI / 2);
  const spokes = Array.from({ length: 5 }, (_, i) => { const a = (i / 5) * Math.PI * 2; return roundedBox(4.2, RF - 13.5, 3.2, 1).translate(0, 9 + (RF - 13.5) / 2, 0).rotateZ(a); });
  const flyKey = new THREE.BoxGeometry(2, 1.6, 12).translate(0, 4.4, 0);
  const setScrew = new THREE.CylinderGeometry(1.4, 1.4, 3, 6).translate(0, 10.2, 0).rotateZ(Math.PI / 5);
  const fly = mergeGeometries([flyRim, hub, ...spokes, flyKey, setScrew]);
  fly.scale(mm, mm, mm);
  const flyPart = asm.add('flywheel', 'Flywheel, 58.33 mm rim', fly, { at: V(0, 0, -22 * mm), base: '#d9d4c8', explode: V(0, 0, -0.9) });
  const shaftGeo = new THREE.CylinderGeometry(4 * mm, 4 * mm, 82 * mm, 16).rotateX(Math.PI / 2).translate(0, 0, -4 * mm);
  asm.add('shaft', 'Crankshaft', shaftGeo, { base: steel, explode: V(0, -0.6, -0.2) });
  // Frame: base plate and two bearing pedestals carrying the crankshaft (illustrative)
  const ped = (z: number) => mergeGeometries([
    new THREE.BoxGeometry(34, 53, 6).translate(0, -26.5, z),
    lathe([[4.2, z - 4], [9, z - 4], [9, z + 4], [4.2, z + 4]], 24).rotateX(Math.PI / 2),
  ]);
  const frame = mergeGeometries([
    // the environment page lengthens the base plate to carry the generator cradle; the home exhibit keeps the V4 plate
    ...(opts.detail ? [roundedBox(120, 6, 136, 2.5).translate(0, -56, 10)] : [roundedBox(120, 6, 96, 2.5).translate(0, -56, 0)]), ped(-35), ped(14),
    ...(opts.detail ? [[-52, -48], [52, -48], [-52, 68], [52, 68]] : [[-52, -40], [52, -40], [-52, 40], [52, 40]]).flatMap(([x, z]) => [new THREE.CylinderGeometry(4, 4, 0.8, 20).translate(x, -52.6, z), new THREE.CylinderGeometry(3, 3, 2.6, 6).translate(x, -51, z)]),
    new THREE.BoxGeometry(70, 116, 4).translate(0, 5, -40),
    new THREE.BoxGeometry(20, 10, 10).translate(0, (l - r) - 6 + 5, -34),
    // cylinder base plate, bored for the piston, tied back to the frame plate (illustrative)
    plate(70, 70, 5, 4, [[0, 0, 25.4], ...[[-26, -26], [26, -26], [-26, 26], [26, 26]].map(([x, z]) => [x, z, 2.2] as [number, number, number])]).translate(0, y0 - 5, 0),
    new THREE.BoxGeometry(70, 5, 4).translate(0, y0 - 2.5, -37),
    ...[-1, 1].map((sx) => new THREE.BoxGeometry(4, 22, 14).translate(sx * 31, y0 - 16, -31)),
    // generator cradle: two uprights from the base plate with a saddle under the generator
    ...(opts.detail ? [50, 68] : []).map((z) => {
      const sh = new THREE.Shape(); sh.moveTo(-18, -53); sh.lineTo(18, -53); sh.lineTo(18, -2); sh.lineTo(16.6, -2);
      sh.absarc(0, 0, 16.6, -0.12, -Math.PI + 0.12, true); sh.lineTo(-18, -2); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: 5, bevelEnabled: true, bevelThickness: 0.6, bevelSize: 0.6, bevelSegments: 1, curveSegments: 18 }).translate(0, 0, z - 2.5);
    }),
  ]);
  frame.scale(mm, mm, mm);
  asm.add('frame', 'Frame and bearing pedestals (illustrative)', frame, { base: '#bdb7aa', explode: V(0, -0.8, 0), hatch: 0.5 });
  // Generator on the shaft end
  const gen = mergeGeometries([lathe([[0, 0], [16, 0], [16, 28], [12, 30], [0, 30]], 28), lathe([[0, -3], [6, -3], [6, 0], [0, 0]], 16)]);
  gen.rotateX(Math.PI / 2); gen.scale(mm, mm, mm); gen.translate(0, 0, 44 * mm);
  asm.add('generator', 'DC generator (LED output predicted, not measured)', gen, { base: '#55595f', explode: V(0, -0.2, 0.9) });
  // Overhead camshaft driven 1 : 1 by a timing belt from the crankshaft
  const camGeo = new THREE.CylinderGeometry(4 * mm, 4 * mm, 76 * mm, 16).rotateX(Math.PI / 2).translate(0, 0, 6 * mm);
  const cam = asm.add('camshaft', 'Overhead camshaft', camGeo, { at: V(0, (deck + 22) * mm, 0), base: steel, explode: V(0, 1.9, 0) });
  const lobes = new THREE.Group(); cam.group.add(lobes);
  const lobeShape = new THREE.Shape(); lobeShape.absarc(0, 0, 7, -Math.PI * 0.75, Math.PI * 0.75, false); lobeShape.absarc(0, 6, 3, Math.PI * 0.75, Math.PI * 0.25, true);
  const lobeGeo = new THREE.ExtrudeGeometry(lobeShape, { depth: 5, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -2.5); lobeGeo.scale(mm, mm, mm);
  const lobeIn = new THREE.Mesh(lobeGeo, cam.material); lobeIn.position.set(0, 0, -12 * mm); lobeIn.rotation.z = Math.PI / 2;
  const lobeEx = new THREE.Mesh(lobeGeo, cam.material); lobeEx.position.set(0, 0, 12 * mm); lobeEx.rotation.z = -Math.PI / 2;
  lobes.add(lobeIn, lobeEx);
  // toothed timing pulleys with flanges (tooth form generic)
  const pulley = () => {
    const g = mergeGeometries([gearGeometry(28, 0.68, 5, 6), ...[-2.9, 2.9].map((z) => ringY(3, 11, 0.8, 36).rotateX(Math.PI / 2).translate(0, 0, z)), ringY(3, 6.2, 9, 24).rotateX(Math.PI / 2)]);
    g.scale(mm, mm, mm); return g;
  };
  const pulC = asm.add('pulley-crank', 'Timing pulley', pulley(), { at: V(0, 0, 36 * mm), base: '#9aa0a6', explode: V(0, -0.2, 0.5) });
  const pulK = asm.add('pulley-cam', 'Timing pulley', pulley(), { at: V(0, (deck + 22) * mm, 36 * mm), base: '#9aa0a6', explode: V(0, 1.9, 0.5) });
  const beltH = (deck + 22) * mm, br = 9.6 * mm;
  const beltPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) { const a = Math.PI + (i / 24) * Math.PI; beltPts.push(V(br * Math.cos(a), br * Math.sin(a), 0)); }
  for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; beltPts.push(V(br * Math.cos(a), beltH + br * Math.sin(a), 0)); }
  beltPts.push(beltPts[0].clone());
  const beltGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(beltPts, true, 'catmullrom', 0.05), 120, 0.9 * mm, 6, true);
  beltGeo.scale(1, 1, 1); beltGeo.translate(0, 0, 36 * mm);
  asm.add('belt', 'Timing belt (illustrative)', beltGeo, { base: '#2b2d31', explode: V(0, 0.6, 0.7), edgeAngle: 80 });
  const valveGeo = mergeGeometries([new THREE.CylinderGeometry(2 * mm, 2 * mm, 22 * mm, 10).translate(0, 11 * mm, 0), new THREE.CylinderGeometry(8 * mm, 8 * mm, 2 * mm, 18)]);
  const vin = asm.add('valve-in', 'Inlet valve', valveGeo.clone(), { at: V(0, (deck - 1) * mm, -12 * mm), base: brass, explode: V(0, 1.2, -0.4) });
  const vex = asm.add('valve-ex', 'Exhaust valve', valveGeo, { at: V(0, (deck - 1) * mm, 12 * mm), base: brass, explode: V(0, 1.2, 0.4) });
  // Air ports on the head (illustrative routing)
  const port = (z: number) => pipe([V(0, (deck + 6) * mm, z * mm), V(0, (deck + 6) * mm, z * 2.6 * mm), V(0, (deck + 30) * mm, z * 3.4 * mm)], 4.5 * mm, 10);
  asm.add('port-in', 'Air inlet port', port(-14), { base: '#4f86b8', explode: V(0, 1.5, -0.6) });
  asm.add('port-ex', 'Exhaust port', port(14), { base: '#8e9196', explode: V(0, 1.5, 0.6) });
  // V4 detail: crankshaft bearings in both pedestals, pedestal and flywheel screws (sizes illustrative)
  const brgs = mergeP([-35, 14].map((z) => ballBearing(4, 10, 7, 9).rotateX(Math.PI / 2).translate(0, 0, z)));
  brgs.scale(mm, mm, mm);
  asm.add('bearings', 'Crankshaft ball bearings', brgs, { base: '#c4c8cd', explode: V(0, -0.6, -0.45) });
  const fixings = mergeP([
    ...[-35, 14].flatMap((z) => [-12, 12].map((x) => capScrew(3, 8, 10).translate(x, -53, z))),
    screwCircle(5, 8, 1.6, 4, 0.6).rotateX(-Math.PI / 2).translate(0, 0, -22 - 7),
  ]);
  fixings.scale(mm, mm, mm);
  asm.add('fixings', 'Pedestal and flywheel screws', fixings, { base: '#2b2d31', explode: V(0, -0.9, -0.3) });
  // valve springs between the head and a retainer on each stem; they compress as the cam opens the valve
  const springGeo = () => { const g = spring(4.2, 0.55, 7, 4); g.scale(mm, mm, mm); return g; };
  const sIn = asm.add('spring-in', 'Inlet valve spring', springGeo(), { at: V(0, (deck + 12) * mm, -12 * mm), base: '#9aa0a6', explode: V(0, 1.3, -0.4) });
  const sEx = asm.add('spring-ex', 'Exhaust valve spring', springGeo(), { at: V(0, (deck + 12) * mm, 12 * mm), base: '#9aa0a6', explode: V(0, 1.3, 0.4) });
  // compressed-air supply: regulator with gauge on a bracket, and a hose to the inlet port (illustrative)
  const portEnd = V(0, (deck + 30) * mm, -14 * 3.4 * mm);
  const regAt = V(-0.62, (deck + 10) * mm, -0.75);
  const supply = mergeP([
    hose([portEnd, portEnd.clone().add(V(-0.02, -0.03, -0.18)), V(-0.12, (portEnd.y + regAt.y) / 2, -0.62), regAt.clone().add(V(0.24, 0, 0)), regAt.clone().add(V(0.08, 0, 0))], 0.022),
    new THREE.CylinderGeometry(0.03, 0.03, 0.04, 14).rotateZ(Math.PI / 2).translate(regAt.x + 0.1, regAt.y, regAt.z),
    new THREE.BoxGeometry(0.16, 0.2, 0.14).translate(regAt.x, regAt.y, regAt.z),
    new THREE.CylinderGeometry(0.05, 0.06, 0.08, 20).translate(regAt.x, regAt.y + 0.14, regAt.z),
    gauge(0.065).translate(regAt.x, regAt.y + 0.04, regAt.z + 0.13),
    new THREE.CylinderGeometry(0.02, 0.02, 0.22, 10).rotateZ(Math.PI / 2).translate(regAt.x - 0.18, regAt.y - 0.03, regAt.z),
    new THREE.BoxGeometry(0.04, (deck + 10) * mm + 0.56 - 0.1, 0.1).translate(regAt.x, ((deck + 10) * mm - 0.56) / 2 - 0.05, regAt.z),
  ]);
  asm.add('supply', 'Air supply, regulator and gauge (illustrative)', supply, { base: '#3a5f86', explode: V(-0.5, 0.3, -0.6) });

  if (opts.detail && !LITE.on) {
  // V5 detail (illustrative): four tie rods clamp the cylinder between its base plate and the head,
  // a shaft coupling drives the generator, and push-in fittings finish both ports
  const tie = mergeP([
    ...[[-26, -26], [26, -26], [-26, 26], [26, 26]].flatMap(([x, z]) => [
      new THREE.CylinderGeometry(2, 2, deck + 16 - (y0 - 9), 10).translate(x, (deck + 16 + y0 - 9) / 2, z),
      hexNut(4).translate(x, y0 - 6.8, z),
    ]),
    lathe([[4, 37], [7.5, 37], [8, 37.6], [8, 40.4], [7.5, 41], [4, 41]], 24).rotateX(Math.PI / 2),
  ]);
  tie.scale(mm, mm, mm);
  asm.add('tierods', 'Tie rods and generator coupling (illustrative)', tie, { base: '#a7adb3', explode: V(0.5, 0.4, 0.35) });
  const fit = (end: THREE.Vector3, dir: THREE.Vector3) => mergeP([
    new THREE.CylinderGeometry(5.6, 5.6, 4, 6), new THREE.CylinderGeometry(4.8, 4.8, 3, 20).translate(0, 3.5, 0), new THREE.CylinderGeometry(5.2, 5.2, 1.2, 20).translate(0, 5.6, 0),
  ].map((g) => { g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize())); return g.translate(end.x, end.y, end.z); }));
  const fittings = mergeP([-14, 14].map((z) => fit(V(0, deck + 30, z * 3.4), V(0, 24, z * 0.8))));
  fittings.scale(mm, mm, mm);
  asm.add('fittings', 'Air fittings (illustrative)', fittings, { base: brass, explode: V(0, 1.6, 0) });
  }

  const kinematics = (th: number) => {
    const s = Math.sin(th), c = Math.cos(th);
    const x = r * c + Math.sqrt(l * l - r * r * s * s); // pin height above crank centre
    return { x, phi: Math.asin((r * s) / l) };
  };
  const setAngle = (th: number) => {
    const { x, phi } = kinematics(th);
    const pinX = r * Math.sin(th), pinY = r * Math.cos(th);
    pistonPart.rest.set(0, (x - 8) * mm, 0);
    rodPart.rest.set(pinX * mm, pinY * mm, 0);
    rodPart.group.rotation.z = phi;
    crankPart.group.rotation.z = -th;
    flyPart.group.rotation.z = -th;
    cam.group.rotation.z = -th;
    pulC.group.rotation.z = -th; pulK.group.rotation.z = -th;
    // valves: inlet open on the downstroke (0..pi), exhaust on the upstroke
    const lift = 4 * mm;
    const m = ((th % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    vin.rest.y = (deck - 1) * mm - (m < Math.PI ? Math.sin(m) * lift : 0);
    vex.rest.y = (deck - 1) * mm - (m >= Math.PI ? Math.sin(m - Math.PI) * lift : 0);
    // spring from the head top (deck + 12) to the retainer on the stem (valve + 20 mm)
    sIn.group.scale.y = Math.max(0.05, (vin.rest.y + 20 * mm - (deck + 12) * mm) / (7 * mm));
    sEx.group.scale.y = Math.max(0.05, (vex.rest.y + 20 * mm - (deck + 12) * mm) / (7 * mm));
  };
  setAngle(0);
  asm.finishes({ '*': ['pla'], generator: ['anodised', '#3c4046'], tierods: ['steel', '#a7adb3'], fittings: ['brass', '#c9a86a'], belt: ['rubber', '#1d1e21'], shaft: ['steel'], cylinder: ['glass', '#dfe6ea'], bearings: ['steel', '#c4c8cd'], fixings: ['steel', '#33363b'], spring: ['steel', '#a7adb3'], supply: ['paint', '#3a5f86'] });
  return {
    asm, setAngle, kinematics, r, l, bore, deck,
    anchors: { piston: V(0.3, 0.75, 0), rod: V(0.12, 0.4, 0.05), crank: V(0.12, -0.05, -0.06), flywheel: V(0.24, -0.14, -0.22), valves: V(0.35, 1.15, 0), generator: V(0, -0.15, 0.6), supply: V(-0.62, (deck + 26) * mm, -0.62) },
  };
}

/* ------------------------------------------------------------------- arm */
export interface ArmModel {
  asm: Assembly;
  joints: THREE.Object3D[];
  /** Joint angles in radians: yaw, shoulder, elbow, wrist pitch, wrist roll, grip 0..1 */
  setJoints: (q: number[]) => void;
  /** Solve for a tool point (scene units) with the tool pointing down. Returns null when out of reach. */
  ik: (target: THREE.Vector3, toolDown?: number) => number[] | null;
  tcp: () => THREE.Vector3;
  L: [number, number, number];
  h: number;
  anchors: Record<string, () => THREE.Vector3>;
}

export function buildArm(palette: Palette): ArmModel {
  const asm = new Assembly(palette);
  // ILLUSTRATIVE proportions in scene units (not the team's link lengths)
  const h = 0.32, L1 = 1.0, L2 = 0.82, L3 = 0.3;
  const titanium = '#b9bcc0', dark = '#3a3d42', accent = palette.accent;
  const base = asm.add('base', 'Base turntable', mergeGeometries([lathe([[0, 0], [0.34, 0], [0.34, 0.08], [0.24, 0.12], [0.24, h - 0.06], [0.26, h - 0.05], [0.26, h - 0.03], [0, h - 0.03]], 48), boltCircle(12, 0.29, 0.012, 0.022).translate(0, 0.08, 0)]), { base: dark, explode: V(0, -0.4, 0) });
  const j0 = new THREE.Group(); j0.position.y = h; base.group.add(j0);
  const turret = asm.add('j1', 'Joint 1, base yaw', mergeGeometries([new THREE.CylinderGeometry(0.2, 0.22, 0.14, 40).translate(0, 0.07, 0), boltCircle(10, 0.16, 0.01, 0.018).translate(0, 0.14, 0)]), { parent: j0, base: titanium, explode: V(0, 0.25, 0) });
  const j1 = new THREE.Group(); j1.position.y = 0.2; turret.group.add(j1);
  const shoulderGeo = actuator(0.13, 0.26).rotateX(Math.PI / 2);
  asm.add('j2', 'Joint 2, shoulder', shoulderGeo, { parent: j1, base: accent, explode: V(0, 0, 0.4) });
  const upper = asm.add('link-1', 'Upper arm tube', rod(V(0, 0, 0), V(0, L1, 0), 0.055, 20), { parent: j1, base: titanium, explode: V(-0.3, 0.2, 0) });
  const j2 = new THREE.Group(); j2.position.y = L1; upper.group.add(j2);
  asm.add('j3', 'Joint 3, elbow', actuator(0.1, 0.22).rotateX(Math.PI / 2), { parent: j2, base: accent, explode: V(0, 0, 0.35) });
  const fore = asm.add('link-2', 'Forearm tube', rod(V(0, 0, 0), V(0, L2, 0), 0.045, 20), { parent: j2, base: titanium, explode: V(0.3, 0.2, 0) });
  const j3 = new THREE.Group(); j3.position.y = L2; fore.group.add(j3);
  asm.add('j4', 'Joint 4, wrist pitch', actuator(0.075, 0.18, 10).rotateX(Math.PI / 2), { parent: j3, base: accent, explode: V(0, 0, 0.3) });
  const wrist = asm.add('j5', 'Joint 5, wrist roll', new THREE.CylinderGeometry(0.06, 0.06, 0.12, 24).translate(0, 0.08, 0), { parent: j3, base: dark, explode: V(0.2, 0.15, 0) });
  const j4 = new THREE.Group(); j4.position.y = 0.14; wrist.group.add(j4);
  const palm = asm.add('palm', 'Gripper palm', mergeGeometries([roundedBox(0.2, 0.1, 0.05, 0.015).rotateX(Math.PI / 2).translate(0, 0.025, 0), new THREE.BoxGeometry(0.16, 0.012, 0.012).translate(0, 0.056, 0.03), new THREE.BoxGeometry(0.16, 0.012, 0.012).translate(0, 0.056, -0.03)]), { parent: j4, base: dark, explode: V(0, 0.2, 0) });
  // tapered jaws with a ribbed grip pad on the inner face
  const jl = L3 - 0.08, js = new THREE.Shape();
  js.moveTo(-0.0125, 0); js.lineTo(0.0125, 0); js.lineTo(0.0125, jl * 0.55); js.lineTo(0.004, jl); js.lineTo(-0.0125, jl); js.closePath();
  const jawGeo = mergeGeometries([
    new THREE.ExtrudeGeometry(js, { depth: 0.07, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }).translate(0, 0, -0.035),
    ...[0.45, 0.6, 0.75, 0.9].map((k) => new THREE.BoxGeometry(0.006, 0.01, 0.064).translate(-0.0145, jl * k, 0)),
  ]);
  const jawL = asm.add('jaw-l', 'Gripper jaw', jawGeo.clone().scale(-1, 1, 1), { parent: palm.group, at: V(-0.07, 0.05, 0), base: titanium, explode: V(-0.15, 0.1, 0) });
  const jawR = asm.add('jaw-r', 'Gripper jaw', jawGeo, { parent: palm.group, at: V(0.07, 0.05, 0), base: titanium, explode: V(0.15, 0.1, 0) });
  // Drive housings beside each pitch joint, a base plate and bolts (all illustrative)
  const can = (r: number, len: number, z: number) => mergeGeometries([
    new THREE.CylinderGeometry(r, r, len, 24).rotateX(Math.PI / 2).translate(0, 0, z),
    new THREE.CylinderGeometry(r * 1.12, r * 1.12, len * 0.12, 24).rotateX(Math.PI / 2).translate(0, 0, z - Math.sign(z) * len * 0.44),
  ]);
  asm.add('drive-2', 'Shoulder drive housing', can(0.09, 0.16, -0.2), { parent: j1, base: dark, explode: V(0, 0, -0.45) });
  asm.add('drive-3', 'Elbow drive housing', can(0.07, 0.13, -0.17), { parent: j2, base: dark, explode: V(0, 0, -0.4) });
  const plateGeo = mergeGeometries([
    new THREE.BoxGeometry(0.86, 0.04, 0.86).translate(0, 0.02, 0),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => new THREE.CylinderGeometry(0.03, 0.03, 0.03, 6).translate(x * 0.35, 0.055, z * 0.35)),
  ]);
  asm.add('plate', 'Mounting plate', plateGeo, { at: V(0, -0.04, 0), base: '#5a5d62', explode: V(0, -0.6, 0) });
  // collars at the tube ends
  // bonded tube end fittings with bolted flanges at both ends of each link
  const ends = (rr: number, len: number, from: number) => mergeGeometries([
    tubeEnd(rr, 0.08).translate(0, from, 0),
    tubeEnd(rr, 0.08).rotateX(Math.PI).translate(0, len - 0.02, 0),
  ]);
  asm.add('collar-1', 'Tube end fittings', ends(0.055, L1 - 0.1, 0.12), { parent: j1, base: dark, explode: V(-0.3, 0.2, 0) });
  asm.add('collar-2', 'Tube end fittings', ends(0.045, L2 - 0.08, 0.1), { parent: j2, base: dark, explode: V(0.3, 0.2, 0) });
  // motor and encoder harness running down the back of each link, held by clips
  const harness = (len: number, off: number) => mergeGeometries([
    cable([V(-0.05, 0.1, -0.06), V(-off, 0.26, -0.02), V(-off, len * 0.5, -0.01), V(-off, len - 0.2, -0.02), V(-0.05, len - 0.06, -0.06)], 0.011),
    ...[0.3, 0.55, 0.8].map((k) => new THREE.TorusGeometry(off * 0.32, 0.006, 6, 18).rotateX(Math.PI / 2).translate(-off * 0.72, len * k, -0.01)),
  ]);
  asm.add('cable-1', 'Harness (illustrative)', harness(L1, 0.09), { parent: j1, base: '#1d1f23', explode: V(-0.45, 0.2, 0) });
  asm.add('cable-2', 'Harness (illustrative)', harness(L2, 0.075), { parent: j2, base: '#1d1f23', explode: V(0.45, 0.2, 0) });
  // wrist camera beside the palm
  asm.add('camera', 'Wrist camera (illustrative)', mergeGeometries([
    roundedBox(0.07, 0.045, 0.05, 0.008).translate(0, 0, 0),
    new THREE.CylinderGeometry(0.014, 0.016, 0.02, 20).rotateX(Math.PI / 2).translate(-0.015, 0, 0.033),
    new THREE.CylinderGeometry(0.014, 0.016, 0.02, 20).rotateX(Math.PI / 2).translate(0.015, 0, 0.033),
  ]), { parent: palm.group, at: V(0, 0.02, 0.085), base: '#1d1f23', explode: V(0, 0.1, 0.25) });
  const joints = [j0, j1, j2, j3, j4];
  const tmp = new THREE.Vector3();
  const setJoints = (q: number[]) => {
    j0.rotation.y = q[0];
    j1.rotation.z = q[1];
    j2.rotation.z = q[2];
    j3.rotation.z = q[3];
    j4.rotation.y = q[4];
    const g = q[5] ?? 0.5;
    jawL.rest.x = -0.03 - 0.05 * g; jawR.rest.x = 0.03 + 0.05 * g;
  };
  const tcp = () => { palm.group.updateWorldMatrix(true, false); return palm.group.localToWorld(tmp.set(0, L3 - 0.02, 0)).clone(); };
  // Planar 2-link inverse kinematics with the tool held at angle `toolDown` below horizontal.
  const ik = (t: THREE.Vector3, toolDown = Math.PI / 2) => {
    const yaw = Math.atan2(-t.z, t.x);
    const rr = Math.hypot(t.x, t.z);
    const sy = h + 0.2;
    const wl = L3 + 0.12;
    const wx = rr - wl * Math.cos(toolDown);
    const wy = t.y - sy + wl * Math.sin(toolDown);
    const d2 = wx * wx + wy * wy;
    const c2 = (d2 - L1 * L1 - L2 * L2) / (2 * L1 * L2);
    if (Math.abs(c2) > 1) return null;
    const e = -Math.acos(c2); // elbow up
    const s = Math.atan2(wy, wx) - Math.atan2(L2 * Math.sin(e), L1 + L2 * Math.cos(e));
    // joint angles measured from vertical (links point up at zero)
    const q1 = s - Math.PI / 2;
    const q2 = e;
    const q3 = -toolDown - (q1 + q2) - Math.PI / 2;
    return [yaw, q1, q2, q3, 0, 0.5];
  };
  asm.finishes({ '*': ['anodised'], j: ['anodised', '#2e3238'], link: ['carbon', '#2a2c30'], palm: ['anodised', '#2e3238'], jaw: ['alloy', '#d5d8dc'], base: ['anodised', '#25282d'], drive: ['steel'], collar: ['alloy', '#b8bcc2'], cable: ['polymer', '#18191c'], camera: ['polymer', '#1d1f23'] });
  return {
    asm, joints, setJoints, ik, tcp, L: [L1, L2, L3], h,
    anchors: {
      j1: () => j0.getWorldPosition(new THREE.Vector3()).add(V(0.25, 0.05, 0)),
      j2: () => j1.getWorldPosition(new THREE.Vector3()),
      j3: () => j2.getWorldPosition(new THREE.Vector3()),
      wrist: () => j3.getWorldPosition(new THREE.Vector3()),
      gripper: () => tcp(),
    },
  };
}

/* --------------------------------------------------------------- gripper */
export interface GripperModel {
  asm: Assembly;
  /** 0 open, 1 closed on the object */
  setGrip: (k: number) => void;
  setRotation: (a: number) => void;
  anchors: Record<string, THREE.Vector3>;
  object: THREE.Mesh;
  fingerHeight: number;
  /** Swap the mounting part between the original and the topology-optimised design */
  setTopology: (after: boolean) => void;
  internals: THREE.Object3D[];
}

export function buildGripper(palette: Palette, opts: { detail?: boolean } = {}): GripperModel {
  const asm = new Assembly(palette);
  const pla = '#d8d4ca', tpu = palette.accent, dark = '#3a3d42';
  const rotor = new THREE.Group(); asm.root.add(rotor);
  // Enclosure with a separate snap-fit cover and vent slots (proportions illustrative)
  const box = mergeGeometries([
    roundedBox(0.92, 0.6, 0.4, 0.06).rotateX(Math.PI / 2).translate(0, 0.2, 0),
    ...[-0.2, -0.1, 0, 0.1, 0.2].map((x) => new THREE.BoxGeometry(0.035, 0.008, 0.26).translate(x, 0.405, 0)),
  ]);
  asm.add('enclosure', 'Electronics enclosure', box, { base: pla, explode: V(0, 0.45, 0), at: V(0, 0.92, 0) });
  asm.add('cover', 'Snap-fit cover', mergeGeometries([roundedBox(0.94, 0.62, 0.05, 0.06).rotateX(Math.PI / 2).translate(0, 0.425, 0), roundedBox(0.8, 0.48, 0.012, 0.04).rotateX(Math.PI / 2).translate(0, 0.456, 0), ...[-1, 1].map((sx) => new THREE.BoxGeometry(0.03, 0.05, 0.12).translate(sx * 0.475, 0.39, 0))]), { base: '#cfcabe', explode: V(0, 0.9, 0), at: V(0, 0.92, 0) });
  // a generic hobby servo: case, mounting ears with screws, output spline and horn
  const servo = (w: number, hh: number, d: number) => {
    const ear = new THREE.Shape(); ear.moveTo(-w * 0.68, -d / 2); ear.lineTo(w * 0.68, -d / 2); ear.lineTo(w * 0.68, d / 2); ear.lineTo(-w * 0.68, d / 2); ear.closePath();
    [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => { const hp = new THREE.Path(); hp.absarc(sx * w * 0.6, sz * d * 0.25, d * 0.06, 0, Math.PI * 2, true); ear.holes.push(hp); }));
    return mergeGeometries([
      roundedBox(w, hh, d, Math.min(w, hh) * 0.06),
      new THREE.ExtrudeGeometry(ear, { depth: hh * 0.1, bevelEnabled: false, curveSegments: 10 }).rotateX(Math.PI / 2).translate(0, hh * 0.35, 0),
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => new THREE.CylinderGeometry(d * 0.07, d * 0.07, hh * 0.06, 6).translate(sx * w * 0.6, hh * 0.38, sz * d * 0.25))),
      new THREE.CylinderGeometry(d * 0.2, d * 0.2, hh * 0.12, 24).translate(w * 0.25, hh * 0.56, 0),
      new THREE.CylinderGeometry(d * 0.09, d * 0.09, hh * 0.2, 12).translate(w * 0.25, hh * 0.66, 0),
      roundedBox(w * 0.55, d * 0.22, hh * 0.05, d * 0.1).rotateX(Math.PI / 2).translate(w * 0.25, hh * 0.76, 0),
      new THREE.BoxGeometry(w * 0.08, hh * 0.18, d * 0.3).translate(-w * 0.53, -hh * 0.2, 0),
    ]);
  };
  asm.add('servo-rot', 'Rotation servo', servo(0.4, 0.2, 0.2).rotateX(Math.PI), { at: V(0, 0.8, 0), base: dark, explode: V(0.7, 0.3, 0) });
  const head = new THREE.Group(); head.position.y = 0.66; rotor.add(head);
  // Mounting part with the lightening pockets suggested by the topology study (pattern illustrative)
  const plate = new THREE.Shape(); plate.moveTo(-0.45, -0.25); plate.lineTo(0.45, -0.25); plate.lineTo(0.45, 0.25); plate.lineTo(-0.45, 0.25); plate.closePath();
  [[-0.3, 0], [0.3, 0], [0, 0.13], [0, -0.13]].forEach(([x, y]) => { const h = new THREE.Path(); h.absellipse(x, y, x ? 0.08 : 0.12, x ? 0.14 : 0.06, 0, Math.PI * 2, true); plate.holes.push(h); });
  const mountGeo = new THREE.ExtrudeGeometry(plate, { depth: 0.07, bevelEnabled: false, curveSegments: 12 }).rotateX(Math.PI / 2).translate(0, 0.035, 0);
  asm.add('linkplate', 'Linkage plate and hex bolts (illustrative)', mergeGeometries([mountGeo, ...[[-0.39, -0.19], [0.39, -0.19], [-0.39, 0.19], [0.39, 0.19]].map(([x, z]) => hexBolt(0.03, 0.06).translate(x, 0.07, z))]), { parent: head, base: '#2a2c30', explode: V(0, 0.25, 0) });
  // The mounting part (handle) from the topology study, on the end of the enclosure: before, solid legs;
  // after, I-section legs. Proportions follow the two published SolidWorks images, not the team's file.
  const handleGeo = (after: boolean) => {
    const H = 0.3, D = 0.2, t = 0.055, span = 0.42;
    const leg = (x: number) => after
      ? [new THREE.BoxGeometry(t, H, 0.035).translate(x, H / 2, D / 2 - 0.0175), new THREE.BoxGeometry(t, H, 0.035).translate(x, H / 2, -D / 2 + 0.0175), new THREE.BoxGeometry(t * 0.45, H, D - 0.07).translate(x, H / 2, 0)]
      : [new THREE.BoxGeometry(t, H, D).translate(x, H / 2, 0)];
    const g = mergeGeometries([
      ...leg(-span / 2), ...leg(span / 2),
      roundedBox(span + t, 0.05, D, 0.02).translate(0, H + 0.02, 0),
      ...[-1, 1].map((sx) => new THREE.BoxGeometry(0.1, 0.03, D).translate(sx * (span / 2 + 0.06), 0.015, 0)),
    ].map((x) => x.index ? x.toNonIndexed() : x));
    g.rotateZ(Math.PI / 2); g.translate(-0.46, 1.12, 0);
    return g;
  };
  const handle = asm.add('mount', 'Mounting part, redrawn after the topology study', handleGeo(true), { base: '#25272b', explode: V(-0.55, 0, 0) });
  const handleBefore = handleGeo(false);
  const handleAfter = handle.mesh.geometry;
  const setTopology = (after: boolean) => {
    handle.mesh.geometry = after ? handleAfter : handleBefore;
    const old = handle.edges.geometry; handle.edges.geometry = new THREE.EdgesGeometry(handle.mesh.geometry, 28); old.dispose();
  };
  // Enclosure internals after the published assembly image: two cells, an Arduino Nano, two potentiometers and a rocker switch
  const internals = [
    asm.add('cells', 'Battery cells', mergeGeometries([0.12, -0.08].map((z) => new THREE.CylinderGeometry(0.075, 0.075, 0.42, 24).rotateZ(Math.PI / 2).translate(0.12, 1.02 + 0.06, z))), { base: '#2f3f8f', explode: V(0.2, 0.75, 0) }),
    asm.add('nano', 'Arduino Nano', pcb(0.34, 0.14, 5).translate(-0.24, 0.95, -0.12), { base: '#1d5c8a', finish: 'pcb', explode: V(-0.2, 0.65, 0) }),
    asm.add('pots', 'Potentiometers', mergeGeometries([-0.3, -0.12].flatMap((x) => [new THREE.CylinderGeometry(0.05, 0.05, 0.08, 20).translate(x, 1.2, 0.18), new THREE.CylinderGeometry(0.018, 0.018, 0.2, 14).translate(x, 1.36, 0.18)])), { base: '#c9a86a', explode: V(0, 1.05, 0.2) }),
    asm.add('switch', 'Power switch', mergeGeometries([new THREE.CylinderGeometry(0.06, 0.06, 0.1, 24).translate(0.06, 1.3, 0.2), roundedBox(0.08, 0.05, 0.03, 0.01).rotateX(Math.PI / 2).translate(0.06, 1.37, 0.2)]), { base: '#c3262e', explode: V(0, 1.05, 0.25) }),
  ];
  // Synchronising spur gears: 16 teeth, module 0.022 here, so 0.352 apart; each is fixed to its finger
  const zT = 16, mod = 0.022, cd = zT * mod; // centre distance = m z for two equal gears
  const pivY = -0.14;
  const pivotL = new THREE.Group(); pivotL.position.set(-cd / 2, pivY, 0); head.add(pivotL);
  const pivotR = new THREE.Group(); pivotR.position.set(cd / 2, pivY, 0); head.add(pivotR);
  const gearL = asm.add('gear-l', 'Synchronising spur gear', gearGeometry(zT, mod, 0.06, 0.04), { parent: pivotL, at: V(0, 0, 0.19), base: pla, explode: V(-0.2, 0, 0.5) });
  const gearR = asm.add('gear-r', 'Synchronising spur gear', gearGeometry(zT, mod, 0.06, 0.04), { parent: pivotR, at: V(0, 0, 0.19), base: pla, explode: V(0.2, 0, 0.5) });
  // mesh phase: a tooth of the left gear in a gap of the right one on the line of centres
  gearL.mesh.rotation.z = 0; gearL.edges.rotation.z = 0;
  gearR.mesh.rotation.z = Math.PI + Math.PI / zT; gearR.edges.rotation.z = Math.PI + Math.PI / zT;
  [pivotL, pivotR].forEach((pv) => { const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 12).rotateX(Math.PI / 2), asm.material('#9aa0a6')); pv.add(pin); });
  asm.add('servo-grip', 'Grip servo', servo(0.3, 0.16, 0.2).rotateX(-Math.PI / 2), { parent: head, at: V(0, -0.1, -0.16), base: dark, explode: V(0, 0, -0.6) });
  if (opts.detail && !LITE.on) {
    // V5 detail (illustrative): cover screws into heat-set inserts, a flanged bearing and an
    // e-clip on each finger pivot, and the two servo leads routed to the controller
    asm.add('fixings', 'Cover screws (illustrative)', screwsAt([[-0.4, -0.24], [0.4, -0.24], [-0.4, 0.24], [0.4, 0.24]], 0.03, 0.06), { at: V(0, 0.92 + 0.45, 0), base: '#2b2d31', explode: V(0, 1.1, 0) });
    asm.add('pivot-brg', 'Finger pivot hardware (illustrative)', mergeP([-1, 1].flatMap((sx) => [
      ballBearing(0.018, 0.042, 0.026, 8).rotateX(Math.PI / 2).translate(sx * cd / 2, pivY, 0.24),
      new THREE.TorusGeometry(0.024, 0.004, 6, 18).translate(sx * cd / 2, pivY, -0.245),
    ])), { parent: head, base: '#c4c8cd', explode: V(0, 0, 0.6) });
    asm.add('leads', 'Servo leads (routing illustrative)', cable([V(0.18, 0.86, 0.08), V(0.26, 0.9, 0.1), V(0.3, 0.98, 0.04), V(0.28, 1.04, -0.04)], 0.012, 6), { base: '#1b1c1f', explode: V(0, 0.4, 0.3) });
    asm.add('leads-grip', 'Servo leads (routing illustrative)', cable([V(-0.16, 0.53, -0.15), V(-0.22, 0.6, -0.2), V(-0.14, 0.72, -0.16), V(-0.06, 0.79, -0.11)], 0.012, 6), { parent: rotor, base: '#1b1c1f', explode: V(0, 0.4, -0.3) });
  }
  const H = 0.9;
  const fGeo = (bend: number) => { const g = finger(H, 0.3, 0.28, 6, bend); g.rotateZ(Math.PI); return g; };
  const fL = asm.add('finger-l', 'TPU finger, fin-ray ribs', fGeo(0), { parent: pivotL, at: V(-0.02, -0.02, 0), base: tpu, explode: V(-0.4, -0.2, 0), edgeAngle: 20 });
  const fR = asm.add('finger-r', 'TPU finger, fin-ray ribs', fGeo(0), { parent: pivotR, at: V(0.02, -0.02, 0), base: tpu, explode: V(0.4, -0.2, 0), edgeAngle: 20 });
  fR.mesh.scale.x = -1; fR.edges.scale.x = -1;
  // the test object from the report: a reel of solder wire (reel proportions generic)
  const reel = opts.detail && !LITE.on;
  const object = new THREE.Mesh(reel
    ? mergeP([
      lathe([[0.045, -0.11], [0.17, -0.11], [0.17, -0.088], [0.075, -0.082], [0.075, 0.082], [0.17, 0.088], [0.17, 0.11], [0.045, 0.11], [0.045, -0.11]], 48),
      ...Array.from({ length: 6 }, (_, i) => new THREE.BoxGeometry(0.012, 0.004, 0.05).translate(0.12, 0.112, 0).rotateY((i / 6) * Math.PI * 2)),
    ]).rotateX(Math.PI / 2)
    : new THREE.CylinderGeometry(0.17, 0.17, 0.22, 36).rotateX(Math.PI / 2), asm.material(reel ? '#26282c' : '#8e9196', reel ? { finish: 'polymer' } : {}));
  object.position.set(0, -0.2, 0);
  const objEdges = new THREE.LineSegments(new THREE.EdgesGeometry(object.geometry, 30), new THREE.LineBasicMaterial({ color: palette.ink }));
  object.add(objEdges);
  if (reel) {
    // the wound wire: close turns between the flanges
    const turns: [number, number][] = [];
    for (let i = 0; i <= 40; i++) { const z = -0.08 + (0.16 * i) / 40; turns.push([0.142 + (i % 2) * 0.003, z]); }
    const wound = new THREE.Mesh(lathe([[0.076, -0.08], ...turns, [0.076, 0.08]], 48).rotateX(Math.PI / 2), asm.material('#b9bcc0', { finish: 'alloy' }));
    wound.castShadow = true; object.add(wound);
  }
  // The illustrative bend is drawn from a small cache of pre-bent shapes, built once each and
  // shared by both fingers, so closing the gripper never rebuilds geometry mid-animation
  // (rebuilding it every frame caused visible hitches on integrated graphics).
  const BEND_STEPS = 12;
  const bendCache: { mesh: THREE.BufferGeometry; edges: THREE.BufferGeometry }[] = [];
  const bent = (i: number) => {
    if (!bendCache[i]) { const g = fGeo(-(i / BEND_STEPS) * 0.55); bendCache[i] = { mesh: g, edges: new THREE.EdgesGeometry(g, 20) }; }
    return bendCache[i];
  };
  for (let i = 0; i <= BEND_STEPS; i++) bent(i);
  let lastStep = -1;
  const setGrip = (k: number) => {
    const a = 0.28 - 0.42 * Math.min(1, k * 1.4);
    // the fingers turn with their gears, equal and opposite: the gear pair keeps them symmetric
    pivotL.rotation.z = -a; pivotR.rotation.z = a;
    const step = Math.round(Math.max(0, (k - 0.55) / 0.45) * BEND_STEPS);
    if (step !== lastStep) {
      lastStep = step;
      const b = bent(step);
      [fL, fR].forEach((f) => { f.mesh.geometry = b.mesh; f.edges.geometry = b.edges; });
    }
  };
  const setRotation = (a: number) => { rotor.rotation.y = a; };
  setGrip(0);
  asm.finishes({ '*': ['pla'], finger: ['tpu', '#2a2c30'], fixings: ['steel', '#2b2d31'], 'pivot-brg': ['steel', '#c4c8cd'], leads: ['rubber', '#1b1c1f'], servo: ['satin', '#2f6fb3'], gear: ['pla', '#e8e4da'], plate: ['alloy', '#b9bec4'], collar: ['steel'], linkplate: ['pla', '#2a2c30'], mount: ['pla', '#25272b'], cells: ['polymer', '#2f3f8f'], nano: ['pcb', '#1d5c8a'], pots: ['brass', '#c9a86a'], switch: ['gloss', '#c3262e'] });
  return {
    asm, setGrip, setRotation, object, fingerHeight: H, setTopology, internals: internals.map((p) => p.group),
    anchors: { finger: V(-0.42, -0.5, 0.15), gears: V(0.2, 0.52, 0.25), mount: V(-0.78, 1.12, 0.12), enclosure: V(0.5, 1.3, 0.25), servo: V(-0.27, 0.8, 0.12) },
  };
}

/* -------------------------------------------------------------- building */
export interface BuildingModel {
  asm: Assembly;
  disciplines: Record<string, THREE.Object3D[]>;
  clash: { a: THREE.Object3D; b: THREE.Object3D; marker: THREE.Object3D; resolve: (k: number) => void };
  /** The coordination register: every clash the check finds, with where to look and how it is resolved */
  clashes: BuildingClash[];
  anchors: Record<string, THREE.Vector3>;
  F: number; floors: number; basement: boolean;
}
export interface BuildingClash {
  id: string; type: 'Hard' | 'Clearance'; level: string; title: string; fix: string;
  part: string; at: THREE.Vector3; view: { pos: [number, number, number]; target: [number, number, number]; radius: number };
  marker: THREE.Object3D; resolve: (k: number) => void;
}

export const MEP_COLOURS: Record<string, string> = {
  hvac: '#4f86b8', water: '#3f9a63', hot: '#d1572b', drainage: '#8a6a45', fire: '#c3262e', power: '#7d63a8', sensors: '#e2b23a', structure: '#d9d5cb',
};

export function buildBuilding(palette: Palette, opts: { basement?: boolean; detail?: boolean } = {}): BuildingModel {
  const basement = !!opts.basement;
  // V5: fittings, joints and supports on every run (environment page only; the home exhibit stays light)
  const rich = !!opts.detail && !LITE.on;
  const withFit = (g: THREE.BufferGeometry, extra: () => THREE.BufferGeometry[]) => rich ? mergeAll([g, ...extra()]) : g;
  const asm = new Assembly(palette);
  const W = 3.6, D = 2.2, F = 0.9, floors = 3, slab = 0.06;
  const disc: Record<string, THREE.Object3D[]> = { structure: [], hvac: [], water: [], hot: [], drainage: [], fire: [], power: [], sensors: [] };
  const B = basement ? F : 0; // depth of the basement below ground
  for (let i = 0; i <= floors; i++) {
    const p = asm.add(`slab-${i}`, i === floors ? 'Roof slab' : `Floor slab ${i}`, new THREE.BoxGeometry(W, slab, D), { at: V(0, i * F, 0), explode: V(0, i * 0.5, 0), base: MEP_COLOURS.structure, opacity: i === floors ? 0.35 : 0.9, hatch: 0.35 });
    disc.structure.push(p.group);
  }
  [[-W / 2 + 0.1, -D / 2 + 0.1], [W / 2 - 0.1, -D / 2 + 0.1], [-W / 2 + 0.1, D / 2 - 0.1], [W / 2 - 0.1, D / 2 - 0.1], [0, -D / 2 + 0.1], [0, D / 2 - 0.1]].forEach(([x, z], i) => {
    const p = asm.add(`col-${i}`, 'Column', new THREE.BoxGeometry(0.09, F * floors + B, 0.09).translate(0, (F * floors - B) / 2, 0), { at: V(x, 0, z), base: MEP_COLOURS.structure, hatch: 0.3 });
    disc.structure.push(p.group);
  });
  // perimeter downstand beams under each floor
  for (let i = 1; i <= floors; i++) {
    const bh = 0.07, bw = 0.06, y = i * F - slab / 2 - bh / 2;
    const beams = mergeGeometries([
      new THREE.BoxGeometry(W, bh, bw).translate(0, y, -D / 2 + bw / 2), new THREE.BoxGeometry(W, bh, bw).translate(0, y, D / 2 - bw / 2),
      new THREE.BoxGeometry(bw, bh, D).translate(-W / 2 + bw / 2, y, 0), new THREE.BoxGeometry(bw, bh, D).translate(W / 2 - bw / 2, y, 0),
    ]); // no central beam: it would cross the supply duct, in a chapter about clashes
    disc.structure.push(asm.add(`beam-${i}`, 'Perimeter beams', beams, { explode: V(0, i * 0.5, 0), base: MEP_COLOURS.structure, hatch: 0.3 }).group);
  }
  // curtain-wall mullions and transoms on the two far faces, so the services stay in view
  {
    const m: THREE.BufferGeometry[] = [], t = 0.018;
    for (let k = 0; k <= 12; k++) m.push(new THREE.BoxGeometry(t, F * floors, t).translate(-W / 2 + (k / 12) * W, F * floors / 2, -D / 2 - 0.02));
    for (let k = 0; k <= 7; k++) m.push(new THREE.BoxGeometry(t, F * floors, t).translate(-W / 2 - 0.02, F * floors / 2, -D / 2 + (k / 7) * D));
    for (let i = 0; i <= floors; i++) { m.push(new THREE.BoxGeometry(W, t, t).translate(0, i * F + 0.02, -D / 2 - 0.02)); m.push(new THREE.BoxGeometry(t, t, D).translate(-W / 2 - 0.02, i * F + 0.02, 0)); }
    disc.structure.push(asm.add('facade', 'Curtain-wall framing', mergeGeometries(m), { base: '#8d949b', explode: V(-0.3, 0, -0.5), edgeAngle: 60 }).group);
    const glass = mergeGeometries([new THREE.PlaneGeometry(W, F * floors).translate(0, F * floors / 2, -D / 2 - 0.025), new THREE.PlaneGeometry(D, F * floors).rotateY(Math.PI / 2).translate(-W / 2 - 0.025, F * floors / 2, 0)]);
    disc.structure.push(asm.add('glazing', 'Glazing', glass, { base: '#a9c3d4', opacity: 0.16, explode: V(-0.3, 0, -0.5), edgeAngle: 89 }).group);
  }
  if (rich) {
    // roof edge protection: posts, top and mid rails and a toe board round the roof slab (generic)
    const yR = F * floors + slab / 2, g: THREE.BufferGeometry[] = [], e = 0.04;
    const xs = [-W / 2 + e, W / 2 - e], zs = [-D / 2 + e, D / 2 - e];
    for (let x = xs[0]; x <= xs[1] + 1e-6; x += (xs[1] - xs[0]) / 12) zs.forEach((z) => g.push(new THREE.BoxGeometry(0.012, 0.14, 0.012).translate(x, yR + 0.07, z)));
    for (let z = zs[0] + (zs[1] - zs[0]) / 7; z < zs[1] - 1e-6; z += (zs[1] - zs[0]) / 7) xs.forEach((x) => g.push(new THREE.BoxGeometry(0.012, 0.14, 0.012).translate(x, yR + 0.07, z)));
    [0.14, 0.075].forEach((h) => {
      zs.forEach((z) => g.push(new THREE.BoxGeometry(W - 2 * e, 0.01, 0.01).translate(0, yR + h, z)));
      xs.forEach((x) => g.push(new THREE.BoxGeometry(0.01, 0.01, D - 2 * e).translate(x, yR + h, 0)));
    });
    zs.forEach((z) => g.push(new THREE.BoxGeometry(W - 2 * e, 0.025, 0.004).translate(0, yR + 0.0125, z)));
    xs.forEach((x) => g.push(new THREE.BoxGeometry(0.004, 0.025, D - 2 * e).translate(x, yR + 0.0125, 0)));
    disc.structure.push(asm.add('guard', 'Roof edge protection', mergeAll(g), { base: '#a3aab1', explode: V(0, floors * 0.5, 0), edgeAngle: 60 }).group);
  }
  // roof plant
  const ahuGeo = mergeGeometries([
    roundedBox(0.9, 0.36, 0.5, 0.02).translate(0, 0.18, 0),
    ...[-0.3, 0, 0.3].map((x) => new THREE.BoxGeometry(0.006, 0.34, 0.505).translate(x, 0.18, 0)),
    new THREE.CylinderGeometry(0.11, 0.11, 0.03, 28).translate(0.2, 0.37, 0),
    new THREE.CylinderGeometry(0.11, 0.11, 0.03, 28).translate(-0.2, 0.37, 0),
    ...[-1, 1].map((sx) => new THREE.BoxGeometry(0.04, 0.05, 0.56).translate(sx * 0.4, 0.025, 0)),
    // V5: intake louvres, fan guards, access-door hinges and handles, a base frame (generic)
    ...(rich ? [
      ...Array.from({ length: 7 }, (_, k) => new THREE.BoxGeometry(0.012, 0.024, 0.42).rotateZ(0.5).translate(-0.455, 0.07 + k * 0.04, 0)),
      ...[-0.2, 0.2].flatMap((x) => [new THREE.TorusGeometry(0.1, 0.006, 6, 28).rotateX(Math.PI / 2).translate(x, 0.39, 0), ...[0, 1, 2, 3].map((k) => new THREE.BoxGeometry(0.2, 0.006, 0.006).rotateY((k * Math.PI) / 4).translate(x, 0.39, 0))]),
      ...[-0.15, 0.15].flatMap((x) => [new THREE.BoxGeometry(0.012, 0.05, 0.03).translate(x + 0.1, 0.2, 0.258), ...[0.08, 0.28].map((y) => new THREE.CylinderGeometry(0.008, 0.008, 0.04, 8).translate(x - 0.13, y, 0.256))]),
      new THREE.BoxGeometry(0.94, 0.03, 0.04).translate(0, 0.015, 0.25), new THREE.BoxGeometry(0.94, 0.03, 0.04).translate(0, 0.015, -0.25),
    ] : []),
  ]);
  const ahu = asm.add('ahu', 'Air-handling unit', ahuGeo, { at: V(-0.9, F * floors + slab / 2, -0.4), base: '#9fa6ad', explode: V(0, 0.8, 0) });
  disc.hvac.push(ahu.group);
  const tank = asm.add('tank', 'Water storage tank', withFit(new THREE.CylinderGeometry(0.2, 0.2, 0.42, 32).translate(0, 0.21, 0), () => [
    ...[0.08, 0.21, 0.34].map((y) => ringY(0.199, 0.208, 0.02, 32).translate(0, y, 0)),
    new THREE.CylinderGeometry(0.07, 0.07, 0.03, 20).translate(0.06, 0.435, 0.04), new THREE.CylinderGeometry(0.03, 0.03, 0.05, 12).translate(-0.1, 0.44, -0.05),
  ]), { at: V(1.1, F * floors + slab / 2, -0.5), base: '#a8b1a6', explode: V(0, 0.8, 0) });
  disc.water.push(tank.group);
  const pump = asm.add('pump', 'Fire pump set', rich ? mergeAll([
    // base frame, motor with cooling fins, coupling guard and an end-suction pump volute (generic)
    new THREE.BoxGeometry(0.42, 0.03, 0.22).translate(0, 0.015, 0),
    new THREE.CylinderGeometry(0.065, 0.065, 0.18, 24).rotateZ(Math.PI / 2).translate(-0.09, 0.11, 0),
    ...Array.from({ length: 12 }, (_, k) => new THREE.BoxGeometry(0.16, 0.014, 0.006).translate(0, 0.068, 0).rotateX((k / 12) * Math.PI * 2).translate(-0.09, 0.11, 0)),
    new THREE.BoxGeometry(0.06, 0.08, 0.1).translate(0.03, 0.09, 0),
    lathe([[0, -0.04], [0.08, -0.04], [0.085, -0.02], [0.085, 0.03], [0.05, 0.05], [0, 0.05]], 24).rotateZ(Math.PI / 2).translate(0.12, 0.11, 0),
    new THREE.CylinderGeometry(0.03, 0.03, 0.1, 14).translate(0.13, 0.2, 0),
    new THREE.CylinderGeometry(0.03, 0.03, 0.08, 14).rotateZ(Math.PI / 2).translate(0.2, 0.11, 0),
  ]) : new THREE.BoxGeometry(0.4, 0.22, 0.25).translate(0, 0.11, 0), { at: V(1.2, slab / 2 - B, 0.6), base: '#b5484d', explode: V(0.4, basement ? -0.5 : 0, 0.4) });
  disc.fire.push(pump.group);
  const clashes: BuildingClash[] = [];
  const ring = (at: THREE.Vector3) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), new THREE.MeshBasicMaterial({ color: palette.accent, wireframe: true, transparent: true, opacity: 0.9, depthTest: false }));
    m.position.copy(at); m.visible = false; m.renderOrder = 10; asm.root.add(m); return m;
  };
  if (basement) {
    // basement plant room: a generic arrangement, not any real building
    const ex = V(0, -0.5, 0), yb = -B + slab / 2;
    disc.structure.push(asm.add('slab-b', 'Basement slab', new THREE.BoxGeometry(W, slab, D), { at: V(0, -B, 0), explode: ex, base: MEP_COLOURS.structure, hatch: 0.35 }).group);
    disc.structure.push(asm.add('walls-b', 'Retaining walls', mergeGeometries([
      new THREE.BoxGeometry(W + 0.12, B, 0.1).translate(0, -B / 2, -D / 2 - 0.05),
      new THREE.BoxGeometry(0.1, B, D).translate(-W / 2 - 0.05, -B / 2, 0),
    ]), { explode: ex, base: '#b9b6ae', opacity: 0.55, hatch: 0.4 }).group);
    disc.hot.push(asm.add('boiler', 'Boiler (generic)', mergeGeometries([
      roundedBox(0.5, 0.55, 0.4, 0.03).translate(0, 0.275, 0),
      new THREE.CylinderGeometry(0.05, 0.05, 0.3, 16).translate(0.12, 0.7, 0.05),
      new THREE.BoxGeometry(0.16, 0.1, 0.012).translate(-0.1, 0.42, 0.205),
    ]), { at: V(-1.1, yb, -0.6), base: '#c9c3b8', explode: ex }).group);
    const skid = mergeGeometries([
      new THREE.BoxGeometry(0.42, 0.04, 0.3).translate(0, 0.02, 0),
      ...[-0.1, 0.1].flatMap((x) => [new THREE.CylinderGeometry(0.055, 0.055, 0.13, 18).rotateZ(Math.PI / 2).translate(x, 0.12, 0), new THREE.BoxGeometry(0.07, 0.08, 0.09).translate(x, 0.08, 0)]),
      new THREE.CylinderGeometry(0.06, 0.06, 0.12, 16).translate(0, 0.26, -0.08),
    ]);
    disc.water.push(asm.add('booster', 'Booster pump set', skid, { at: V(0.5, yb, -0.75), base: '#5f8f70', explode: ex }).group);
    disc.water.push(asm.add('break-tank', 'Break tank', new THREE.CylinderGeometry(0.17, 0.17, 0.5, 24).translate(0, 0.25, 0), { at: V(-0.15, yb, -0.75), base: '#a8b1a6', explode: ex }).group);
    disc.water.push(asm.add('cw-b', 'Boosted cold water main', pipe([V(0.02, yb + 0.12, -0.75), V(0.29, yb + 0.12, -0.75)], 0.025), { base: MEP_COLOURS.water, explode: ex }).group);
    disc.power.push(asm.add('switchboard', 'Main switchboard', mergeGeometries([roundedBox(0.6, 0.6, 0.2, 0.01).translate(0, 0.3, 0), ...[-0.15, 0, 0.15].map((x) => new THREE.BoxGeometry(0.12, 0.4, 0.006).translate(x, 0.32, 0.1))]), { at: V(-0.75, yb, 0.95), base: '#9a90ae', explode: ex }).group);
    disc.fire.push(asm.add('fp-riser', 'Fire main riser', pipe([V(1.3, yb + 0.12, 0.6), V(1.45, yb + 0.12, 0.6), V(1.45, yb + 0.12, 0.35), V(1.2, yb + 0.12, 0.35), V(1.2, slab, 0.35), V(1.2, slab, 0.6)], 0.03), { base: MEP_COLOURS.fire, explode: V(0, -0.25, 0) }).group);
    // maintenance access zone in front of the booster set, drawn as a dashed volume
    const zoneGeo = new THREE.BoxGeometry(0.5, 0.6, 0.4).translate(0, 0.3, 0);
    const zone = asm.add('zone-b', 'Maintenance access zone', zoneGeo, { at: V(0.5, yb, -0.4), base: palette.accent, opacity: 0.12, explode: ex, edgeAngle: 1 });
    disc.water.push(zone.group);
    // C-03: the boiler's flow pipe crosses that zone; rerouted, it rises over it
    const y0 = yb + 0.35;
    const run = (lift: number) => pipe([V(-0.85, y0, -0.35), V(0.05, y0, -0.35), V(0.05, y0 + lift, -0.35), V(1.0, y0 + lift, -0.35), V(1.0, y0 + lift, -0.55)], 0.022);
    const hwA = asm.add('hw-primary', 'Hot water flow pipe (in access zone)', run(0.001), { base: MEP_COLOURS.hot, explode: ex });
    const hwB = asm.add('hw-primary-r', 'Hot water flow pipe (rerouted)', run(0.42), { base: MEP_COLOURS.hot, explode: ex });
    hwB.group.visible = false; // the scene swaps the two runs as the clash is resolved
    disc.hot.push(hwA.group, hwB.group);
    disc.hot.push(asm.add('hw-riser', 'Hot water riser', pipe([V(1.0, y0, -0.55), V(1.0, F * floors, -0.55)], 0.022), { base: MEP_COLOURS.hot, explode: V(0.2, 0, 0.25) }).group);
    const m3 = ring(V(0.5, y0, -0.35));
    clashes.push({ id: 'C-03', type: 'Clearance', level: 'Basement', title: 'Hot water flow pipe through the booster set access zone', fix: 'Pipe raised over the zone', part: 'hw-primary', at: V(0.5, y0 + 0.1, -0.35), view: { pos: [2.4, -0.1, 1.6], target: [0.3, y0 - 0.1, -0.4], radius: 0.9 }, marker: m3,
      resolve: (k) => { (m3.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k); m3.visible = !!m3.userData.on && k < 0.99; } });
    // electrical containment riser and per-floor trays
    const trayGeo = (len: number) => mergeAll([...(rich ? trayRungs(0.14, len, 0.08) : []), new THREE.BoxGeometry(0.14, 0.008, len).translate(0, -0.016, 0), new THREE.BoxGeometry(0.008, 0.04, len).translate(-0.066, 0, 0), new THREE.BoxGeometry(0.008, 0.04, len).translate(0.066, 0, 0)]);
    disc.power.push(asm.add('tray-riser', 'Cable tray riser', trayGeo(F * floors + B - 0.5).rotateX(Math.PI / 2).translate(0, (F * floors - B) / 2 + 0.25, 0), { at: V(-0.75, 0, 1.02), base: MEP_COLOURS.power, explode: V(-0.3, 0, 0.3) }).group);
  }
  const trays: Record<number, ReturnType<typeof asm.add>> = {};
  for (let i = 0; i < floors; i++) {
    const y = i * F + F - 0.16;
    const ceil = (i + 1) * F - slab / 2;
    const dPts = [V(-0.9, F * floors, -0.4), V(-0.9, y, -0.4), V(1.4, y, -0.4)];
    // trapeze positions chosen clear of the branch take-offs, the riser and the clash pipe
    const hv = asm.add(`duct-${i}`, 'Supply ductwork', withFit(duct(dPts, 0.18, 0.12), () => [
      ...ductFlanges(dPts, 0.18, 0.12, 0.34),
      ...[-0.68, -0.05, 0.62, 1.3].flatMap((x) => trapeze(V(x, y, -0.4), V(1, 0, 0), 0.09, 0.065, ceil)),
    ]), { base: MEP_COLOURS.hvac, explode: V(0, i * 0.5, -0.2), edgeAngle: 40 });
    disc.hvac.push(hv.group);
    for (let k = 0; k < 3; k++) {
      const dif = asm.add(`diff-${i}-${k}`, 'Diffuser', rich ? diffuser(0.17) : new THREE.BoxGeometry(0.16, 0.03, 0.16), { at: V(-0.4 + k * 0.7, y - (rich ? 0.095 : 0.08), 0.05), base: MEP_COLOURS.hvac, explode: V(0, i * 0.5, -0.1) });
      const bPts = [V(-0.4 + k * 0.7, y, -0.32), V(-0.4 + k * 0.7, y, 0.05)];
      const br = asm.add(`branch-${i}-${k}`, 'Branch duct', withFit(duct(bPts, 0.1, 0.08), () => [
        ...ductFlanges(bPts, 0.1, 0.08, 0.3),
        // volume control damper: quadrant handle on the branch
        new THREE.BoxGeometry(0.03, 0.012, 0.03).translate(-0.4 + k * 0.7 + 0.05, y + 0.02, -0.2),
      ]), { base: MEP_COLOURS.hvac, explode: V(0, i * 0.5, -0.1) });
      disc.hvac.push(dif.group, br.group);
    }
    const cwPts = [V(1.1, F * floors, -0.5), V(1.1, y + 0.04, -0.5), V(1.1, y + 0.04, 0.7), V(-1.3, y + 0.04, 0.7)];
    const hwPts = [V(1.0, F * floors, -0.55), V(1.0, y + 0.1, -0.55), V(1.0, y + 0.1, 0.62), V(-1.3, y + 0.1, 0.62)];
    const cw = asm.add(`cw-${i}`, 'Cold water distribution', withFit(pipe(cwPts, 0.025), () => [...pipeFittings(cwPts, 0.025, 0.5), valve(V(1.1, y + 0.04, -0.2), V(0, 0, 1), 0.025)]), { base: MEP_COLOURS.water, explode: V(0.2, i * 0.5, 0.2) });
    const hw = asm.add(`hw-${i}`, 'Hot water distribution', withFit(pipe(hwPts, 0.022), () => [...pipeFittings(hwPts, 0.022, 0.5), valve(V(1.0, y + 0.1, -0.05), V(0, 0, 1), 0.022)]), { base: MEP_COLOURS.hot, explode: V(0.2, i * 0.5, 0.25) });
    disc.water.push(cw.group); disc.hot.push(hw.group);
    // drop-rod hangers from the slab above to the pipe runs
    const hang = mergeAll([0.4, -0.3, -1.0].flatMap((x) => [
      ...(rich ? [new THREE.TorusGeometry(0.031, 0.005, 6, 16).rotateY(Math.PI / 2).translate(x, y + 0.04, 0.7), new THREE.TorusGeometry(0.028, 0.005, 6, 16).rotateY(Math.PI / 2).translate(x, y + 0.1, 0.62), new THREE.CylinderGeometry(0.004, 0.004, 0.09, 6).translate(x, y + 0.07, 0.62)] : []),
      new THREE.CylinderGeometry(0.006, 0.006, ceil - (y + 0.04), 6).translate(x, (ceil + y + 0.04) / 2, 0.7),
      new THREE.BoxGeometry(0.05, 0.008, 0.16).translate(x, y + 0.012, 0.66),
    ]));
    disc.water.push(asm.add(`hanger-${i}`, 'Pipe hangers', hang, { base: '#7d8288', explode: V(0.2, i * 0.5, 0.2) }).group);
    // drainage falls towards the stack: 1:40 slope exaggerated for legibility
    const drPts = [V(-1.3, i * F + 0.12, 0.85), V(1.5, i * F + 0.06, 0.85), V(1.5, i * F - 0.0, 0.85)];
    const dr = asm.add(`dr-${i}`, 'Drainage branch, laid to fall', withFit(pipe(drPts, 0.04), () => [...pipeFittings(drPts, 0.04, 0.6), new THREE.CylinderGeometry(0.03, 0.03, 0.03, 14).rotateZ(Math.PI / 2).translate(-1.33, i * F + 0.121, 0.85)]), { base: MEP_COLOURS.drainage, explode: V(0, i * 0.5, 0.5) });
    disc.drainage.push(dr.group);
    const fpPts = [V(1.2, slab, 0.6), V(1.2, y + 0.02, 0.6), V(1.2, y + 0.02, 0.0), V(-1.5, y + 0.02, 0.0)];
    const fp = asm.add(`fp-${i}`, 'Sprinkler main', withFit(pipe(fpPts, 0.03), () => pipeFittings(fpPts, 0.03, 0.45)), { base: MEP_COLOURS.fire, explode: V(0, i * 0.5, 0.1) });
    disc.fire.push(fp.group);
    for (let k = 0; k < 4; k++) {
      const hd = asm.add(`spr-${i}-${k}`, 'Sprinkler head', rich ? sprinkler(0.026) : new THREE.ConeGeometry(0.03, 0.06, 10).rotateX(Math.PI), { at: V(-1.3 + k * 0.75, y - (rich ? 0.0 : 0.03), 0.0), base: MEP_COLOURS.fire, explode: V(0, i * 0.5, 0.1) });
      disc.fire.push(hd.group);
    }
    if (basement) {
      // cable tray along the floor; on level 1 it was set at the pipe level, which is clash C-02
      const ty = i === 1 ? y + 0.04 : y - 0.07;
      const tg = mergeAll([...(rich ? trayRungs(0.14, 0.8, 0.07) : []), new THREE.BoxGeometry(0.14, 0.008, 0.8).translate(0, -0.016, 0), new THREE.BoxGeometry(0.008, 0.04, 0.8).translate(-0.066, 0, 0), new THREE.BoxGeometry(0.008, 0.04, 0.8).translate(0.066, 0, 0)]);
      trays[i] = asm.add(`tray-${i}`, i === 1 ? 'Cable tray (clashing)' : 'Cable tray', tg, { at: V(-0.75, ty, 0.6), base: MEP_COLOURS.power, explode: V(-0.2, i * 0.5, 0.3) });
      disc.power.push(trays[i].group);
    }
    const sn = asm.add(`sensor-${i}`, 'Instrumentation family', new THREE.SphereGeometry(0.04, 14, 10), { at: V(-1.6, i * F + 0.5, -0.9), base: MEP_COLOURS.sensors, explode: V(-0.3, i * 0.5, 0) });
    disc.sensors.push(sn.group);
  }
  const stPts = [V(1.5, F * floors, 0.85), V(1.5, basement ? -B + 0.1 : -0.05, 0.85)];
  disc.drainage.push(asm.add('stack', 'Soil stack', withFit(pipe(stPts, 0.05), () => [...pipeFittings(stPts, 0.05, 0.45), ...Array.from({ length: floors }, (_, k) => new THREE.TorusGeometry(0.058, 0.008, 6, 18).rotateX(Math.PI / 2).translate(1.5, k * F + 0.5, 0.85))]), { base: MEP_COLOURS.drainage, explode: V(0.3, 0, 0.5) }).group);
  disc.water.push(asm.add('riser', 'Water riser', pipe(basement ? [V(0.71, -B + slab / 2 + 0.12, -0.75), V(1.1, -B + slab / 2 + 0.12, -0.75), V(1.1, -B + slab / 2 + 0.12, -0.5), V(1.1, F * floors + 0.2, -0.5)] : [V(1.1, F * floors + 0.2, -0.5), V(1.1, slab, -0.5)], 0.03), { base: MEP_COLOURS.water, explode: V(0.2, 0, 0.2) }).group);

  // A deliberate clash on the top floor: a drainage branch through a duct.
  const y2 = (floors - 1) * F + F - 0.16;
  const clashPipe = asm.add('clash-pipe', 'Drainage pipe (clashing)', pipe([V(0.3, y2 + 0.25, -0.9), V(0.3, y2, -0.4), V(0.3, y2 - 0.35, 0.2)], 0.035), { base: MEP_COLOURS.drainage, explode: V(0, (floors - 1) * 0.5, 0) });
  disc.drainage.push(clashPipe.group);
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), new THREE.MeshBasicMaterial({ color: palette.accent, wireframe: true, transparent: true, opacity: 0.9, depthTest: false }));
  marker.renderOrder = 10;
  marker.position.set(0.3, y2, -0.4);
  asm.root.add(marker);
  const pipeStart = clashPipe.rest.clone();
  const resolve = (k: number) => { clashPipe.rest.copy(pipeStart).add(V(0, 0, 0.42 * k)); clashPipe.group.position.copy(clashPipe.rest); (marker.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k); marker.visible = (!basement || !!marker.userData.on) && k < 0.99; };
  clashes.unshift({ id: 'C-01', type: 'Hard', level: 'Level 2', title: 'Drainage branch through the supply duct', fix: 'Pipe rerouted beside the duct', part: 'clash-pipe', at: V(0.3, y2 + 0.15, -0.4), view: { pos: [2.3, 3.3, 1.5], target: [0.3, 2.55, -0.4], radius: 0.7 }, marker, resolve });
  if (basement) {
    const t1 = trays[1], ty0 = t1.rest.clone(), y1 = F + F - 0.16;
    const m2 = ring(V(-0.75, y1 + 0.04, 0.7));
    clashes.splice(1, 0, { id: 'C-02', type: 'Hard', level: 'Level 1', title: 'Cable tray through the cold water main', fix: 'Tray dropped below the pipework', part: 'tray-1', at: V(-0.75, y1 + 0.12, 0.7), view: { pos: [1.2, 2.6, 4.2], target: [-0.7, y1, 0.6], radius: 1.1 }, marker: m2,
      resolve: (k) => { t1.rest.copy(ty0).add(V(0, -0.11 * k, 0)); t1.group.position.copy(t1.rest); (m2.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k); m2.visible = !!m2.userData.on && k < 0.99; } });
  }
  asm.finishes({ '*': ['satin'], 'walls-b': ['concrete', '#bdbab2'], boiler: ['paint', '#cfc9be'], booster: ['paint', '#5f8f70'], 'break-tank': ['paint', '#9fb0a2'], switchboard: ['paint', '#9a90ae'], tray: ['steel', '#9a8fb0'], 'zone-b': ['glass'], 'hw-primary': ['paint'], 'hw-riser': ['paint'], 'fp-riser': ['paint'], 'cw-b': ['paint'], slab: ['concrete', '#c9c6bf'], col: ['concrete', '#bdbab2'], duct: ['steel', '#c4ccd3'], diff: ['steel', '#d9dee2'], branch: ['steel', '#c4ccd3'], ahu: ['paint', '#a9b0b6'], tank: ['paint', '#9fb0a2'], pump: ['paint', '#b5484d'], cw: ['paint'], hw: ['paint'], dr: ['satin'], fp: ['paint'], spr: ['brass'], sensor: ['polymer'], beam: ['concrete', '#c2bfb7'], facade: ['anodised', '#6f767d'], glazing: ['glass', '#a9c3d4'], hanger: ['steel'], guard: ['steel', '#a3aab1'] });
  return {
    asm, disciplines: disc,
    clash: { a: disc.hvac[0], b: clashPipe.group, marker, resolve }, clashes, F, floors, basement,
    anchors: { ahu: V(-0.9, F * floors + 0.45, -0.4), duct: V(1.2, F - 0.16, -0.4), water: V(-1.2, F + 0.1, 0.7), drainage: V(1.5, 0.4, 0.85), fire: V(1.2, 0.3, 0.6), ...(basement ? { plantroom: V(-1.1, -B + 0.75, -0.6), power: V(-0.75, -B + 0.7, 0.95), fire: V(1.2, -B + 0.4, 0.6) } : {}), sensors: V(-1.6, 0.5, -0.9), clash: V(0.3, y2 + 0.15, -0.4) },
  };
}
