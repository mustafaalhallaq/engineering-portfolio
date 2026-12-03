/**
 * Environment 06: building engineering and BIM. A generic, illustrative building
 * with no relation to any Epsilon project. It shows the kinds of systems modelled,
 * level and discipline isolation, section views, a drawing view and a clash
 * coordination run with a small clash register.
 */
import * as THREE from 'three';
import { createEnv, wireSelection, SceneController } from '../env';
import { buildBuilding, MEP_COLOURS } from '../models';
import { setSection } from '../look';
import type { ViewMode } from '../ink';

export const DISCIPLINES = [
  { id: 'hvac', label: 'HVAC' },
  { id: 'water', label: 'Cold water' },
  { id: 'hot', label: 'Hot water' },
  { id: 'drainage', label: 'Drainage' },
  { id: 'fire', label: 'Fire protection' },
  { id: 'power', label: 'Electrical containment' },
  { id: 'sensors', label: 'Instrumentation' },
  { id: 'structure', label: 'Structure' },
];
const LEVELS = [
  { id: 'all', label: 'All levels', i: NaN },
  { id: 'b', label: 'Basement', i: -1 },
  { id: '0', label: 'Ground', i: 0 },
  { id: '1', label: 'Level 1', i: 1 },
  { id: '2', label: 'Level 2', i: 2 },
  { id: 'roof', label: 'Roof', i: 3 },
];

export async function mount(host: HTMLElement): Promise<SceneController> {
  const env = createEnv(host, {
    palette: 'blueprint',
    ground: { kind: 'site', y: -0.04, size: 10 },
    stations: [
      { id: 'overview', label: 'Building', pos: [6.6, 4.0, 7.0], target: [0, 0.9, 0] },
      { id: 'basement', label: 'Basement plant', pos: [3.0, 0.5, 3.1], target: [0, -0.55, -0.2], radius: 1.35 },
      { id: 'plant', label: 'Roof plant', pos: [1.6, 4.4, 2.6], target: [-0.3, 2.8, -0.3], radius: 1.05 },
      { id: 'ceiling', label: 'Ceiling void', pos: [2.6, 2.0, 2.2], target: [0.2, 2.5, -0.2], radius: 0.95 },
      { id: 'clash', label: 'Coordination', pos: [2.3, 3.3, 1.5], target: [0.3, 2.55, -0.4], radius: 0.7 },
      { id: 'docs', label: 'Drawing view', pos: [0.02, 9, 0.9], target: [0, 1.2, 0], radius: 2.3 },
    ],
    minDistance: 1.0, maxDistance: 14,
  });
  const { stage, palette } = env;
  const b = buildBuilding(palette, { basement: true, detail: true });
  const { F } = b;
  stage.scene.add(b.asm.root);
  b.asm.setMode('solid');
  const sel = wireSelection(env, b.asm);

  // measure every part once, assembled, so level isolation knows which storey it belongs to
  b.asm.setExplode(0); b.asm.root.updateMatrixWorld(true);
  const span = new Map(b.asm.parts.map((p) => { const bx = new THREE.Box3().setFromObject(p.group); return [p, [bx.min.y, bx.max.y] as [number, number]]; }));
  const discOf = new Map<THREE.Object3D, string>();
  Object.entries(b.disciplines).forEach(([k, objs]) => objs.forEach((o) => discOf.set(o, k)));

  const on: Record<string, boolean> = Object.fromEntries(DISCIPLINES.map((d) => [d.id, true]));
  let explode = 0, isolate: string | null = null, level = 'all', section = 100, mode: ViewMode = 'solid';
  let detected = false, idx = 0, close = false, docs = false;
  const rk = b.clashes.map(() => 0), rt = b.clashes.map(() => 0);

  const range = (): [number, number] | null => {
    const L = LEVELS.find((l) => l.id === level)!.i;
    if (Number.isNaN(L)) return null;
    if (L === -1) return [-F - 0.2, -0.04];
    if (L === 3) return [3 * F - 0.04, 99];
    return [L * F - 0.04, (L + 1) * F - 0.04];
  };
  const cutY = () => {
    if (section < 100) return -F + (3 * F + 0.8 + F) * (section / 100);
    const r = range();
    return r && r[1] < 50 ? r[1] - 0.01 : null;
  };
  const apply = () => {
    const r = range();
    b.asm.parts.forEach((part) => {
      const k = discOf.get(part.group) ?? 'structure';
      const [y0, y1] = span.get(part)!;
      let visible = on[k] && (!isolate || isolate === k || k === 'structure');
      if (part.id === 'hw-primary' || part.id === 'hw-primary-r') visible = visible && (part.id === 'hw-primary' ? rk[2] < 0.5 : rk[2] >= 0.5);
      if (r && (y1 < r[0] || y0 > r[1])) visible = false;
      part.group.visible = visible;
      if (k !== 'structure') return;
      if (isolate) part.fill(0.2);
      // close views look into the ceiling void, so columns and the roof slab turn to ghosts there
      else if (close) part.fill(part.id.startsWith('col') || part.id === 'slab-3' ? 0.1 : part.id === 'slab-3' ? 0.35 : 0.9);
      else part.fill(part.id === 'slab-3' ? 0.35 : part.id === 'walls-b' ? 0.55 : 0.9);
    });
    const c = cutY();
    if (c === null) setSection(null); else setSection(new THREE.Vector3(0, 1, 0), c);
    stage.invalidate();
  };
  const showClash = (i: number) => {
    idx = (i + b.clashes.length) % b.clashes.length;
    const c = b.clashes[idx];
    level = 'all'; isolate = null; close = idx === 0; apply();
    env.view({ id: `_clash-${c.id}`, label: c.id, ...c.view });
    b.asm.highlight(rk[idx] > 0.95 ? null : c.part);
    stage.invalidate();
  };
  const setDocs = (onDocs: boolean) => {
    if (docs === onDocs) return;
    docs = onDocs;
    level = onDocs ? '1' : 'all';
    b.asm.setMode(onDocs ? 'line' : mode);
    apply();
  };

  stage.onFrame(({ dt, t }) => {
    const ease = stage.reduced ? 1 : 1 - Math.pow(0.01, dt);
    b.clashes.forEach((c, i) => {
      const before = rk[i] >= 0.5;
      rk[i] += (rt[i] - rk[i]) * ease;
      c.resolve(rk[i]);
      if (before !== rk[i] >= 0.5 && i === 2) apply();
      c.marker.scale.setScalar(1 + 0.12 * Math.sin(t * 4 + i) * (stage.reduced ? 0 : 1));
    });
    b.asm.setExplode(level === 'all' && !docs ? explode : 0);
  });
  env.busy(() => rt.some((v, i) => Math.abs(v - rk[i]) > 1e-3) || detected);
  env.setBounds(b.asm.root);
  apply();
  stage.start();

  const status = (i: number) => (rk[i] > 0.95 ? 'resolved' : detected ? 'open' : 'not yet checked');
  const ctl: SceneController = {
    stage,
    controls: [
      { id: 'view', label: 'View', kind: 'mode', value: 'solid', options: [{ id: 'solid', label: 'Solid' }, { id: 'line', label: 'Wireframe' }] },
      { id: 'level', label: 'Level', kind: 'mode', value: 'all', options: LEVELS.map((l) => ({ id: l.id, label: l.label })) },
      { id: 'isolate', label: 'Isolate discipline', kind: 'mode', value: '', options: [{ id: '', label: 'All services' }, ...DISCIPLINES.filter((d) => d.id !== 'structure').map((d) => ({ id: d.id, label: d.label }))] },
      ...DISCIPLINES.map((d) => ({ id: `d-${d.id}`, label: d.label, kind: 'toggle' as const, value: true, hint: MEP_COLOURS[d.id] })),
      { id: 'section', label: 'Section height', kind: 'slider', min: 0, max: 100, step: 1, value: 100, unit: '%' },
      { tier: 'explore', id: 'explode', label: 'Separate floors', kind: 'slider', min: 0, max: 1, step: 0.01, value: 0 },
      { tier: 'explore', id: 'detect', label: 'Run clash detection', kind: 'action' },
      { tier: 'explore', id: 'next', label: 'Next clash', kind: 'action' },
      { tier: 'explore', id: 'resolve', label: 'Resolve this clash', kind: 'action' },
    ],
    stations: env.stations,
    hotspots: Object.entries(b.anchors).map(([id, p]) => ({ id, at: () => p })),
    set: (id, v) => {
      if (id === 'view') { mode = v as ViewMode; b.asm.setMode(docs ? 'line' : mode); }
      if (id.startsWith('d-')) { on[id.slice(2)] = !!v; apply(); }
      if (id === 'explode') { explode = Number(v); env.setSpread(level === 'all' ? explode : 0); }
      if (id === 'isolate') { isolate = (v as string) || null; apply(); }
      if (id === 'section') { section = Number(v); apply(); }
      if (id === 'level') {
        level = String(v); apply();
        const L = LEVELS.find((l) => l.id === level)!.i;
        if (!Number.isNaN(L)) { const yc = Math.min(L, 2.6) * F + F * 0.45; env.view({ id: '_level', label: 'Level', pos: [4.2, yc + 2.8, 4.0], target: [0, yc, 0], radius: 2.2 }); }
      }
      stage.invalidate();
    },
    action: (id) => {
      if (id === 'detect') {
        detected = true;
        b.clashes.forEach((c, i) => { c.marker.userData.on = true; c.marker.visible = rk[i] < 0.99; });
        setDocs(false); env.goTo('clash');
        showClash(0);
      }
      if (id === 'next') { if (!detected) ctl.action!('detect'); else showClash(idx + 1); }
      if (id === 'resolve') {
        if (!detected) { ctl.action!('detect'); return; }
        rt[idx] = 1; b.asm.highlight(null);
      }
      stage.invalidate();
    },
    goTo: (id) => {
      close = id === 'ceiling' || id === 'clash';
      setDocs(id === 'docs');
      if (id === 'basement' && level !== 'all') level = 'all';
      apply(); env.goTo(id);
    },
    readout: () => {
      const c = b.clashes[idx];
      return [
        ['Systems shown', DISCIPLINES.filter((d) => on[d.id] && d.id !== 'structure' && (!isolate || isolate === d.id)).map((d) => d.label).join(', ') || 'none'],
        ['Level', LEVELS.find((l) => l.id === level)!.label + (cutY() !== null ? ', cut by a section plane' : '')],
        ['Clash register', detected ? `${b.clashes.length} found, ${rk.filter((k) => k > 0.95).length} resolved` : 'run clash detection to check the model'],
        ...b.clashes.map((x, i) => [`${x.id} · ${x.type} · ${x.level}`, `${x.title}: ${status(i)}${rk[i] > 0.95 ? `, ${x.fix.toLowerCase()}` : ''}`] as [string, string]),
        ...(detected ? [['Showing', `${c.id}, ${c.type.toLowerCase()} clash`] as [string, string]] : []),
        ['Model', 'generic and illustrative, not a client project'],
      ];
    },
    onSelect: env.onSelect, parts: sel.parts, select: sel.select,
    onFrame: env.onFrame, project: env.project, dispose: () => { setSection(null); env.dispose(); }, captureTouch: env.captureTouch, setInsets: env.setInsets, reset: env.reset, onMoved: env.onMoved, flying: env.flying, onStation: env.onStation,
  };
  return ctl;
}
