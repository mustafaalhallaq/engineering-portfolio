/**
 * V5 detail for the ILLUSTRATIVE planetary arm (environment page only). Generic, catalogue
 * style hardware added around the V4 arm without changing its kinematics: a motor-driver
 * enclosure on the deck with a bulkhead connector panel, the base harness run to the
 * pedestal at a generous bend radius, circular connectors on each joint actuator with a
 * short lead into the link harness, and cable ties along the harness.
 * Nothing here is the HTU Mars Rover Team's design.
 */
import * as THREE from 'three';
import { cable, lathe, roundedBox } from './geometry';
import { capScrew, merge } from './parts';
import type { ArmV4 } from './arm-v4';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A circular (M12 style) connector along +y from y = 0: coupling nut, body and strain relief. */
function connector(r: number): THREE.BufferGeometry {
  return merge([
    new THREE.CylinderGeometry(r * 1.25, r * 1.25, r * 1.1, 6).translate(0, r * 0.55, 0),
    lathe([[0, r * 1.1], [r, r * 1.1], [r, r * 2.6], [r * 0.7, r * 3.3], [r * 0.45, r * 4.4], [0, r * 4.4]], 16),
  ]);
}

/** Cable ties every `pitch` along a smooth curve. */
function ties(points: THREE.Vector3[], r: number, pitch: number): THREE.BufferGeometry[] {
  const c = new THREE.CatmullRomCurve3(points), len = c.getLength(), out: THREE.BufferGeometry[] = [];
  for (let s = pitch; s < len - pitch * 0.5; s += pitch) {
    const u = c.getUtoTmapping(s / len, 0), p = c.getPoint(u), t = c.getTangent(u);
    const g = new THREE.TorusGeometry(r * 1.18, r * 0.2, 4, 12);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), t));
    out.push(g.translate(p.x, p.y, p.z));
  }
  return out;
}

export function dressArm(arm: ArmV4) {
  const asm = arm.asm;
  const j1 = arm.frames[1], j2 = arm.frames[2];

  /* ---- deck: driver enclosure, bulkhead connectors, base harness to the pedestal ---- */
  const boxAt = V(-0.36, 0.001, 0.27);
  const enclosure = merge([
    roundedBox(0.26, 0.16, 0.11, 0.014).rotateX(Math.PI / 2).translate(0, 0.055, 0),
    roundedBox(0.27, 0.17, 0.012, 0.016).rotateX(Math.PI / 2).translate(0, 0.116, 0),
    // cooling fins on the lid
    ...Array.from({ length: 7 }, (_, i) => new THREE.BoxGeometry(0.008, 0.016, 0.13).translate(-0.09 + i * 0.03, 0.13, 0)),
    // mounting flanges
    ...[-1, 1].map((s) => new THREE.BoxGeometry(0.05, 0.008, 0.18).translate(s * 0.155, 0.004, 0)),
  ]).translate(boxAt.x, boxAt.y, boxAt.z);
  asm.add('driver', 'Motor driver enclosure (illustrative)', enclosure, { base: '#3a3e44', finish: 'anodised', explode: V(-0.2, -0.3, 0.4) });
  const conn = merge([
    ...[-0.07, 0, 0.07].map((x) => connector(0.012).rotateZ(-Math.PI / 2).translate(boxAt.x + 0.13 + 0.0, boxAt.y + 0.06, boxAt.z + x)),
    ...[-1, 1].flatMap((s) => [-1, 1].map((t) => capScrew(0.008, 0.012, 8).translate(boxAt.x + s * 0.155, boxAt.y + 0.008, boxAt.z + t * 0.07))),
  ]);
  asm.add('connectors', 'Circular connectors and fixings', conn, { base: '#b7bcc2', finish: 'steel', explode: V(-0.2, -0.3, 0.45) });
  // the base harness: out of the bulkhead, down to the deck, round to the pedestal gland at a large bend radius
  const runPts = [V(boxAt.x + 0.18, 0.06, boxAt.z), V(boxAt.x + 0.24, 0.04, boxAt.z - 0.02), V(-0.06, 0.03, 0.3), V(0.14, 0.04, 0.26), V(0.24, 0.07, 0.12), V(0.22, 0.1, 0.03)];
  const run = merge([cable(runPts, 0.014, 8), ...ties(runPts, 0.014, 0.09)]);
  asm.add('cable-0', 'Base harness (routing illustrative)', run, { base: '#16171a', finish: 'rubber', explode: V(-0.1, -0.3, 0.3) });

  /* ---- joints: a connector on each pitch actuator's gland, with a lead into the link harness ---- */
  // jointActuator puts its gland on +x at the motor end; rotated onto z that is (0.88 r, 0, -len/2 + 0.06 len)
  const lead = (r: number, len: number, to: THREE.Vector3[]) => {
    const at = V(r * 0.88 + r * 0.44, 0, -len / 2 + len * 0.06), cr = r * 0.085;
    return merge([connector(cr).rotateZ(-Math.PI / 2).translate(at.x, at.y, at.z), cable([at.clone().add(V(cr * 4.2, 0, 0)), ...to], cr * 0.75, 6)]);
  };
  asm.add('lead-2', 'Shoulder actuator connector and lead', lead(0.13, 0.27, [V(0.25, 0.06, -0.125), V(0.12, 0.17, -0.1), V(-0.07, 0.21, -0.05)]), { parent: j1, base: '#16171a', finish: 'rubber', explode: V(0.3, 0, 0.3) });
  asm.add('lead-3', 'Elbow actuator connector and lead', lead(0.1, 0.22, [V(0.19, 0.05, -0.1), V(0.08, 0.15, -0.08), V(-0.06, 0.2, -0.04)]), { parent: j2, base: '#16171a', finish: 'rubber', explode: V(0.3, 0, 0.3) });

  /* ---- cable ties along both link harnesses (same curves as the V4 harness) ---- */
  const [L1, L2] = arm.L;
  const hPts = (len: number, off: number) => [V(-0.06, 0.05, -0.12), V(-off, 0.2, -0.05), V(-off, len * 0.5, -0.03), V(-off, len - 0.22, -0.05), V(-0.05, len - 0.05, -0.13), V(0.02, len + 0.02, -0.15)];
  asm.add('ties-1', 'Cable ties', merge(ties(hPts(L1, 0.085), 0.012, 0.1)), { parent: j1, base: '#e9e5db', finish: 'polymer', explode: V(-0.55, 0.2, 0) });
  asm.add('ties-2', 'Cable ties', merge(ties(hPts(L2, 0.07), 0.01, 0.1)), { parent: j2, base: '#e9e5db', finish: 'polymer', explode: V(0.55, 0.2, 0) });
}
