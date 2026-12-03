/**
 * Environment 03: motorsport and vehicle engineering workshop (V4). RC car drivetrain.
 * Gear train from the report (module 1, 18/34 and 18/30, 26 and 24 mm centres,
 * 78.5 x 47 x 35 mm housing, 65 mm wheels, 625ZZ bearings, 5 mm rods, MG995 rack-and-pinion
 * steering, ESP32 and 30 A ESC). Body, chassis, steering linkage and the packaging of the
 * electronics follow the published drawing in outline; their details are approximate.
 */
import * as THREE from 'three';
import { createEnv, wireSelection, SceneController, Plot } from '../env';
import { buildGearbox, PROCESS, type Process } from '../models';
import { flowLines, flowMaterial } from '../flow';
import { arcArrow } from '../parts';
import { printLayers } from '../detail';
import type { ViewMode, Finish } from '../ink';
import { setSection } from '../look';

interface Stage_ { id: string; name: string; rpm: number; torqueNmm: number }
const DEG = 180 / Math.PI;

export async function mount(host: HTMLElement, ctx: { data?: Record<string, unknown> }): Promise<SceneController> {
  const env = createEnv(host, {
    palette: 'graphite',
    ground: { kind: 'workshop', y: -0.38, size: 12, shadow: { r: 0.9, stretch: 2.2 } },
    stations: [
      { id: 'exterior', label: 'Exterior', pos: [-5.0, 2.2, 4.9], target: [-0.85, -0.08, 0] },
      { id: 'chassis', label: 'Chassis', pos: [-1.25, 2.8, 2.3], target: [-0.95, -0.22, 0], radius: 1.5 },
      { id: 'steering', label: 'Steering', pos: [-4.2, 1.9, 1.2], target: [-2.35, -0.15, 0], radius: 0.85 },
      { id: 'drivetrain', label: 'Power flow', pos: [1.6, 0.9, 1.9], target: [0.1, -0.05, 0], radius: 0.75 },
      { id: 'gearbox', label: 'Gearbox cutaway', pos: [1.25, 0.85, 1.05], target: [0.0, 0, 0], radius: 0.5 },
      { id: 'exploded', label: 'Exploded', pos: [-3.6, 3.4, 5.0], target: [-0.9, 0.3, 0] },
      { id: 'build', label: 'How it was made', pos: [-4.4, 3.2, -3.6], target: [-0.9, -0.1, 0] },
    ],
    minDistance: 0.8, maxDistance: 9,
  });
  const { stage, palette } = env;
  const gb = buildGearbox(palette, true);
  stage.scene.add(gb.asm.root);
  gb.asm.setMode('solid');
  // FDM-printed parts show their layers (pitch exaggerated)
  printLayers(gb.asm, ['body', 'chassis', 'housing', 'motor-mount'], 0.007);
  const sel = wireSelection(env, gb.asm);
  const stages = (ctx.data?.stages as Stage_[]) ?? [];
  const housing = gb.asm.find('housing')!;
  housing.fill(1);

  // Power path: motor -> A -> B -> C -> wheels, drawn as travelling dashes (illustrative)
  const mm = 0.01;
  const flowMat = flowMaterial(palette.accent, 10, 1, 0.4);
  const { a: cA, b: cB, c: cC } = gb.centres;
  const at = (c: THREE.Vector3, z: number) => new THREE.Vector3(c.x, c.y, z);
  const path = [at(cA, -0.55), at(cA, -7.9 * mm), at(cB, -7.9 * mm), at(cB, 7.9 * mm), at(cC, 7.9 * mm), at(cC, 0.55)];
  const power = flowLines([path, [at(cC, 7.9 * mm), at(cC, -0.55)]], flowMat);
  power.visible = false; stage.scene.add(power);

  // Rotation-direction cues on each gear: A and C turn the same way, B the opposite way.
  const arrows = new THREE.Group();
  const arrowMat = (c: string) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95, depthTest: false });
  const cue = (c: THREE.Vector3, z: number, r: number, sign: number, col: string) => {
    const a0 = sign > 0 ? -0.9 : 2.2, a1 = sign > 0 ? 2.2 : -0.9;
    const m = new THREE.Mesh(arcArrow(r, a0, a1, 0.006), arrowMat(col));
    m.position.set(c.x, c.y, z); m.renderOrder = 12; arrows.add(m); return m;
  };
  const cueA = cue(cA, -0.1, 0.13, 1, palette.accent);
  const cueB = cue(cB, 0.1, 0.22, -1, '#8fc4ff');
  const cueC = cue(cC, 0.1, 0.2, 1, palette.accent);
  arrows.visible = false; stage.scene.add(arrows);

  // Manufacturing view: each part takes the colour of the process that made it.
  const saved = new Map<string, { finish: Finish; base: THREE.Color }>();
  let processOn = false;
  const setProcess = (on: boolean) => {
    if (on === processOn) return; processOn = on;
    gb.asm.parts.forEach((p) => {
      if (on) { saved.set(p.id, { finish: p.material.finish, base: p.material.uniforms.uBase.value.clone() }); const pr = PROCESS[gb.process(p.id)]; p.setFinish('satin', pr.colour); }
      else { const s = saved.get(p.id); if (s) p.setFinish(s.finish, '#' + s.base.getHexString()); }
    });
    if (bodyTarget < 0.5) gb.asm.find('body')?.fill(1);
    stage.invalidate();
  };

  let speed = 0.35, theta = 0, explode = 0, explodeTarget = 0;
  let bodyOff = 0, bodyTarget = 0;
  let steer = 0, steerTarget = 0, steerDemo = false, cutOn = false;
  const L = gb.wheelbase ?? 2.56, T = gb.track ?? 1.3;
  /** Ideal Ackermann angles for the drawing's wheelbase and track: inner wheel steers more. */
  const ackermann = (d: number) => {
    if (Math.abs(d) < 1e-4) return { inner: 0, outer: 0, R: Infinity };
    const R = L / Math.tan(Math.abs(d)); // turn radius at the axle centre line
    return { inner: Math.atan(L / (R - T / 2)), outer: Math.atan(L / (R + T / 2)), R };
  };

  const applyCut = (on: boolean) => {
    cutOn = on;
    // only the housing is sectioned: gears, shafts and bearings stay whole inside it
    gb.asm.parts.forEach((p) => { const k = p === housing && on ? 1 : 0; p.material.uniforms.uSecOn.value = k; p.edgeMaterial.uniforms.uSecOn.value = k; });
    housing.material.side = on ? THREE.DoubleSide : THREE.FrontSide;
    if (on) setSection(new THREE.Vector3(0, 0, 1), -0.02); else setSection(null);
    housing.fill(1);
    stage.invalidate();
  };

  let clock = 0;
  stage.onFrame(({ dt, t }) => {
    clock += dt;
    theta += dt * speed * 9 * (stage.reduced ? 0 : 1);
    gb.turn(theta);
    flowMat.uniforms.uTime.value = t * 1.2 * speed;
    const k = stage.reduced ? 1 : 1 - Math.pow(0.002, dt);
    bodyOff += (bodyTarget - bodyOff) * k;
    explode += (explodeTarget - explode) * (stage.reduced ? 1 : 1 - Math.pow(0.01, dt));
    if (steerDemo && !stage.reduced) steerTarget = Math.sin(clock * 0.9) * 0.38;
    steer += (steerTarget - steer) * k;
    gb.asm.setExplode(explode);
    if (gb.body) {
      gb.body.position.y += bodyOff * 1.4;
      gb.body.visible = bodyOff < 0.98;
      gb.asm.find('body')!.fill(1 - bodyOff * 0.9);
    }
    // steer: rack slides across, wheels turn on their kingpins with ideal Ackermann angles
    const a = ackermann(steer), left = steer > 0;
    if (gb.front) {
      const [fl, fr] = gb.front; // fl at +z, fr at -z
      fl.rotation.y = (left ? a.inner : a.outer) * Math.sign(steer);
      fr.rotation.y = (left ? a.outer : a.inner) * Math.sign(steer);
    }
    if (gb.rack) gb.rack.position.z = (gb.asm.find('rack')!.rest.z) + steer * 0.18;
    // direction cues turn slowly with their shafts so the sense of rotation is obvious
    const rB = -theta * 18 / 34, rC = -rB * 18 / 30;
    cueA.rotation.z = theta * 0.15; cueB.rotation.z = rB * 0.15; cueC.rotation.z = rC * 0.15;
  });
  env.busy(() => speed > 0 || steerDemo || Math.abs(bodyTarget - bodyOff) > 1e-3 || Math.abs(steerTarget - steer) > 1e-4 || Math.abs(explodeTarget - explode) > 1e-3);
  env.setBounds(gb.asm.root);
  stage.start();

  const plot = (): Plot | null => {
    if (Math.abs(steer) < 0.01 && !steerDemo && station !== 'steering') return null;
    const pts = (f: (d: number) => number) => Array.from({ length: 31 }, (_, i) => { const d = (i / 30) * 0.45; return [d * DEG, f(d) * DEG] as [number, number]; });
    return {
      title: 'Ideal Ackermann steering, drawing wheelbase and track',
      x: { label: 'steer input', unit: '°', min: 0, max: 26 }, y: { label: 'wheel angle', unit: '°', min: 0, max: 36 },
      series: [{ label: 'Inner wheel', points: pts((d) => ackermann(d).inner) }, { label: 'Outer wheel', points: pts((d) => ackermann(d).outer) }, { label: 'Parallel', points: pts((d) => d), dashed: true }],
      cursor: Math.abs(steer) * DEG,
      note: 'Geometry only, for the approximate 256 mm wheelbase and 130 mm track. The prototype linkage was not measured.',
    };
  };
  let station = 'exterior';
  const processLegend = { title: 'Manufacturing process', min: '', max: '', note: 'From the report: PLA by FDM with M3 heat-set inserts, gears in grey resin by SLA, 5 mm stainless rods in 625ZZ bearings. Bought-in parts in blue.', swatches: (Object.keys(PROCESS) as Process[]).map((k) => ({ colour: PROCESS[k].colour, label: PROCESS[k].label })) };
  const setExplode = (v: number) => { explodeTarget = v; env.setSpread(v); };

  const ctl: SceneController = {
    stage,
    controls: [
      { id: 'view', label: 'View', kind: 'mode', value: 'solid', options: [{ id: 'solid', label: 'Solid' }, { id: 'line', label: 'Wireframe' }, { id: 'mesh', label: 'Mesh' }, { id: 'process', label: 'Manufacturing process' }] },
      { tier: 'explore', id: 'body', label: 'Remove body', kind: 'toggle', value: false },
      { tier: 'explore', id: 'cutaway', label: 'Gearbox cutaway', kind: 'toggle', value: false },
      { tier: 'explore', id: 'power', label: 'Power flow', kind: 'toggle', value: false },
      { tier: 'explore', id: 'steer', label: 'Steer', kind: 'slider', min: -25, max: 25, step: 1, value: 0, unit: '°' },
      { id: 'steerdemo', label: 'Steering demonstration', kind: 'toggle', value: false },
      { id: 'dirs', label: 'Rotation directions', kind: 'toggle', value: false },
      { id: 'speed', label: 'Playback speed', kind: 'slider', min: 0, max: 1, step: 0.01, value: speed },
      { tier: 'explore', id: 'explode', label: 'Explode', kind: 'slider', min: 0, max: 1, step: 0.01, value: 0 },
    ],
    stations: env.stations,
    hotspots: Object.entries(gb.anchors).map(([id, p]) => ({ id, at: () => p })),
    set: (id, v) => {
      if (id === 'view') { if (v === 'process') { gb.asm.setMode('solid'); setProcess(true); } else { setProcess(false); gb.asm.setMode(v as ViewMode); } }
      if (id === 'body') bodyTarget = v ? 1 : 0;
      if (id === 'power') power.visible = !!v;
      if (id === 'cutaway') applyCut(!!v);
      if (id === 'dirs') arrows.visible = !!v;
      if (id === 'speed') speed = Number(v);
      if (id === 'steer') { steerDemo = false; env.emitValue('steerdemo', false); steerTarget = Number(v) / DEG; }
      if (id === 'steerdemo') steerDemo = !!v;
      if (id === 'explode') setExplode(Number(v));
      stage.invalidate();
    },
    goTo: (id) => {
      station = id;
      env.goTo(id);
      const set = (k: string, v: boolean | number | string) => { ctl.set(k, v); env.emitValue(k, v); };
      const bodyOffFor = id !== 'exterior' && id !== 'build';
      set('body', bodyOffFor);
      set('power', id === 'drivetrain');
      set('dirs', id === 'drivetrain' || id === 'gearbox');
      set('cutaway', id === 'gearbox' || id === 'drivetrain');
      set('steerdemo', id === 'steering');
      set('explode', id === 'exploded' ? 0.85 : 0);
      set('view', id === 'build' ? 'process' : 'solid');
      if (id !== 'steering') { steerTarget = 0; env.emitValue('steer', 0); }
    },
    readout: () => {
      const r: [string, string][] = [['Overall reduction', '3.15 : 1 (34/18 × 30/18)']];
      stages.forEach((s) => r.push([s.name, `${s.rpm.toLocaleString('en-GB')} rpm · ${s.torqueNmm} N·mm`]));
      r.push(['Directions', 'shafts A and C turn the same way, B the opposite way']);
      const a = ackermann(steer);
      if (Math.abs(steer) > 0.005) r.push(['Steering, ideal Ackermann', `inner ${(a.inner * DEG).toFixed(1)}°, outer ${(a.outer * DEG).toFixed(1)}°, radius ${(a.R * 100 / 1000).toFixed(2)} m`]);
      if (processOn) (Object.keys(PROCESS) as Process[]).forEach((k) => r.push([PROCESS[k].label, gb.asm.parts.filter((p) => gb.process(p.id) === k).map((p) => p.label.split(',')[0]).filter((v, i, arr) => arr.indexOf(v) === i).slice(0, 4).join(', ') || 'none']));
      r.push(['Playback', speed === 0 ? 'paused' : 'slowed, ratios exact']);
      return r;
    },
    legend: () => processOn ? processLegend : null,
    plot,
    onSelect: env.onSelect, parts: sel.parts, select: sel.select,
    onFrame: env.onFrame, project: env.project, dispose: () => { setSection(null); env.dispose(); }, captureTouch: env.captureTouch, setInsets: env.setInsets, reset: env.reset, onMoved: env.onMoved, flying: env.flying, onValue: env.onValue, onStation: env.onStation,
  };
  return ctl;
}
