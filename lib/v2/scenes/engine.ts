/**
 * Environment 05: mechanical systems and energy conversion. Compressed-air engine.
 * Slider-crank geometry from the September report (bore 50.33 mm, crank radius
 * 15 mm, rod 66.67 mm). Torque is computed here from that geometry with the report's
 * own ideal model: full supply pressure on the piston for the whole stroke, no losses.
 */
import * as THREE from 'three';
import { createEnv, wireSelection, SceneController, Plot } from '../env';
import { buildEngine } from '../models';
import { flowLines, flowMaterial } from '../flow';
import { printLayers } from '../detail';
import type { ViewMode } from '../ink';
import { setSection } from '../look';

export async function mount(host: HTMLElement): Promise<SceneController> {
  const env = createEnv(host, {
    palette: 'bone',
    ground: { kind: 'bench', y: -0.55, size: 8, shadow: { r: 0.8, stretch: 1.3 } },
    stations: [
      { id: 'overview', label: 'Overview', pos: [3.2, 2.0, 4.0], target: [0, 0.5, 0] },
      { id: 'cutaway', label: 'Cutaway', pos: [0.05, 0.6, 3.0], target: [0, 0.55, 0], radius: 0.85 },
      { id: 'valves', label: 'Valve train', pos: [1.4, 1.9, 1.4], target: [0, 1.1, 0], radius: 0.42 },
      { id: 'crank', label: 'Crank and flywheel', pos: [1.3, 0.0, -2.2], target: [0, 0.05, 0], radius: 0.62 },
      { id: 'supply', label: 'Air supply', pos: [-2.6, 1.6, 0.9], target: [-0.35, 0.75, -0.35], radius: 0.95 },
      { id: 'exploded', label: 'Exploded', pos: [3.6, 2.6, 4.6], target: [0, 0.6, 0] },
    ],
    minDistance: 1.0, maxDistance: 8,
  });
  const { stage, palette } = env;
  const eng = buildEngine(palette, { detail: true });
  stage.scene.add(eng.asm.root);
  eng.asm.setMode('solid');
  // printed PLA frame and head show their layers (pitch exaggerated)
  printLayers(eng.asm, ['frame', 'head'], 0.007);
  const sel = wireSelection(env, eng.asm);

  const mm = 0.01;
  const deck = eng.r + eng.l + 25;
  const inFlow = flowMaterial('#4f86b8', 14, 1, 0.45);
  const exFlow = flowMaterial('#8e9196', 14, 0.9, 0.45);
  const inlet = flowLines([[new THREE.Vector3(0, (deck + 30) * mm, -0.7), new THREE.Vector3(0, (deck + 8) * mm, -0.5), new THREE.Vector3(0, (deck + 8) * mm, -0.12), new THREE.Vector3(0, (deck - 4) * mm, -0.12), new THREE.Vector3(0, (deck - 20) * mm, 0)]], inFlow);
  const exhaust = flowLines([[new THREE.Vector3(0, (deck - 20) * mm, 0), new THREE.Vector3(0, (deck - 4) * mm, 0.12), new THREE.Vector3(0, (deck + 8) * mm, 0.12), new THREE.Vector3(0, (deck + 8) * mm, 0.5), new THREE.Vector3(0, (deck + 30) * mm, 0.7)]], exFlow);
  stage.scene.add(inlet, exhaust);

  let theta = 0, rpm = 60, slow = 1, pressureBar = 3, explode = 0, playing = !stage.reduced, showAir = true;
  const A = Math.PI * (eng.bore / 1000) ** 2 / 4; // m^2
  const torqueAt = (th: number) => {
    // instantaneous torque = F r sin(th) (1 + r cos th / sqrt(l^2 - r^2 sin^2 th)), during the power stroke only
    const r = eng.r / 1000, l = eng.l / 1000;
    const F = pressureBar * 1e5 * A;
    const s = Math.sin(th), c = Math.cos(th);
    const m = ((th % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    if (m > Math.PI) return 0;
    return F * r * s * (1 + (r * c) / Math.sqrt(l * l - r * r * s * s));
  };
  const meanTorque = () => { let sum = 0; const n = 360; for (let i = 0; i < n; i++) sum += torqueAt(((i + 0.5) / n) * Math.PI * 2); return sum / n; };
  stage.onFrame(({ dt, t }) => {
    if (playing) theta += dt * (rpm / 60) * Math.PI * 2 * 0.35 * slow;
    eng.setAngle(theta);
    eng.asm.setExplode(explode);
    const m = ((theta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    inlet.visible = showAir && m < Math.PI && explode < 0.05;
    exhaust.visible = showAir && m >= Math.PI && explode < 0.05;
    inFlow.uniforms.uTime.value = t * 2.2; exFlow.uniforms.uTime.value = t * 2.2;
  });
  env.busy(() => playing);

  // The energy conversion end: the generator's indicator LED (illustrative), lit with the
  // power stroke while the engine runs. Its brightness follows the live torque curve.
  const gen = eng.asm.find('generator');
  const led = new THREE.Group();
  if (gen) {
    const gb = new THREE.Box3().setFromObject(gen.group);
    const gc = gb.getCenter(new THREE.Vector3());
    const at = new THREE.Vector3(gc.x + 0.16, gb.min.y + 0.05, gb.max.z + 0.14);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), new THREE.MeshBasicMaterial({ color: palette.accent }));
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), new THREE.MeshBasicMaterial({ color: palette.accent, transparent: true, opacity: 0, depthWrite: false }));
    const legs = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(gc.x + 0.02, gb.min.y + 0.06, gb.max.z), new THREE.Vector3(at.x - 0.02, at.y + 0.01, at.z - 0.02),
      new THREE.Vector3(gc.x + 0.06, gb.min.y + 0.04, gb.max.z), new THREE.Vector3(at.x + 0.01, at.y - 0.01, at.z - 0.02),
    ].map((v) => v.sub(at))), new THREE.LineBasicMaterial({ color: palette.ink, transparent: true, opacity: 0.7 }));
    led.add(core, halo, legs); led.position.copy(at);
    eng.asm.root.add(led);
    const peak = () => { let m = 0; for (let i = 0; i <= 60; i++) m = Math.max(m, torqueAt((i / 60) * Math.PI)); return m || 1; };
    let pk = peak(), lastP = pressureBar;
    stage.onFrame(() => {
      if (lastP !== pressureBar) { lastP = pressureBar; pk = peak(); }
      const k = playing ? Math.max(0.12, torqueAt(theta) / pk) : 0.08;
      (core.material as THREE.MeshBasicMaterial).color.set(palette.accent).lerp(new THREE.Color(palette.paper), 0.75 * (1 - k));
      (halo.material as THREE.MeshBasicMaterial).opacity = 0.35 * k;
      led.visible = explode < 0.05;
    });
  }
  env.setBounds(eng.asm.root);
  stage.start();

  let cut = false;
  /*
   * Cutaway: a true half-section through the cylinder axis. Only the cylinder, head and ports are
   * cut, so the piston and valves are seen whole inside them; their inside faces read as cut faces with section hatching. Crank, rod and
   * flywheel stay whole so the mechanism still reads.
   */
  const SECTIONED = ['cylinder', 'head', 'port-'];
  const secN = new THREE.Vector3(0, 0, 1);
  const applyCut = (on: boolean) => {
    cut = on;
    const cyl = eng.asm.find('cylinder');
    if (cyl) {
      if (on) cyl.setFinish('pla', '#e2ddd2'); else cyl.setFinish('glass', '#dfe6ea');
      cyl.fill(on ? 1 : 0.32);
    }
    eng.asm.parts.forEach((p) => {
      const inSet = SECTIONED.some((k) => p.id.startsWith(k));
      p.material.uniforms.uSecOn.value = inSet ? 1 : 0;
      p.edgeMaterial.uniforms.uSecOn.value = inSet ? 1 : 0;
    });
    if (on && cyl) {
      const c = new THREE.Box3().setFromObject(cyl.mesh).getCenter(new THREE.Vector3());
      setSection(secN, secN.dot(c));
    } else setSection(null);
  };

  const ctl: SceneController = {
    stage,
    controls: [
      { id: 'view', label: 'View', kind: 'mode', value: 'solid', options: [{ id: 'solid', label: 'Solid' }, { id: 'line', label: 'Wireframe' }, { id: 'mesh', label: 'Mesh' }] },
      { tier: 'explore', id: 'play', label: 'Run', kind: 'toggle', value: playing },
      { id: 'angle', label: 'Crank angle', kind: 'slider', min: 0, max: 360, step: 1, value: 0, unit: '°' },
      { id: 'pressure', label: 'Supply pressure', kind: 'slider', min: 1, max: 5, step: 0.1, value: pressureBar, unit: 'bar' },
      { id: 'slow', label: 'Playback speed', kind: 'slider', min: 0.05, max: 1, step: 0.05, value: 1, unit: '×' },
      { id: 'air', label: 'Air path (illustrative)', kind: 'toggle', value: true },
      { tier: 'explore', id: 'cutaway', label: 'Cutaway', kind: 'toggle', value: false },
      { tier: 'explore', id: 'explode', label: 'Explode', kind: 'slider', min: 0, max: 1, step: 0.01, value: 0 },
    ],
    stations: env.stations,
    hotspots: Object.entries(eng.anchors).map(([id, p]) => ({ id, at: () => p })),
    set: (id, v) => {
      if (id === 'view') eng.asm.setMode(v as ViewMode);
      if (id === 'play') playing = !!v;
      if (id === 'angle') { playing = false; theta = (Number(v) * Math.PI) / 180; }
      if (id === 'pressure') pressureBar = Number(v);
      if (id === 'slow') slow = Number(v);
      if (id === 'air') showAir = !!v;
      if (id === 'cutaway') applyCut(!!v);
      if (id === 'explode') { explode = Number(v); env.setSpread(explode); }
      stage.invalidate();
    },
    goTo: (id) => {
      env.goTo(id);
      const set = (k: string, v: number | boolean) => { ctl.set(k, v); env.emitValue(k, v); };
      set('cutaway', id === 'cutaway' || id === 'valves');
      set('explode', id === 'exploded' ? 0.8 : 0);
      if (id === 'valves') set('slow', 0.25);
      else if (id === 'overview') set('slow', 1);
    },
    readout: () => {
      const deg = ((((theta * 180) / Math.PI) % 360) + 360) % 360;
      const { x } = eng.kinematics(theta);
      const disp = eng.r + eng.l - x;
      const mean = meanTorque();
      return [
        ['Crank angle', `${deg.toFixed(0)}° from top dead centre`],
        ['Stroke phase', deg < 180 ? 'power stroke, inlet open' : 'return stroke, exhaust open'],
        ['Piston travel', `${disp.toFixed(1)} mm of 30.0 mm`],
        ['Piston force', `${(pressureBar * 1e5 * A).toFixed(0)} N at ${pressureBar.toFixed(1)} bar`],
        ['Instantaneous torque', `${torqueAt(theta).toFixed(2)} N·m`],
        ['Mean torque per revolution', `${mean.toFixed(2)} N·m (${(mean / pressureBar).toFixed(2)} N·m per bar)`],
        ['Basis', 'calculated, ideal model, upper bound'],
      ];
    },
    plot: (): Plot => {
      const pts: [number, number][] = [];
      for (let i = 0; i <= 120; i++) { const th = (i / 120) * Math.PI * 2; pts.push([th * 180 / Math.PI, torqueAt(th)]); }
      const mean = meanTorque();
      const deg = ((((theta * 180) / Math.PI) % 360) + 360) % 360;
      const top = Math.max(1, Math.ceil(Math.max(...pts.map((p) => p[1])) * 1.15));
      return {
        title: `Crank torque against crank angle, ${pressureBar.toFixed(1)} bar`,
        x: { label: 'crank angle', unit: '°', min: 0, max: 360, ticks: [0, 90, 180, 270, 360] }, y: { label: 'torque', unit: 'N·m', min: 0, max: top },
        series: [{ label: 'Instantaneous', points: pts }, { label: `Mean ${mean.toFixed(2)} N·m`, points: [[0, mean], [360, mean]], dashed: true }],
        cursor: deg,
        bands: [{ from: 0, to: 180, label: 'inlet open' }, { from: 180, to: 360, label: 'exhaust open' }],
        note: 'The report’s ideal model: full supply pressure for the whole power stroke, no losses. An upper bound, not a measurement.',
      };
    },
    onSelect: env.onSelect, parts: sel.parts, select: sel.select,
    onFrame: env.onFrame, project: env.project, dispose: () => { setSection(null); env.dispose(); }, captureTouch: env.captureTouch, setInsets: env.setInsets, reset: env.reset, onMoved: env.onMoved, flying: env.flying, onValue: env.onValue, onStation: env.onStation,
  };
  return ctl;
}

/** Ideal instantaneous torque curve for the published geometry, used by the 2D chart. */
export function torqueCurve(pressureBar: number, bore = 50.33, r = 15, l = 66.67, n = 72) {
  const A = Math.PI * (bore / 1000) ** 2 / 4, rr = r / 1000, ll = l / 1000, F = pressureBar * 1e5 * A;
  return Array.from({ length: n + 1 }, (_, i) => {
    const th = (i / n) * Math.PI * 2;
    const s = Math.sin(th), c = Math.cos(th);
    const T = th > Math.PI ? 0 : F * rr * s * (1 + (rr * c) / Math.sqrt(ll * ll - rr * rr * s * s));
    return [th * 180 / Math.PI, T] as [number, number];
  });
}
