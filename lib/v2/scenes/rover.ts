/**
 * Environment 02: planetary robotics laboratory (V4).
 * The arm is ILLUSTRATIVE (generic proportions and catalogue-style parts). It demonstrates
 * the methods used on the team's arm (forward and inverse kinematics, workspace, joint frames,
 * planned pick-and-place) without showing the team's geometry or results, which are not
 * approved for release. Every number in the readout is computed live for this generic arm.
 */
import * as THREE from 'three';
import { createEnv, wireSelection, SceneController } from '../env';
import { buildArmV4, sampleCache } from '../arm-v4';
import { dressArm } from '../arm-detail';
import { LITE } from '../look';
import { terrain, rock, triad, arcArrow, merge } from '../parts';
import type { ViewMode } from '../ink';
import type { Plot } from '../env';

const DEG = 180 / Math.PI;

export async function mount(host: HTMLElement): Promise<SceneController> {
  const env = createEnv(host, {
    palette: 'oxide',
    ground: { kind: 'regolith', y: -0.004, size: 9, solid: true, shadow: { r: 0.55 } },
    stations: [
      { id: 'overview', label: 'Overview', pos: [4.4, 2.5, 5.2], target: [0.55, 0.7, 0] },
      { id: 'side', label: 'Side elevation', pos: [0.8, 1.0, 4.6], target: [0.8, 0.8, 0] },
      { id: 'top', label: 'Plan, workspace', pos: [0.6, 6.0, 0.4], target: [0.6, 0, 0], radius: 2.1 },
      { id: 'wrist', label: 'Wrist and gripper', pos: [2.6, 1.2, 1.6], target: [1.5, 0.4, 0], radius: 0.55 },
      { id: 'joints', label: 'Joint frames', pos: [-1.6, 1.6, 3.2], target: [0.35, 0.8, 0], radius: 1.25 },
    ],
    minDistance: 1.5, maxDistance: 10,
  });
  const { stage, palette } = env;
  const scene = stage.scene;
  const arm = buildArmV4(palette);
  if (!LITE.on) dressArm(arm);
  scene.add(arm.asm.root);
  arm.asm.setMode('solid');
  const sel = wireSelection(env, arm.asm);

  /* ---- terrain: regolith with craters, scattered stones and atmospheric depth ---- */
  const ter = new THREE.Mesh(terrain(16, 160, [[2.9, -2.1, 0.9, 0.22], [-2.7, 2.2, 1.3, 0.26], [3.9, 2.9, 0.7, 0.16], [-3.6, -2.9, 1.1, 0.24], [0.2, -4.2, 1.6, 0.3]], 0.32), arm.asm.material('#9c4b2c', { finish: 'regolith', hatch: 0.25 }));
  ter.receiveShadow = true; ter.position.y = -0.006; scene.add(ter);
  // the terrain is the floor: no contact darkening on itself, or the flat pad reads darker than the slopes
  (ter.material as unknown as { uniforms: { uGroundAo: { value: number } } }).uniforms.uGroundAo.value = 0;
  const stones: THREE.BufferGeometry[] = [];
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI * 2, r = 1.2 + rnd() * 5.5, s = 0.015 + rnd() * rnd() * 0.09;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (x > 0.3 && x < 2.4 && Math.abs(z) < 0.9) continue; // keep the work area clear
    // and keep the screen-right side clear in the authored views, where the page text sits
    if (x * 0.8 - z * 0.6 > 1.4) continue;
    stones.push(rock(s, i, 1).translate(x, s * 0.3, z));
  }
  const scatter = new THREE.Mesh(merge(stones), arm.asm.material('#7e3a22', { finish: 'regolith' }));
  scatter.castShadow = true; scatter.receiveShadow = true; scene.add(scatter);
  scene.fog = new THREE.Fog(new THREE.Color(palette.paper), 7.5, 17);

  /* ---- sample rocks to pick, and the cache they are placed in ---- */
  const rockAt: [number, number][] = [[1.45, 0.62], [1.25, -0.6], [1.8, 0.05]];
  const rocks = rockAt.map(([x, z], i) => {
    const m = new THREE.Mesh(rock(0.065 + i * 0.008, 11 + i * 5, 2), arm.asm.material(i === 1 ? '#6e3420' : '#8a4a30', { finish: 'regolith', hatch: 0.6 }));
    m.position.set(x, 0.045, z); m.castShadow = true; scene.add(m); return m;
  });
  const cachePos = new THREE.Vector3(-0.55, 0, 0.95);
  const cache = arm.asm.add('cache', 'Sample cache (illustrative)', sampleCache(), { at: cachePos, base: '#c9ccd0', finish: 'alloy', explode: new THREE.Vector3(0, 0, 0.4) });
  cache.group.rotation.y = 0.5;
  const slot = (i: number) => cache.group.localToWorld(new THREE.Vector3(-0.12 + i * 0.12, 0.1, 0.09));

  /* ---- workspace envelope (revolved reach boundary) ---- */
  const workspace = new THREE.Group();
  {
    const [L1, L2] = arm.L; const sy = arm.h + 0.2, R = L1 + L2 + arm.L[2] + 0.12;
    const outer: THREE.Vector3[] = [];
    for (let a = -0.6; a <= Math.PI / 2 + 0.6; a += 0.04) { const x = Math.cos(a) * R, y = sy + Math.sin(a) * R; if (y >= 0 && x >= 0) outer.push(new THREE.Vector3(x, y, 0)); }
    const lineGeo = new THREE.BufferGeometry().setFromPoints(outer);
    for (let k = 0; k < 16; k++) {
      const l = new THREE.Line(lineGeo, new THREE.LineDashedMaterial({ color: palette.accent, dashSize: 0.05, gapSize: 0.035, transparent: true, opacity: 0.85 }));
      l.computeLineDistances(); l.rotation.y = (k / 16) * Math.PI * 2; workspace.add(l);
    }
    const ringR = Math.sqrt(Math.max(0, R * R - sy * sy));
    const disc = new THREE.Mesh(new THREE.RingGeometry(0.3, ringR, 96, 1), new THREE.MeshBasicMaterial({ color: palette.accent, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.01; workspace.add(disc);
    [ringR, ringR * 0.5].forEach((rr, i) => workspace.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 128 }, (_, j) => new THREE.Vector3(Math.cos(j / 128 * Math.PI * 2) * rr, 0.012, Math.sin(j / 128 * Math.PI * 2) * rr))), new THREE.LineBasicMaterial({ color: palette.accent, transparent: true, opacity: i ? 0.4 : 1 }))));
  }
  workspace.visible = false; scene.add(workspace);

  /* ---- kinematic frames: an axis triad and a rotation arrow at each joint ---- */
  const frames = new THREE.Group();
  const axisMat = (c: string) => new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: 0.95 });
  const mx = axisMat('#e0402a'), my = axisMat('#3fa45b'), mz = axisMat('#3e7fd6'), mr = axisMat('#f2e9dc');
  const frameObjs: THREE.Object3D[] = [];
  arm.frames.forEach((f, i) => {
    const g = new THREE.Group();
    const t = triad(0.2, 0.006);
    g.add(new THREE.Mesh(t.x, mx), new THREE.Mesh(t.y, my), new THREE.Mesh(t.z, mz));
    const ring = new THREE.Mesh(arcArrow(0.17, -0.6, 3.6, 0.005), mr);
    if (arm.axes[i].y > 0.5) ring.rotation.x = -Math.PI / 2;
    g.add(ring);
    g.children.forEach((c) => { c.renderOrder = 10; });
    f.add(g); frameObjs.push(g);
  });
  frames.visible = false;
  const setFrames = (on: boolean) => frameObjs.forEach((g) => { g.visible = on; });
  setFrames(false);

  /* ---- target marker, planned path and the live trace ---- */
  const marker = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.008, 8, 40), new THREE.MeshBasicMaterial({ color: palette.accent }));
  marker.rotation.x = Math.PI / 2; marker.visible = false; scene.add(marker);
  const planMat = new THREE.LineDashedMaterial({ color: '#f2e9dc', dashSize: 0.04, gapSize: 0.025, transparent: true, opacity: 0.95 });
  const plan = new THREE.Line(new THREE.BufferGeometry(), planMat); plan.visible = false; scene.add(plan);
  const wpGroup = new THREE.Group(); scene.add(wpGroup);
  const traceGeo = new THREE.BufferGeometry(); const tracePts: THREE.Vector3[] = [];
  const trace = new THREE.Line(traceGeo, new THREE.LineBasicMaterial({ color: palette.ink, transparent: true, opacity: 0.8 }));
  scene.add(trace);

  const q = [0.35, -0.55, -1.1, -0.4, 0, 0.5];
  const qTarget = q.slice();
  arm.setJoints(q);
  let explode = 0, showPlan = true;
  type Key = { at: number; q: number[]; phase: string };
  let seq: { t: number; keys: Key[]; rock: THREE.Mesh; grabAt: number; releaseAt: number; slot: THREE.Vector3 } | null = null;
  let carried: THREE.Mesh | null = null;
  let reachMsg = '', phase = 'idle', placed = 0;
  // joint history for the plot: shoulder, elbow, wrist pitch over the last seconds
  const hist: { t: number; q: number[] }[] = [];
  let clock = 0;

  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ray = new THREE.Raycaster();
  const el = stage.renderer.domElement;
  let downAt: [number, number] | null = null;
  let ikMode = false;
  el.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  el.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5 || !ikMode) return;
    const r = el.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), stage.camera);
    const p = new THREE.Vector3();
    if (ray.ray.intersectPlane(ground, p)) reachTo(p.setY(0.08));
  });

  const reachTo = (p: THREE.Vector3) => {
    seq = null;
    marker.position.copy(p).setY(0.012); marker.visible = true;
    const sol = arm.ik(p, Math.PI / 2) ?? arm.ik(p, Math.PI / 3);
    if (!sol) { reachMsg = 'out of reach for this arm'; stage.invalidate(); return; }
    reachMsg = 'reachable, elbow-up solution';
    for (let i = 0; i < 5; i++) qTarget[i] = sol[i];
    stage.invalidate();
  };

  /** Forward kinematics without moving the arm on screen: returns the tool point for q. */
  const fkAt = (qq: number[]) => { arm.setJoints(qq); arm.asm.root.updateWorldMatrix(true, true); const p = arm.tcp(); arm.setJoints(q); return p; };

  const pickPlace = () => {
    const rk = rocks.find((r) => r.visible && r.userData.placed !== true && arm.ik(r.position.clone().setY(0.12))) ?? null;
    if (!rk) { phase = 'all samples cached'; return; }
    const dst = slot(placed % 3);
    const at = rk.position.clone();
    const above = arm.ik(at.clone().setY(0.45)), grab = arm.ik(at.clone().setY(0.11));
    const aboveC = arm.ik(dst.clone().setY(0.55)), dropC = arm.ik(dst.clone().setY(0.3));
    if (!above || !grab || !aboveC || !dropC) { phase = 'no solution for this layout'; return; }
    const g = (s: number[], k: number) => { const c = s.slice(); c[5] = k; return c; };
    const stow = [0, -0.2, -1.9, -0.6, 0, 0.9];
    const keys: Key[] = [
      { at: 0, q: q.slice(), phase: 'start' },
      { at: 1.4, q: g(above, 0.9), phase: 'approach' },
      { at: 2.4, q: g(grab, 0.9), phase: 'descend' },
      { at: 3.0, q: g(grab, 0.12), phase: 'grasp' },
      { at: 4.0, q: g(above, 0.12), phase: 'lift' },
      { at: 5.9, q: g(aboveC, 0.12), phase: 'transfer' },
      { at: 6.8, q: g(dropC, 0.12), phase: 'lower' },
      { at: 7.3, q: g(dropC, 0.9), phase: 'release' },
      { at: 8.2, q: g(aboveC, 0.9), phase: 'retreat' },
      { at: 9.6, q: g(stow, 0.9), phase: 'stow' },
    ];
    seq = { t: 0, keys, rock: rk, grabAt: 3.0, releaseAt: 7.3, slot: dst };
    tracePts.length = 0;
    marker.position.copy(at).setY(0.012); marker.visible = true;
    // the planned tool path, sampled through the same interpolation the arm will follow
    const pts: THREE.Vector3[] = [];
    for (let t = 0; t <= keys[keys.length - 1].at; t += 0.05) pts.push(fkAt(interp(keys, t)));
    plan.geometry.dispose(); plan.geometry = new THREE.BufferGeometry().setFromPoints(pts); plan.computeLineDistances();
    plan.visible = showPlan;
    wpGroup.clear();
    keys.slice(1).forEach((k) => {
      const p = fkAt(k.q);
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8), new THREE.MeshBasicMaterial({ color: k.phase === 'grasp' || k.phase === 'release' ? palette.accent : '#f2e9dc' }));
      s.position.copy(p); wpGroup.add(s);
    });
    wpGroup.visible = showPlan;
  };
  const tmpQ = [0, 0, 0, 0, 0, 0];
  function interp(ks: Key[], t: number) {
    const last = ks[ks.length - 1];
    if (t >= last.at) return last.q.slice();
    let i = 0; while (i < ks.length - 2 && t > ks[i + 1].at) i++;
    const a = ks[i], b = ks[i + 1];
    const k = (t - a.at) / (b.at - a.at);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    for (let j = 0; j < 6; j++) tmpQ[j] = a.q[j] + (b.q[j] - a.q[j]) * e;
    return tmpQ.slice();
  }

  stage.onFrame(({ dt }) => {
    clock += dt;
    if (seq) {
      seq.t += stage.reduced ? 20 : dt;
      const ks = seq.keys, last = ks[ks.length - 1];
      const qq = interp(ks, seq.t);
      for (let i = 0; i < 6; i++) qTarget[i] = qq[i];
      let i = 0; while (i < ks.length - 1 && seq.t > ks[i].at) i++;
      phase = ks[Math.min(ks.length - 1, i)].phase;
      if (seq.t > seq.grabAt - 0.15 && seq.t < seq.releaseAt) carried = seq.rock;
      if (seq.t >= seq.releaseAt && carried) { carried = null; seq.rock.position.copy(seq.slot).add(new THREE.Vector3(0, -0.02, 0)); seq.rock.userData.placed = true; placed++; }
      if (seq.t >= last.at) { seq = null; phase = 'done'; }
    }
    const s = stage.reduced ? 1 : 1 - Math.pow(0.0005, dt);
    let moving = false;
    for (let i = 0; i < 6; i++) { const d = qTarget[i] - q[i]; if (Math.abs(d) > 1e-4) moving = true; q[i] += d * (seq ? 1 : s); }
    arm.setJoints(q);
    arm.asm.setExplode(explode);
    const tcp = arm.tcp();
    if (carried) carried.position.copy(tcp).add(new THREE.Vector3(0, -0.07, 0));
    if (moving) {
      tracePts.push(tcp.clone()); if (tracePts.length > 500) tracePts.shift(); traceGeo.setFromPoints(tracePts);
      hist.push({ t: clock, q: q.slice(1, 4) }); while (hist.length && clock - hist[0].t > 10) hist.shift();
    }
  });
  env.busy(() => !!seq || q.some((v, i) => Math.abs(qTarget[i] - v) > 1e-4));
  env.setBounds(arm.asm.root);
  stage.start();

  const manip = () => arm.L[0] * arm.L[1] * Math.abs(Math.sin(q[2]));

  const plot = (): Plot | null => {
    if (hist.length < 3) return null;
    const t0 = hist[hist.length - 1].t - 10;
    const series = [0, 1, 2].map((j) => ({ label: ['J2 shoulder', 'J3 elbow', 'J4 wrist'][j], points: hist.map((h) => [h.t - t0, h.q[j] * DEG] as [number, number]) }));
    return { title: 'Joint angles, last 10 s', x: { label: 'time', unit: 's', min: 0, max: 10 }, y: { label: 'angle', unit: '°', min: -180, max: 60 }, series, note: 'Computed for the illustrative arm' };
  };

  const ctl: SceneController = {
    stage,
    controls: [
      { id: 'view', label: 'View', kind: 'mode', value: 'solid', options: [{ id: 'solid', label: 'Solid' }, { id: 'line', label: 'Wireframe' }, { id: 'mesh', label: 'Mesh' }] },
      { id: 'q0', label: 'J1 base yaw', kind: 'slider', min: -180, max: 180, step: 1, value: Math.round(q[0] * DEG), unit: '°' },
      { id: 'q1', label: 'J2 shoulder', kind: 'slider', min: -110, max: 30, step: 1, value: Math.round(q[1] * DEG), unit: '°' },
      { id: 'q2', label: 'J3 elbow', kind: 'slider', min: -150, max: 0, step: 1, value: Math.round(q[2] * DEG), unit: '°' },
      { id: 'q3', label: 'J4 wrist pitch', kind: 'slider', min: -120, max: 120, step: 1, value: Math.round(q[3] * DEG), unit: '°' },
      { id: 'q4', label: 'J5 wrist roll', kind: 'slider', min: -180, max: 180, step: 1, value: 0, unit: '°' },
      { id: 'q5', label: 'Gripper opening', kind: 'slider', min: 0, max: 100, step: 1, value: 50, unit: '%' },
      { id: 'ik', label: 'Inverse kinematics: click the ground', kind: 'toggle', value: false },
      { id: 'plan', label: 'Show planned path', kind: 'toggle', value: true },
      { tier: 'explore', id: 'pickplace', label: 'Pick and place a sample', kind: 'action' },
      { tier: 'explore', id: 'frames', label: 'Joint frames', kind: 'toggle', value: false },
      { tier: 'explore', id: 'workspace', label: 'Workspace', kind: 'toggle', value: false },
      { tier: 'explore', id: 'explode', label: 'Explode', kind: 'slider', min: 0, max: 1, step: 0.01, value: 0 },
      { id: 'reset', label: 'Reset samples', kind: 'action' },
    ],
    stations: env.stations,
    hotspots: Object.entries(arm.anchors).map(([id, f]) => ({ id, at: f })),
    set: (id, v) => {
      if (id === 'view') arm.asm.setMode(v as ViewMode);
      const m = /^q(\d)$/.exec(id);
      if (m) { seq = null; const i = Number(m[1]); qTarget[i] = i === 5 ? Number(v) / 100 : Number(v) / DEG; if (i === 5 && Number(v) > 40 && carried) { carried.position.y = 0.045; carried = null; } }
      if (id === 'ik') { ikMode = !!v; host.dataset.cursorLabel = v ? 'Click a point on the ground' : 'Drag to rotate'; if (!v) marker.visible = false; }
      if (id === 'workspace') workspace.visible = !!v;
      if (id === 'frames') setFrames(!!v);
      if (id === 'plan') { showPlan = !!v; plan.visible = showPlan && plan.geometry.attributes.position !== undefined; wpGroup.visible = showPlan; }
      if (id === 'explode') { explode = Number(v); env.setSpread(explode); }
      stage.invalidate();
    },
    action: (id) => {
      if (id === 'pickplace') { if (seq) return; pickPlace(); }
      if (id === 'reset') { seq = null; carried = null; placed = 0; rocks.forEach((r, i) => { r.position.set(rockAt[i][0], 0.045, rockAt[i][1]); r.userData.placed = false; }); plan.visible = false; wpGroup.visible = false; phase = 'idle'; }
      stage.invalidate();
    },
    goTo: (id) => {
      env.goTo(id);
      if (id === 'top') { workspace.visible = true; env.emitValue('workspace', true); }
      if (id === 'joints') { setFrames(true); env.emitValue('frames', true); }
    },
    readout: () => {
      const p = arm.tcp();
      const reach = Math.hypot(p.x, p.z);
      const r: [string, string][] = [
        ['Tool point', `${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${(-p.z).toFixed(2)} m`],
        ['Horizontal reach', `${reach.toFixed(2)} m`],
        ['Shoulder moment per kg payload', `${(9.81 * reach).toFixed(1)} N·m`],
        ['Manipulability, shoulder and elbow', `${manip().toFixed(2)} m² (0 at a singularity)`],
        ['Sequence', seq ? phase : phase === 'idle' ? 'ready' : phase],
      ];
      if (ikMode && reachMsg) r.push(['Target', reachMsg]);
      return r;
    },
    plot,
    onSelect: env.onSelect, parts: sel.parts, select: sel.select,
    onFrame: env.onFrame, project: env.project, dispose: () => { scene.fog = null; env.dispose(); }, captureTouch: env.captureTouch, setInsets: env.setInsets, reset: env.reset, onMoved: env.onMoved, flying: env.flying, onValue: env.onValue, onStation: env.onStation,
  };
  return ctl;
}
