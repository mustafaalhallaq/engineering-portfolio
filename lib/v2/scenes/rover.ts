/**
 * Environment 02: planetary robotics laboratory.
 * The arm is ILLUSTRATIVE (generic proportions). It demonstrates the methods used on
 * the team's arm (forward and inverse kinematics, workspace, pickup sequence) without
 * showing the team's geometry or results, which are not yet approved for release.
 */
import * as THREE from 'three';
import { createEnv, wireSelection, SceneController } from '../env';
import { buildArm } from '../models';
import type { ViewMode } from '../ink';

export async function mount(host: HTMLElement): Promise<SceneController> {
  const env = createEnv(host, {
    palette: 'oxide',
    ground: { kind: 'terrain', y: 0, size: 9, shadow: { r: 0.5 } },
    stations: [
      { id: 'overview', label: 'Overview', pos: [4.6, 2.8, 5.4], target: [0.5, 0.75, 0] },
      { id: 'side', label: 'Side elevation', pos: [0.8, 1.0, 4.6], target: [0.8, 0.8, 0] },
      { id: 'top', label: 'Plan, workspace', pos: [0.6, 6.0, 0.4], target: [0.6, 0, 0], radius: 2.1 },
      { id: 'wrist', label: 'Wrist and gripper', pos: [2.6, 1.2, 1.6], target: [1.5, 0.4, 0], radius: 0.55 },
    ],
    minDistance: 1.5, maxDistance: 10,
  });
  const { stage, palette } = env;
  const arm = buildArm(palette);
  stage.scene.add(arm.asm.root);
  arm.asm.setMode('solid');
  const sel = wireSelection(env, arm.asm);

  // Terrain: a few rocks drawn in the same ink style
  const rocks: THREE.Mesh[] = [];
  const rockMat = arm.asm.material('#7b3a26', { hatch: 1 });
  const rockAt = [[1.45, 0.75], [1.2, -0.55], [-0.9, 1.1], [1.75, 0.0], [0.4, -1.4]];
  rockAt.forEach(([x, z], i) => {
    const g = new THREE.DodecahedronGeometry(0.07 + (i % 3) * 0.025, 0);
    g.scale(1.2, 0.75, 1);
    const m = new THREE.Mesh(g, rockMat);
    m.position.set(x, 0.05, z);
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: palette.ink })));
    stage.scene.add(m); rocks.push(m);
  });

  // Workspace: sample the reachable tool points in the vertical plane, then revolve.
  const workspace = new THREE.Group();
  {
    const pts: THREE.Vector2[] = [];
    const [L1, L2] = arm.L; const sy = arm.h + 0.2, wl = arm.L[2] + 0.12;
    const outer: THREE.Vector2[] = [];
    for (let a = -0.6; a <= Math.PI / 2 + 0.6; a += 0.05) outer.push(new THREE.Vector2(Math.cos(a) * (L1 + L2 + wl), sy + Math.sin(a) * (L1 + L2 + wl)));
    pts.push(...outer.filter((p) => p.y >= 0 && p.x >= 0));
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(p.x, p.y, 0)));
    for (let k = 0; k < 12; k++) {
      const l = new THREE.Line(lineGeo, new THREE.LineDashedMaterial({ color: palette.accent, dashSize: 0.05, gapSize: 0.04 }));
      l.computeLineDistances();
      l.rotation.y = (k / 12) * Math.PI * 2; workspace.add(l);
    }
    const ringR = Math.sqrt(Math.max(0, (L1 + L2 + wl) ** 2 - sy * sy));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.0, ringR, 72, 1), new THREE.MeshBasicMaterial({ color: palette.accent, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.002; workspace.add(ring);
    const rim = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 96 }, (_, i) => new THREE.Vector3(Math.cos(i / 96 * Math.PI * 2) * ringR, 0.004, Math.sin(i / 96 * Math.PI * 2) * ringR))), new THREE.LineBasicMaterial({ color: palette.accent }));
    workspace.add(rim);
  }
  workspace.visible = false;
  stage.scene.add(workspace);

  // Target marker and trajectory trace
  const marker = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.008, 8, 40), new THREE.MeshBasicMaterial({ color: palette.accent }));
  marker.rotation.x = Math.PI / 2; marker.visible = false; stage.scene.add(marker);
  const traceGeo = new THREE.BufferGeometry(); const tracePts: THREE.Vector3[] = [];
  const trace = new THREE.Line(traceGeo, new THREE.LineBasicMaterial({ color: palette.ink, transparent: true, opacity: 0.8 }));
  stage.scene.add(trace);

  const q = [0.35, -0.55, -1.1, -0.4, 0, 0.5];
  const qTarget = q.slice();
  arm.setJoints(q);
  let explode = 0;
  let seq: { t: number; keys: { at: number; q: number[] }[]; rock?: THREE.Mesh } | null = null;
  let carried: THREE.Mesh | null = null;
  let reachMsg = '';

  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ray = new THREE.Raycaster();
  const el = stage.renderer.domElement;
  let downAt: [number, number] | null = null;
  el.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  el.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5 || !ikMode) return;
    const r = el.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), stage.camera);
    const p = new THREE.Vector3();
    if (ray.ray.intersectPlane(ground, p)) reachTo(p.setY(0.08));
  });
  let ikMode = false;

  const reachTo = (p: THREE.Vector3) => {
    marker.position.copy(p).setY(0.01); marker.visible = true;
    const sol = arm.ik(p, Math.PI / 2) ?? arm.ik(p, Math.PI / 3);
    if (!sol) { reachMsg = 'Out of reach'; return; }
    reachMsg = 'Reachable';
    for (let i = 0; i < 5; i++) qTarget[i] = sol[i];
    stage.invalidate();
  };

  const pickup = () => {
    const rock = rocks.find((r) => r.position.length() > 0.6 && r.visible && arm.ik(r.position.clone().setY(0.1)) ) ?? rocks[0];
    const at = rock.position.clone();
    const above = arm.ik(at.clone().setY(0.45))!, grab = arm.ik(at.clone().setY(0.1))!;
    const stow = [0, -0.2, -1.9, -0.6, 0, 0.9];
    if (!above || !grab) return;
    const open = (s: number[]) => { const c = s.slice(); c[5] = 0.9; return c; };
    const closed = (s: number[]) => { const c = s.slice(); c[5] = 0.12; return c; };
    seq = { t: 0, rock, keys: [
      { at: 0, q: q.slice() }, { at: 1.3, q: open(above) }, { at: 2.3, q: open(grab) }, { at: 2.9, q: closed(grab) },
      { at: 4.0, q: closed(above) }, { at: 5.4, q: closed(stow) },
    ] };
    tracePts.length = 0;
    marker.position.copy(at).setY(0.01); marker.visible = true;
  };

  stage.onFrame(({ dt }) => {
    if (seq) {
      seq.t += stage.reduced ? 10 : dt;
      const ks = seq.keys;
      const last = ks[ks.length - 1];
      if (seq.t >= last.at) { for (let i = 0; i < 6; i++) qTarget[i] = last.q[i]; seq = null; }
      else {
        let i = 0; while (i < ks.length - 2 && seq.t > ks[i + 1].at) i++;
        const a = ks[i], b = ks[i + 1];
        const k = (seq.t - a.at) / (b.at - a.at);
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        for (let j = 0; j < 6; j++) qTarget[j] = a.q[j] + (b.q[j] - a.q[j]) * e;
        if (b.at === 2.9 && k > 0.6 && seq.rock) carried = seq.rock;
      }
    }
    const s = stage.reduced ? 1 : 1 - Math.pow(0.0005, dt);
    let moving = false;
    for (let i = 0; i < 6; i++) { const d = qTarget[i] - q[i]; if (Math.abs(d) > 1e-4) moving = true; q[i] += d * (seq ? 1 : s); }
    arm.setJoints(q);
    arm.asm.setExplode(explode);
    const tcp = arm.tcp();
    if (carried) carried.position.copy(tcp).add(new THREE.Vector3(0, -0.06, 0));
    if (moving) { tracePts.push(tcp.clone()); if (tracePts.length > 400) tracePts.shift(); traceGeo.setFromPoints(tracePts); }
  });
  env.busy(() => !!seq || q.some((v, i) => Math.abs(qTarget[i] - v) > 1e-4));
  env.setBounds(arm.asm.root);
  stage.start();

  const fk = () => arm.tcp();

  const ctl: SceneController = {
    stage,
    controls: [
      { id: 'view', label: 'View', kind: 'mode', value: 'solid', options: [{ id: 'solid', label: 'Solid' }, { id: 'line', label: 'Wireframe' }, { id: 'mesh', label: 'Mesh' }] },
      { id: 'q0', label: 'J1 base yaw', kind: 'slider', min: -180, max: 180, step: 1, value: Math.round(q[0] * 57.3), unit: '°' },
      { id: 'q1', label: 'J2 shoulder', kind: 'slider', min: -110, max: 30, step: 1, value: Math.round(q[1] * 57.3), unit: '°' },
      { id: 'q2', label: 'J3 elbow', kind: 'slider', min: -150, max: 0, step: 1, value: Math.round(q[2] * 57.3), unit: '°' },
      { id: 'q3', label: 'J4 wrist pitch', kind: 'slider', min: -120, max: 120, step: 1, value: Math.round(q[3] * 57.3), unit: '°' },
      { id: 'q4', label: 'J5 wrist roll', kind: 'slider', min: -180, max: 180, step: 1, value: 0, unit: '°' },
      { id: 'q5', label: 'Gripper', kind: 'slider', min: 0, max: 100, step: 1, value: 50, unit: '%' },
      { id: 'ik', label: 'Inverse kinematics: click the ground', kind: 'toggle', value: false },
      { tier: 'explore', id: 'workspace', label: 'Workspace', kind: 'toggle', value: false },
      { tier: 'explore', id: 'explode', label: 'Explode', kind: 'slider', min: 0, max: 1, step: 0.01, value: 0 },
      { tier: 'explore', id: 'pickup', label: 'Pick up a rock', kind: 'action' },
    ],
    stations: env.stations,
    hotspots: Object.entries(arm.anchors).map(([id, f]) => ({ id, at: f })),
    set: (id, v) => {
      if (id === 'view') arm.asm.setMode(v as ViewMode);
      const m = /^q(\d)$/.exec(id);
      if (m) { seq = null; const i = Number(m[1]); qTarget[i] = i === 5 ? Number(v) / 100 : (Number(v) * Math.PI) / 180; if (i === 5 && Number(v) > 40) carried = null; }
      if (id === 'ik') { ikMode = !!v; host.dataset.cursorLabel = v ? 'Click a point on the ground' : 'Drag to rotate'; if (!v) marker.visible = false; }
      if (id === 'workspace') workspace.visible = !!v;
      if (id === 'explode') { explode = Number(v); env.setSpread(explode); }
      stage.invalidate();
    },
    action: (id) => { if (id === 'pickup') { carried = null; rocks.forEach((r, i) => r.position.set(rockAt[i][0], 0.05, rockAt[i][1])); pickup(); } },
    goTo: (id) => { env.goTo(id); if (id === 'top') { workspace.visible = true; env.emitValue('workspace', true); } },
    readout: () => {
      const p = fk();
      const reach = Math.hypot(p.x, p.z);
      const r: [string, string][] = [
        ['Tool point', `${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${(-p.z).toFixed(2)} m`],
        ['Horizontal reach', `${reach.toFixed(2)} m`],
        ['Shoulder moment per kg payload', `${(9.81 * reach).toFixed(1)} N·m`],
      ];
      if (ikMode && reachMsg) r.push(['Target', reachMsg]);
      return r;
    },
    onSelect: env.onSelect, parts: sel.parts, select: sel.select,
    onFrame: env.onFrame, project: env.project, dispose: env.dispose, captureTouch: env.captureTouch, setInsets: env.setInsets, reset: env.reset, onMoved: env.onMoved, flying: env.flying, onValue: env.onValue, onStation: env.onStation,
  };
  return ctl;
}
