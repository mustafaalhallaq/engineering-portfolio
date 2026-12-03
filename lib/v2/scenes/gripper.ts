/**
 * Environment 04: advanced manufacturing laboratory (V4). Adaptive gripper.
 * ILLUSTRATIVE geometry following the report's description and its published assembly
 * image (two triangular TPU fin-ray fingers, a synchronising spur-gear pair, grip and rotation
 * servos, a PLA enclosure holding an Arduino Nano, two cells, two potentiometers and a switch,
 * and the mounting part redrawn after a topology study). The team's STL files are not shown.
 * The build-plate animation, print orientations and material comparison are illustrations.
 */
import * as THREE from 'three';
import { createEnv, wireSelection, SceneController, Plot } from '../env';
import { buildGripper } from '../models';
import { roundedBox, mergeGeometries } from '../geometry';
import { printLayers } from '../detail';
import type { ViewMode, Part } from '../ink';

export async function mount(host: HTMLElement): Promise<SceneController> {
  const bedY = -0.62;
  const env = createEnv(host, {
    palette: 'bone',
    ground: { kind: 'printbed', y: bedY, size: 8, shadow: { r: 0.7 } },
    stations: [
      { id: 'overview', label: 'Overview', pos: [3.4, 1.8, 4.6], target: [0, 0.35, 0] },
      { id: 'fingers', label: 'Fingers', pos: [0.2, -0.2, 2.4], target: [0, -0.25, 0], radius: 0.62 },
      { id: 'mechanism', label: 'Mechanism', pos: [1.6, 0.9, 1.6], target: [0, 0.55, 0], radius: 0.5 },
      { id: 'inside', label: 'Electronics', pos: [1.2, 2.6, 1.6], target: [0, 1.12, 0], radius: 0.62 },
      { id: 'topology', label: 'Topology study', pos: [-2.4, 1.9, 2.3], target: [-0.6, 1.1, 0], radius: 0.6 },
      { id: 'print', label: 'Print bed', pos: [2.6, 2.2, 2.6], target: [0, bedY + 0.2, 0], radius: 1.35 },
    ],
    minDistance: 1.0, maxDistance: 8,
  });
  const { stage, palette } = env;
  const g = buildGripper(palette, { detail: true });
  stage.scene.add(g.asm.root);
  g.asm.root.add(g.object);
  g.asm.setMode('solid');
  // PLA parts show their print layers (pitch exaggerated, as in the print animation)
  printLayers(g.asm, ['enclosure', 'cover', 'linkplate', 'mount'], 0.009);
  const sel = wireSelection(env, g.asm);

  /* ---- the build plate: printed parts laid out as they would be sliced (layout illustrative) ---- */
  const plate = new THREE.Group(); plate.visible = false; stage.scene.add(plate);
  const printed: { mesh: THREE.Mesh; src: string; tpu: boolean; h: number }[] = [];
  const lay = (id: string, rot: THREE.Euler, x: number, z: number, tpu = false) => {
    const p = g.asm.find(id); if (!p) return null;
    const geo = p.mesh.geometry.clone();
    geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(rot));
    if (p.mesh.scale.x < 0) geo.scale(-1, 1, 1);
    geo.computeBoundingBox(); const b = geo.boundingBox!;
    geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    const mat = g.asm.material(tpu ? '#2a2c30' : '#e2ddd2', { finish: tpu ? 'tpu' : 'pla' });
    const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true;
    m.position.set(x, bedY + 0.001, z);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), new THREE.LineBasicMaterial({ color: palette.ink, transparent: true, opacity: 0.55 }));
    m.add(e);
    plate.add(m);
    printed.push({ mesh: m, src: id, tpu, h: b.max.y - b.min.y });
    return m;
  };
  lay('enclosure', new THREE.Euler(0, 0, 0), -0.55, -0.45);
  lay('cover', new THREE.Euler(Math.PI, 0, 0), 0.5, -0.5);
  lay('mount', new THREE.Euler(0, 0, -Math.PI / 2), -0.65, 0.55);
  lay('gear-l', new THREE.Euler(Math.PI / 2, 0, 0), 0.15, 0.25);
  lay('gear-r', new THREE.Euler(Math.PI / 2, 0, 0), 0.15, 0.62);
  // TPU fingers on their own plate area, flat by default; the orientation control stands them up
  const fA = lay('finger-l', new THREE.Euler(-Math.PI / 2, 0, 0), 0.72, 0.15, true)!;
  const fB = lay('finger-r', new THREE.Euler(-Math.PI / 2, 0, 0), 0.72, 0.6, true)!;
  const fingerFlat = [fA.geometry.clone(), fB.geometry.clone()];
  const fingerUp = [fA, fB].map((m) => { const geo = m.geometry.clone(); geo.rotateX(Math.PI / 2); geo.computeBoundingBox(); const b = geo.boundingBox!; geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); return geo; });
  const tpuZone = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.75, 0.95).rotateX(-Math.PI / 2)), new THREE.LineDashedMaterial({ color: palette.accent, dashSize: 0.04, gapSize: 0.03 }));
  tpuZone.computeLineDistances(); tpuZone.position.set(0.72, bedY + 0.004, 0.38); plate.add(tpuZone);

  // print head: a carriage on an X gantry, heater block and nozzle (generic, illustrative)
  const head = new THREE.Group();
  const hm = g.asm.material('#3a3d42', { finish: 'anodised' }), ha = g.asm.material('#b9bcc0', { finish: 'alloy' }), hb = g.asm.material('#c9a86a', { finish: 'brass' });
  const carriage = new THREE.Mesh(mergeGeometries([roundedBox(0.13, 0.16, 0.1, 0.015).translate(0, 0.17, 0), new THREE.BoxGeometry(0.08, 0.04, 0.07).translate(0, 0.075, 0)]), hm);
  const nozzle = new THREE.Mesh(mergeGeometries([new THREE.BoxGeometry(0.05, 0.035, 0.05).translate(0, 0.035, 0), new THREE.ConeGeometry(0.016, 0.03, 12).rotateX(Math.PI).translate(0, 0.0, 0)]), hb);
  head.add(carriage, nozzle);
  const gantry = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.035, 0.05), ha);
  const gantryG = new THREE.Group(); gantryG.add(gantry); gantry.position.y = 0.2;
  plate.add(head, gantryG);
  [carriage, nozzle, gantry].forEach((m) => { m.castShadow = true; });

  let grip = 0, gripTarget = 0, auto = !stage.reduced, rot = 0, explode = 0;
  let printing = false, printT = 0, printMode = false, upright = false, fingerMat: 'tpu' | 'pla' = 'tpu', after = true, inside = false;
  let mode: ViewMode = 'solid';
  const maxH = () => Math.max(...printed.map((p) => (p.tpu && upright ? 0.9 : p.h)));
  const PRINT_S = 12;
  const setPrint = (on: boolean) => {
    printMode = on;
    g.asm.root.visible = !on; plate.visible = on;
    if (!on) printing = false;
    stage.invalidate();
  };
  const clip = (y: number, layers: boolean) => printed.forEach((p) => {
    const u = (p.mesh.material as THREE.MeshPhysicalMaterial & { uniforms: Part['material']['uniforms'] }).uniforms;
    u.uClipY.value = y; u.uLayers.value = layers ? 1 : 0; u.uLayerH.value = 0.016;
  });
  clip(1e6, false);

  const setInside = (on: boolean) => {
    inside = on;
    ['enclosure', 'cover'].forEach((id) => { const p = g.asm.find(id); if (!p) return; p.setFinish(on ? 'glass' : 'pla', on ? '#dfe6ea' : id === 'cover' ? '#cfcabe' : '#d8d4ca'); p.fill(on ? 0.3 : 1); });
    stage.invalidate();
  };
  const setFingerMat = (m: 'tpu' | 'pla') => {
    fingerMat = m;
    ['finger-l', 'finger-r'].forEach((id) => g.asm.find(id)?.setFinish(m === 'tpu' ? 'tpu' : 'pla', m === 'tpu' ? '#2a2c30' : '#e2ddd2'));
    stage.invalidate();
  };

  let clock = 0;
  stage.onFrame(({ dt, t }) => {
    clock += dt;
    if (auto && !printMode) gripTarget = (Math.sin(t * 0.9) * 0.5 + 0.5) > 0.5 ? 1 : 0;
    grip += (gripTarget - grip) * (stage.reduced ? 1 : 1 - Math.pow(0.02, dt));
    // a rigid PLA finger would pinch rather than wrap: the illustrative bend is switched off for it
    g.setGrip(fingerMat === 'pla' ? Math.min(grip, 0.55) : grip);
    g.setRotation(rot);
    g.asm.setExplode(explode);
    g.object.visible = explode < 0.05;
    if (mode === 'field') g.asm.parts.forEach((p) => { if (p.id.startsWith('finger')) p.setMode('field', palette); });
    if (printMode) {
      if (printing) { printT = Math.min(1, printT + (stage.reduced ? 1 : dt / PRINT_S)); if (printT >= 1) printing = false; }
      const y = bedY + maxH() * printT;
      clip(printT >= 1 ? 1e6 : y, printT < 1 || printing);
      // the nozzle rasters across the plate at the current layer height
      const sweep = clock * 2.2;
      head.position.set(Math.sin(sweep * 3.1) * 1.0, y + 0.02, Math.sin(sweep * 0.37) * 0.8);
      gantryG.position.set(0, y + 0.02, head.position.z);
      head.visible = gantryG.visible = printT < 1;
    }
  });
  env.busy(() => auto || printing || Math.abs(gripTarget - grip) > 1e-3);
  env.setBounds(g.asm.root);
  stage.start();

  const plot = (): Plot | null => {
    if (!printMode) return null;
    // layer count against height for the 0.16 mm layer setting in the report, scaled to the model
    const H = maxH();
    const scale = 0.16 / 0.016; // the animation draws one line per 0.016 scene units (exaggerated)
    return {
      title: 'Layers printed so far (animation scale)',
      x: { label: 'build progress', unit: '%', min: 0, max: 100 }, y: { label: 'layer lines drawn', min: 0, max: Math.ceil(H / 0.016) },
      series: [{ label: 'Layers', points: [[0, 0], [100, H / 0.016]] }],
      cursor: printT * 100,
      note: `Layer lines are exaggerated ${scale.toFixed(0)} times for legibility. The report's PLA plates used 0.16 mm layers and 50 % gyroid infill.`,
    };
  };

  const ctl: SceneController = {
    stage,
    controls: [
      { id: 'view', label: 'View', kind: 'mode', value: 'solid', options: [{ id: 'solid', label: 'Solid' }, { id: 'line', label: 'Wireframe' }, { id: 'mesh', label: 'Mesh' }, { id: 'field', label: 'Finger bending (illustrative)' }] },
      { id: 'fmat', label: 'Finger material (illustrative)', kind: 'mode', value: 'tpu', options: [{ id: 'tpu', label: 'TPU, flexible' }, { id: 'pla', label: 'PLA, rigid' }] },
      { id: 'topo', label: 'Mounting part', kind: 'mode', value: 'after', options: [{ id: 'before', label: 'Before, 5.99 g' }, { id: 'after', label: 'After, 4.55 g' }] },
      { id: 'orient', label: 'Finger print orientation', kind: 'mode', value: 'flat', options: [{ id: 'flat', label: 'Flat' }, { id: 'upright', label: 'Upright' }] },
      { id: 'auto', label: 'Cycle automatically', kind: 'toggle', value: auto },
      { tier: 'explore', id: 'grip', label: 'Close fingers', kind: 'slider', min: 0, max: 100, step: 1, value: 0, unit: '%' },
      { id: 'rot', label: 'Rotate module', kind: 'slider', min: -90, max: 90, step: 1, value: 0, unit: '°' },
      { tier: 'explore', id: 'inside', label: 'See inside', kind: 'toggle', value: false },
      { tier: 'explore', id: 'explode', label: 'Explode', kind: 'slider', min: 0, max: 1, step: 0.01, value: 0 },
      { tier: 'explore', id: 'print', label: 'Print the parts', kind: 'action' },
    ],
    stations: env.stations,
    hotspots: Object.entries(g.anchors).map(([id, p]) => ({ id, at: () => p })),
    set: (id, v) => {
      if (id === 'view') { mode = v as ViewMode; g.asm.setMode(mode); }
      if (id === 'auto') auto = !!v;
      if (id === 'grip') { auto = false; env.emitValue('auto', false); gripTarget = Number(v) / 100; }
      if (id === 'rot') rot = (Number(v) * Math.PI) / 180;
      if (id === 'explode') { explode = Number(v); env.setSpread(explode); }
      if (id === 'inside') setInside(!!v);
      if (id === 'fmat') setFingerMat(v as 'tpu' | 'pla');
      if (id === 'topo') { after = v === 'after'; g.setTopology(after); }
      if (id === 'orient') { upright = v === 'upright'; [fA, fB].forEach((m, i) => { m.geometry = upright ? fingerUp[i] : fingerFlat[i]; const e = m.children[0] as THREE.LineSegments; e.geometry.dispose(); e.geometry = new THREE.EdgesGeometry(m.geometry, 30); }); }
      stage.invalidate();
    },
    action: (id) => {
      if (id !== 'print') return;
      if (!printMode) { env.goTo('print'); setPrint(true); }
      printing = true; printT = 0;
      stage.invalidate();
    },
    goTo: (id) => {
      env.goTo(id);
      const set = (k: string, v: boolean | string) => { ctl.set(k, v); env.emitValue(k, v); };
      setPrint(id === 'print');
      if (id === 'print') { printing = true; printT = 0; }
      set('inside', id === 'inside');
      if (id === 'fingers') { auto = false; env.emitValue('auto', false); gripTarget = 1; }
      if (id === 'topology' && !after) set('topo', 'after');
    },
    readout: () => {
      const r: [string, string][] = [];
      if (printMode) {
        r.push(['Build', `${Math.round(printT * 100)} % (layer lines exaggerated)`]);
        r.push(['PLA plates, slicer estimate', '119.81 g, 5 h 54 min at 0.16 mm, 50 % gyroid']);
        r.push(['Finger orientation', upright ? 'upright: layers cut across the ribs, so bending loads the bonds between layers' : 'flat: each layer holds the whole rib profile, so the finger bends along its layers']);
        r.push(['Basis', 'general design-for-printing reasoning, not a test of these fingers']);
        return r;
      }
      r.push(['Grip', `${Math.round(grip * 100)} %`]);
      r.push(['Degrees of freedom', '2: rotation, open and close']);
      r.push(['Mounting part', after ? '4.55 g after the topology study, 24 % lighter (SolidWorks mass properties)' : '5.99 g, original design (SolidWorks mass properties)']);
      r.push(['Finger material', fingerMat === 'tpu' ? 'TPU: compliant, wraps the object' : 'PLA comparison: stiff, so it would pinch rather than wrap (illustrative)']);
      return r;
    },
    plot,
    legend: () => mode === 'field' ? fieldLegend : null,
    onSelect: env.onSelect, parts: sel.parts, select: sel.select,
    onFrame: env.onFrame, project: env.project, dispose: env.dispose, captureTouch: env.captureTouch, setInsets: env.setInsets, reset: env.reset, onMoved: env.onMoved, flying: env.flying, onValue: env.onValue, onStation: env.onStation,
  };
  const fieldLegend = { title: 'Finger displacement', min: '0', max: 'max', note: 'Illustrative bending only. The preliminary ANSYS result, 16.7 mm peak, is shown as an image.' };
  return ctl;
}
