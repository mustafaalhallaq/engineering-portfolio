/**
 * Environment 01: aerospace and computational engineering. The report's UAV wing.
 *
 * The wing is the outer skin of the structural mesh from the report's own ANSYS project, and
 * every colour and displacement shown on it is the solver's nodal result read from that project
 * (see lib/v2/fea.ts). Only the display is added here: colour bands, exaggeration of the
 * displacement so it can be seen, and slowed playback of oscillating results. Each of those is
 * stated in the readout and the legend.
 *
 * If the result file is not present (a build without the approved assets), the page falls back
 * to the parametric wing drawn from the report's published values, with no results on it.
 */
import * as THREE from 'three';
import { createEnv, wireSelection, SceneController, type Legend, type Control } from '../env';
import { buildWing } from '../models';
import { naca4 } from '../geometry';
import { Assembly, type Part, type ViewMode } from '../ink';
import { loadModel, meshesOf } from '../assets';
import { loadFea, ReportWing, ANSYS_BANDS, bandTicks } from '../fea';
import { setSection } from '../look';
import { fixedSupport } from '../fea-bc';

type Result = 'none' | 'pressure' | 'deformation' | 'stress' | 'modal' | 'harmonic' | 'buckling';
const RESULTS: { id: Result; label: string }[] = [
  { id: 'none', label: 'Surface' },
  { id: 'pressure', label: 'Pressure' },
  { id: 'deformation', label: 'Deformation' },
  { id: 'stress', label: 'Stress' },
  { id: 'modal', label: 'Mode shapes' },
  { id: 'harmonic', label: 'Harmonic' },
  { id: 'buckling', label: 'Buckling' },
];
/** Largest displacement drawn on screen at the automatic exaggeration, in metres. */
const SHOW_M = 0.14;
const fmtNum = (v: number, d = 4) => Number(v.toPrecision(d)).toLocaleString('en-GB');
const niceFactor = (k: number) => { const p = 10 ** Math.floor(Math.log10(k)); return Math.round(k / p * 10) / 10 * p; };

export async function mount(host: HTMLElement, ctx: { data?: Record<string, unknown> }): Promise<SceneController> {
  const env = createEnv(host, {
    palette: 'night',
    ground: { kind: 'tunnel', y: -0.45, size: 10, shadow: { r: 1.3, stretch: 2.2 } },
    stations: [
      { id: 'overview', label: 'Overview', pos: [-3.6, 2.4, 4.4], target: [0.33, 0.04, 0] },
      { id: 'section', label: 'Root section', pos: [0.33, 0.06, -2.6], target: [0.33, 0.05, -0.45], radius: 0.26 },
      { id: 'pressure', label: 'Pressure', pos: [-1.4, 3.4, 2.2], target: [0.3, 0, 0] },
      { id: 'structure', label: 'Stress', pos: [1.6, 2.6, 3.4], target: [0.3, 0.02, 0.3] },
      { id: 'modes', label: 'Mode shapes', pos: [-4.2, 1.2, 3.0], target: [0.3, 0.05, 0] },
    ],
    minDistance: 1.0, maxDistance: 9,
  });
  const { stage, palette } = env;

  // ---- the wing: the report mesh when available, otherwise the parametric stand-in
  let fea: ReportWing | null = null;
  try { fea = new ReportWing(await loadFea('uav-report-fea.bin')); } catch { fea = null; }
  let asm: Assembly, skin: Part | null = null, anchors: Record<string, THREE.Vector3>;
  let elementLines: THREE.LineSegments | null = null;
  let support: THREE.Object3D | null = null;
  if (fea) {
    asm = new Assembly(palette);
    // edges are indexed on the moving nodes, so they follow every result
    skin = asm.add('wing', 'UAV wing and body, report mesh skin (ANSYS)', fea.geometry, { base: '#8a9096', finish: 'satin', edges: fea.featureEdges });
    skin.mesh.frustumCulled = false;
    skin.edges.frustumCulled = false;
    const m = skin.material;
    m.defines = { ...(m.defines ?? {}), ANSYS_BANDS: '' };
    m.customProgramCacheKey = () => 'exhibit-satin-ansys';
    if (fea.elementEdges) {
      elementLines = new THREE.LineSegments(fea.elementEdges, new THREE.LineBasicMaterial({ color: palette.ink, transparent: true, opacity: 0.3, depthWrite: false }));
      elementLines.frustumCulled = false;
      elementLines.visible = false;
      skin.group.add(elementLines);
    }
    anchors = fea.anchors;
    // the fixed support at the fuselage attachment, found from the solver's zero-displacement nodes
    support = fixedSupport(fea);
    if (support) skin.group.add(support);
  } else {
    const w = buildWing(palette, '#80868e');
    asm = w.asm; anchors = w.anchors;
  }
  stage.scene.add(asm.root);
  asm.setMode('solid');
  const sel = wireSelection(env, asm);
  const h = fea?.file.header;
  const freqs = h?.freqs ?? ((ctx.data?.modes as { f: number }[] | undefined) ?? []).map((m) => m.f);
  const harmF = h?.harm_freqs ?? [];
  const buck = h?.buck ?? [];

  // ---- root section drawing: the real cut through the mesh against the NACA 4412 equation
  const section = new THREE.Group();
  // drawn over the cut face, so the comparison is always readable
  const ink = new THREE.LineBasicMaterial({ color: palette.ink, depthTest: false, transparent: true });
  const faint = new THREE.LineDashedMaterial({ color: palette.accent, dashSize: 0.01, gapSize: 0.006, depthTest: false, transparent: true });
  let secLE = 0.106, secTE = 0.5516, secY = 0.035, secZ = -0.45;
  if (fea) {
    const pts = fea.section;
    secZ = fea.sectionZ;
    let le = pts[0], te = pts[0];
    pts.forEach((p) => { if (p.x < le.x) le = p; if (p.x > te.x) te = p; });
    secLE = le.x; secTE = te.x; secY = (le.y + te.y) / 2;
    // the cut polyline as extracted (solid accent), slightly in front of the cut face
    section.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts.map((p) => p.clone().setZ(secZ - 0.002))), ink));
  }
  const chord = secTE - secLE;
  const af = naca4('4412', 80);
  const eq = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(af.map((p) => new THREE.Vector3(secLE + p.x * chord, secY + p.y * chord, secZ - 0.003))), faint);
  eq.computeLineDistances(); section.add(eq);
  const chordLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(secLE - 0.03, secY, secZ - 0.003), new THREE.Vector3(secTE + 0.03, secY, secZ - 0.003)]), faint);
  chordLine.computeLineDistances(); section.add(chordLine);
  const dimY = secY - 0.075, z = secZ - 0.003;
  section.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(secLE, dimY, z), new THREE.Vector3(secTE, dimY, z),
    new THREE.Vector3(secLE, dimY - 0.015, z), new THREE.Vector3(secLE, dimY + 0.015, z),
    new THREE.Vector3(secTE, dimY - 0.015, z), new THREE.Vector3(secTE, dimY + 0.015, z),
    new THREE.Vector3(secLE, secY - 0.012, z), new THREE.Vector3(secLE, dimY - 0.02, z),
    new THREE.Vector3(secTE, secY - 0.005, z), new THREE.Vector3(secTE, dimY - 0.02, z),
  ]), ink));
  section.visible = false;
  section.renderOrder = 10;
  section.traverse((o) => { o.renderOrder = 10; });
  stage.scene.add(section);

  // ---- state
  let view: ViewMode = 'solid';
  let result: Result = 'none';
  let modeN = 1, harmI = 0, buckN = 1;
  let scale = 1, speed = 0.5;
  let sectionOn = false;
  let geometry: 'report' | 'july' = 'report';

  // per-result fields, built on first use
  const cacheS = new Map<string, Float32Array>();
  const scalarOf = (key: string, make: () => Float32Array) => { let v = cacheS.get(key); if (!v) { v = make(); cacheS.set(key, v); } return v; };
  const range = (v: Float32Array) => { let a = Infinity, b = -Infinity; for (let i = 0; i < v.length; i++) { if (v[i] < a) a = v[i]; if (v[i] > b) b = v[i]; } return [a, b] as const; };

  /** The displacement fields and automatic factor for the current result. */
  const shape = (): { a: Float32Array; b?: Float32Array; auto: number; real: boolean } | null => {
    if (!fea) return null;
    if (result === 'deformation' || result === 'stress') {
      const a = fea.vector('static_u');
      return { a, auto: niceFactor(SHOW_M / (h!.solver_max?.static_u_m ?? fea.maxMagnitude(a))), real: true };
    }
    if (result === 'modal') { const a = fea.vector(`mode_${modeN}`); return { a, auto: SHOW_M / fea.maxMagnitude(a), real: false }; }
    if (result === 'buckling') { const a = fea.vector(`buck_${buckN}`); return { a, auto: SHOW_M / fea.maxMagnitude(a), real: false }; }
    if (result === 'harmonic') {
      const a = fea.vector(`harm_${harmI + 1}_re`), b = fea.vector(`harm_${harmI + 1}_im`);
      // one factor for all six frequencies, so their amplitudes can be compared by eye
      return { a, b, auto: niceFactor(SHOW_M / Math.max(1e-12, harmPeak())), real: true };
    }
    return null;
  };
  let hp = 0;
  const harmAmp = (i: number) => scalarOf(`harm${i}`, () => fea!.magnitude(fea!.vector(`harm_${i + 1}_re`), fea!.vector(`harm_${i + 1}_im`)));
  const harmPeak = () => {
    if (hp || !fea) return hp;
    for (let i = 0; i < harmF.length; i++) hp = Math.max(hp, range(harmAmp(i))[1]);
    return hp;
  };

  /** Colours for the current result, with its legend. */
  let legend: Legend | null = null;
  const colour = () => {
    if (!fea || !skin) { legend = null; return; }
    let v: Float32Array | null = null, lo = 0, hi = 1;
    if (result === 'pressure') {
      v = fea.file.get('pressure'); [lo, hi] = range(v);
      legend = { title: 'Imported surface pressure (Pa)', short: 'Pressure (Pa)', min: '', max: '', bands: ANSYS_BANDS, ticks: bandTicks(lo, hi), note: `The Fluent pressure exactly as ANSYS Mechanical applied it to the structure, at ${fea.file.header.arrays.pressure.length.toLocaleString('en-GB')} surface nodes. Report range ${fmtNum(lo, 5)} to ${fmtNum(hi, 5)} Pa.` };
    } else if (result === 'deformation') {
      v = scalarOf('u', () => fea!.magnitude(fea!.vector('static_u'))); lo = 0; hi = h!.solver_max?.static_u_m ?? range(v)[1];
      legend = { title: 'Total deformation (mm)', short: 'Deformation (mm)', min: '', max: '', bands: ANSYS_BANDS, ticks: bandTicks(0, hi * 1000), note: `Static structural result under the imported pressure. Solver maximum ${fmtNum(hi * 1000, 5)} mm. Structural Steel was the material assigned in the solve.` };
    } else if (result === 'stress') {
      v = fea.file.get('static_vm'); lo = range(v)[0]; hi = h!.solver_max?.static_vm_pa ?? range(v)[1];
      legend = { title: 'Equivalent (von Mises) stress (MPa)', short: 'von Mises (MPa)', min: '', max: '', bands: ANSYS_BANDS, ticks: bandTicks(lo / 1e6, hi / 1e6), note: `Nodal von Mises stress on the surface. Solver maximum ${fmtNum(hi / 1e6, 4)} MPa. Structural Steel was the material assigned in the solve.` };
    } else if (result === 'modal' || result === 'buckling') {
      const name = result === 'modal' ? `mode_${modeN}` : `buck_${buckN}`;
      v = scalarOf(name, () => fea!.magnitude(fea!.vector(name))); hi = range(v)[1]; lo = 0;
      legend = { title: result === 'modal' ? `Mode ${modeN} shape, relative magnitude` : `Buckling mode ${buckN} shape, relative magnitude`, short: 'Relative (0 to 1)', min: '', max: '', bands: ANSYS_BANDS, ticks: bandTicks(0, 1, 2), note: result === 'modal' ? 'Mode shapes have no physical amplitude: the solver normalises them, so the colours show where the wing moves most, not how far.' : 'Buckling shapes are normalised in the same way: they show the pattern, not a size.' };
    } else if (result === 'harmonic') {
      v = harmAmp(harmI); lo = 0; hi = range(v)[1];
      legend = { title: `Response amplitude at ${harmF[harmI]} Hz (mm)`, short: `Amplitude at ${harmF[harmI]} Hz (mm)`, min: '', max: '', bands: ANSYS_BANDS, ticks: bandTicks(0, hi * 1000), note: 'Peak displacement amplitude over a cycle, from the real and imaginary parts of the harmonic solution.' };
    } else legend = null;
    if (v) fea.setScalar(v, lo, hi);
    skin.material.uniforms.uField.value = v ? 1 : 0;
    skin.edgeMaterial.opacity = v ? 0.3 : view === 'line' ? 1 : 0.9;
  };

  const animated = () => result === 'modal' || result === 'harmonic' || result === 'buckling';
  let still = true;
  stage.onFrame(({ t }) => {
    if (!fea) return;
    const s = shape();
    if (!s || scale <= 0) { if (!still) { fea.displace(null); still = true; } return; }
    const k = s.auto * scale;
    const ph = stage.reduced ? 0.25 : t * speed;
    if (result === 'harmonic') { const w = ph * Math.PI * 2; fea.displace(s.a, k * Math.cos(w), s.b!, -k * Math.sin(w)); }
    else if (result === 'modal') fea.displace(s.a, k * (stage.reduced ? 1 : Math.sin(ph * Math.PI * 2)));
    else if (result === 'buckling') fea.displace(s.a, k * (stage.reduced ? 1 : 0.5 - 0.5 * Math.cos(ph * Math.PI * 2)));
    else fea.displace(s.a, k);
    still = false;
  });

  const apply = () => {
    if (skin) {
      asm.setMode(view === 'mesh' ? 'solid' : view);
      if (elementLines) elementLines.visible = view === 'mesh';
      skin.edges.visible = view !== 'mesh';
    } else asm.setMode(view);
    colour();
    if (fea && !animated() && !(result === 'deformation' || result === 'stress')) { fea.displace(null); still = true; }
    section.visible = sectionOn && geometry === 'report';
    if (support) support.visible = result === 'none' && view === 'solid' && !sectionOn;
    if (section.visible) setSection(new THREE.Vector3(0, 0, -1), -secZ); else setSection(null);
    stage.invalidate();
  };

  // ---- July 2026 design revision: his own later SolidWorks half wing, shown as geometry only.
  // It is a separate design (757 mm root chord); its July CFD run did not converge, so no
  // results are attached to it and the report results are hidden while it is shown.
  const JULY = 'july-wing-2026.glb';
  let july: Assembly | null = null;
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
      stage.scene.add(july.root);
    }
    if (on) { result = 'none'; sectionOn = false; env.emitValue('result', 'none'); env.emitValue('section', false); }
    asm.root.visible = !on;
    if (july) { july.root.visible = on; july.setMode(view === 'mesh' ? 'solid' : view); }
    apply();
    env.setBounds(on && july ? july.root : asm.root);
  };

  env.busy(() => animated() && geometry === 'report' && scale > 0);
  env.setBounds(asm.root);
  apply();
  stage.start();

  const resultControls: Control[] = fea ? [
    { id: 'result', label: 'Result (ANSYS)', kind: 'mode', value: 'none', options: RESULTS },
    { id: 'mode', label: 'Mode number', kind: 'slider', min: 1, max: Math.max(1, freqs.length), step: 1, value: 1, when: { id: 'result', is: ['modal'] } },
    { id: 'harmonic', label: 'Harmonic frequency', kind: 'slider', min: harmF[0] ?? 50, max: harmF[harmF.length - 1] ?? 300, step: (harmF[1] ?? 100) - (harmF[0] ?? 50), value: harmF[0] ?? 50, unit: 'Hz', when: { id: 'result', is: ['harmonic'] } },
    { id: 'buckle', label: 'Buckling mode', kind: 'slider', min: 1, max: Math.max(1, buck.length), step: 1, value: 1, when: { id: 'result', is: ['buckling'] } },
    { id: 'scale', label: 'Exaggeration, times automatic', kind: 'slider', min: 0, max: 2, step: 0.05, value: 1, when: { id: 'result', is: ['deformation', 'stress', 'modal', 'harmonic', 'buckling'] }, hint: 'Displacements are tiny at true scale, so they are magnified. 0 shows the undeformed wing.' },
    { id: 'speed', label: 'Playback', kind: 'slider', min: 0.1, max: 1.5, step: 0.05, value: 0.5, unit: 'cycles/s', when: { id: 'result', is: ['modal', 'harmonic', 'buckling'] } },
  ] : [];

  const ctl: SceneController = {
    stage,
    controls: [
      ...(julyAvailable ? [{ id: 'geometry', label: 'Geometry', kind: 'mode' as const, value: 'report', options: [{ id: 'report', label: 'Report wing' }, { id: 'july', label: 'July 2026 revision' }] }] : []),
      { id: 'view', label: 'View', kind: 'mode', value: 'solid', options: [{ id: 'solid', label: 'Solid' }, { id: 'line', label: 'Line drawing' }, { id: 'mesh', label: fea ? 'FE mesh' : 'Mesh' }] },
      ...resultControls,
      { tier: 'explore', id: 'section', label: 'Root section', kind: 'toggle', value: false },
    ],
    stations: env.stations,
    hotspots: Object.entries(anchors).map(([id, p]) => ({ id, at: () => (geometry === 'july' ? OFF : p) })),
    set: (id, v) => {
      if (id === 'geometry') { void showJuly(v === 'july'); return; }
      if (geometry === 'july' && id !== 'view') return; // geometry only
      if (id === 'view') { view = v as ViewMode; july?.setMode(view === 'mesh' ? 'solid' : view); }
      if (id === 'result') result = v as Result;
      if (id === 'mode') { modeN = Number(v); if (result !== 'modal') { result = 'modal'; env.emitValue('result', 'modal'); } }
      if (id === 'harmonic') { harmI = Math.max(0, harmF.indexOf(Number(v))); if (result !== 'harmonic') { result = 'harmonic'; env.emitValue('result', 'harmonic'); } }
      if (id === 'buckle') { buckN = Number(v); if (result !== 'buckling') { result = 'buckling'; env.emitValue('result', 'buckling'); } }
      if (id === 'scale') scale = Number(v);
      if (id === 'speed') speed = Number(v);
      if (id === 'section') sectionOn = !!v;
      apply();
    },
    goTo: (id) => {
      env.goTo(id);
      const pick: Record<string, Result> = { overview: 'none', section: 'none', pressure: 'pressure', structure: 'stress', modes: 'modal' };
      if (geometry === 'report' && fea && pick[id]) { result = pick[id]; env.emitValue('result', result); }
      if (geometry === 'report') { sectionOn = id === 'section'; env.emitValue('section', sectionOn); }
      apply();
    },
    // plots of the solver's own numbers: nothing here is fitted, interpolated or invented
    plot: () => {
      if (!fea || geometry !== 'report') return null;
      const nice = (v: number) => { const e = Math.pow(10, Math.floor(Math.log10(v))); return Math.ceil(v / e) * e; };
      if (result === 'modal' && freqs.length) {
        const top = nice(Math.max(...freqs) * 1.05);
        return {
          title: 'Natural frequency by mode (ANSYS Modal)',
          x: { label: 'Mode', min: 0.5, max: freqs.length + 0.5, ticks: freqs.map((_, i) => i + 1) },
          y: { label: 'Frequency', unit: 'Hz', min: 0, max: top, ticks: [0, top / 4, top / 2, (3 * top) / 4, top].map((v) => Math.round(v)) },
          series: [{ label: 'Solved modes', points: freqs.map((f, i) => [i + 1, f] as [number, number]), dots: true }],
          cursor: modeN,
          note: 'Modes arrive in near-equal pairs because the model is the full, symmetric wing. Points are the solver values; the line only joins them.',
        };
      }
      if (result === 'harmonic' && harmF.length) {
        const pk = harmF.map((f, i) => [f, range(harmAmp(i))[1] * 1000] as [number, number]);
        const top = nice(Math.max(...pk.map((p) => p[1])) * 1.1);
        return {
          title: 'Peak displacement amplitude by excitation frequency (ANSYS Harmonic)',
          x: { label: 'Excitation', unit: 'Hz', min: 0, max: 320, ticks: [0, 50, 100, 150, 200, 250, 300] },
          y: { label: 'Peak amplitude', unit: 'mm', min: 0, max: top, ticks: [0, top / 2, top] },
          series: [{ label: 'Six solved steps', points: pk, dashed: true, dots: true }],
          bands: freqs.filter((f, i) => f <= 320 && (i === 0 || Math.abs(f - freqs[i - 1]) > 1)).map((f, k) => ({ from: f - 1.5, to: f + 1.5, label: k === 0 ? 'natural frequencies' : '' })),
          cursor: harmF[harmI],
          note: 'Peak over the exported skin nodes, taken from the solver results at each of the six solved frequencies. The study did not solve between them, so the dashed line is not a response curve. Narrow bands mark the natural frequencies.',
        };
      }
      if (result === 'buckling' && buck.length) {
        const v = buck.map((b, i) => [i + 1, Math.abs(b) / 1000] as [number, number]);
        const top = nice(Math.max(...v.map((p) => p[1])) * 1.05);
        return {
          title: 'Buckling load multiplier by mode (ANSYS Eigenvalue Buckling)',
          x: { label: 'Mode', min: 0.5, max: buck.length + 0.5, ticks: buck.map((_, i) => i + 1) },
          y: { label: 'Multiplier, absolute', unit: '× 1000', min: 0, max: top, ticks: [0, top / 2, top].map((x) => Math.round(x)) },
          series: [{ label: 'Solved modes', points: v, dots: true }],
          cursor: buckN,
          note: 'All five multipliers are negative in the solver output: buckling would need the applied load reversed and scaled by tens of thousands. Plotted here as absolute values.',
        };
      }
      return null;
    },
    readout: () => {
      const r: [string, string][] = [];
      if (geometry === 'july') {
        r.push(['Geometry', 'July 2026 revision, my SolidWorks model'], ['Root chord', '757 mm'], ['Tip chord', '303 mm at 1500 mm'], ['Leading-edge sweep', '13.9°'], ['Winglet', 'curved, about 311 mm high'], ['Results', 'none shown: its July CFD run did not converge']);
        return r;
      }
      if (!fea) { r.push(['Geometry', 'parametric, from the report’s published values']); return r; }
      const g = h!.extra.geometry;
      if (result === 'none') {
        r.push(['Geometry', 'report mesh skin, from the ANSYS project'], ['Body chord', `${g.body_chord_mm ?? 890.8} mm`], ['Wing chord', `${g.wing_chord_mm ?? 445.4} mm, constant`], ['Leading-edge sweep', `${g.le_sweep_deg ?? 16.6}°`], ['Span', `${fmtNum(2 * Number(g.half_span_m ?? 1.86), 3)} m with winglets`], ['Mesh', '36,504 nodes, 20,386 quadratic tetrahedra']);
        if (sectionOn) r.push(['Section', `cut at ${Math.abs(secZ * 1000).toFixed(0)} mm from the centre; the dashed NACA 4412 equation at the same chord differs from it by 0.6 mm at most`]);
        return r;
      }
      const s = shape();
      if (result === 'modal') r.push(['Mode', `${modeN} of ${freqs.length}`], ['Natural frequency', `${freqs[modeN - 1]?.toFixed(3)} Hz`], ['Playback', `${speed.toFixed(2)} cycles/s, about ${Math.round((freqs[modeN - 1] ?? 1) / speed).toLocaleString('en-GB')} times slower than real`]);
      if (result === 'harmonic') r.push(['Excitation', `${harmF[harmI]} Hz (one of six solved steps, 50 to 300 Hz)`], ['Peak amplitude', `${fmtNum(range(harmAmp(harmI))[1] * 1000, 3)} mm`], ['Playback', `${speed.toFixed(2)} cycles/s, ${Math.round(harmF[harmI] / speed).toLocaleString('en-GB')} times slower than real`]);
      if (result === 'buckling') r.push(['Buckling mode', `${buckN} of ${buck.length}`], ['Load multiplier', `${fmtNum(buck[buckN - 1] ?? 0, 5)}`], ['Meaning', 'negative: buckling would need the load reversed and multiplied about 63,000 times, so it is not a risk']);
      if (result === 'pressure') r.push(['Load', 'Fluent pressure from the report run, as imported into Mechanical']);
      if (result === 'deformation' || result === 'stress') r.push(['Load', 'imported Fluent pressure'], ['Maximum deformation', '0.12855 mm'], ['Maximum von Mises', '0.6648 MPa']);
      if (s && scale > 0) r.push(['Displacement shown', s.real ? `exaggerated ×${fmtNum(s.auto * scale, 2)}` : 'normalised shape, exaggerated for visibility']);
      else if (s) r.push(['Displacement shown', 'none (undeformed)']);
      r.push(['Material in the solve', 'Structural Steel (Workbench default)'], ['Source', 'UAV Simulation.wbpj, solver result files']);
      return r;
    },
    legend: () => (geometry === 'july' ? null : legend),
    onSelect: env.onSelect,
    parts: sel.parts,
    select: sel.select,
    onFrame: env.onFrame,
    project: env.project,
    dispose: () => { setSection(null); env.dispose(); },
    captureTouch: env.captureTouch, setInsets: env.setInsets, reset: env.reset, onMoved: env.onMoved, flying: env.flying, onValue: env.onValue, onStation: env.onStation,
  };
  return ctl;
}
