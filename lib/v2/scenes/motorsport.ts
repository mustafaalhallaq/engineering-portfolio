/**
 * Environment 03: motorsport and vehicle engineering. RC car drivetrain.
 * Gear train from the report (module 1, 18/34 and 18/30, 26 and 24 mm centres,
 * 78.5 x 47 x 35 mm housing, 65 mm wheels). Body, chassis and steering follow the published
 * dimension drawing and CAD render in outline; their details are approximate.
 */
import * as THREE from 'three';
import { createEnv, wireSelection, SceneController } from '../env';
import { buildGearbox } from '../models';
import { flowLines, flowMaterial } from '../flow';
import type { ViewMode } from '../ink';

interface Stage_ { id: string; name: string; rpm: number; torqueNmm: number }

export async function mount(host: HTMLElement, ctx: { data?: Record<string, unknown> }): Promise<SceneController> {
  const env = createEnv(host, {
    palette: 'graphite',
    ground: { kind: 'track', y: -0.38, size: 12, shadow: { r: 0.9, stretch: 2.2 } },
    stations: [
      { id: 'exterior', label: 'Exterior', pos: [-5.0, 2.2, 4.9], target: [-0.85, -0.08, 0] },
      { id: 'chassis', label: 'Chassis', pos: [-1.25, 2.8, 2.3], target: [-0.95, -0.22, 0], radius: 1.5 },
      { id: 'drivetrain', label: 'Drivetrain', pos: [1.6, 0.9, 1.9], target: [0.1, -0.05, 0], radius: 0.75 },
      { id: 'gearbox', label: 'Gearbox', pos: [0.5, 1.15, 0.75], target: [0.0, 0, 0], radius: 0.48 },
    ],
    minDistance: 0.8, maxDistance: 9,
  });
  const { stage, palette } = env;
  const gb = buildGearbox(palette, true);
  stage.scene.add(gb.asm.root);
  gb.asm.setMode('solid');
  const sel = wireSelection(env, gb.asm);
  const stages = (ctx.data?.stages as Stage_[]) ?? [];

  // Power path: motor -> A -> B -> C -> wheels, drawn as travelling dashes (illustrative)
  const mm = 0.01;
  const flowMat = flowMaterial(palette.accent, 10, 1, 0.4);
  const { a: cA, b: cB, c: cC } = gb.centres;
  const at = (c: THREE.Vector3, z: number) => new THREE.Vector3(c.x, c.y, z);
  const path = [at(cA, -0.55), at(cA, -6 * mm), at(cB, -6 * mm), at(cB, 6 * mm), at(cC, 6 * mm), at(cC, 0.55)];
  const power = flowLines([path, [at(cC, 6 * mm), at(cC, -0.55)]], flowMat);
  power.visible = false; stage.scene.add(power);

  let rpmMotor = 0; // displayed motor speed, rpm (scaled for playback)
  let speed = 0.35;
  let theta = 0;
  let explode = 0;
  let bodyOff = 0, bodyTarget = 0;

  stage.onFrame(({ dt, t }) => {
    theta += dt * speed * 9 * (stage.reduced ? 0 : 1);
    rpmMotor = speed;
    gb.turn(theta);
    flowMat.uniforms.uTime.value = t * 1.2 * speed;
    bodyOff += (bodyTarget - bodyOff) * (stage.reduced ? 1 : 1 - Math.pow(0.002, dt));
    gb.asm.setExplode(explode);
    if (gb.body) {
      gb.body.position.y += bodyOff * 1.4;
      gb.body.visible = bodyOff < 0.98;
      const bp = gb.asm.find('body')!; bp.fill(1 - bodyOff * 0.9);
    }
  });
  env.busy(() => speed > 0 || Math.abs(bodyTarget - bodyOff) > 1e-3);
  env.setBounds(gb.asm.root);
  stage.start();

  const ctl: SceneController = {
    stage,
    controls: [
      { id: 'view', label: 'View', kind: 'mode', value: 'solid', options: [{ id: 'solid', label: 'Solid' }, { id: 'line', label: 'Wireframe' }, { id: 'mesh', label: 'Mesh' }] },
      { tier: 'explore', id: 'body', label: 'Remove body', kind: 'toggle', value: false },
      { tier: 'explore', id: 'power', label: 'Power path (illustrative)', kind: 'toggle', value: false },
      { id: 'speed', label: 'Playback speed', kind: 'slider', min: 0, max: 1, step: 0.01, value: speed },
      { tier: 'explore', id: 'explode', label: 'Explode', kind: 'slider', min: 0, max: 1, step: 0.01, value: 0 },
    ],
    stations: env.stations,
    hotspots: Object.entries(gb.anchors).map(([id, p]) => ({ id, at: () => p })),
    set: (id, v) => {
      if (id === 'view') gb.asm.setMode(v as ViewMode);
      if (id === 'body') bodyTarget = v ? 1 : 0;
      if (id === 'power') power.visible = !!v;
      if (id === 'speed') speed = Number(v);
      if (id === 'explode') { explode = Number(v); env.setSpread(explode); }
      stage.invalidate();
    },
    goTo: (id) => {
      env.goTo(id);
      if (id === 'exterior') { bodyTarget = 0; power.visible = false; env.emitValue('body', false); env.emitValue('power', false); }
      if (id === 'chassis' || id === 'drivetrain' || id === 'gearbox') { bodyTarget = 1; env.emitValue('body', true); }
      if (id === 'drivetrain') { power.visible = true; env.emitValue('power', true); }
    },
    readout: () => {
      const r: [string, string][] = [['Overall reduction', '3.15 : 1 (34/18 × 30/18)']];
      stages.forEach((s) => r.push([s.name, `${s.rpm.toLocaleString('en-GB')} rpm · ${s.torqueNmm} N·mm`]));
      r.push(['Playback', rpmMotor === 0 ? 'paused' : 'slowed, ratios exact']);
      return r;
    },
    onSelect: env.onSelect, parts: sel.parts, select: sel.select,
    onFrame: env.onFrame, project: env.project, dispose: env.dispose, captureTouch: env.captureTouch, setInsets: env.setInsets, reset: env.reset, onMoved: env.onMoved, flying: env.flying, onValue: env.onValue, onStation: env.onStation,
  };
  return ctl;
}
