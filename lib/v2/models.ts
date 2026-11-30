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
import { loftAirfoil, gearGeometry, rod, roundedBox, lathe, pipe, duct, finger, mergeGeometries } from './geometry';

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
    { z: -half, chord: 0.8908, x: -0.22, y: 0 },
    { z: 0, chord: 0.8908, x: -0.22, y: 0.0 },
    { z: half, chord: 0.8908, x: -0.22, y: 0 },
  ], 56);
  asm.add('body', 'Central body', body, { base, explode: V(0, 0.25, 0) });
  const nSec = 14;
  const wingSecs = (side: number) => Array.from({ length: nSec + 1 }, (_, i) => {
    const k = i / nSec;
    return { z: side * (half + k * span), chord: rootChord + (tipChord - rootChord) * k, x: sweep * k, y: dihedral * k };
  });
  const right = asm.add('wing-r', 'Right wing', loftAirfoil('4412', wingSecs(1), 44), { base, explode: V(0.15, 0, 0.55) });
  const left = asm.add('wing-l', 'Left wing', loftAirfoil('4412', wingSecs(-1).reverse(), 44), { base, explode: V(0.15, 0, -0.55) });
  // winglets: a short loft built along z then rotated upright
  const wl = loftAirfoil('0010', [
    { z: 0, chord: tipChord, x: 0, y: 0 },
    { z: 0.16, chord: tipChord * 0.62, x: 0.12, y: 0 },
  ], 24);
  const wlR = wl.clone(); wlR.rotateX(-Math.PI / 2); wlR.translate(sweep, dihedral, half + span);
  const wlL = wl.clone(); wlL.rotateX(-Math.PI / 2); wlL.translate(sweep, dihedral, -(half + span));
  asm.add('winglet-r', 'Winglet', wlR, { base, explode: V(0.2, 0.25, 0.8) });
  asm.add('winglet-l', 'Winglet', wlL, { base, explode: V(0.2, 0.25, -0.8) });
  const fin = loftAirfoil('0010', [
    { z: 0, chord: 0.3, x: 0, y: 0 },
    { z: 0.22, chord: 0.16, x: 0.2, y: 0 },
  ], 24);
  fin.rotateX(-Math.PI / 2); fin.translate(0.38, 0.04, 0);
  asm.add('fin', 'Fin', fin, { base, explode: V(0.1, 0.45, 0) });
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
    apply(right.mesh.geometry, baseR, bend, twist, tm);
    apply(left.mesh.geometry, baseL, bend, twist, tm);
    apply(asm.find('winglet-r')!.mesh.geometry, wlRBase, bend, twist, tm);
    apply(asm.find('winglet-l')!.mesh.geometry, wlLBase, bend, twist, tm);
    // edges are not recomputed every frame; they follow by hiding during motion
  };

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
  body?: THREE.Object3D;
  chassis?: THREE.Object3D;
}

/** Scene units: 1 = 100 mm. */
export function buildGearbox(palette: Palette, withCar = false): GearboxModel {
  const asm = new Assembly(palette);
  const mm = 0.01;
  const w = 6; // face width, mm (illustrative)
  const accent = palette.accent;
  const xA = -25, xB = xA + 26, xC = xB + 24;
  const zP1 = -6, zG1 = -6, zP2 = 6, zG2 = 6; // two planes of meshing
  const mk = (z: number, teeth: number, x: number, zOff: number, id: string, label: string, base?: string, rotOff = 0) => {
    const g = gearGeometry(teeth, 1, w, 5.3);
    g.scale(mm, mm, mm);
    const part = asm.add(id, label, g, { base, at: V(x * mm, 0, zOff * mm), explode: V(0, 0, (zOff > 0 ? 1 : -1) * 0.5 + (x * mm) * 0.2), edgeAngle: 40 });
    part.mesh.rotation.z = rotOff; part.edges.rotation.z = rotOff;
    return part;
  };
  const p1 = mk(18, 18, xA, zP1, 'pinion-1', 'Pinion 1, 18 teeth', accent);
  const g1 = mk(34, 34, xB, zG1, 'gear-1', 'Gear 1, 34 teeth', undefined, Math.PI / 34);
  const p2 = mk(18, 18, xB, zP2, 'pinion-2', 'Pinion 2, 18 teeth', accent);
  const g2 = mk(30, 30, xC, zG2, 'gear-2', 'Gear 2, 30 teeth', undefined, Math.PI / 30);
  // shafts, 5.3 mm holes in the drawing
  const shaft = (x: number, len: number, z0: number, id: string, label: string) => {
    const g = rod(V(0, 0, z0 * mm), V(0, 0, (z0 + len) * mm), 2.5 * mm, 14);
    return asm.add(id, label, g, { at: V(x * mm, 0, 0), explode: V(0, 0.35, 0), base: '#9aa0a6' });
  };
  shaft(xA, 30, -15, 'shaft-a', 'Shaft A, motor');
  shaft(xB, 34, -17, 'shaft-b', 'Shaft B, intermediate');
  shaft(xC, withCar ? 110 : 40, withCar ? -55 : -20, 'shaft-c', 'Shaft C, output');
  // housing 78.5 x 47 x 35, shown as an open shell
  const hw = 78.5, hh = 47, hd = 35, t = 2;
  const shell = mergeGeometries([
    new THREE.BoxGeometry(hw * mm, t * mm, hd * mm).translate(0, -hh / 2 * mm, 0),
    new THREE.BoxGeometry(t * mm, hh * mm, hd * mm).translate(-hw / 2 * mm, 0, 0),
    new THREE.BoxGeometry(t * mm, hh * mm, hd * mm).translate(hw / 2 * mm, 0, 0),
    new THREE.BoxGeometry(hw * mm, hh * mm, t * mm).translate(0, 0, -hd / 2 * mm),
  ]);
  const housing = asm.add('housing', 'Gearbox housing, 78.5 × 47 × 35 mm', shell, { at: V((xA + xC) / 2 * mm - 0.005, 0.0, 0), explode: V(0, -0.7, -0.2), opacity: 0.35, hatch: 0.3 });
  const motor = lathe([[0, 0], [14, 0], [14, 30], [12, 32], [4, 33], [0, 33]], 28);
  motor.rotateX(Math.PI / 2); motor.scale(mm, mm, mm); motor.translate(xA * mm, 0, -(hd / 2 + 33) * mm);
  asm.add('motor', 'Drive motor', motor, { explode: V(-0.2, 0, -0.6), base: '#6e7379' });

  const wheels: THREE.Object3D[] = [];
  let body: THREE.Object3D | undefined, chassis: THREE.Object3D | undefined;
  if (withCar) {
    const wheelGeo = () => {
      const g = lathe([[5, -13], [27, -13], [32.5, -10], [32.5, 10], [27, 13], [5, 13]], 36);
      g.rotateX(Math.PI / 2); g.scale(mm, mm, mm); return g;
    };
    const trackHalf = 0.62, wb = 1.9;
    const pts: [number, number, string][] = [[xC * mm, trackHalf, 'rl'], [xC * mm, -trackHalf, 'rr'], [xC * mm - wb, trackHalf, 'fl'], [xC * mm - wb, -trackHalf, 'fr']];
    pts.forEach(([x, z, id]) => {
      const pt = asm.add(`wheel-${id}`, 'Wheel, 65 mm diameter', wheelGeo(), { at: V(x, -0.05, z), explode: V(0, 0, z > 0 ? 0.6 : -0.6), base: '#2b2d31' });
      wheels.push(pt.group);
    });
    const plate = roundedBox(2.6, 0.04, 1.0, 0.08);
    plate.rotateX(Math.PI / 2); // roundedBox extrudes along z; rotate to lie flat
    const ch = asm.add('chassis', 'Chassis plate (illustrative)', new THREE.BoxGeometry(2.55, 0.03, 0.95), { at: V(xC * mm - 0.95, -0.27, 0), explode: V(0, -0.5, 0), base: '#c9cbce' });
    plate.dispose();
    chassis = ch.group;
    // Illustrative body shell: a lofted canopy, not the team's decals or body.
    const shellGeo = new THREE.SphereGeometry(1, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2);
    shellGeo.scale(1.4, 0.3, 0.58);
    const b = asm.add('body', 'Body shell (illustrative)', shellGeo, { at: V(xC * mm - 0.95, -0.22, 0), explode: V(0, 1.2, 0), base: '#8e9196', opacity: 1 });
    body = b.group;
  }
  const turn = (th: number) => {
    const rB = -th * 18 / 34;
    const rC = -rB * 18 / 30;
    p1.mesh.rotation.z = th; p1.edges.rotation.z = th;
    g1.mesh.rotation.z = rB + Math.PI / 34; g1.edges.rotation.z = rB + Math.PI / 34;
    p2.mesh.rotation.z = rB; p2.edges.rotation.z = rB;
    g2.mesh.rotation.z = rC + Math.PI / 30; g2.edges.rotation.z = rC + Math.PI / 30;
    wheels.forEach((wh) => { wh.rotation.z = rC; });
  };
  return {
    asm, turn, housing: housing.group, wheels, body, chassis,
    gears: { a: p1.group, b: g1.group, c: g2.group },
    anchors: {
      p1: V(xA * mm, 0.1, zP1 * mm), g1: V(xB * mm, 0.18, zG1 * mm), p2: V(xB * mm, 0.1, zP2 * mm), g2: V(xC * mm, 0.16, zG2 * mm),
      housing: V(-0.39, 0.2, 0.17), motor: V(xA * mm, 0, -0.6),
    },
  };
}

/* ---------------------------------------------------------------- engine */
export interface EngineModel {
  asm: Assembly;
  /** Set the crank angle, radians, 0 = top dead centre. */
  setAngle: (theta: number) => void;
  /** Piston displacement from TDC (m) and the rod obliquity for a crank angle. */
  kinematics: (theta: number) => { x: number; phi: number };
  anchors: Record<string, THREE.Vector3>;
  r: number; l: number; bore: number;
}

/** Scene units: 1 = 100 mm. Vertical cylinder above the crank, as in the September design. */
export function buildEngine(palette: Palette): EngineModel {
  const asm = new Assembly(palette);
  const mm = 0.01;
  const r = 15, l = 66.67, bore = 50.33, piston = 50;
  const brass = '#c9a86a', steel = '#a7adb3';
  const deck = r + l + 25; // cylinder top above crank centre
  // cylinder: tube from y = l - r - 4 to deck, outer 30 mm radius
  const cyl = lathe([[bore / 2, l - r - 6], [31, l - r - 6], [31, deck], [bore / 2, deck]], 40);
  cyl.scale(mm, mm, mm);
  asm.add('cylinder', 'Cylinder, 50.33 mm bore', cyl, { explode: V(0, 0.9, 0), opacity: 0.32, hatch: 0.25 });
  const head = new THREE.BoxGeometry(70 * mm, 12 * mm, 70 * mm).translate(0, (deck + 6) * mm, 0);
  asm.add('head', 'Cylinder head and valves', head, { explode: V(0, 1.5, 0), base: '#d7d2c6' });
  const pistonGeo = lathe([[0, 0], [piston / 2, 0], [piston / 2, 24], [0, 24]], 40);
  pistonGeo.scale(mm, mm, mm);
  const pistonPart = asm.add('piston', 'Piston, 50 mm', pistonGeo, { base: brass, explode: V(0, 0.55, 0) });
  const rodGeo = mergeGeometries([
    new THREE.BoxGeometry(8 * mm, l * mm, 5 * mm).translate(0, l / 2 * mm, 0),
    new THREE.CylinderGeometry(7 * mm, 7 * mm, 6 * mm, 20).rotateX(Math.PI / 2),
    new THREE.CylinderGeometry(5.5 * mm, 5.5 * mm, 6 * mm, 20).rotateX(Math.PI / 2).translate(0, l * mm, 0),
  ]);
  const rodPart = asm.add('rod', 'Connecting rod, 66.67 mm', rodGeo, { base: steel, explode: V(0.55, 0.2, 0.3) });
  const crankGeo = mergeGeometries([
    new THREE.BoxGeometry(14 * mm, (r + 14) * mm, 5 * mm).translate(0, (r / 2) * mm, 0),
    new THREE.CylinderGeometry(9 * mm, 9 * mm, 5 * mm, 24).rotateX(Math.PI / 2),
    new THREE.CylinderGeometry(4 * mm, 4 * mm, 18 * mm, 16).rotateX(Math.PI / 2).translate(0, r * mm, 6 * mm),
  ]);
  const crankPart = asm.add('crank', 'Crank, 15 mm radius', crankGeo, { at: V(0, 0, -6 * mm), base: steel, explode: V(-0.2, -0.35, -0.5) });
  const fly = lathe([[6, -4], [45, -4], [45, -9], [50, -9], [50, 9], [45, 9], [45, 4], [6, 4]], 48);
  fly.rotateX(Math.PI / 2); fly.scale(mm, mm, mm);
  const flyPart = asm.add('flywheel', 'Flywheel', fly, { at: V(0, 0, -22 * mm), base: '#d9d4c8', explode: V(0, 0, -0.9) });
  const shaftGeo = new THREE.CylinderGeometry(4 * mm, 4 * mm, 60 * mm, 16).rotateX(Math.PI / 2).translate(0, 0, -15 * mm);
  asm.add('shaft', 'Crankshaft', shaftGeo, { base: steel, explode: V(0, -0.6, -0.2) });
  // generator on the shaft end and belt-driven camshaft above the head
  const gen = lathe([[0, 0], [16, 0], [16, 30], [0, 30]], 28); gen.rotateX(-Math.PI / 2); gen.scale(mm, mm, mm); gen.translate(0, 0, 26 * mm);
  asm.add('generator', 'DC generator (LED output predicted, not measured)', gen, { base: '#55595f', explode: V(0, -0.2, 0.9) });
  const camGeo = new THREE.CylinderGeometry(4 * mm, 4 * mm, 60 * mm, 16).rotateX(Math.PI / 2);
  const cam = asm.add('camshaft', 'Overhead camshaft', camGeo, { at: V(0, (deck + 22) * mm, 0), base: steel, explode: V(0, 1.9, 0) });
  const lobes = new THREE.Group(); cam.group.add(lobes);
  const lobeGeo = new THREE.CylinderGeometry(7 * mm, 7 * mm, 5 * mm, 20).rotateX(Math.PI / 2);
  const lobeIn = new THREE.Mesh(lobeGeo, cam.material); lobeIn.position.set(2 * mm, 2 * mm, -12 * mm);
  const lobeEx = new THREE.Mesh(lobeGeo, cam.material); lobeEx.position.set(-2 * mm, -2 * mm, 12 * mm);
  lobes.add(lobeIn, lobeEx);
  const valveGeo = mergeGeometries([new THREE.CylinderGeometry(2 * mm, 2 * mm, 22 * mm, 10).translate(0, 11 * mm, 0), new THREE.CylinderGeometry(8 * mm, 8 * mm, 2 * mm, 18)]);
  const vin = asm.add('valve-in', 'Inlet valve', valveGeo.clone(), { at: V(0, (deck - 1) * mm, -12 * mm), base: brass, explode: V(0, 1.2, -0.4) });
  const vex = asm.add('valve-ex', 'Exhaust valve', valveGeo, { at: V(0, (deck - 1) * mm, 12 * mm), base: brass, explode: V(0, 1.2, 0.4) });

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
    // valves: inlet open on the downstroke (0..pi), exhaust on the upstroke
    const lift = 4 * mm;
    const m = ((th % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    vin.rest.y = (deck - 1) * mm - (m < Math.PI ? Math.sin(m) * lift : 0);
    vex.rest.y = (deck - 1) * mm - (m >= Math.PI ? Math.sin(m - Math.PI) * lift : 0);
  };
  setAngle(0);
  return {
    asm, setAngle, kinematics, r, l, bore,
    anchors: { piston: V(0.3, 0.75, 0), rod: V(0.12, 0.4, 0.05), crank: V(0.12, -0.05, -0.06), flywheel: V(0.45, -0.25, -0.22), valves: V(0.35, 1.15, 0), generator: V(0, -0.15, 0.6) },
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
  const base = asm.add('base', 'Base turntable', lathe([[0, 0], [0.34, 0], [0.34, 0.08], [0.24, 0.12], [0.24, h - 0.06], [0, h - 0.06]], 40), { base: dark, explode: V(0, -0.4, 0) });
  const j0 = new THREE.Group(); j0.position.y = h; base.group.add(j0);
  const turret = asm.add('j1', 'Joint 1, base yaw', new THREE.CylinderGeometry(0.2, 0.22, 0.14, 32).translate(0, 0.07, 0), { parent: j0, base: titanium, explode: V(0, 0.25, 0) });
  const j1 = new THREE.Group(); j1.position.y = 0.2; turret.group.add(j1);
  const shoulderGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.26, 28).rotateX(Math.PI / 2);
  asm.add('j2', 'Joint 2, shoulder', shoulderGeo, { parent: j1, base: accent, explode: V(0, 0, 0.4) });
  const upper = asm.add('link-1', 'Upper arm tube', rod(V(0, 0, 0), V(0, L1, 0), 0.055, 20), { parent: j1, base: titanium, explode: V(-0.3, 0.2, 0) });
  const j2 = new THREE.Group(); j2.position.y = L1; upper.group.add(j2);
  asm.add('j3', 'Joint 3, elbow', new THREE.CylinderGeometry(0.1, 0.1, 0.22, 28).rotateX(Math.PI / 2), { parent: j2, base: accent, explode: V(0, 0, 0.35) });
  const fore = asm.add('link-2', 'Forearm tube', rod(V(0, 0, 0), V(0, L2, 0), 0.045, 20), { parent: j2, base: titanium, explode: V(0.3, 0.2, 0) });
  const j3 = new THREE.Group(); j3.position.y = L2; fore.group.add(j3);
  asm.add('j4', 'Joint 4, wrist pitch', new THREE.CylinderGeometry(0.075, 0.075, 0.18, 24).rotateX(Math.PI / 2), { parent: j3, base: accent, explode: V(0, 0, 0.3) });
  const wrist = asm.add('j5', 'Joint 5, wrist roll', new THREE.CylinderGeometry(0.06, 0.06, 0.12, 24).translate(0, 0.08, 0), { parent: j3, base: dark, explode: V(0.2, 0.15, 0) });
  const j4 = new THREE.Group(); j4.position.y = 0.14; wrist.group.add(j4);
  const palm = asm.add('palm', 'Gripper palm', new THREE.BoxGeometry(0.2, 0.05, 0.1).translate(0, 0.025, 0), { parent: j4, base: dark, explode: V(0, 0.2, 0) });
  const jawGeo = new THREE.BoxGeometry(0.025, L3 - 0.08, 0.07).translate(0, (L3 - 0.08) / 2, 0);
  const jawL = asm.add('jaw-l', 'Gripper jaw', jawGeo.clone(), { parent: palm.group, at: V(-0.07, 0.05, 0), base: titanium, explode: V(-0.15, 0.1, 0) });
  const jawR = asm.add('jaw-r', 'Gripper jaw', jawGeo, { parent: palm.group, at: V(0.07, 0.05, 0), base: titanium, explode: V(0.15, 0.1, 0) });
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
}

export function buildGripper(palette: Palette): GripperModel {
  const asm = new Assembly(palette);
  const pla = '#d8d4ca', tpu = palette.accent, dark = '#3a3d42';
  const rotor = new THREE.Group(); asm.root.add(rotor);
  asm.add('enclosure', 'Electronics enclosure with snap-fit cover', roundedBox(1.2, 0.7, 0.8, 0.08).rotateX(Math.PI / 2).translate(0, 0.35, 0), { base: pla, explode: V(0, 0.6, 0), at: V(0, 0.9, 0) });
  asm.add('servo-rot', 'Rotation servo', new THREE.BoxGeometry(0.42, 0.22, 0.22), { at: V(0, 0.78, 0), base: dark, explode: V(0.7, 0.3, 0) });
  const head = new THREE.Group(); head.position.y = 0.66; rotor.add(head);
  asm.add('mount', 'Mounting part (24 % lighter after topology study)', new THREE.BoxGeometry(0.9, 0.08, 0.5), { parent: head, base: pla, explode: V(0, 0.25, 0) });
  const gearL = asm.add('gear-l', 'Synchronising spur gear', gearGeometry(16, 0.022, 0.06, 0.04).rotateX(0), { parent: head, at: V(-0.19, -0.12, 0.2), base: pla, explode: V(-0.2, 0, 0.5) });
  const gearR = asm.add('gear-r', 'Synchronising spur gear', gearGeometry(16, 0.022, 0.06, 0.04), { parent: head, at: V(0.19, -0.12, 0.2), base: pla, explode: V(0.2, 0, 0.5) });
  asm.add('servo-grip', 'Grip servo', new THREE.BoxGeometry(0.3, 0.16, 0.2), { parent: head, at: V(0, -0.12, -0.08), base: dark, explode: V(0, 0, -0.6) });
  const H = 0.9;
  const pivotL = new THREE.Group(); pivotL.position.set(-0.2, -0.16, 0); head.add(pivotL);
  const pivotR = new THREE.Group(); pivotR.position.set(0.2, -0.16, 0); head.add(pivotR);
  const fGeo = (bend: number) => { const g = finger(H, 0.3, 0.28, 5, bend); g.rotateZ(Math.PI); return g; };
  const fL = asm.add('finger-l', 'TPU finger, fin-ray ribs', fGeo(0), { parent: pivotL, base: tpu, explode: V(-0.4, -0.2, 0), edgeAngle: 20 });
  const fR = asm.add('finger-r', 'TPU finger, fin-ray ribs', fGeo(0), { parent: pivotR, base: tpu, explode: V(0.4, -0.2, 0), edgeAngle: 20 });
  fR.mesh.scale.x = -1; fR.edges.scale.x = -1;
  const object = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.22, 36).rotateX(Math.PI / 2), asm.material('#8e9196'));
  object.position.set(0, -0.15, 0);
  const objEdges = new THREE.LineSegments(new THREE.EdgesGeometry(object.geometry, 30), new THREE.LineBasicMaterial({ color: palette.ink }));
  object.add(objEdges);
  // Bend is recomputed on the CPU for the illustrative deformation view.
  let lastBend = -1;
  const setGrip = (k: number) => {
    const a = 0.28 - 0.42 * Math.min(1, k * 1.4);
    pivotL.rotation.z = -a; pivotR.rotation.z = a;
    gearL.mesh.rotation.z = a * 2; gearR.mesh.rotation.z = -a * 2; gearL.edges.rotation.z = a * 2; gearR.edges.rotation.z = -a * 2;
    const bend = Math.max(0, (k - 0.55) / 0.45) * 0.55;
    if (Math.abs(bend - lastBend) > 0.01) {
      lastBend = bend;
      [fL, fR].forEach((f) => {
        const ng = fGeo(-bend);
        const old = f.mesh.geometry; f.mesh.geometry = ng; old.dispose();
        const oe = f.edges.geometry; f.edges.geometry = new THREE.EdgesGeometry(ng, 20); oe.dispose();
      });
    }
  };
  const setRotation = (a: number) => { rotor.rotation.y = a; };
  setGrip(0);
  return {
    asm, setGrip, setRotation, object, fingerHeight: H,
    anchors: { finger: V(-0.42, -0.5, 0.15), gears: V(0.2, 0.5, 0.25), mount: V(0.45, 0.7, 0.25), enclosure: V(0.6, 1.4, 0.4), servo: V(-0.25, 0.78, 0.15) },
  };
}

/* -------------------------------------------------------------- building */
export interface BuildingModel {
  asm: Assembly;
  disciplines: Record<string, THREE.Object3D[]>;
  clash: { a: THREE.Object3D; b: THREE.Object3D; marker: THREE.Object3D; resolve: (k: number) => void };
  anchors: Record<string, THREE.Vector3>;
}

export const MEP_COLOURS: Record<string, string> = {
  hvac: '#4f86b8', water: '#3f9a63', hot: '#d1572b', drainage: '#8a6a45', fire: '#c3262e', sensors: '#e2b23a', structure: '#d9d5cb',
};

export function buildBuilding(palette: Palette): BuildingModel {
  const asm = new Assembly(palette);
  const W = 3.6, D = 2.2, F = 0.9, floors = 3, slab = 0.06;
  const disc: Record<string, THREE.Object3D[]> = { structure: [], hvac: [], water: [], hot: [], drainage: [], fire: [], sensors: [] };
  for (let i = 0; i <= floors; i++) {
    const p = asm.add(`slab-${i}`, i === floors ? 'Roof slab' : `Floor slab ${i}`, new THREE.BoxGeometry(W, slab, D), { at: V(0, i * F, 0), explode: V(0, i * 0.5, 0), base: MEP_COLOURS.structure, opacity: i === floors ? 0.35 : 0.9, hatch: 0.35 });
    disc.structure.push(p.group);
  }
  [[-W / 2 + 0.1, -D / 2 + 0.1], [W / 2 - 0.1, -D / 2 + 0.1], [-W / 2 + 0.1, D / 2 - 0.1], [W / 2 - 0.1, D / 2 - 0.1], [0, -D / 2 + 0.1], [0, D / 2 - 0.1]].forEach(([x, z], i) => {
    const p = asm.add(`col-${i}`, 'Column', new THREE.BoxGeometry(0.09, F * floors, 0.09).translate(0, F * floors / 2, 0), { at: V(x, 0, z), base: MEP_COLOURS.structure, hatch: 0.3 });
    disc.structure.push(p.group);
  });
  // roof plant
  const ahu = asm.add('ahu', 'Air-handling unit', new THREE.BoxGeometry(0.9, 0.36, 0.5).translate(0, 0.18, 0), { at: V(-0.9, F * floors + slab / 2, -0.4), base: '#9fa6ad', explode: V(0, 0.8, 0) });
  disc.hvac.push(ahu.group);
  const tank = asm.add('tank', 'Water storage tank', new THREE.CylinderGeometry(0.2, 0.2, 0.42, 24).translate(0, 0.21, 0), { at: V(1.1, F * floors + slab / 2, -0.5), base: '#a8b1a6', explode: V(0, 0.8, 0) });
  disc.water.push(tank.group);
  const pump = asm.add('pump', 'Fire pump set', new THREE.BoxGeometry(0.4, 0.22, 0.25).translate(0, 0.11, 0), { at: V(1.2, slab / 2, 0.6), base: '#b5484d', explode: V(0.4, 0, 0.4) });
  disc.fire.push(pump.group);
  for (let i = 0; i < floors; i++) {
    const y = i * F + F - 0.16;
    const hv = asm.add(`duct-${i}`, 'Supply ductwork', duct([V(-0.9, F * floors, -0.4), V(-0.9, y, -0.4), V(1.4, y, -0.4)], 0.18, 0.12), { base: MEP_COLOURS.hvac, explode: V(0, i * 0.5, -0.2), edgeAngle: 40 });
    disc.hvac.push(hv.group);
    for (let k = 0; k < 3; k++) {
      const dif = asm.add(`diff-${i}-${k}`, 'Diffuser', new THREE.BoxGeometry(0.16, 0.03, 0.16), { at: V(-0.4 + k * 0.7, y - 0.08, 0.05), base: MEP_COLOURS.hvac, explode: V(0, i * 0.5, -0.1) });
      const br = asm.add(`branch-${i}-${k}`, 'Branch duct', duct([V(-0.4 + k * 0.7, y, -0.32), V(-0.4 + k * 0.7, y, 0.05)], 0.1, 0.08), { base: MEP_COLOURS.hvac, explode: V(0, i * 0.5, -0.1) });
      disc.hvac.push(dif.group, br.group);
    }
    const cw = asm.add(`cw-${i}`, 'Cold water distribution', pipe([V(1.1, F * floors, -0.5), V(1.1, y + 0.04, -0.5), V(1.1, y + 0.04, 0.7), V(-1.3, y + 0.04, 0.7)], 0.025), { base: MEP_COLOURS.water, explode: V(0.2, i * 0.5, 0.2) });
    const hw = asm.add(`hw-${i}`, 'Hot water distribution', pipe([V(1.0, F * floors, -0.55), V(1.0, y + 0.1, -0.55), V(1.0, y + 0.1, 0.62), V(-1.3, y + 0.1, 0.62)], 0.022), { base: MEP_COLOURS.hot, explode: V(0.2, i * 0.5, 0.25) });
    disc.water.push(cw.group); disc.hot.push(hw.group);
    // drainage falls towards the stack: 1:40 slope exaggerated for legibility
    const dr = asm.add(`dr-${i}`, 'Drainage branch, laid to fall', pipe([V(-1.3, i * F + 0.12, 0.85), V(1.5, i * F + 0.06, 0.85), V(1.5, i * F - 0.0, 0.85)], 0.04), { base: MEP_COLOURS.drainage, explode: V(0, i * 0.5, 0.5) });
    disc.drainage.push(dr.group);
    const fp = asm.add(`fp-${i}`, 'Sprinkler main', pipe([V(1.2, slab, 0.6), V(1.2, y + 0.02, 0.6), V(1.2, y + 0.02, 0.0), V(-1.5, y + 0.02, 0.0)], 0.03), { base: MEP_COLOURS.fire, explode: V(0, i * 0.5, 0.1) });
    disc.fire.push(fp.group);
    for (let k = 0; k < 4; k++) {
      const hd = asm.add(`spr-${i}-${k}`, 'Sprinkler head', new THREE.ConeGeometry(0.03, 0.06, 10).rotateX(Math.PI), { at: V(-1.3 + k * 0.75, y - 0.03, 0.0), base: MEP_COLOURS.fire, explode: V(0, i * 0.5, 0.1) });
      disc.fire.push(hd.group);
    }
    const sn = asm.add(`sensor-${i}`, 'Instrumentation family', new THREE.SphereGeometry(0.04, 14, 10), { at: V(-1.6, i * F + 0.5, -0.9), base: MEP_COLOURS.sensors, explode: V(-0.3, i * 0.5, 0) });
    disc.sensors.push(sn.group);
  }
  disc.drainage.push(asm.add('stack', 'Soil stack', pipe([V(1.5, F * floors, 0.85), V(1.5, -0.05, 0.85)], 0.05), { base: MEP_COLOURS.drainage, explode: V(0.3, 0, 0.5) }).group);
  disc.water.push(asm.add('riser', 'Water riser', pipe([V(1.1, F * floors + 0.2, -0.5), V(1.1, slab, -0.5)], 0.03), { base: MEP_COLOURS.water, explode: V(0.2, 0, 0.2) }).group);

  // A deliberate clash on the top floor: a drainage branch through a duct.
  const y2 = (floors - 1) * F + F - 0.16;
  const clashPipe = asm.add('clash-pipe', 'Drainage pipe (clashing)', pipe([V(0.3, y2 + 0.25, -0.9), V(0.3, y2, -0.4), V(0.3, y2 - 0.35, 0.2)], 0.035), { base: MEP_COLOURS.drainage, explode: V(0, (floors - 1) * 0.5, 0) });
  disc.drainage.push(clashPipe.group);
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), new THREE.MeshBasicMaterial({ color: palette.accent, wireframe: true, transparent: true, opacity: 0.9 }));
  marker.position.set(0.3, y2, -0.4);
  asm.root.add(marker);
  const pipeStart = clashPipe.rest.clone();
  const resolve = (k: number) => { clashPipe.rest.copy(pipeStart).add(V(0, 0, 0.42 * k)); clashPipe.group.position.copy(clashPipe.rest); (marker.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k); marker.visible = k < 0.99; };
  return {
    asm, disciplines: disc,
    clash: { a: disc.hvac[0], b: clashPipe.group, marker, resolve },
    anchors: { ahu: V(-0.9, F * floors + 0.45, -0.4), duct: V(1.2, F - 0.16, -0.4), water: V(-1.2, F + 0.1, 0.7), drainage: V(1.5, 0.4, 0.85), fire: V(1.2, 0.3, 0.6), sensors: V(-1.6, 0.5, -0.9), clash: V(0.3, y2 + 0.15, -0.4) },
  };
}
