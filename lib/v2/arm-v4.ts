/**
 * V4 planetary robotics arm. ILLUSTRATIVE: a generic six-axis manipulator with catalogue
 * style components (strain-wave joint actuators, machined clevis brackets, carbon tubes with
 * split clamps, a slewing ring, a lead-screw parallel gripper, a harness on P-clips).
 * Link lengths and the kinematic layout are the same made-up values as V3, so the live
 * kinematics are unchanged. Nothing here is the HTU Mars Rover Team's design.
 */
import * as THREE from 'three';
import { Assembly, Palette } from './ink';
import { lathe, mergeGeometries, roundedBox, cable } from './geometry';
import { jointActuator, clevis, splitClamp, pClip, plate, screwCircle, screwsAt, capScrew, ballBearing, linearRail, merge } from './parts';
import type { ArmModel } from './models';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface ArmV4 extends ArmModel {
  /** Joint frames for the kinematic-frame overlay, base to tool */
  frames: THREE.Object3D[];
  /** Rotation axis of each joint in its own frame */
  axes: THREE.Vector3[];
  palm: THREE.Object3D;
}

export function buildArmV4(palette: Palette, opts: { deck?: boolean } = {}): ArmV4 {
  const asm = new Assembly(palette);
  const h = 0.32, L1 = 1.0, L2 = 0.82, L3 = 0.3;
  const carbon = '#24262a', alloy = '#c3c7cc', black = '#1f2124', hard = '#8a9097', accent = palette.accent;

  /* ---- rover deck section and base ---- */
  if (opts.deck !== false) {
    const holes: [number, number, number][] = [];
    for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) if (Math.abs(i) > 1 || Math.abs(j) > 1) holes.push([i * 0.15, j * 0.15, 0.028]);
    const deck = merge([
      plate(1.2, 0.9, 0.035, 0.05, holes),
      ...[-0.56, 0.56].map((x) => new THREE.BoxGeometry(0.04, 0.09, 0.9).translate(x, -0.045, 0)),
      screwsAt([[-0.52, -0.38], [0.52, -0.38], [-0.52, 0.38], [0.52, 0.38], [-0.52, 0], [0.52, 0]], 0.016, 0.04).translate(0, 0.035, 0),
    ]);
    asm.add('deck', 'Rover deck section (illustrative)', deck, { at: V(0.05, -0.034, 0), base: '#6b6f75', explode: V(0, -0.55, 0), edgeAngle: 40 });
  }
  const pedestal = merge([
    lathe([[0, -0.04], [0.27, -0.04], [0.27, 0.0], [0.23, 0.02], [0.2, 0.05], [0.2, h - 0.12], [0.235, h - 0.1], [0.235, h - 0.06], [0, h - 0.06]], 56),
    screwCircle(16, 0.25, 0.012, 0.03).translate(0, 0.0, 0),
    screwCircle(12, 0.215, 0.01, 0.03, 0.13).translate(0, h - 0.06, 0),
    // inspection port and connector on the side of the pedestal
    roundedBox(0.1, 0.07, 0.02, 0.012).translate(0.2, 0.13, 0).rotateY(Math.PI / 2).translate(0, 0, 0),
  ]);
  const base = asm.add('base', 'Base pedestal and slewing ring', pedestal, { base: '#2b2e33', explode: V(0, -0.3, 0) });
  const j0 = new THREE.Group(); j0.position.y = h; base.group.add(j0);
  asm.add('bearing-0', 'Slewing bearing, base yaw', ballBearing(0.15, 0.235, 0.05, 22).translate(0, -0.035, 0), { parent: base.group, at: V(0, h, 0), base: '#b7bcc2', explode: V(0, 0.15, 0.45) });
  asm.add('act-1', 'Joint 1 actuator, base yaw', jointActuator(0.15, 0.2, { gland: true }).translate(0, -0.14, 0), { parent: base.group, at: V(0, h, 0), base: accent, explode: V(0.55, -0.1, 0) });

  /* ---- turret and shoulder clevis, on J1 ---- */
  const turretGeo = merge([
    lathe([[0, 0], [0.22, 0], [0.22, 0.03], [0.2, 0.045], [0, 0.045]], 56),
    clevis(0.3, 0.045, 0.16, 0.155, 0.4).translate(0, 0.2, 0),
    screwCircle(12, 0.18, 0.011, 0.03).translate(0, 0.045, 0),
    // a cable exit boss at the back of the turret
    new THREE.CylinderGeometry(0.035, 0.035, 0.08, 16).rotateZ(Math.PI / 2).translate(-0.2, 0.08, 0),
  ]);
  const turret = asm.add('j1', 'Turret and shoulder bracket', turretGeo, { parent: j0, base: alloy, explode: V(0, 0.18, 0) });
  const j1 = new THREE.Group(); j1.position.y = 0.2; turret.group.add(j1);
  // pivot pins and cheek caps on both sides of the shoulder
  asm.add('pin-2', 'Shoulder cross-roller bearings', merge([-1, 1].map((s) => ballBearing(0.06, 0.085, 0.03, 12).rotateX(Math.PI / 2).translate(0, 0, s * 0.172))), { parent: turret.group, at: V(0, 0.2, 0), base: '#b7bcc2', explode: V(0, 0.1, 0.55) });

  /* ---- shoulder actuator and upper arm, on J2 ---- */
  asm.add('j2', 'Joint 2 actuator, shoulder', jointActuator(0.13, 0.27).rotateX(Math.PI / 2), { parent: j1, base: accent, explode: V(0, 0, 0.5) });
  const hubGeo = (r: number, len: number, w: number) => merge([
    // output hub: a disc on the actuator flange with a boss that receives the tube
    new THREE.CylinderGeometry(r, r, w, 40).rotateX(Math.PI / 2),
    roundedBox(r * 1.15, len, w * 0.9, r * 0.25).translate(0, len / 2, 0),
    screwCircle(8, r * 0.7, r * 0.07, r * 0.1).rotateX(Math.PI / 2).translate(0, 0, w / 2),
  ]);
  asm.add('hub-1', 'Shoulder output hub', hubGeo(0.11, 0.17, 0.12), { parent: j1, base: alloy, explode: V(-0.2, 0.1, 0.25) });
  const upper = asm.add('link-1', 'Upper arm, carbon tube', new THREE.CylinderGeometry(0.052, 0.052, L1 - 0.3, 32).translate(0, L1 / 2, 0), { parent: j1, base: carbon, explode: V(-0.35, 0.2, 0) });
  asm.add('clamp-1', 'Tube split clamps', merge([splitClamp(0.052, 0.06, 0.016).translate(0, 0.14, 0), splitClamp(0.052, 0.06, 0.016).rotateY(Math.PI).translate(0, L1 - 0.22, 0)]), { parent: j1, base: alloy, explode: V(-0.35, 0.2, 0.15) });
  // elbow clevis at the far end of the upper arm, open towards the elbow
  asm.add('clevis-3', 'Elbow bracket', merge([clevis(0.25, 0.035, 0.12, 0.14, 0.3), screwsAt([[-0.09, -0.11], [0.09, -0.11], [-0.09, 0.11], [0.09, 0.11]], 0.009, 0.02).translate(0, -0.12, 0)]), { parent: j1, at: V(0, L1, 0), base: alloy, explode: V(-0.2, 0.3, 0) });
  const j2 = new THREE.Group(); j2.position.y = L1; upper.group.add(j2);

  /* ---- elbow and forearm, on J3 ---- */
  asm.add('j3', 'Joint 3 actuator, elbow', jointActuator(0.1, 0.22).rotateX(Math.PI / 2), { parent: j2, base: accent, explode: V(0, 0, 0.45) });
  asm.add('hub-2', 'Elbow output hub', hubGeo(0.085, 0.14, 0.1), { parent: j2, base: alloy, explode: V(0.2, 0.1, 0.25) });
  const fore = asm.add('link-2', 'Forearm, carbon tube', new THREE.CylinderGeometry(0.042, 0.042, L2 - 0.26, 32).translate(0, L2 / 2 - 0.01, 0), { parent: j2, base: carbon, explode: V(0.35, 0.2, 0) });
  asm.add('clamp-2', 'Tube split clamps', merge([splitClamp(0.042, 0.05, 0.014).translate(0, 0.12, 0), splitClamp(0.042, 0.05, 0.014).rotateY(Math.PI).translate(0, L2 - 0.2, 0)]), { parent: j2, base: alloy, explode: V(0.35, 0.2, 0.15) });
  asm.add('clevis-4', 'Wrist bracket', clevis(0.19, 0.028, 0.085, 0.11, 0.22), { parent: j2, at: V(0, L2, 0), base: alloy, explode: V(0.25, 0.3, 0) });
  const j3 = new THREE.Group(); j3.position.y = L2; fore.group.add(j3);

  /* ---- wrist pitch and roll ---- */
  asm.add('j4', 'Joint 4 actuator, wrist pitch', jointActuator(0.07, 0.17, { fins: 14 }).rotateX(Math.PI / 2), { parent: j3, base: accent, explode: V(0, 0, 0.4) });
  const wrist = asm.add('j5', 'Joint 5 actuator, wrist roll', merge([jointActuator(0.058, 0.11, { fins: 12, gland: false }).translate(0, 0.075, 0), new THREE.CylinderGeometry(0.07, 0.07, 0.03, 32).translate(0, 0.0, 0)]), { parent: j3, base: '#3a3e44', explode: V(0.25, 0.2, 0) });
  const j4 = new THREE.Group(); j4.position.y = 0.14; wrist.group.add(j4);

  /* ---- parallel gripper: lead-screw housing, rail, two jaws ---- */
  const palmGeo = merge([
    roundedBox(0.24, 0.1, 0.075, 0.016).translate(0, 0.045, 0),
    new THREE.CylinderGeometry(0.068, 0.068, 0.02, 32).translate(0, 0.0, 0),
    screwsAt([[-0.1, -0.03], [0.1, -0.03], [-0.1, 0.03], [0.1, 0.03]], 0.007, 0.012).translate(0, 0.095, 0),
    // small gearmotor on the back of the gripper housing
    new THREE.CylinderGeometry(0.022, 0.022, 0.1, 18).rotateZ(Math.PI / 2).translate(0, 0.045, -0.06),
  ]);
  const palm = asm.add('palm', 'Gripper housing, lead-screw drive', palmGeo, { parent: j4, base: '#2e3238', explode: V(0, 0.25, 0) });
  asm.add('rail', 'Jaw guide rail', linearRail(0.26, 0.022).translate(0, 0.095, 0), { parent: palm.group, base: hard, explode: V(0, 0.12, 0.15) });
  const jl = L3 - 0.06, js = new THREE.Shape();
  js.moveTo(-0.016, 0); js.lineTo(0.016, 0); js.lineTo(0.016, jl * 0.42); js.lineTo(0.007, jl); js.lineTo(-0.012, jl); js.lineTo(-0.016, jl * 0.8); js.closePath();
  const pocket = new THREE.Path(); pocket.absellipse(0, jl * 0.3, 0.007, jl * 0.12, 0, Math.PI * 2, true); js.holes.push(pocket);
  const jawGeo = merge([
    new THREE.ExtrudeGeometry(js, { depth: 0.06, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -0.03),
    roundedBox(0.05, 0.034, 0.07, 0.006).translate(0.004, 0.012, 0),
  ]);
  const padGeo = merge([0.55, 0.66, 0.77, 0.88].map((k) => new THREE.BoxGeometry(0.008, 0.026, 0.056).translate(-0.019, jl * k, 0)));
  const jawL = asm.add('jaw-l', 'Gripper jaw', jawGeo.clone().scale(-1, 1, 1), { parent: palm.group, at: V(-0.07, 0.11, 0), base: alloy, explode: V(-0.18, 0.1, 0) });
  const jawR = asm.add('jaw-r', 'Gripper jaw', jawGeo, { parent: palm.group, at: V(0.07, 0.11, 0), base: alloy, explode: V(0.18, 0.1, 0) });
  asm.add('pad-l', 'Grip pads', padGeo.clone().scale(-1, 1, 1), { parent: jawL.group, base: '#141516', explode: V(0, 0, 0) });
  asm.add('pad-r', 'Grip pads', padGeo, { parent: jawR.group, base: '#141516', explode: V(0, 0, 0) });
  asm.add('camera', 'Wrist camera and light (illustrative)', merge([
    roundedBox(0.08, 0.05, 0.05, 0.01),
    new THREE.CylinderGeometry(0.016, 0.018, 0.02, 20).rotateX(Math.PI / 2).translate(-0.018, 0, 0.033),
    new THREE.CylinderGeometry(0.01, 0.01, 0.012, 16).rotateX(Math.PI / 2).translate(0.022, 0.006, 0.03),
    new THREE.CylinderGeometry(0.01, 0.01, 0.012, 16).rotateX(Math.PI / 2).translate(0.022, -0.012, 0.03),
  ]), { parent: palm.group, at: V(0, 0.05, 0.075), base: black, explode: V(0, 0.08, 0.3) });

  /* ---- harness: a cable along the back of each link on P-clips, with service loops ---- */
  const harness = (len: number, off: number, r: number) => merge([
    cable([V(-0.06, 0.05, -0.12), V(-off, 0.2, -0.05), V(-off, len * 0.5, -0.03), V(-off, len - 0.22, -0.05), V(-0.05, len - 0.05, -0.13), V(0.02, len + 0.02, -0.15)], r, 8),
    ...[0.28, 0.5, 0.72].map((k) => pClip(r, r * 2.4).translate(-off, len * k, -0.03 - 0.0)),
  ]);
  asm.add('cable-1', 'Harness on P-clips (illustrative)', harness(L1, 0.085, 0.012), { parent: j1, base: '#16171a', explode: V(-0.55, 0.2, 0) });
  asm.add('cable-2', 'Harness on P-clips (illustrative)', harness(L2, 0.07, 0.01), { parent: j2, base: '#16171a', explode: V(0.55, 0.2, 0) });

  const joints = [j0, j1, j2, j3, j4];
  const tmp = new THREE.Vector3();
  const setJoints = (q: number[]) => {
    j0.rotation.y = q[0]; j1.rotation.z = q[1]; j2.rotation.z = q[2]; j3.rotation.z = q[3]; j4.rotation.y = q[4];
    const g = q[5] ?? 0.5;
    jawL.rest.x = -0.03 - 0.05 * g; jawR.rest.x = 0.03 + 0.05 * g;
    jawL.group.position.x = jawL.rest.x; jawR.group.position.x = jawR.rest.x;
  };
  const tcp = () => { palm.group.updateWorldMatrix(true, false); return palm.group.localToWorld(tmp.set(0, L3 - 0.02, 0)).clone(); };
  const ik = (t: THREE.Vector3, toolDown = Math.PI / 2) => {
    const yaw = Math.atan2(-t.z, t.x);
    const rr = Math.hypot(t.x, t.z);
    const sy = h + 0.2, wl = L3 + 0.12;
    const wx = rr - wl * Math.cos(toolDown);
    const wy = t.y - sy + wl * Math.sin(toolDown);
    const d2 = wx * wx + wy * wy;
    const c2 = (d2 - L1 * L1 - L2 * L2) / (2 * L1 * L2);
    if (Math.abs(c2) > 1) return null;
    const e = -Math.acos(c2);
    const s = Math.atan2(wy, wx) - Math.atan2(L2 * Math.sin(e), L1 + L2 * Math.cos(e));
    const q1 = s - Math.PI / 2, q2 = e, q3 = -toolDown - (q1 + q2) - Math.PI / 2;
    return [yaw, q1, q2, q3, 0, 0.5];
  };
  asm.finishes({
    '*': ['anodised'], deck: ['anodised', '#5d6168'], base: ['anodised', '#2b2e33'], bearing: ['steel', '#c4c8cd'], pin: ['steel', '#c4c8cd'],
    act: ['paint'], j1: ['alloy', alloy], j2: ['paint'], j3: ['paint'], j4: ['paint'], j5: ['anodised', '#3a3e44'],
    hub: ['alloy', alloy], link: ['carbon', carbon], clamp: ['alloy', '#d0d3d7'], clevis: ['alloy', alloy],
    palm: ['anodised', '#2e3238'], rail: ['steel', hard], jaw: ['alloy', '#d5d8dc'], pad: ['rubber', '#141516'], camera: ['polymer', black], cable: ['rubber', '#16171a'],
  });
  // keep the joint actuators in the accent colour, painted
  ['act-1', 'j2', 'j3', 'j4'].forEach((id) => asm.find(id)?.setFinish('satin', '#dedad2'));
  return {
    asm, joints, setJoints, ik, tcp, L: [L1, L2, L3], h, palm: palm.group,
    frames: [j0, j1, j2, j3, j4],
    axes: [V(0, 1, 0), V(0, 0, 1), V(0, 0, 1), V(0, 0, 1), V(0, 1, 0)],
    anchors: {
      j1: () => j0.getWorldPosition(new THREE.Vector3()).add(V(0.28, 0.05, 0)),
      j2: () => j1.getWorldPosition(new THREE.Vector3()),
      j3: () => j2.getWorldPosition(new THREE.Vector3()),
      wrist: () => j3.getWorldPosition(new THREE.Vector3()),
      gripper: () => tcp(),
    },
  };
}

/** A sample cache: a tray with tube holders, the place target of the pick-and-place demo. */
export function sampleCache(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [roundedBox(0.42, 0.3, 0.05, 0.02).rotateX(Math.PI / 2).translate(0, 0.025, 0)];
  // a raised rim, then three tube holders
  parts.push(...[[0, -0.145, 0.42, 0.012], [0, 0.145, 0.42, 0.012]].map(([x, z, w, t]) => new THREE.BoxGeometry(w, 0.06, t).translate(x, 0.08, z)));
  parts.push(...[-0.205, 0.205].map((x) => new THREE.BoxGeometry(0.012, 0.06, 0.3).translate(x, 0.08, 0)));
  parts.push(...[-0.12, 0, 0.12].map((x) => lathe([[0.03, 0.05], [0.04, 0.05], [0.04, 0.16], [0.03, 0.16]], 20).translate(x, 0, 0.09)));
  parts.push(capScrew(0.01, 0.02).translate(-0.18, 0.05, -0.12), capScrew(0.01, 0.02).translate(0.18, 0.05, -0.12));
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}
