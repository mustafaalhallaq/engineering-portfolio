/** Environment 01: aerospace and computational engineering. Morphing UAV wing. */
import * as THREE from 'three';
import { createEnv, wireSelection, SceneController } from '../env';
import { buildWing } from '../models';
import { naca4 } from '../geometry';
import { airflow } from '../airflow';
import { Assembly, type ViewMode } from '../ink';
import { loadModel, meshesOf } from '../assets';

interface Mode { n: number; f: number; shape: string }

export async function mount(host: HTMLElement, ctx: { data?: Record<string, unknown> }): Promise<SceneController> {
  const env = createEnv(host, {
    palette: 'night',
    ground: { kind: 'tunnel', y: -0.45, size: 10, shadow: { r: 1.1, stretch: 1.6 } },
    stations: [
      { id: 'overview', label: 'Overview', pos: [-3.9, 2.3, 4.6], target: [0.35, 0, 0.1] },
      { id: 'section', label: 'Root section', pos: [0.3, 0.05, 2.3], target: [0.3, 0.02, 0], radius: 0.36 },
      { id: 'flow', label: 'Airflow', pos: [-1.6, 0.6, 3.4], target: [0.5, 0, 0.6], radius: 1.05 },
      { id: 'structure', label: 'Structure', pos: [2.2, 3.2, 3.6], target: [0.4, 0, 0.2] },
    ],
    minDistance: 1.2, maxDistance: 8,
  });
  const { stage, palette } = env;
  // the parametric wing, built from the report's published values
  const wing = buildWing(palette, '#80868e');
  stage.scene.add(wing.asm.root);
  wing.asm.setMode('solid');
  const sel = wireSelection(env, wing.asm);
  const modes = ((ctx.data?.modes as Mode[]) ?? []).slice(0, 6);

  // Technical cross-section at the root: outline, chord line, camber line and a dimension.
  const section = new THREE.Group();
  const af = naca4('4412', 80);
  const chord = 0.4454;
  const outline = new THREE.BufferGeometry().setFromPoints(af.map((p) => new THREE.Vector3(p.x * chord, p.y * chord, 0)));
  const ink = new THREE.LineBasicMaterial({ color: palette.ink });
  const accent = new THREE.LineBasicMaterial({ color: palette.accent });
  const faint = new THREE.LineDashedMaterial({ color: palette.ink, dashSize: 0.012, gapSize: 0.008, transparent: true, opacity: 0.7 });
  section.add(new THREE.LineLoop(outline, accent));
  const chordLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.03, 0, 0), new THREE.Vector3(chord + 0.03, 0, 0)]), faint);
  chordLine.computeLineDistances(); section.add(chordLine);
  const camber: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const x = i / 40, m = 0.04, p = 0.4;
    const yc = x < p ? (m / (p * p)) * (2 * p * x - x * x) : (m / ((1 - p) ** 2)) * (1 - 2 * p + 2 * p * x - x * x);
    camber.push(new THREE.Vector3(x * chord, yc * chord, 0));
  }
  const camberLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(camber), faint); camberLine.computeLineDistances(); section.add(camberLine);
  const dimY = -0.07;
  section.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, dimY, 0), new THREE.Vector3(chord, dimY, 0),
    new THREE.Vector3(0, dimY - 0.015, 0), new THREE.Vector3(0, dimY + 0.015, 0),
    new THREE.Vector3(chord, dimY - 0.015, 0), new THREE.Vector3(chord, dimY + 0.015, 0),
    new THREE.Vector3(0, -0.01, 0), new THREE.Vector3(0, dimY - 0.02, 0),
    new THREE.Vector3(chord, -0.005, 0), new THREE.Vector3(chord, dimY - 0.02, 0),
  ]), ink));
  section.position.set(0, 0, 0.06);
  section.visible = false;
  stage.scene.add(section);

  // Illustrative airflow (analytic sketch, not the Fluent solution), shown with the Airflow toggle.
  const air = airflow({ count: stage.quality === 'low' ? 1400 : 2800 });
  const flows = new THREE.Group(); flows.add(air.object);
  flows.visible = false;
  stage.scene.add(flows);

  let mode: ViewMode = 'solid';
  let analysis: 'none' | 'modal' | 'morph' = 'none';
  let modeIndex = 0;
  let morph = 0;
  let explode = 0;
  let lastEdge = 0;
  let deformed = false;

  stage.onFrame(({ t }) => {
    air.setTime(stage.reduced ? 0 : t);
    wing.asm.setExplode(explode);
    if (analysis === 'modal' && modes.length) {
      const m = modes[modeIndex];
      // Played back slowly; the true frequency is shown in the readout.
      const ph = stage.reduced ? 1 : Math.sin(t * Math.PI * 2 * 0.55);
      const amp = 0.16 / (1 + modeIndex * 0.35);
      const tors = /torsion/i.test(m.shape) ? 0.18 : 0.0;
      wing.deform(amp * ph * (modeIndex % 2 === 0 ? 1 : 0.8), tors * ph, /tip|higher/i.test(m.shape) ? 2 : 0);
      deformed = true;
      wing.asm.parts.forEach((p) => { if (p.id.startsWith('wing') || p.id.startsWith('winglet')) p.edges.visible = false; });
    } else if (analysis === 'morph') {
      wing.deform(0.12 * morph, -0.12 * morph, 0);
      deformed = true;
      if (t - lastEdge > 0.15) { lastEdge = t; wing.asm.parts.forEach((p) => { if (p.id.startsWith('wing') || p.id.startsWith('winglet')) { p.refreshEdges(); p.edges.visible = mode !== 'field'; } }); }
    } else if (deformed) {
      wing.deform(0, 0, 0); deformed = false;
      wing.asm.parts.forEach((p) => { p.refreshEdges(); p.edges.visible = true; });
      wing.asm.setMode(mode);
    }
  });
  // July 2026 design revision: Mustafa's own SolidWorks half wing with a curved winglet. It is a
  // separate, larger design (757 mm root chord against the report's 445.40 mm), shown as
  // geometry only. Its July Fluent run did not converge, so no results are attached to it.
  const JULY = 'july-wing-2026.glb';
  let july: Assembly | null = null, geometry: 'report' | 'july' = 'report';
  const OFF = new THREE.Vector3(0, -1e5, 0);
  const julyAvailable = process.env.NEXT_PUBLIC_JULY_WING === '1';
  const showJuly = async (on: boolean) => {
    geometry = on ? 'july' : 'report';
    if (on && !july) {
      const gltf = await loadModel(JULY);
      july = new Assembly(palette);
      meshesOf(gltf).forEach(({ geometry: g }) => {
        if (!g.attributes.normal) g.computeVertexNormals();
        july!.add('july-wing', 'July 2026 revision: half wing with winglet (original SolidWorks model)', g, { base: '#9aa1a8', finish: 'composite', edgeAngle: 30 });
      });
      july.setMode(mode === 'field' ? 'solid' : mode);
      stage.scene.add(july.root);
    }
    if (on) { analysis = 'none'; flows.visible = false; section.visible = false; if (mode === 'field') mode = 'solid'; }
    wing.asm.root.visible = !on;
    if (july) { july.root.visible = on; july.setMode(mode); }
    env.setBounds(on && july ? july.root : wing.asm.root);
    stage.invalidate();
  };
  env.busy(() => flows.visible || analysis === 'modal');
  env.setBounds(wing.asm.root);
  stage.start();

  const ctl: SceneController = {
    stage,
    controls: [
      ...(julyAvailable ? [{ id: 'geometry', label: 'Geometry', kind: 'mode' as const, value: 'report', options: [{ id: 'report', label: 'Report wing' }, { id: 'july', label: 'July 2026 revision' }] }] : []),
      { id: 'view', label: 'View', kind: 'mode', value: 'solid', options: [{ id: 'solid', label: 'Solid' }, { id: 'line', label: 'Wireframe' }, { id: 'mesh', label: 'Mesh' }, { id: 'field', label: 'Pressure (illustrative)' }] },
      { id: 'analysis', label: 'Analysis', kind: 'mode', value: 'none', options: [{ id: 'none', label: 'Static' }, { id: 'modal', label: 'Mode shapes' }, { id: 'morph', label: 'Morphing concept' }] },
      { id: 'mode', label: 'Mode number', kind: 'slider', min: 1, max: Math.max(1, modes.length), step: 1, value: 1 },
      { id: 'morph', label: 'Morph', kind: 'slider', min: 0, max: 1, step: 0.01, value: 0 },
      { tier: 'explore', id: 'flow', label: 'Airflow (illustrative)', kind: 'toggle', value: false },
      { id: 'section', label: 'Root section drawing', kind: 'toggle', value: false },
      { tier: 'explore', id: 'explode', label: 'Explode', kind: 'slider', min: 0, max: 1, step: 0.01, value: 0 },
    ],
    stations: env.stations,
    // the report wing's annotations do not apply to the July revision, so they move out of view
    hotspots: Object.entries(wing.anchors).map(([id, p]) => ({ id, at: () => (geometry === 'july' ? OFF : p) })),
    set: (id, v) => {
      if (id === 'geometry') { void showJuly(v === 'july'); return; }
      if (geometry === 'july' && (id === 'analysis' || id === 'mode' || id === 'morph' || id === 'flow' || id === 'section' || (id === 'view' && v === 'field'))) return; // geometry only
      if (id === 'view') { mode = v as ViewMode; wing.asm.setMode(mode); july?.setMode(mode); }
      if (id === 'analysis') { analysis = v as typeof analysis; if (analysis !== 'none') wing.asm.setMode(mode === 'mesh' ? 'solid' : mode); }
      if (id === 'mode') modeIndex = Math.max(0, Math.min(modes.length - 1, Number(v) - 1));
      if (id === 'morph') { morph = Number(v); if (analysis !== 'morph') analysis = 'morph'; }
      if (id === 'flow') { flows.visible = !!v; }
      if (id === 'section') { section.visible = !!v; wing.asm.parts.forEach((p) => p.fill(v ? 0.25 : 1)); }
      if (id === 'explode') { explode = Number(v); env.setSpread(explode); }
      stage.invalidate();
    },
    goTo: (id) => {
      env.goTo(id);
      if (id === 'section') { ctl.set('section', true); env.emitValue('section', true); }
      if (id === 'flow') { ctl.set('flow', true); env.emitValue('flow', true); }
      if (id === 'structure') { analysis = 'modal'; }
      if (id === 'overview') { ctl.set('section', false); env.emitValue('section', false); analysis = 'none'; }
    },
    readout: () => {
      const r: [string, string][] = [];
      if (geometry === 'july') {
        r.push(['Geometry', 'July 2026 revision, my SolidWorks model'], ['Root chord', '757 mm'], ['Tip chord', '303 mm at 1500 mm'], ['Leading-edge sweep', '13.9°'], ['Winglet', 'curved, about 311 mm high'], ['Results', 'none shown: its July CFD run did not converge']);
        return r;
      }
      if (analysis === 'modal' && modes[modeIndex]) {
        const m = modes[modeIndex];
        r.push(['Mode', `${m.n}`], ['Frequency', `${m.f.toFixed(3)} Hz`], ['Shape', m.shape], ['Playback', 'slowed, shape exaggerated']);
      }
      if (analysis === 'morph') r.push(['Morph', `${Math.round(morph * 100)} %`], ['Status', 'concept illustration, not analysed']);
      return r;
    },
    legend: () => mode === 'field' ? { title: 'Suction, upper surface', min: 'low', max: 'high', note: 'Illustrative distribution drawn from the section shape. The actual Fluent results are shown as images.' } : null,
    onSelect: env.onSelect,
    parts: sel.parts,
    select: sel.select,
    onFrame: env.onFrame,
    project: env.project,
    dispose: env.dispose,
    captureTouch: env.captureTouch, setInsets: env.setInsets, reset: env.reset, onMoved: env.onMoved, flying: env.flying, onValue: env.onValue, onStation: env.onStation,
  };
  return ctl;
}
