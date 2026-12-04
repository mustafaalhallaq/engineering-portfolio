/**
 * Parametric geometry generated from published design values. Nothing here is
 * traced from a mesh: each function takes the numbers stated in a report and builds
 * the shape from the governing equations (NACA 4-digit thickness and camber, involute
 * gear teeth, slider-crank proportions).
 */
import * as THREE from 'three';

/** NACA 4-digit section, unit chord, closed trailing edge. Returns points from TE over the upper surface to LE and back along the lower. */
export function naca4(code: string, n = 60): THREE.Vector2[] {
  const m = Number(code[0]) / 100;
  const p = Number(code[1]) / 10;
  const t = Number(code.slice(2)) / 100;
  const up: THREE.Vector2[] = [];
  const lo: THREE.Vector2[] = [];
  for (let i = 0; i <= n; i++) {
    const beta = (i / n) * Math.PI;
    const x = (1 - Math.cos(beta)) / 2; // cosine spacing, dense at LE and TE
    const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    let yc = 0, dyc = 0;
    if (p > 0) {
      if (x < p) { yc = (m / (p * p)) * (2 * p * x - x * x); dyc = (2 * m / (p * p)) * (p - x); }
      else { yc = (m / ((1 - p) ** 2)) * (1 - 2 * p + 2 * p * x - x * x); dyc = (2 * m / ((1 - p) ** 2)) * (p - x); }
    }
    const th = Math.atan(dyc);
    up.push(new THREE.Vector2(x - yt * Math.sin(th), yc + yt * Math.cos(th)));
    lo.push(new THREE.Vector2(x + yt * Math.sin(th), yc - yt * Math.cos(th)));
  }
  return [...up.reverse(), ...lo.slice(1)];
}

export interface LoftSection {
  /** Spanwise position (z) */
  z: number;
  chord: number;
  /** Leading-edge offset in x (sweep) */
  x: number;
  /** Vertical offset (dihedral) */
  y: number;
  /** Twist, radians, about the quarter chord */
  twist?: number;
  /** Thickness scale, 1 = the true section; used to close rounded tips */
  thick?: number;
}

/** A point on a lofted section's surface at chordwise fraction xc, upper or lower side, before twist. */
export function sectionPoint(code: string, s: LoftSection, xc: number, upper: boolean, lift = 0.0015): THREE.Vector3 {
  const m = Number(code[0]) / 100, p = Number(code[1]) / 10, t = Number(code.slice(2)) / 100;
  const x = xc;
  const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
  let yc = 0;
  if (p > 0) yc = x < p ? (m / (p * p)) * (2 * p * x - x * x) : (m / ((1 - p) ** 2)) * (1 - 2 * p + 2 * p * x - x * x);
  const y = (yc + (upper ? 1 : -1) * yt) * (s.thick ?? 1);
  return new THREE.Vector3(s.x + x * s.chord, s.y + y * s.chord + (upper ? lift : -lift), s.z);
}

/**
 * Lofts an airfoil through sections. Adds a `scalar` attribute holding an
 * illustrative chordwise suction distribution (never used as a CFD result).
 */
export function loftAirfoil(code: string, sections: LoftSection[], n = 48, capEnds = true): THREE.BufferGeometry {
  const af = naca4(code, n);
  const ring = af.length;
  const pos: number[] = [];
  const scalar: number[] = [];
  const uv: number[] = [];
  sections.forEach((s, si) => {
    const c = Math.cos(s.twist ?? 0), sn = Math.sin(s.twist ?? 0);
    af.forEach((pt, i) => {
      const lx = (pt.x - 0.25) * s.chord, ly = pt.y * s.chord * (s.thick ?? 1);
      const x = s.x + 0.25 * s.chord + lx * c + ly * sn;
      const y = s.y - lx * sn + ly * c;
      pos.push(x, y, s.z);
      const upper = i < ring / 2;
      // Illustrative only: strong suction near the upper leading edge decaying aft.
      const cp = upper ? Math.exp(-pt.x * 4.5) * 0.9 + 0.1 * (1 - pt.x) : 0.25 * (1 - pt.x) + (pt.x < 0.03 ? 0.6 : 0);
      scalar.push(Math.min(1, cp));
      uv.push(i / (ring - 1), si / (sections.length - 1));
    });
  });
  const idx: number[] = [];
  for (let s = 0; s < sections.length - 1; s++) {
    for (let i = 0; i < ring - 1; i++) {
      const a = s * ring + i, b = a + 1, c2 = a + ring, d = c2 + 1;
      idx.push(a, c2, b, b, c2, d);
    }
  }
  if (capEnds) {
    [0, sections.length - 1].forEach((s, k) => {
      const base = s * ring;
      for (let i = 1; i < ring / 2 - 1; i++) {
        const a = base + i, b = base + i + 1, c2 = base + ring - 1 - i, d = base + ring - 2 - i;
        if (k === 0) idx.push(a, b, c2, b, d, c2); else idx.push(a, c2, b, b, c2, d);
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('scalar', new THREE.Float32BufferAttribute(scalar, 1));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Involute spur gear outline, module m, z teeth, 20 degree pressure angle. */
export function gearShape(z: number, m: number, bore = 0, pa = 20): THREE.Shape {
  const alpha = (pa * Math.PI) / 180;
  const rp = (m * z) / 2;
  const rb = rp * Math.cos(alpha);
  const ra = rp + m;
  const rf = Math.max(rb * 0.98, rp - 1.25 * m);
  const inv = (a: number) => Math.tan(a) - a;
  const toothHalf = Math.PI / (2 * z) + inv(alpha); // half tooth angle at base circle
  const steps = 6;
  const shape = new THREE.Shape();
  for (let k = 0; k < z; k++) {
    const c = (k / z) * Math.PI * 2;
    const flank: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const r = rb + ((ra - rb) * i) / steps;
      const a = Math.acos(Math.min(1, rb / r));
      flank.push([r, toothHalf - inv(a)]);
    }
    const pts: [number, number][] = [];
    pts.push([rf, c - toothHalf - 0.6 / z]);
    flank.forEach(([r, th]) => pts.push([r, c - th]));
    [...flank].reverse().forEach(([r, th]) => pts.push([r, c + th]));
    pts.push([rf, c + toothHalf + 0.6 / z]);
    pts.forEach(([r, th], i) => {
      const x = r * Math.cos(th), y = r * Math.sin(th);
      if (k === 0 && i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    });
  }
  shape.closePath();
  if (bore > 0) {
    const h = new THREE.Path();
    h.absarc(0, 0, bore / 2, 0, Math.PI * 2, true);
    shape.holes.push(h);
  }
  return shape;
}

export function gearGeometry(z: number, m: number, width: number, bore = 0): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(gearShape(z, m, bore), { depth: width, bevelEnabled: false, curveSegments: 6 });
  g.translate(0, 0, -width / 2);
  return g;
}

/** Cylinder whose axis runs from a to b. */
export function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 16): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  g.applyQuaternion(q);
  g.translate(mid.x, mid.y, mid.z);
  return g;
}

/** A rounded rectangle extruded along z, centred. */
export function roundedBox(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 4 });
  g.translate(0, 0, -d / 2);
  return g;
}

/** Lathe a profile given as [radius, y] pairs around the y axis. */
export function lathe(profile: [number, number][], seg = 32): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
}

/** Tube along a polyline with rounded corners, for pipes and ducts. */
export function pipe(points: THREE.Vector3[], r: number, seg = 10): THREE.BufferGeometry {
  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 0; i < points.length - 1; i++) path.add(new THREE.LineCurve3(points[i], points[i + 1]));
  return new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, Math.max(8, points.length * 6), r, seg, false);
}

/** Rectangular duct along a polyline (square section). */
export function duct(points: THREE.Vector3[], w: number, h: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const len = a.distanceTo(b) + (i < points.length - 2 ? w : 0);
    const g = new THREE.BoxGeometry(w, h, len);
    const dir = b.clone().sub(a).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    g.applyQuaternion(q);
    const mid = a.clone().add(b).multiplyScalar(0.5).addScaledVector(dir, i < points.length - 2 ? w / 2 : 0);
    g.translate(mid.x, mid.y, mid.z);
    parts.push(g);
  }
  return mergeGeometries(parts);
}

/** Minimal merge for non-indexed or indexed geometries sharing position and normal. */
export function mergeGeometries(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  let offset = 0;
  list.forEach((g0) => {
    const g = g0.index ? g0 : g0;
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); if (n) nor.push(n.getX(i), n.getY(i), n.getZ(i)); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + offset);
    else for (let i = 0; i < p.count; i++) idx.push(i + offset);
    offset += p.count;
    g0.dispose();
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (nor.length === pos.length) out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  if (nor.length !== pos.length) out.computeVertexNormals();
  return out;
}

/**
 * A compliant finger in the style of a fin-ray structure: a triangular outline with
 * internal ribs. `bend` curls it towards the contact face (illustrative only), and
 * the `scalar` attribute holds the normalised displacement for the field view.
 */
export function finger(height: number, base: number, depth: number, ribs: number, bend = 0): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-base / 2, 0); s.lineTo(base / 2, 0); s.lineTo(0, height); s.closePath();
  for (let i = 1; i <= ribs; i++) {
    const y0 = (height * (i - 0.72)) / (ribs + 0.6);
    const y1 = (height * (i - 0.08)) / (ribs + 0.6);
    const wAt = (y: number) => (base / 2) * (1 - y / height) - base * 0.085;
    if (wAt(y1) <= base * 0.02) break;
    const h = new THREE.Path();
    h.moveTo(-wAt(y0), y0); h.lineTo(wAt(y0), y0 + (y1 - y0) * 0.25); h.lineTo(wAt(y1), y1); h.lineTo(-wAt(y1), y1 - (y1 - y0) * 0.25); h.closePath();
    s.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 2, steps: 1 });
  g.translate(0, 0, -depth / 2);
  // subdivide vertically is not available on ExtrudeGeometry, so bending acts per vertex
  const p = g.attributes.position;
  const sc = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), x = p.getX(i);
    const k = y / height;
    const dx = bend * height * 0.32 * k * k;
    p.setX(i, x + dx);
    sc[i] = Math.min(1, Math.abs(dx) / (height * 0.32 + 1e-6) * 1.0 + 0.0);
  }
  g.setAttribute('scalar', new THREE.BufferAttribute(sc, 1));
  g.computeVertexNormals();
  return g;
}

/**
 * Tyre: a rounded-shoulder carcass with a block tread pattern, built as a revolved
 * grid whose outer radius is modulated by the tread. Axis along z, centred at the origin.
 *  R outer radius, w width, wall sidewall height, n tread blocks around.
 */
export function tyreGeometry(R: number, w: number, wall: number, n = 36, depth = 0.06): THREE.BufferGeometry {
  const ring = 34, seg = n * 8;
  const pos: number[] = [], idx: number[] = [];
  const rIn = R - wall;
  // profile around the cross-section: inner bead -> sidewall -> shoulder -> tread -> back
  const prof: [number, number, number][] = []; // [r, z, treadWeight]
  for (let i = 0; i <= ring; i++) {
    const a = (i / ring) * Math.PI * 2;
    // superellipse cross-section, flatter on the tread
    const c = Math.cos(a), s = Math.sin(a);
    const pr = Math.sign(c) * Math.pow(Math.abs(c), 0.45), pz = Math.sign(s) * Math.pow(Math.abs(s), 0.35);
    const r = rIn + (wall / 2) * (1 + pr), z = (w / 2) * pz;
    prof.push([r, z, Math.max(0, pr) > 0.92 ? 1 : 0]);
  }
  for (let j = 0; j <= seg; j++) {
    const th = (j / seg) * Math.PI * 2;
    const block = (Math.floor((j / seg) * n * 2) % 2 === 0) ? 1 : 0;
    for (let i = 0; i <= ring; i++) {
      const [r, z, tw] = prof[i];
      // staggered blocks: alternate halves of the tread are offset by half a pitch
      const half = z > 0 ? block : 1 - block;
      const groove = Math.abs(z) < w * 0.05 ? 1 : 0; // central groove
      const rr = r - tw * depth * wall * (1 - half * (1 - groove));
      pos.push(rr * Math.cos(th), rr * Math.sin(th), z);
    }
  }
  for (let j = 0; j < seg; j++) for (let i = 0; i < ring; i++) {
    const a = j * (ring + 1) + i, b = a + 1, c = a + ring + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Spoked rim: an extruded disc with n spoke windows, a lip and a hub boss. Axis along z. */
export function rimGeometry(R: number, w: number, n = 5, hub = 0.22): THREE.BufferGeometry {
  // The outer circle is given as explicit points so it can stay round while the spoke windows
  // use few segments: ExtrudeGeometry applies one segment count to every arc, and 40 segments
  // on each of 24 short window arcs made a 12-spoke rim 26,000 triangles.
  const shape = new THREE.Shape(Array.from({ length: 96 }, (_, i) => new THREE.Vector2(Math.cos((i / 96) * Math.PI * 2) * R, Math.sin((i / 96) * Math.PI * 2) * R)));
  for (let k = 0; k < n; k++) {
    // gaps scale with the spoke pitch so many-spoke rims keep open windows
    const pitch = (Math.PI * 2) / n, gap = Math.min(0.18, pitch * 0.2), trim = Math.min(0.25, pitch * 0.16), lip = Math.min(0.05, pitch * 0.03);
    const a0 = k * pitch + gap, a1 = (k + 1) * pitch - gap;
    const hole = new THREE.Path();
    const ri = R * (hub + 0.12), ro = R * 0.8;
    hole.absarc(0, 0, ro, a0 + lip, a1 - lip, false);
    hole.absarc(0, 0, ri, a1 - trim, a0 + trim, true);
    hole.closePath();
    shape.holes.push(hole);
  }
  const face = new THREE.ExtrudeGeometry(shape, { depth: w * 0.18, bevelEnabled: true, bevelThickness: w * 0.04, bevelSize: R * 0.025, bevelSegments: 2, curveSegments: Math.max(3, Math.ceil(48 / n)) });
  face.translate(0, 0, w * 0.12);
  const barrel = new THREE.CylinderGeometry(R * 0.98, R * 0.98, w * 0.9, 48, 1, true); barrel.rotateX(Math.PI / 2);
  const lip = new THREE.TorusGeometry(R * 0.99, w * 0.05, 8, 48); lip.translate(0, 0, w * 0.45);
  const lip2 = lip.clone(); lip2.translate(0, 0, -w * 0.9);
  const boss = new THREE.CylinderGeometry(R * hub, R * hub * 1.05, w * 0.5, 24); boss.rotateX(Math.PI / 2); boss.translate(0, 0, w * 0.25);
  const nut = new THREE.CylinderGeometry(R * hub * 0.45, R * hub * 0.45, w * 0.16, 6); nut.rotateX(Math.PI / 2); nut.translate(0, 0, w * 0.55);
  return mergeGeometries([face, barrel, lip, lip2, boss, nut].map((g) => g.index ? g.toNonIndexed() : g))!;
}

/** Hex bolt heads with washers on a circle in the xz plane, heads pointing +y. */
export function boltCircle(n: number, R: number, r: number, h: number, phase = 0): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const a = phase + (i / n) * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R;
    parts.push(new THREE.CylinderGeometry(r * 1.45, r * 1.45, h * 0.25, 16).translate(x, h * 0.125, z));
    parts.push(new THREE.CylinderGeometry(r, r, h, 6).rotateY(a).translate(x, h * 0.75, z));
  }
  return mergeGeometries(parts);
}

/**
 * A rotary actuator housing about the y axis: stepped body, a ring of cooling ribs and
 * an output flange with a bolt circle. Generic, for illustrative robot joints.
 */
export function actuator(r: number, len: number, ribs = 14): THREE.BufferGeometry {
  const h = len / 2;
  const body = lathe([[0, -h], [r * 0.86, -h], [r * 0.9, -h + len * 0.04], [r * 0.9, -h + len * 0.18], [r, -h + len * 0.22], [r, h - len * 0.2],
    [r * 1.06, h - len * 0.18], [r * 1.06, h - len * 0.06], [r * 0.8, h - len * 0.02], [r * 0.8, h], [0, h]], 40);
  const parts = [body];
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2;
    parts.push(new THREE.BoxGeometry(r * 0.12, len * 0.36, r * 0.05).translate(r * 1.02, -h + len * 0.42, 0).rotateY(a));
  }
  parts.push(boltCircle(8, r * 0.62, r * 0.06, r * 0.1).translate(0, h, 0));
  return mergeGeometries(parts);
}

/** Tube end fitting (ferrule with a flange), along +y from y = 0. */
export function tubeEnd(r: number, len: number): THREE.BufferGeometry {
  return mergeGeometries([
    lathe([[0, 0], [r * 1.6, 0], [r * 1.6, len * 0.18], [r * 1.25, len * 0.3], [r * 1.25, len], [0, len]], 28),
    boltCircle(6, r * 1.35, r * 0.12, r * 0.2).rotateX(Math.PI).translate(0, 0.0, 0),
  ]);
}

/** A cable or harness following a smooth curve through the points. */
export function cable(points: THREE.Vector3[], r: number, seg = 8): THREE.BufferGeometry {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), Math.max(16, points.length * 10), r, seg, false);
}

/**
 * Tyre with a directional block tread, a central rib, shoulder lugs that wrap onto the
 * sidewall and a raised bead ring, built as a revolved grid. Axis along z, centred.
 *  R outer radius, w width, wall sidewall height, n tread pitches around. Pattern generic.
 */
export function treadTyre(R: number, w: number, wall: number, n = 26, lite = false): THREE.BufferGeometry {
  const ring = lite ? 28 : 52, per = lite ? 6 : 12, seg = n * per;
  const rIn = R - wall, depth = wall * 0.2;
  const prof: [number, number, number, number][] = []; // r, z, tread weight, shoulder weight
  for (let i = 0; i <= ring; i++) {
    const a = (i / ring) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const pr = Math.sign(c) * Math.pow(Math.abs(c), 0.4), pz = Math.sign(s) * Math.pow(Math.abs(s), 0.28);
    let r = rIn + (wall / 2) * (1 + pr);
    const z = (w / 2) * pz;
    // bead ring on the inner sidewall, next to the rim
    if (pr < -0.55 && Math.abs(pz) > 0.8) r += wall * 0.015;
    prof.push([r, z, pr > 0.9 ? 1 : 0, pr > 0.35 && pr <= 0.9 && Math.abs(pz) > 0.7 ? 1 : 0]);
  }
  const pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= seg; j++) {
    const th = (j / seg) * Math.PI * 2, u = (j / seg) * n;
    for (let i = 0; i <= ring; i++) {
      const [r, z, tw, sw] = prof[i];
      const zn = z / (w / 2), az = Math.abs(zn);
      let rr = r;
      if (tw) {
        // chevron blocks, offset across the width; a solid rib on the centre line
        const ph = (u + az * 0.42 + (zn > 0 ? 0.5 : 0)) % 1;
        const rib = az < 0.1;
        const groove = az >= 0.1 && az < 0.2;
        const block = !groove && (rib || ph < 0.56);
        if (!block) rr -= depth;
      } else if (sw) {
        // shoulder lugs, every other pitch, standing slightly proud of the sidewall
        const ph = (u + (zn > 0 ? 0.5 : 0)) % 1;
        if (ph < 0.38) rr += depth * 0.35;
      }
      pos.push(rr * Math.cos(th), rr * Math.sin(th), z);
    }
  }
  for (let j = 0; j < seg; j++) for (let i = 0; i < ring; i++) {
    const a = j * (ring + 1) + i, b = a + 1, c = a + ring + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** A ring of rectangular section around an axis (y), for flanges, collars and seats. */
export function ringY(ri: number, ro: number, h: number, seg = 32): THREE.BufferGeometry {
  return lathe([[ri, -h / 2], [ro, -h / 2], [ro, h / 2], [ri, h / 2], [ri, -h / 2]], seg);
}

/** Rectangular frame (a duct flange or a picture-frame joint) in the xy plane, centred, of depth d. */
export function rectFrame(w: number, h: number, t: number, d: number): THREE.BufferGeometry {
  return mergeGeometries([
    new THREE.BoxGeometry(w, t, d).translate(0, h / 2 - t / 2, 0),
    new THREE.BoxGeometry(w, t, d).translate(0, -h / 2 + t / 2, 0),
    new THREE.BoxGeometry(t, h - 2 * t, d).translate(w / 2 - t / 2, 0, 0),
    new THREE.BoxGeometry(t, h - 2 * t, d).translate(-w / 2 + t / 2, 0, 0),
  ]);
}

/** Positions every `pitch` along a polyline, skipping `skip` at each end, with the local direction. */
export function along(points: THREE.Vector3[], pitch: number, skip = 0): { p: THREE.Vector3; dir: THREE.Vector3 }[] {
  const out: { p: THREE.Vector3; dir: THREE.Vector3 }[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1], len = a.distanceTo(b);
    if (len < skip * 2 + 1e-6) continue;
    const dir = b.clone().sub(a).normalize();
    const n = Math.max(1, Math.floor((len - skip * 2) / pitch));
    for (let k = 0; k <= n; k++) out.push({ p: a.clone().addScaledVector(dir, skip + ((len - skip * 2) * k) / n), dir });
  }
  return out;
}

/** Orients geometry built along +z so it runs along dir, then moves it to p. */
export function alongZ(g: THREE.BufferGeometry, p: THREE.Vector3, dir: THREE.Vector3): THREE.BufferGeometry {
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize()));
  g.translate(p.x, p.y, p.z);
  return g;
}

/** Edge lines for a tyre: circles at the given [radius, z] stations, axis along z. */
export function circleEdges(stations: [number, number][], n = 96): THREE.BufferGeometry {
  const pos: number[] = [];
  stations.forEach(([r, z]) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
      pos.push(r * Math.cos(a), r * Math.sin(a), z, r * Math.cos(b), r * Math.sin(b), z);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** Concatenates non-indexed line-segment geometries. */
export function joinLines(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  list.forEach((g) => { const p = (g.index ? g.toNonIndexed() : g).attributes.position; for (let i = 0; i < p.count; i++) pos.push(p.getX(i), p.getY(i), p.getZ(i)); });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return out;
}
