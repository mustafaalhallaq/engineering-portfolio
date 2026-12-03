/**
 * The "drawing office" look: every model is rendered as a technical illustration.
 * Flat tonal bands with pen hatching in the shadows, an ink silhouette and crisp
 * feature edges. The same parts can switch to a line drawing, an FE-style mesh, or
 * a scalar field with a legend.
 */
import * as THREE from 'three';

export interface Palette {
  paper: string;
  ink: string;
  accent: string;
  /** Hatch strength, 0 to 1 */
  hatch?: number;
}

export const PALETTES: Record<string, Palette> = {
  bone: { paper: '#ebe7de', ink: '#16171a', accent: '#e0401c', hatch: 0.9 },
  graphite: { paper: '#131417', ink: '#e9e5db', accent: '#ff5a2a', hatch: 0.75 },
  oxide: { paper: '#a8442a', ink: '#16110f', accent: '#f2e9dc', hatch: 0.8 },
  night: { paper: '#0b0e12', ink: '#dfe5ea', accent: '#ff5a2a', hatch: 0.6 },
  blueprint: { paper: '#0c1a2c', ink: '#d6e6f6', accent: '#ff6a3a', hatch: 0.55 },
};

import { exhibitMaterial, edgeMaterial, ExhibitMaterial, EdgeMaterial, Finish } from './look';
export type { Finish } from './look';

export interface InkOptions {
  base?: string | THREE.Color;
  palette: Palette;
  opacity?: number;
  rim?: number;
  hatch?: number;
  finish?: Finish;
}

export type InkMaterial = ExhibitMaterial;

/** Picks a plausible finish from a colour when a scene does not name one. */
function guessFinish(base?: string | THREE.Color): Finish {
  if (!base) return 'satin';
  const c = new THREE.Color(base); const hsl = { h: 0, s: 0, l: 0 }; c.getHSL(hsl);
  if (hsl.s < 0.12 && hsl.l < 0.45) return 'anodised';
  if (hsl.s < 0.12) return 'polymer';
  if (hsl.s > 0.5 && (hsl.h < 0.05 || hsl.h > 0.95)) return 'paint';
  return 'satin';
}

export function inkMaterial(o: InkOptions): InkMaterial {
  const p = o.palette;
  return exhibitMaterial({ base: o.base ?? p.paper, paper: p.paper, ink: p.ink, accent: p.accent, opacity: o.opacity, hatch: o.hatch ?? p.hatch, rim: o.rim, finish: o.finish ?? guessFinish(o.base) });
}

export type ViewMode = 'solid' | 'line' | 'mesh' | 'field';

/** One selectable component of an assembly. */
export class Part {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh;
  readonly edges: THREE.LineSegments;
  wire?: THREE.LineSegments;
  readonly material!: InkMaterial;
  readonly edgeMaterial: EdgeMaterial;
  readonly rest = new THREE.Vector3();
  private tiny = false;
  /** Direction and distance the part travels when the assembly is exploded. */
  explode = new THREE.Vector3();
  id: string;
  label: string;
  private edgeCount: number;

  constructor(id: string, label: string, geometry: THREE.BufferGeometry, mat: InkMaterial, opts: { edgeAngle?: number; edgeOpacity?: number; edges?: THREE.BufferGeometry } = {}) {
    this.id = id; this.label = label;
    (this as { material: InkMaterial }).material = mat;
    this.mesh = new THREE.Mesh(geometry, mat);
    this.mesh.userData.part = this;
    // a precomputed (indexed) edge set skips the costly EdgesGeometry pass on large meshes
    const eg = opts.edges ?? new THREE.EdgesGeometry(geometry, opts.edgeAngle ?? 28);
    this.edgeCount = eg.index ? eg.index.count : eg.attributes.position.count;
    this.edgeMaterial = edgeMaterial(mat.uniforms.uInk.value, opts.edgeOpacity ?? 0.9);
    // parts smaller than a few centimetres in scene units (screws, LEDs, pins) cast shadows too
    // small to see, so they skip the shadow pass: fewer draws on integrated graphics
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    this.tiny = (geometry.boundingSphere?.radius ?? 1) < 0.03;
    this.mesh.castShadow = !this.tiny; this.mesh.receiveShadow = true;
    this.edges = new THREE.LineSegments(eg, this.edgeMaterial);
    this.group.add(this.mesh, this.edges);
    this.group.name = id;
  }

  setMode(mode: ViewMode, palette: Palette) {
    this.mesh.visible = mode === 'solid' || mode === 'field';
    this.material.uniforms.uField.value = mode === 'field' && this.mesh.geometry.getAttribute('scalar') ? 1 : 0;
    this.edgeMaterial.color.set(palette.ink);
    this.edgeMaterial.opacity = mode === 'line' ? 1 : mode === 'field' ? 0.35 : 0.9;
    this.edgeMaterial.uniforms.uDrawLocal.value = mode === 'line' || mode === 'mesh' ? 1 : 0;
    this.material.uniforms.uDrawLocal.value = mode === 'mesh' ? 1 : 0;
    if (mode === 'mesh') {
      if (!this.wire) {
        this.wire = new THREE.LineSegments(new THREE.WireframeGeometry(this.mesh.geometry), new THREE.LineBasicMaterial({ color: palette.ink, transparent: true, opacity: 0.32 }));
        this.group.add(this.wire);
      }
      this.wire.visible = true;
    } else if (this.wire) this.wire.visible = false;
  }

  /** Reveals the feature edges progressively, like a pen drawing them. 0 hides all, 1 shows all. */
  draw(k: number) {
    const n = Math.floor(Math.max(0, Math.min(1, k)) * this.edgeCount / 2) * 2;
    this.edges.geometry.setDrawRange(0, n);
  }

  /** Solid fill opacity, used when a wireframe becomes a solid. */
  fill(k: number) {
    const u = this.material.uniforms;
    u.uOpacity.value = k;
    this.material.transparent = k < 0.999 || this.material.finish === 'glass';
    this.mesh.castShadow = k > 0.6 && !this.tiny;
    this.material.depthWrite = k > 0.5;
    this.mesh.visible = k > 0.001;
  }

  /** Rebuilds the feature edges after the geometry has been deformed. */
  refreshEdges(angle = 28) {
    const old = this.edges.geometry;
    this.edges.geometry = new THREE.EdgesGeometry(this.mesh.geometry, angle);
    this.edgeCount = this.edges.geometry.attributes.position.count;
    old.dispose();
  }

  highlight(on: number) { this.material.uniforms.uHighlight.value = on; }

  /** Swaps the surface finish (and optionally colour), keeping every uniform's current value. */
  setFinish(finish: Finish, base?: string) {
    const old = this.material;
    const m = exhibitMaterial({ base: base ?? old.uniforms.uBase.value, paper: old.uniforms.uPaper.value, ink: old.uniforms.uInk.value, accent: old.uniforms.uAccent.value, finish, opacity: old.uniforms.uOpacity.value, hatch: old.uniforms.uHatch.value, rim: old.uniforms.uRim.value });
    for (const k of Object.keys(old.uniforms) as (keyof typeof old.uniforms)[]) {
      if (k === 'uBase' && base) continue;
      if (k === 'uGrain') continue;
      const v = old.uniforms[k].value as unknown;
      (m.uniforms[k] as THREE.IUniform).value = v instanceof THREE.Color ? v.clone() : v;
    }
    m.transparent = old.transparent || finish === 'glass'; m.depthWrite = old.depthWrite;
    (this as { material: InkMaterial }).material = m;
    this.mesh.material = m;
    old.dispose();
  }

  setExplode(k: number) {
    this.group.position.copy(this.rest).addScaledVector(this.explode, k);
  }
}

/** A named collection of parts with explode, mode and highlight controls. */
export class Assembly {
  readonly root = new THREE.Group();
  readonly parts: Part[] = [];
  palette: Palette;
  mode: ViewMode = 'solid';
  constructor(palette: Palette) { this.palette = palette; }

  material(base?: string, extra: Partial<InkOptions> = {}) {
    return inkMaterial({ palette: this.palette, base, ...extra });
  }

  add(id: string, label: string, geometry: THREE.BufferGeometry, opts: { base?: string; at?: THREE.Vector3; explode?: THREE.Vector3; parent?: THREE.Object3D; opacity?: number; edgeAngle?: number; hatch?: number; finish?: Finish; edges?: THREE.BufferGeometry } = {}) {
    const part = new Part(id, label, geometry, this.material(opts.base, { opacity: opts.opacity, hatch: opts.hatch, finish: opts.finish }), { edgeAngle: opts.edgeAngle, edges: opts.edges });
    if (opts.at) { part.rest.copy(opts.at); part.group.position.copy(opts.at); }
    if (opts.explode) part.explode.copy(opts.explode);
    (opts.parent ?? this.root).add(part.group);
    this.parts.push(part);
    return part;
  }

  setMode(mode: ViewMode) { this.mode = mode; this.parts.forEach((p) => p.setMode(mode, this.palette)); }
  setExplode(k: number) { this.parts.forEach((p) => p.setExplode(k)); }
  draw(k: number) { this.parts.forEach((p) => p.draw(k)); }
  fill(k: number) { this.parts.forEach((p) => p.fill(k)); }
  /** Recolours paper and ink on every part, for chapter transitions. */
  setInk(paper: THREE.Color, ink: THREE.Color, accent?: THREE.Color) {
    this.parts.forEach((p) => {
      p.material.uniforms.uPaper.value.copy(paper);
      p.material.uniforms.uInk.value.copy(ink);
      if (accent) p.material.uniforms.uAccent.value.copy(accent);
      p.edgeMaterial.color.copy(ink);
    });
  }
  find(id: string) { return this.parts.find((p) => p.id === id); }
  /**
   * Applies finishes by part id prefix, e.g. { 'gear': ['pla', '#e8e4da'], 'shaft': ['steel'] }.
   * Longest matching prefix wins; '*' sets the default for everything else.
   */
  finishes(map: Record<string, [Finish, string?]>) {
    const keys = Object.keys(map).filter((k) => k !== '*').sort((a, b) => b.length - a.length);
    this.parts.forEach((p) => {
      const k = keys.find((key) => p.id.startsWith(key));
      const f = k ? map[k] : map['*'];
      if (f) p.setFinish(f[0], f[1]);
    });
  }
  highlight(id: string | null) { this.parts.forEach((p) => p.highlight(p.id === id ? 1 : 0)); }
  meshes() { return this.parts.map((p) => p.mesh); }
}

/** Smooth step used for scroll choreography. */
export const ease = {
  inOut: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t: number) => 1 - Math.pow(1 - t, 3),
  clamp: (t: number) => Math.max(0, Math.min(1, t)),
  range: (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a))),
};
