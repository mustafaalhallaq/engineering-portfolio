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
  night: { paper: '#0f1216', ink: '#dfe5ea', accent: '#ff5a2a', hatch: 0.6 },
};

const vert = /* glsl */ `
attribute float scalar;
varying vec3 vN;
varying vec3 vView;
varying vec3 vWorld;
varying float vS;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vec4 mv = viewMatrix * wp;
  vView = -mv.xyz;
  vN = normalize(normalMatrix * normal);
  vS = scalar;
  gl_Position = projectionMatrix * mv;
}`;

const frag = /* glsl */ `
uniform vec3 uBase;
uniform vec3 uPaper;
uniform vec3 uInk;
uniform float uHatch;
uniform float uField;
uniform float uOpacity;
uniform float uSpacing;
uniform float uClipY;
uniform float uLayerH;
uniform float uLayers;
uniform float uRim;
uniform float uHighlight;
uniform vec3 uAccent;
varying vec3 vN;
varying vec3 vView;
varying vec3 vWorld;
varying float vS;

vec3 fieldColour(float s) {
  s = clamp(s, 0.0, 1.0);
  // Banded blue to red, the convention engineers read in ANSYS and SolidWorks plots.
  s = floor(s * 11.0) / 10.0;
  vec3 a = vec3(0.05, 0.15, 0.75);
  vec3 b = vec3(0.0, 0.7, 0.95);
  vec3 c = vec3(0.2, 0.85, 0.25);
  vec3 d = vec3(1.0, 0.85, 0.05);
  vec3 e = vec3(0.92, 0.1, 0.05);
  if (s < 0.25) return mix(a, b, s / 0.25);
  if (s < 0.5) return mix(b, c, (s - 0.25) / 0.25);
  if (s < 0.75) return mix(c, d, (s - 0.5) / 0.25);
  return mix(d, e, (s - 0.75) / 0.25);
}

float hatchLine(vec2 p, float angle, float w) {
  float c = cos(angle), s = sin(angle);
  float v = p.x * c + p.y * s;
  float d = abs(fract(v) - 0.5);
  return 1.0 - smoothstep(w - 0.12, w + 0.12, d);
}

void main() {
  if (vWorld.y > uClipY) discard;
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(vView);
  vec3 L = normalize(vec3(0.45, 0.8, 0.55));
  float ndl = dot(n, L);
  float tone = clamp(ndl * 0.5 + 0.5, 0.0, 1.0);
  float band = floor(tone * 4.0 + 0.5) / 4.0;

  vec3 lit = mix(uBase * 0.62 + uPaper * 0.08, uBase, band);
  lit += pow(max(dot(reflect(-L, n), v), 0.0), 24.0) * 0.18;

  vec2 fc = gl_FragCoord.xy / uSpacing;
  float h = 0.0;
  h += hatchLine(fc, 0.785, 0.5 * clamp((0.5 - tone) * 1.5, 0.0, 0.45));
  h += hatchLine(fc, -0.785, 0.5 * clamp((0.3 - tone) * 1.8, 0.0, 0.45));
  h = clamp(h, 0.0, 1.0) * uHatch;

  vec3 col = mix(lit, uInk, h * 0.85);

  if (uField > 0.5) {
    vec3 f = fieldColour(vS);
    col = mix(col, f * (0.72 + 0.28 * band), 0.92);
  }
  if (uLayers > 0.5) {
    float l = abs(fract(vWorld.y / uLayerH) - 0.5);
    col = mix(col, uInk, (1.0 - smoothstep(0.08, 0.18, l)) * 0.35);
  }

  float fres = 1.0 - abs(dot(n, v));
  col = mix(col, uInk, smoothstep(0.78, 0.97, fres) * uRim);
  col = mix(col, uAccent, uHighlight * 0.55);
  gl_FragColor = vec4(col, uOpacity);
  #include <colorspace_fragment>
}`;

export interface InkOptions {
  base?: string | THREE.Color;
  palette: Palette;
  opacity?: number;
  rim?: number;
  hatch?: number;
}

export type InkMaterial = THREE.ShaderMaterial & {
  uniforms: Record<'uBase' | 'uPaper' | 'uInk' | 'uAccent' | 'uHatch' | 'uField' | 'uOpacity' | 'uSpacing' | 'uClipY' | 'uLayerH' | 'uLayers' | 'uRim' | 'uHighlight', THREE.IUniform>;
};

export function inkMaterial(o: InkOptions): InkMaterial {
  const p = o.palette;
  const m = new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    transparent: (o.opacity ?? 1) < 1,
    side: THREE.DoubleSide,
    uniforms: {
      uBase: { value: new THREE.Color(o.base ?? p.paper) },
      uPaper: { value: new THREE.Color(p.paper) },
      uInk: { value: new THREE.Color(p.ink) },
      uAccent: { value: new THREE.Color(p.accent) },
      uHatch: { value: o.hatch ?? p.hatch ?? 0.85 },
      uField: { value: 0 },
      uOpacity: { value: o.opacity ?? 1 },
      uSpacing: { value: 6 * Math.min(2, window.devicePixelRatio || 1) },
      uClipY: { value: 1e6 },
      uLayerH: { value: 0.01 },
      uLayers: { value: 0 },
      uRim: { value: o.rim ?? 1 },
      uHighlight: { value: 0 },
    },
  }) as InkMaterial;
  return m;
}

export type ViewMode = 'solid' | 'line' | 'mesh' | 'field';

/** One selectable component of an assembly. */
export class Part {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh;
  readonly edges: THREE.LineSegments;
  wire?: THREE.LineSegments;
  readonly material: InkMaterial;
  readonly edgeMaterial: THREE.LineBasicMaterial;
  readonly rest = new THREE.Vector3();
  /** Direction and distance the part travels when the assembly is exploded. */
  explode = new THREE.Vector3();
  id: string;
  label: string;
  private edgeCount: number;

  constructor(id: string, label: string, geometry: THREE.BufferGeometry, mat: InkMaterial, opts: { edgeAngle?: number; edgeOpacity?: number } = {}) {
    this.id = id; this.label = label;
    this.material = mat;
    this.mesh = new THREE.Mesh(geometry, mat);
    this.mesh.userData.part = this;
    const eg = new THREE.EdgesGeometry(geometry, opts.edgeAngle ?? 28);
    this.edgeCount = eg.attributes.position.count;
    this.edgeMaterial = new THREE.LineBasicMaterial({ color: mat.uniforms.uInk.value, transparent: true, opacity: opts.edgeOpacity ?? 0.9 });
    this.edges = new THREE.LineSegments(eg, this.edgeMaterial);
    this.group.add(this.mesh, this.edges);
    this.group.name = id;
  }

  setMode(mode: ViewMode, palette: Palette) {
    this.mesh.visible = mode === 'solid' || mode === 'field';
    this.material.uniforms.uField.value = mode === 'field' && this.mesh.geometry.getAttribute('scalar') ? 1 : 0;
    this.edgeMaterial.color.set(palette.ink);
    this.edgeMaterial.opacity = mode === 'line' ? 1 : mode === 'field' ? 0.35 : 0.9;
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
    this.material.transparent = k < 0.999;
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

  add(id: string, label: string, geometry: THREE.BufferGeometry, opts: { base?: string; at?: THREE.Vector3; explode?: THREE.Vector3; parent?: THREE.Object3D; opacity?: number; edgeAngle?: number; hatch?: number } = {}) {
    const part = new Part(id, label, geometry, this.material(opts.base, { opacity: opts.opacity, hatch: opts.hatch }), { edgeAngle: opts.edgeAngle });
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
