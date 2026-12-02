/**
 * Environment 04: advanced manufacturing and robotics. Adaptive gripper.
 * ILLUSTRATIVE geometry following the report's description (two triangular TPU
 * fingers with ribs, a spur-gear pair that keeps them symmetric, a rotation servo
 * and a PLA enclosure). The team's STL files are not shown until teammates agree.
 */
import * as THREE from 'three';
import { createEnv, wireSelection, SceneController } from '../env';
import { buildGripper } from '../models';
import type { ViewMode } from '../ink';

export async function mount(host: HTMLElement): Promise<SceneController> {
  const env = createEnv(host, {
    palette: 'bone',
    ground: { kind: 'printbed', y: -0.62, size: 8, shadow: { r: 0.7 } },
    stations: [
      { id: 'overview', label: 'Overview', pos: [3.4, 1.8, 4.6], target: [0, 0.35, 0] },
      { id: 'fingers', label: 'Fingers', pos: [0.2, -0.2, 2.4], target: [0, -0.25, 0], radius: 0.62 },
      { id: 'mechanism', label: 'Mechanism', pos: [1.6, 0.9, 1.6], target: [0, 0.55, 0], radius: 0.5 },
      { id: 'print', label: 'Print bed', pos: [2.8, 2.4, 2.4], target: [0, 0.2, 0] },
    ],
    minDistance: 1.2, maxDistance: 8,
  });
  const { stage, palette } = env;
  const g = buildGripper(palette);
  stage.scene.add(g.asm.root);
  g.asm.root.add(g.object);
  g.asm.setMode('solid');
  const sel = wireSelection(env, g.asm);

  let grip = 0, gripTarget = 0, auto = !stage.reduced, rot = 0, explode = 0;
  let printing = false, printT = 0;
  let mode: ViewMode = 'solid';
  const bbox = new THREE.Box3().setFromObject(g.asm.root);
  stage.onFrame(({ dt, t }) => {
    if (auto) gripTarget = (Math.sin(t * 0.9) * 0.5 + 0.5) > 0.5 ? 1 : 0;
    grip += (gripTarget - grip) * (stage.reduced ? 1 : 1 - Math.pow(0.02, dt));
    g.setGrip(grip);
    g.setRotation(rot);
    g.asm.setExplode(explode);
    g.object.visible = explode < 0.05;
    if (mode === 'field') g.asm.parts.forEach((p) => { if (p.id.startsWith('finger')) p.setMode('field', palette); });
    if (printing) {
      printT = Math.min(1, printT + dt / 6);
      const y = bbox.min.y + (bbox.max.y - bbox.min.y) * printT;
      g.asm.parts.forEach((p) => { p.material.uniforms.uClipY.value = y; p.material.uniforms.uLayers.value = 1; p.material.uniforms.uLayerH.value = 0.018; p.edges.visible = false; });
      if (printT >= 1) printing = false;
    }
  });
  env.busy(() => auto || printing || Math.abs(gripTarget - grip) > 1e-3);
  env.setBounds(g.asm.root);
  stage.start();

  const ctl: SceneController = {
    stage,
    controls: [
      { id: 'view', label: 'View', kind: 'mode', value: 'solid', options: [{ id: 'solid', label: 'Solid' }, { id: 'line', label: 'Wireframe' }, { id: 'mesh', label: 'Mesh' }, { id: 'field', label: 'Finger bending (illustrative)' }] },
      { id: 'auto', label: 'Cycle automatically', kind: 'toggle', value: auto },
      { tier: 'explore', id: 'grip', label: 'Close fingers', kind: 'slider', min: 0, max: 100, step: 1, value: 0, unit: '%' },
      { id: 'rot', label: 'Rotate module', kind: 'slider', min: -90, max: 90, step: 1, value: 0, unit: '°' },
      { tier: 'explore', id: 'explode', label: 'Explode', kind: 'slider', min: 0, max: 1, step: 0.01, value: 0 },
      { tier: 'explore', id: 'print', label: 'Print layers', kind: 'action' },
    ],
    stations: env.stations,
    hotspots: Object.entries(g.anchors).map(([id, p]) => ({ id, at: () => p })),
    set: (id, v) => {
      if (id === 'view') { mode = v as ViewMode; g.asm.setMode(mode); }
      if (id === 'auto') auto = !!v;
      if (id === 'grip') { auto = false; gripTarget = Number(v) / 100; }
      if (id === 'rot') rot = (Number(v) * Math.PI) / 180;
      if (id === 'explode') { explode = Number(v); env.setSpread(explode); }
      stage.invalidate();
    },
    action: (id) => {
      if (id !== 'print') return;
      printing = true; printT = 0;
    },
    goTo: (id) => {
      env.goTo(id);
      if (id !== 'print') g.asm.parts.forEach((p) => { p.material.uniforms.uClipY.value = 1e6; p.material.uniforms.uLayers.value = 0; p.edges.visible = mode !== 'mesh' || true; });
      if (id === 'print') ctl.action!('print');
      if (id === 'fingers') { auto = false; gripTarget = 1; }
    },
    readout: () => [
      ['Grip', `${Math.round(grip * 100)} %`],
      ['Degrees of freedom', '2: rotation, open and close'],
      ...(printing || printT > 0 ? [['Build', `${Math.round(printT * 100)} % (layer lines exaggerated)`] as [string, string]] : []),
    ],
    legend: () => mode === 'field' ? { title: 'Finger displacement', min: '0', max: 'max', note: 'Illustrative bending only. The preliminary ANSYS result, 16.7 mm peak, is shown as an image.' } : null,
    onSelect: env.onSelect, parts: sel.parts, select: sel.select,
    onFrame: env.onFrame, project: env.project, dispose: env.dispose, captureTouch: env.captureTouch, setInsets: env.setInsets, reset: env.reset, onMoved: env.onMoved, flying: env.flying, onStation: env.onStation,
  };
  return ctl;
}
