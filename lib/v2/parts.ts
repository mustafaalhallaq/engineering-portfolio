/**
 * V4 mechanical component library. Generic, catalogue-style parts (fasteners, bearings,
 * actuators, machined brackets, electronics) used to dress the illustrative and parametric
 * models with believable engineering detail. Every part is a plain BufferGeometry in the
 * caller's units; none of them is taken from team CAD.
 */
import * as THREE from 'three';
import { lathe, mergeGeometries, roundedBox } from './geometry';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const ni = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
export const merge = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map(ni));

/** Orients a geometry built along +y so that it runs along `axis` from `at`. */
export function place(g: THREE.BufferGeometry, at: THREE.Vector3, axis: THREE.Vector3 = V(0, 1, 0)) {
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), axis.clone().normalize());
  g.applyQuaternion(q); g.translate(at.x, at.y, at.z); return g;
}

/** ISO 4762 style socket head cap screw, head on +y at y = 0, shank down to -len. d is the thread diameter. */
export function capScrew(d: number, len: number, seg = 14): THREE.BufferGeometry {
  const k = d, dk = d * 1.5, s = d * 0.42;
  const head = lathe([[0, k * 0.55], [s, k * 0.55], [s, k * 0.98], [dk / 2 - d * 0.08, k], [dk / 2, k * 0.9], [dk / 2, d * 0.06], [dk / 2 - d * 0.06, 0], [0, 0]], seg);
  const shank = new THREE.CylinderGeometry(d / 2, d / 2, len, Math.max(6, seg - 4)).translate(0, -len / 2, 0);
  return merge([head, shank]);
}

/** Hex head bolt with a plain washer, head on +y. */
export function hexBolt(d: number, len: number): THREE.BufferGeometry {
  const s = d * 1.6;
  return merge([
    new THREE.CylinderGeometry(d * 1.05, d * 1.05, d * 0.18, 18).translate(0, d * 0.09, 0),
    new THREE.CylinderGeometry(s / Math.sqrt(3), s / Math.sqrt(3), d * 0.65, 6).translate(0, d * 0.18 + d * 0.325, 0),
    new THREE.CylinderGeometry(d * 0.62, d * 0.75, d * 0.06, 18).translate(0, d * 0.18 + d * 0.68, 0),
    new THREE.CylinderGeometry(d / 2, d / 2, len, 10).translate(0, -len / 2, 0),
  ]);
}

/** Hex nut, axis y, centred. */
export function hexNut(d: number): THREE.BufferGeometry {
  const s = d * 1.6;
  return lathe([[d * 0.5, -d * 0.4], [s / Math.sqrt(3), -d * 0.4], [s / Math.sqrt(3), d * 0.4], [d * 0.5, d * 0.4]], 6);
}

/** Screws on a circle in the xz plane, heads up. */
export function screwCircle(n: number, R: number, d: number, len = d * 2, phase = 0): THREE.BufferGeometry {
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) { const a = phase + (i / n) * Math.PI * 2; out.push(capScrew(d, len, 10).translate(Math.cos(a) * R, 0, Math.sin(a) * R)); }
  return merge(out);
}

/** Screws at listed xz positions, heads up at y = 0. */
export function screwsAt(pts: [number, number][], d: number, len = d * 2): THREE.BufferGeometry {
  return merge(pts.map(([x, z]) => capScrew(d, len, 10).translate(x, 0, z)));
}

/**
 * Deep-groove ball bearing about y, centred: outer ring, inner ring, rolling elements and
 * a shield on one face. ri bore radius, ro outside radius, w width.
 */
export function ballBearing(ri: number, ro: number, w: number, balls = 9, shield = true): THREE.BufferGeometry {
  const t = (ro - ri) * 0.26, h = w / 2, c = w * 0.06;
  const outer = lathe([[ro - t, -h], [ro - c, -h], [ro, -h + c], [ro, h - c], [ro - c, h], [ro - t, h], [ro - t * 1.1, 0]], 40);
  const inner = lathe([[ri, -h], [ri + t - c * 0.5, -h], [ri + t, -h + c], [ri + t * 1.1, 0], [ri + t, h - c], [ri + t - c * 0.5, h], [ri, h]], 40);
  const pr = (ri + ro) / 2, br = Math.min((ro - ri) * 0.24, h * 0.8);
  const parts = [outer, inner];
  for (let i = 0; i < balls; i++) { const a = (i / balls) * Math.PI * 2; parts.push(new THREE.SphereGeometry(br, 10, 8).translate(Math.cos(a) * pr, 0, Math.sin(a) * pr)); }
  if (shield) parts.push(lathe([[ri + t * 1.05, h * 0.86], [ro - t * 1.05, h * 0.86], [ro - t * 1.05, h * 0.92], [ri + t * 1.05, h * 0.92]], 40));
  return merge(parts);
}

/** Bearing with only the visible rings (cheaper), axis y. */
export function bearingRings(ri: number, ro: number, w: number): THREE.BufferGeometry {
  const h = w / 2, m = (ri + ro) / 2;
  return merge([
    lathe([[m + (ro - ri) * 0.08, -h], [ro, -h], [ro, h], [m + (ro - ri) * 0.08, h]], 36),
    lathe([[ri, -h], [m - (ro - ri) * 0.08, -h], [m - (ro - ri) * 0.08, h], [ri, h]], 36),
    lathe([[m - (ro - ri) * 0.1, h * 0.8], [m + (ro - ri) * 0.1, h * 0.8], [m + (ro - ri) * 0.1, h * 0.9], [m - (ro - ri) * 0.1, h * 0.9]], 36),
  ]);
}

/**
 * Compact rotary actuator (strain-wave style) about y, centred, for illustrative robot joints:
 * finned motor housing, gear stage collar, cross-roller output flange with a screw circle,
 * a rear encoder cap and a cable gland.
 */
export function jointActuator(r: number, len: number, opts: { fins?: number; gland?: boolean } = {}): THREE.BufferGeometry {
  const h = len / 2, fins = opts.fins ?? 18;
  const body = lathe([
    [0, -h], [r * 0.62, -h], [r * 0.66, -h + len * 0.03], [r * 0.66, -h + len * 0.1], [r * 0.86, -h + len * 0.12], [r * 0.9, -h + len * 0.16],
    [r * 0.9, h - len * 0.34], [r * 0.97, h - len * 0.32], [r * 0.97, h - len * 0.22], [r * 1.04, h - len * 0.2], [r * 1.04, h - len * 0.08],
    [r * 0.82, h - len * 0.06], [r * 0.82, h - len * 0.02], [r * 0.3, h], [0, h],
  ], 48);
  const parts: THREE.BufferGeometry[] = [body];
  // radial cooling fins on the motor section
  for (let i = 0; i < fins; i++) {
    const a = (i / fins) * Math.PI * 2;
    parts.push(new THREE.BoxGeometry(r * 0.16, len * 0.38, r * 0.035).translate(r * 0.96, -h + len * 0.38, 0).rotateY(a));
  }
  // output flange screws and the collar screws between stages
  parts.push(screwCircle(10, r * 0.6, r * 0.075, r * 0.1).translate(0, h - len * 0.02 + r * 0.0, 0));
  parts.push(screwCircle(8, r * 0.93, r * 0.06, r * 0.08, Math.PI / 8).rotateX(Math.PI).translate(0, h - len * 0.2, 0));
  // rear encoder cap with a status window
  parts.push(lathe([[0, -h - len * 0.06], [r * 0.5, -h - len * 0.06], [r * 0.56, -h - len * 0.02], [r * 0.56, -h], [0, -h]], 32));
  if (opts.gland !== false) {
    const g = merge([
      new THREE.CylinderGeometry(r * 0.13, r * 0.13, r * 0.24, 6).translate(0, r * 0.12, 0),
      new THREE.CylinderGeometry(r * 0.09, r * 0.11, r * 0.2, 14).translate(0, r * 0.34, 0),
    ]);
    g.rotateZ(-Math.PI / 2); g.translate(r * 0.88, -h + len * 0.06, 0);
    parts.push(g);
  }
  return merge(parts);
}

/**
 * Machined clevis (fork) bracket: a base block with two cheeks that hold a joint on the z axis.
 * Built about the origin with the joint axis at (0, 0, 0) and the base below at y = -drop.
 */
export function clevis(gap: number, cheekT: number, cheekR: number, drop: number, baseW: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Shape();
    sh.moveTo(-cheekR, -drop); sh.lineTo(cheekR, -drop); sh.lineTo(cheekR, 0); sh.absarc(0, 0, cheekR, 0, Math.PI, false); sh.lineTo(-cheekR, -drop);
    const hole = new THREE.Path(); hole.absarc(0, 0, cheekR * 0.55, 0, Math.PI * 2, true); sh.holes.push(hole);
    const pocket = new THREE.Path(); pocket.absellipse(0, -drop * 0.55, cheekR * 0.42, drop * 0.2, 0, Math.PI * 2, true); sh.holes.push(pocket);
    const g = new THREE.ExtrudeGeometry(sh, { depth: cheekT, bevelEnabled: true, bevelThickness: cheekT * 0.12, bevelSize: cheekT * 0.12, bevelSegments: 2, curveSegments: 28 });
    g.translate(0, 0, s > 0 ? gap / 2 : -gap / 2 - cheekT);
    parts.push(g);
  }
  parts.push(roundedBox(baseW, drop * 0.25, gap + cheekT * 2, cheekT * 0.4).rotateX(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, -drop, 0));
  return merge(parts);
}

/** Split clamp collar around a tube along y, with two pinch screws. */
export function splitClamp(r: number, len: number, wall: number): THREE.BufferGeometry {
  const ro = r + wall;
  const ring = lathe([[r, 0], [ro, 0], [ro, len], [r, len]], 36);
  const lug = new THREE.BoxGeometry(wall * 2.6, len, wall * 1.4).translate(ro + wall * 0.9, len / 2, 0);
  const s1 = capScrew(wall * 0.55, wall * 2.2, 10).rotateX(Math.PI / 2).translate(ro + wall * 1.2, len * 0.3, wall * 0.75);
  const s2 = capScrew(wall * 0.55, wall * 2.2, 10).rotateX(Math.PI / 2).translate(ro + wall * 1.2, len * 0.72, wall * 0.75);
  return merge([ring, lug, s1, s2]);
}

/** P-clip cable clamp around a cable at (0,0,0) along y, tab towards -x. */
export function pClip(r: number, w: number): THREE.BufferGeometry {
  return merge([new THREE.TorusGeometry(r * 1.25, r * 0.22, 6, 18).rotateX(Math.PI / 2), new THREE.BoxGeometry(r * 1.6, w, r * 0.45).translate(-r * 1.9, 0, 0)]);
}

/** Plate with rounded corners, extruded along y, with circular holes [x, z, r]. */
export function plate(w: number, d: number, t: number, r: number, holes: [number, number, number][] = [], slots: [number, number, number, number][] = []): THREE.BufferGeometry {
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  holes.forEach(([hx, hz, hr]) => { const p = new THREE.Path(); p.absarc(hx, hz, hr, 0, Math.PI * 2, true); s.holes.push(p); });
  slots.forEach(([cx, cz, len, sr]) => { const p = new THREE.Path(); p.absarc(cx + len / 2, cz, sr, -Math.PI / 2, Math.PI / 2, false); p.absarc(cx - len / 2, cz, sr, Math.PI / 2, Math.PI * 1.5, false); p.closePath(); s.holes.push(p); });
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelThickness: t * 0.1, bevelSize: t * 0.1, bevelSegments: 1, curveSegments: 14 });
  g.rotateX(Math.PI / 2); g.translate(0, t, 0);
  return g;
}

/** A small printed circuit board with chips, headers and a connector, lying in xz, top at +y. */
export function pcb(w: number, d: number, seed = 1): THREE.BufferGeometry {
  const t = Math.min(w, d) * 0.04;
  const parts: THREE.BufferGeometry[] = [roundedBox(w, d, t, Math.min(w, d) * 0.05).rotateX(Math.PI / 2).translate(0, t / 2, 0)];
  let s = seed * 9301;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  // main chip, smaller ICs, header rows
  parts.push(new THREE.BoxGeometry(w * 0.28, t * 0.9, d * 0.28).translate(-w * 0.1, t * 1.45, 0));
  for (let i = 0; i < 4; i++) parts.push(new THREE.BoxGeometry(w * 0.1, t * 0.7, d * 0.12).translate(w * (0.12 + rnd() * 0.25), t * 1.35, d * (rnd() - 0.5) * 0.6));
  for (let i = 0; i < 8; i++) parts.push(new THREE.BoxGeometry(w * 0.035, t * 2.2, w * 0.035).translate(-w * 0.42 + i * w * 0.06, t * 2.1, d * 0.42));
  parts.push(new THREE.BoxGeometry(w * 0.16, t * 2, d * 0.12).translate(w * 0.38, t * 2, -d * 0.36));
  return merge(parts);
}

/** Lithium battery pack in a sleeve with a lead, axis x. */
export function batteryPack(l: number, w: number, h: number): THREE.BufferGeometry {
  return merge([
    roundedBox(l, h, w, Math.min(w, h) * 0.18),
    new THREE.BoxGeometry(l * 0.94, h * 0.06, w * 1.02).translate(0, h * 0.2, 0),
    new THREE.CylinderGeometry(h * 0.06, h * 0.06, l * 0.2, 8).rotateZ(Math.PI / 2).translate(l * 0.58, h * 0.25, w * 0.2),
    new THREE.CylinderGeometry(h * 0.06, h * 0.06, l * 0.2, 8).rotateZ(Math.PI / 2).translate(l * 0.58, h * 0.25, -w * 0.2),
  ]);
}

/** A DC can motor along +y from y = 0: can with vents, end bell, terminals and shaft. */
export function canMotor(r: number, len: number, shaftR: number, shaftL: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    lathe([[0, 0], [r * 0.92, 0], [r, len * 0.04], [r, len * 0.82], [r * 0.95, len * 0.86], [r * 0.95, len], [r * 0.36, len], [r * 0.3, len * 1.04], [0, len * 1.04]], 36),
    new THREE.CylinderGeometry(shaftR, shaftR, shaftL, 12).translate(0, len * 1.04 + shaftL / 2, 0),
    new THREE.CylinderGeometry(r * 0.4, r * 0.4, len * 0.05, 24).translate(0, -len * 0.025, 0),
  ];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; parts.push(new THREE.BoxGeometry(r * 0.16, len * 0.1, r * 0.04).translate(Math.cos(a) * r * 1.0, len * 0.9, Math.sin(a) * r * 1.0).rotateY(0)); }
  for (const s of [-1, 1]) parts.push(new THREE.BoxGeometry(r * 0.12, len * 0.12, r * 0.04).translate(s * r * 0.4, -len * 0.08, 0));
  return merge(parts);
}

/** Coil spring along y from 0 to len. */
export function spring(R: number, wire: number, len: number, turns: number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const n = Math.ceil(turns * 24);
  for (let i = 0; i <= n; i++) { const a = (i / n) * turns * Math.PI * 2; pts.push(V(Math.cos(a) * R, (i / n) * len, Math.sin(a) * R)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, wire, 6, false);
}

/** Linear guide rail with a carriage, rail along x. */
export function linearRail(len: number, w: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [new THREE.BoxGeometry(len, w * 0.6, w).translate(0, w * 0.3, 0)];
  for (let x = -len / 2 + w; x < len / 2 - w * 0.5; x += w * 2.4) parts.push(capScrew(w * 0.22, w * 0.5, 8).translate(x, w * 0.6, 0));
  return merge(parts);
}

/** Pressure gauge face on +z: bezel, dial, needle stub and stem along -y. */
export function gauge(r: number): THREE.BufferGeometry {
  return merge([
    new THREE.CylinderGeometry(r, r, r * 0.45, 32).rotateX(Math.PI / 2),
    new THREE.TorusGeometry(r * 0.96, r * 0.08, 8, 32).translate(0, 0, r * 0.22),
    new THREE.CylinderGeometry(r * 0.16, r * 0.16, r * 0.9, 6).translate(0, -r * 1.3, 0),
    new THREE.BoxGeometry(r * 0.06, r * 0.7, r * 0.04).translate(r * 0.2, r * 0.2, r * 0.24).rotateZ(-0.6),
  ]);
}

/** Barbed hose fitting plus a flexible hose along a curve. */
export function hose(points: THREE.Vector3[], r: number): THREE.BufferGeometry {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), Math.max(24, points.length * 14), r, 10, false);
}

/** Curved arrow (arc) in the xy plane, centred, from a0 to a1, with a head at a1. Used for rotation-direction cues. */
export function arcArrow(R: number, a0: number, a1: number, w: number): THREE.BufferGeometry {
  const n = 28, pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; pts.push(V(Math.cos(a) * R, Math.sin(a) * R, 0)); }
  const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, w, 6, false);
  const dir = Math.sign(a1 - a0);
  const tip = V(Math.cos(a1) * R, Math.sin(a1) * R, 0);
  const tangent = V(-Math.sin(a1) * dir, Math.cos(a1) * dir, 0);
  const cone = new THREE.ConeGeometry(w * 3, w * 7, 10);
  cone.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), tangent));
  cone.translate(tip.x + tangent.x * w * 2.5, tip.y + tangent.y * w * 2.5, 0);
  return merge([tube, cone]);
}

/** Straight arrow along +y from 0 to len. */
export function arrow(len: number, w: number): THREE.BufferGeometry {
  return merge([
    new THREE.CylinderGeometry(w, w, len - w * 6, 8).translate(0, (len - w * 6) / 2, 0),
    new THREE.ConeGeometry(w * 2.6, w * 6, 12).translate(0, len - w * 3, 0),
  ]);
}

/** A triad of axis arrows (x red, y green, z blue) as one LineSegments-friendly geometry per axis. */
export function triad(len: number, w: number): { x: THREE.BufferGeometry; y: THREE.BufferGeometry; z: THREE.BufferGeometry } {
  const x = arrow(len, w).rotateZ(-Math.PI / 2);
  const y = arrow(len, w);
  const z = arrow(len, w).rotateX(Math.PI / 2);
  return { x, y, z };
}

/** Smoothly displaced terrain tile with craters, in xz, y up. */
export function terrain(size: number, n: number, craters: [number, number, number, number][], amp: number, seed = 3): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(size, size, n, n); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  // Broad relief is kept off the pad under the exhibit; the fine ripple comes back much closer
  // so the pad shades like the surrounding regolith instead of reading as a flat, darker patch.
  const fine = (x: number, z: number) => Math.sin(x * 5.1 - z * 4.3) * 0.08 + Math.cos(x * 9.7 + z * 8.1) * 0.035 + Math.sin(x * 17.3 + z * 13.1 + seed) * 0.012;
  const h = (x: number, z: number) => {
    let y = 0;
    y += Math.sin(x * 0.9 + seed) * Math.cos(z * 0.7 - seed) * 0.5;
    y += Math.sin(x * 2.3 + z * 1.7 + seed * 2) * 0.22;
    for (const [cx, cz, cr, cd] of craters) {
      const d = Math.hypot(x - cx, z - cz) / cr;
      if (d < 1.6) y += d < 1 ? -cd * (1 - d * d) + cd * 0.35 * d ** 6 : cd * 0.35 * Math.exp(-((d - 1) ** 2) * 12);
    }
    return y;
  };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const r = Math.hypot(x, z) / (size / 2);
    const keepFlat = THREE.MathUtils.smoothstep(r, 0.12, 0.3); // flat pad under the exhibit
    const keepFine = THREE.MathUtils.smoothstep(r, 0.07, 0.14);
    p.setY(i, h(x, z) * amp * keepFlat + fine(x, z) * amp * keepFine);
  }
  g.computeVertexNormals();
  return g;
}

/** An irregular rock: a subdivided icosahedron with layered noise. */
export function rock(r: number, seed: number, detail = 2): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const k = 1 + 0.22 * Math.sin(v.x * 4.1 + seed) * Math.cos(v.z * 3.3 - seed * 1.7) + 0.1 * Math.sin(v.y * 9 + seed * 3) + 0.05 * Math.sin((v.x + v.z) * 17 + seed);
    v.multiplyScalar(r * k); v.y *= 0.72;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export { V as vec };
