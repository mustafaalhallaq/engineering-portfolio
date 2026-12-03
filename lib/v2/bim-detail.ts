/**
 * V5 building-services detail for the illustrative BIM model: the fittings, joints and
 * supports a coordinated services model carries (duct flanges and trapeze hangers, pipe
 * couplings and elbows, valves, ladder-tray rungs, ceiling diffusers, sprinkler heads).
 * Generic catalogue-style shapes, merged into each run so they cost no extra draw calls.
 * They follow the run's system colour, as fittings do in a coordinated model.
 */
import * as THREE from 'three';
import { along, alongZ, lathe, mergeGeometries, rectFrame, ringY } from './geometry';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const ni = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
export const mergeAll = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map(ni));

/** Flanged joints along a rectangular duct run (w across, h up), every `pitch`. */
export function ductFlanges(points: THREE.Vector3[], w: number, h: number, pitch: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  along(points, pitch, w * 0.8).forEach(({ p, dir }) => {
    // oriented exactly as duct() orients the duct section, so the frame sits square on it
    out.push(alongZ(rectFrame(w + 0.024, h + 0.024, 0.014, 0.012), p, dir));
  });
  return out;
}

/** A trapeze hanger under a horizontal run at p (run direction dir): two drop rods to the soffit and a strut channel. */
export function trapeze(p: THREE.Vector3, dir: THREE.Vector3, halfW: number, under: number, soffit: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const side = V(-dir.z, 0, dir.x).normalize();
  const yb = p.y - under;
  [-1, 1].forEach((s) => {
    const q = p.clone().addScaledVector(side, s * (halfW + 0.012));
    out.push(new THREE.CylinderGeometry(0.0045, 0.0045, soffit - yb, 6).translate(q.x, (soffit + yb) / 2, q.z));
    out.push(new THREE.CylinderGeometry(0.008, 0.008, 0.006, 6).translate(q.x, yb - 0.006, q.z));
  });
  const ch = new THREE.BoxGeometry(halfW * 2 + 0.06, 0.016, 0.02);
  ch.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), side));
  out.push(ch.translate(p.x, yb - 0.006, p.z));
  return out;
}

/** Elbows at every bend and couplings every `pitch` along a pipe run of radius r. */
export function pipeFittings(points: THREE.Vector3[], r: number, pitch: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (let i = 1; i < points.length - 1; i++) out.push(new THREE.SphereGeometry(r * 1.32, 12, 8).translate(points[i].x, points[i].y, points[i].z));
  along(points, pitch, r * 4).forEach(({ p, dir }) => out.push(alongZ(ringY(r * 0.9, r * 1.3, r * 1.6, 14).rotateX(Math.PI / 2), p, dir)));
  return out;
}

/** A gate valve with a rising handwheel, in a pipe of radius r running along dir, at p. */
export function valve(p: THREE.Vector3, dir: THREE.Vector3, r: number): THREE.BufferGeometry {
  const body = mergeAll([
    lathe([[r * 1.25, -r * 2.2], [r * 1.7, -r * 2.2], [r * 1.7, -r * 1.7], [r * 1.9, -r * 0.6], [r * 1.9, r * 0.6], [r * 1.7, r * 1.7], [r * 1.7, r * 2.2], [r * 1.25, r * 2.2]], 14).rotateX(Math.PI / 2),
  ]);
  alongZ(body, p, dir);
  const stem = new THREE.CylinderGeometry(r * 0.9, r * 1.1, r * 2.4, 10).translate(p.x, p.y + r * 2.4, p.z);
  const spindle = new THREE.CylinderGeometry(r * 0.22, r * 0.22, r * 1.6, 6).translate(p.x, p.y + r * 4.2, p.z);
  const wheel = new THREE.TorusGeometry(r * 1.6, r * 0.22, 6, 18).rotateX(Math.PI / 2).translate(p.x, p.y + r * 4.8, p.z);
  const spokes = [0, Math.PI / 2].map((a) => new THREE.BoxGeometry(r * 3.2, r * 0.25, r * 0.25).rotateY(a).translate(p.x, p.y + r * 4.8, p.z));
  return mergeAll([body, stem, spindle, wheel, ...spokes]);
}

/** Square four-way ceiling diffuser with concentric louvres and a neck, face down at y = 0. */
export function diffuser(s: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  [1, 0.72, 0.46].forEach((k, i) => parts.push(rectFrame(s * k, s * k, s * 0.09, 0.012 + i * 0.006).rotateX(Math.PI / 2).translate(0, i * 0.006, 0)));
  parts.push(new THREE.BoxGeometry(s * 0.24, 0.01, s * 0.24).translate(0, 0.012, 0));
  parts.push(new THREE.BoxGeometry(s * 0.56, 0.05, s * 0.56).translate(0, 0.04, 0));
  return mergeAll(parts);
}

/** Pendent sprinkler head: threaded body, two frame arms and a deflector, pointing down from y = 0. */
export function sprinkler(r: number): THREE.BufferGeometry {
  return mergeAll([
    lathe([[r * 0.5, 0], [r * 0.7, 0], [r * 0.7, -r * 0.6], [r * 0.55, -r * 0.9], [r * 0.3, -r * 1.0]], 10),
    ...[-1, 1].map((s) => new THREE.BoxGeometry(r * 0.16, r * 1.6, r * 0.2).translate(s * r * 0.45, -r * 1.7, 0)),
    new THREE.CylinderGeometry(r * 0.2, r * 0.2, r * 0.9, 8).translate(0, -r * 1.6, 0),
    new THREE.CylinderGeometry(r * 1.05, r * 0.95, r * 0.12, 16).translate(0, -r * 2.55, 0),
    // the drop nipple up to the main
    new THREE.CylinderGeometry(r * 0.32, r * 0.32, r * 1.0, 8).translate(0, r * 0.5, 0),
  ]);
}

/** Rungs of a ladder cable tray of width w and length len along z. */
export function trayRungs(w: number, len: number, pitch: number, y = -0.012): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (let z = -len / 2 + pitch / 2; z < len / 2; z += pitch) out.push(new THREE.BoxGeometry(w - 0.01, 0.007, 0.012).translate(0, y, z));
  return out;
}
