/**
 * The signature experience on the home page: one continuous drawing office.
 * Six exhibits stand along a gallery. As the visitor scrolls, the camera cranes from
 * one to the next; each exhibit is drawn in line, assembles from its exploded
 * components and becomes solid as it comes into focus, then separates again as the
 * camera moves on. Paper and ink colours shift with each environment.
 */
import * as THREE from 'three';
import { Stage } from '../stage';
import { PALETTES, Assembly } from '../ink';
import { buildWing, buildArm, buildGearbox, buildGripper, buildEngine, buildBuilding } from '../models';
import { flowLines, flowMaterial, airfoilStreamlines } from '../flow';

export interface Chapter { id: string; palette: keyof typeof PALETTES }

export const CHAPTERS: Chapter[] = [
  { id: 'intro', palette: 'bone' },
  { id: 'aero', palette: 'night' },
  { id: 'rover', palette: 'oxide' },
  { id: 'motorsport', palette: 'graphite' },
  { id: 'gripper', palette: 'bone' },
  { id: 'engine', palette: 'bone' },
  { id: 'bim', palette: 'bone' },
  { id: 'index', palette: 'bone' },
];

interface Exhibit {
  id: string;
  asm: Assembly;
  root: THREE.Group;
  /** chapter index where this exhibit is in focus */
  at: number;
  update: (t: number, focus: number) => void;
}

const SPACING = 7;

export function mountAssembly(host: HTMLElement, onLost?: () => void) {
  const stage = new Stage(host, { fov: 28, onLost });
  stage.setOffset(0.17);
  const { scene, camera } = stage;
  const base = PALETTES.bone;
  const neutral = '#c2c4c7';
  const exhibits: Exhibit[] = [];
  const place = (g: THREE.Object3D, i: number) => { g.position.x = i * SPACING; };

  // 1 wing, chapters 0 (hero) and 1 (aero)
  const wing = buildWing(base, '#b8bcc2');
  const wingRoot = new THREE.Group(); wingRoot.add(wing.asm.root); wing.asm.root.rotation.y = -0.5; wing.asm.root.position.set(-0.45, 0.1, 0);
  const thick = (x: number) => 5 * 0.12 * (0.2969 * Math.sqrt(Math.max(0, x)) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
  const fm = flowMaterial('#9fd3ff', 7, 0.8, 0.3);
  [0.35, 0.9, 1.4].forEach((zs) => {
    const k = (zs - 0.05) / 1.5, c = 0.4454 + (0.27 - 0.4454) * k;
    const o = flowLines(airfoilStreamlines(thick, [-0.2, -0.1, -0.05, 0.07, 0.12, 0.2, 0.3]), fm);
    o.scale.setScalar(c); o.position.set(0.62 * k, 0.05 * k, zs); wing.asm.root.add(o);
  });
  exhibits.push({ id: 'aero', asm: wing.asm, root: wingRoot, at: 1, update: (t, f) => {
    fm.uniforms.uOpacity.value = Math.max(0, 1 - Math.abs(f - 1) * 2) * 0.8; fm.uniforms.uTime.value = t * 0.6;
    wing.asm.root.rotation.y = -0.5 + Math.sin(t * 0.25) * 0.06 + (f - 1) * 0.4;
  } });

  // 2 robotic arm
  const arm = buildArm(base);
  const armRoot = new THREE.Group(); armRoot.add(arm.asm.root); arm.asm.root.scale.setScalar(0.85); arm.asm.root.position.set(-0.5, -0.75, 0); arm.asm.root.rotation.y = 0.5;
  exhibits.push({ id: 'rover', asm: arm.asm, root: armRoot, at: 2, update: (t) => {
    arm.setJoints([0.4 + Math.sin(t * 0.5) * 0.5, -0.5 + Math.sin(t * 0.7) * 0.18, -1.2 + Math.sin(t * 0.6 + 1) * 0.25, -0.5, t * 0.3, 0.5 + 0.4 * Math.sin(t)]);
  } });

  // 3 gear train
  const gb = buildGearbox(base, false);
  const gbRoot = new THREE.Group(); gbRoot.add(gb.asm.root); gb.asm.root.scale.setScalar(3.2); gb.asm.root.rotation.set(0.35, -0.6, 0);
  exhibits.push({ id: 'motorsport', asm: gb.asm, root: gbRoot, at: 3, update: (t) => gb.turn(t * 2.2) });

  // 4 gripper
  const gr = buildGripper(base);
  const grRoot = new THREE.Group(); grRoot.add(gr.asm.root); gr.asm.root.add(gr.object); gr.asm.root.position.y = -0.2; gr.asm.root.rotation.y = 0.5;
  exhibits.push({ id: 'gripper', asm: gr.asm, root: grRoot, at: 4, update: (t) => { gr.setGrip(Math.sin(t * 0.9) * 0.5 + 0.5 > 0.5 ? 1 : 0.1); gr.setRotation(Math.sin(t * 0.3) * 0.4); } });

  // 5 engine
  const en = buildEngine(base);
  const enRoot = new THREE.Group(); enRoot.add(en.asm.root); en.asm.root.position.y = -0.6; en.asm.root.rotation.y = 0.65; en.asm.root.scale.setScalar(1.05);
  exhibits.push({ id: 'engine', asm: en.asm, root: enRoot, at: 5, update: (t) => en.setAngle(t * 2.4) });

  // 6 building services
  const bd = buildBuilding(base);
  const bdRoot = new THREE.Group(); bdRoot.add(bd.asm.root); bd.asm.root.scale.setScalar(0.5); bd.asm.root.position.y = -0.85; bd.asm.root.rotation.y = -0.6;
  bd.clash.marker.visible = false;
  exhibits.push({ id: 'bim', asm: bd.asm, root: bdRoot, at: 6, update: () => undefined });

  exhibits.forEach((e, i) => { place(e.root, i + 1); scene.add(e.root); e.asm.setMode('solid'); });
  wingRoot.position.x = SPACING * 0.75; // the wing is shared by the hero and the aero chapter

  // Camera rail: one station per chapter, the hero looks at the wing from further away.
  const rail = CHAPTERS.map((c, i) => {
    if (c.id === 'intro') return { pos: new THREE.Vector3(SPACING * 0.75 + 0.9, 3.9, 9.2), look: new THREE.Vector3(SPACING * 0.75 - 0.5, -0.2, 0.3) };
    if (c.id === 'index') return { pos: new THREE.Vector3(SPACING * 3.7, 9, 34), look: new THREE.Vector3(SPACING * 3.7, 0, 0) };
    const x = i * SPACING;
    const side = i % 2 === 0 ? 1 : -1;
    const lookX = c.id === 'aero' ? SPACING * 0.75 + 0.3 : x;
    if (c.id === 'aero') return { pos: new THREE.Vector3(lookX - 0.8, 1.2, 6.4), look: new THREE.Vector3(lookX + 0.1, -0.05, 0.2) };
    return { pos: new THREE.Vector3(lookX + side * 1.2 - 0.6, 1.5 + (i % 3) * 0.3, 8.6), look: new THREE.Vector3(lookX + 0.25, 0.05, 0) };
  });
  const posCurve = new THREE.CatmullRomCurve3(rail.map((r) => r.pos), false, 'centripetal');
  const lookCurve = new THREE.CatmullRomCurve3(rail.map((r) => r.look), false, 'centripetal');

  const paper = new THREE.Color(base.paper), ink = new THREE.Color(base.ink), accent = new THREE.Color(base.accent);
  const tmpP = new THREE.Color(), tmpI = new THREE.Color(), tmpA = new THREE.Color();

  let progress = 0; // 0..CHAPTERS.length-1, set by scroll
  let shown = 0;
  let introDraw = stage.reduced ? 1 : 0;

  stage.onFrame(({ t, dt }) => {
    shown += (progress - shown) * (stage.reduced ? 1 : 1 - Math.pow(0.0008, dt));
    const u = shown / (CHAPTERS.length - 1);
    const p = posCurve.getPoint(Math.min(1, Math.max(0, u)));
    const l = lookCurve.getPoint(Math.min(1, Math.max(0, u)));
    camera.position.copy(p).add(new THREE.Vector3(stage.pointer.x * 0.25, stage.pointer.y * 0.15, 0));
    camera.lookAt(l);

    // colour of the environment we are in, blended between neighbours
    const i0 = Math.floor(shown), i1 = Math.min(CHAPTERS.length - 1, i0 + 1), k = shown - i0;
    const a = PALETTES[CHAPTERS[Math.max(0, i0)].palette], b = PALETTES[CHAPTERS[i1].palette];
    paper.copy(tmpP.set(a.paper).lerp(new THREE.Color(b.paper), k));
    ink.copy(tmpI.set(a.ink).lerp(new THREE.Color(b.ink), k));
    accent.copy(tmpA.set(a.accent).lerp(new THREE.Color(b.accent), k));

    introDraw = Math.min(1, introDraw + dt * 0.45);
    exhibits.forEach((e) => {
      const d = shown - e.at;
      const dist = e.id === 'aero' ? (shown < 1 ? 0 : Math.abs(d)) : Math.abs(d);
      const visible = dist < 1.05 || shown > CHAPTERS.length - 1.6;
      e.root.visible = visible;
      if (!visible) return;
      const focus = shown > CHAPTERS.length - 1.6 ? 0.25 : Math.min(1, dist);
      // far: exploded line drawing; near: assembled solid
      const explode = THREE.MathUtils.smoothstep(focus, 0.15, 0.95) * 1.1;
      const solid = 1 - THREE.MathUtils.smoothstep(focus, 0.2, 0.7);
      e.asm.setInk(paper, ink, accent);
      e.update(stage.reduced ? 0 : t, shown);
      e.asm.setExplode(explode);
      const draw = e.id === 'aero' && shown < 0.5 ? introDraw : 1 - THREE.MathUtils.smoothstep(focus, 0.45, 0.95);
      e.asm.draw(draw);
      const fill = e.id === 'aero' && shown < 0.6 ? THREE.MathUtils.smoothstep(introDraw, 0.55, 1) * (0.25 + shown * 1.25) : solid;
      e.asm.fill(Math.min(1, fill));
      e.root.rotation.y = (e.id === 'aero' ? 0 : -d * 0.5) + stage.pointer.x * 0.06;
    });
  });

  const resizeHero = () => stage.invalidate();
  window.addEventListener('resize', resizeHero);
  stage.start();
  return {
    stage,
    setProgress: (v: number) => { progress = v; stage.invalidate(); },
    dispose: () => { window.removeEventListener('resize', resizeHero); stage.dispose(); },
    neutral,
  };
}
