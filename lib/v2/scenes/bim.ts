/**
 * Environment 06: building engineering and BIM. A generic, illustrative building
 * with no relation to any Epsilon project. It shows the kinds of systems modelled
 * and the clash detection and coordination workflow.
 */
import * as THREE from 'three';
import { createEnv, wireSelection, SceneController } from '../env';
import { buildBuilding, MEP_COLOURS } from '../models';
import type { ViewMode } from '../ink';

export const DISCIPLINES = [
  { id: 'hvac', label: 'HVAC' },
  { id: 'water', label: 'Cold water' },
  { id: 'hot', label: 'Hot water' },
  { id: 'drainage', label: 'Drainage' },
  { id: 'fire', label: 'Fire protection' },
  { id: 'sensors', label: 'Instrumentation' },
  { id: 'structure', label: 'Structure' },
];

export async function mount(host: HTMLElement): Promise<SceneController> {
  const env = createEnv(host, {
    palette: 'blueprint',
    ground: { kind: 'site', y: -0.04, size: 10 },
    stations: [
      { id: 'overview', label: 'Building', pos: [6.6, 4.6, 7.0], target: [0, 1.3, 0] },
      { id: 'plant', label: 'Roof plant', pos: [1.6, 4.4, 2.6], target: [-0.3, 2.8, -0.3], radius: 1.05 },
      { id: 'ceiling', label: 'Ceiling void', pos: [2.6, 2.0, 2.2], target: [0.2, 2.5, -0.2], radius: 0.95 },
      { id: 'clash', label: 'Clash', pos: [2.3, 3.3, 1.5], target: [0.3, 2.55, -0.4], radius: 0.7 },
    ],
    minDistance: 1.0, maxDistance: 14,
  });
  const { stage, palette } = env;
  const b = buildBuilding(palette);
  stage.scene.add(b.asm.root);
  b.asm.setMode('solid');
  const sel = wireSelection(env, b.asm);

  const on: Record<string, boolean> = Object.fromEntries(DISCIPLINES.map((d) => [d.id, true]));
  let explode = 0, resolveK = 0, resolveTarget = 0, isolate: string | null = null, detected = false;
  let close = false;
  const apply = () => {
    Object.entries(b.disciplines).forEach(([k, objs]) => objs.forEach((o) => {
      const visible = on[k] && (!isolate || isolate === k || k === 'structure');
      o.visible = visible;
      const part = b.asm.parts.find((p) => p.group === o);
      if (part && isolate && k === 'structure') part.fill(0.2);
      // close views look into the ceiling void, so columns and the roof slab turn to ghosts there
      else if (part && k === 'structure') part.fill(close && (part.id.startsWith('col') || part.id === 'slab-3') ? 0.1 : part.id === `slab-3` ? 0.35 : 0.9);
    }));
    stage.invalidate();
  };
  stage.onFrame(({ dt, t }) => {
    resolveK += (resolveTarget - resolveK) * (stage.reduced ? 1 : 1 - Math.pow(0.01, dt));
    b.asm.setExplode(explode);
    b.clash.resolve(resolveK);
    b.clash.marker.scale.setScalar(1 + 0.12 * Math.sin(t * 4) * (stage.reduced ? 0 : 1));
  });
  env.busy(() => Math.abs(resolveTarget - resolveK) > 1e-3 || (detected && b.clash.marker.visible));
  env.setBounds(b.asm.root);
  stage.start();

  const ctl: SceneController = {
    stage,
    controls: [
      { id: 'view', label: 'View', kind: 'mode', value: 'solid', options: [{ id: 'solid', label: 'Solid' }, { id: 'line', label: 'Wireframe' }] },
      ...DISCIPLINES.map((d) => ({ id: `d-${d.id}`, label: d.label, kind: 'toggle' as const, value: true, hint: MEP_COLOURS[d.id] })),
      { tier: 'explore', id: 'explode', label: 'Separate floors', kind: 'slider', min: 0, max: 1, step: 0.01, value: 0 },
      { tier: 'explore', id: 'detect', label: 'Find the clash', kind: 'action' },
      { tier: 'explore', id: 'resolve', label: 'Reroute', kind: 'action' },
    ],
    stations: env.stations,
    hotspots: Object.entries(b.anchors).map(([id, p]) => ({ id, at: () => p })),
    set: (id, v) => {
      if (id === 'view') b.asm.setMode(v as ViewMode);
      if (id.startsWith('d-')) { on[id.slice(2)] = !!v; apply(); }
      if (id === 'explode') { explode = Number(v); env.setSpread(explode); }
      if (id === 'isolate') { isolate = (v as string) || null; apply(); }
      stage.invalidate();
    },
    action: (id) => {
      if (id === 'detect') { detected = true; resolveTarget = 0; b.clash.marker.visible = true; close = true; apply(); env.goTo('clash'); b.asm.highlight('clash-pipe'); }
      if (id === 'resolve') { resolveTarget = 1; b.asm.highlight(null); }
    },
    goTo: (id) => { close = id === 'ceiling' || id === 'clash'; apply(); env.goTo(id); },
    readout: () => [
      ['Systems shown', DISCIPLINES.filter((d) => on[d.id] && d.id !== 'structure').map((d) => d.label).join(', ') || 'none'],
      ['Clash', resolveK > 0.95 ? 'resolved by rerouting' : '1 hard clash, drainage through supply duct'],
      ['Model', 'generic and illustrative, not a client project'],
    ],
    onSelect: env.onSelect, parts: sel.parts, select: sel.select,
    onFrame: env.onFrame, project: env.project, dispose: env.dispose, captureTouch: env.captureTouch, setInsets: env.setInsets, reset: env.reset, onMoved: env.onMoved, flying: env.flying, onStation: env.onStation,
  };
  return ctl;
}
