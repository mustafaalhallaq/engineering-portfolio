/**
 * Results from the report's ANSYS project, read in the browser.
 *
 * The files in public/models/uav-report-*.bin were extracted read-only from
 * `UAV Simulation.wbpj` (MAPDL result files and the Mechanical input deck). They hold the
 * outer skin of the structural mesh and the solver's own nodal results on it:
 * imported Fluent pressure, static deformation and von Mises stress, ten mode shapes,
 * six harmonic responses and five buckling shapes. Nothing here is computed in the
 * browser except interpolation for display and the animation phase.
 *
 * Format 'UFEA': 4 byte magic, uint32 header length, JSON header, then 4 byte aligned arrays.
 * Solver frame: x spanwise, y up, z chordwise with the nose at +z. The site frame used by
 * the other wing views is x chordwise (nose at -0.22 m), y up, z spanwise.
 */
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assetUrl } from './assets';

export interface FeaArray {
  offset: number; length: number; dtype: 'float32' | 'int16' | 'uint16' | 'uint32'; shape: number[];
  scale?: number; freq?: number; factor?: number; units?: string; note?: string;
}
export interface FeaHeader {
  format: string; source: string; units: string;
  arrays: Record<string, FeaArray>;
  extra: {
    centre_x: number;
    section: { station_m: number; chord_mm: number; points_zy: [number, number][] };
    anchors: Record<string, [number, number, number]>;
    geometry: Record<string, number | string>;
    material?: Record<string, number | string> | string;
  };
  freqs?: number[]; harm_freqs?: number[]; buck?: number[];
  solver_max?: { static_u_m: number; static_vm_pa: number };
}
export interface FeaFile {
  header: FeaHeader;
  has: (name: string) => boolean;
  /** Values in SI units, decoded from int16 where the file stores them that way. */
  get: (name: string) => Float32Array;
  indices: (name: string) => Uint16Array | Uint32Array;
}

const cache = new Map<string, Promise<FeaFile>>();

export function loadFea(path: string): Promise<FeaFile> {
  const url = assetUrl(path);
  let p = cache.get(url);
  if (!p) {
    p = fetch(url).then((r) => { if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.arrayBuffer(); }).then(parse);
    cache.set(url, p);
    p.catch(() => cache.delete(url));
  }
  return p;
}

function parse(buf: ArrayBuffer): FeaFile {
  const magic = new TextDecoder().decode(new Uint8Array(buf, 0, 4));
  if (magic !== 'UFEA') throw new Error('not a UFEA file');
  const n = new DataView(buf).getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))) as FeaHeader;
  const body = 8 + n;
  const decoded = new Map<string, Float32Array>();
  const raw = (a: FeaArray) => {
    const o = body + a.offset;
    if (a.dtype === 'float32') return new Float32Array(buf, o, a.length);
    if (a.dtype === 'int16') return new Int16Array(buf, o, a.length);
    if (a.dtype === 'uint16') return new Uint16Array(buf, o, a.length);
    return new Uint32Array(buf, o, a.length);
  };
  return {
    header,
    has: (name) => name in header.arrays,
    get: (name) => {
      let v = decoded.get(name);
      if (v) return v;
      const a = header.arrays[name];
      if (!a) throw new Error(`missing array ${name}`);
      const r = raw(a);
      if (a.dtype === 'float32') v = r as Float32Array;
      else {
        const k = (a.scale ?? 1) / 32767;
        v = new Float32Array(r.length);
        for (let i = 0; i < r.length; i++) v[i] = r[i] * k;
      }
      decoded.set(name, v);
      return v;
    },
    indices: (name) => raw(header.arrays[name]) as Uint16Array | Uint32Array,
  };
}

/** Solver point to site frame. */
export function toSite(cx: number, x: number, y: number, z: number, out = new THREE.Vector3()) {
  return out.set(-z - 0.025, y, x - cx);
}
/** Solver vector field (n x 3) to the site frame, in place on a copy. */
function vecToSite(v: Float32Array) {
  const o = new Float32Array(v.length);
  for (let i = 0; i < v.length; i += 3) { o[i] = -v[i + 2]; o[i + 1] = v[i + 1]; o[i + 2] = v[i]; }
  return o;
}

/**
 * The report wing as a renderable surface. The mesh is expanded with creased normals so
 * the sharp trailing edge and winglet joins stay crisp, and `map` takes each drawn vertex
 * back to its solver node, so nodal results can be applied without resampling.
 */
export class ReportWing {
  readonly file: FeaFile;
  readonly nodes: number;
  /** Nodal positions in the site frame (m) */
  readonly base: Float32Array;
  readonly geometry: THREE.BufferGeometry;
  /** Moving nodal positions shared by the feature edges and the element edges */
  readonly nodePos: THREE.BufferAttribute;
  readonly featureEdges: THREE.BufferGeometry;
  readonly elementEdges: THREE.BufferGeometry | null;
  readonly anchors: Record<string, THREE.Vector3> = {};
  readonly section: THREE.Vector3[];
  readonly sectionZ: number;
  private map: Uint32Array;
  private vectors = new Map<string, Float32Array>();
  private scalar: THREE.BufferAttribute;

  constructor(file: FeaFile) {
    this.file = file;
    const h = file.header, cx = h.extra.centre_x;
    const P = file.get('position');
    this.nodes = P.length / 3;
    this.base = new Float32Array(P.length);
    const v = new THREE.Vector3();
    for (let i = 0; i < this.nodes; i++) {
      toSite(cx, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], v);
      this.base[i * 3] = v.x; this.base[i * 3 + 1] = v.y; this.base[i * 3 + 2] = v.z;
    }
    const idx = file.indices('index');
    const indexed = new THREE.BufferGeometry();
    indexed.setAttribute('position', new THREE.BufferAttribute(this.base.slice(), 3));
    indexed.setIndex(new THREE.BufferAttribute(idx instanceof Uint16Array ? new Uint16Array(idx) : new Uint32Array(idx), 1));
    this.geometry = toCreasedNormals(indexed, THREE.MathUtils.degToRad(32));
    this.map = new Uint32Array(idx.length);
    for (let i = 0; i < idx.length; i++) this.map[i] = idx[i];
    this.scalar = new THREE.BufferAttribute(new Float32Array(this.map.length), 1);
    this.geometry.setAttribute('scalar', this.scalar);
    this.geometry.computeBoundingSphere();
    // keep the culling sphere generous so exaggerated shapes never pop out of view
    this.geometry.boundingSphere!.radius *= 1.25;

    this.nodePos = new THREE.BufferAttribute(this.base.slice(), 3);
    this.nodePos.setUsage(THREE.DynamicDrawUsage);
    this.featureEdges = new THREE.BufferGeometry();
    this.featureEdges.setAttribute('position', this.nodePos);
    this.featureEdges.setIndex(featureEdges(this.base, idx, 30));
    if (file.has('edges')) {
      this.elementEdges = new THREE.BufferGeometry();
      this.elementEdges.setAttribute('position', this.nodePos);
      const e = file.indices('edges');
      this.elementEdges.setIndex(new THREE.BufferAttribute(e instanceof Uint16Array ? new Uint16Array(e) : new Uint32Array(e), 1));
    } else this.elementEdges = null;

    for (const [k, a] of Object.entries(h.extra.anchors ?? {})) this.anchors[k] = toSite(cx, a[0], a[1], a[2]);
    // the real root section, cut from the mesh at the station given in the file
    this.sectionZ = -h.extra.section.station_m;
    this.section = h.extra.section.points_zy.map(([z, y]) => new THREE.Vector3(-z - 0.025, y, this.sectionZ));
  }

  /** A nodal vector field in the site frame. */
  vector(name: string) {
    let o = this.vectors.get(name);
    if (!o) { o = vecToSite(this.file.get(name)); this.vectors.set(name, o); }
    return o;
  }

  /** Largest nodal magnitude of a vector field. */
  maxMagnitude(v: Float32Array) {
    let m = 0;
    for (let i = 0; i < v.length; i += 3) m = Math.max(m, v[i] * v[i] + v[i + 1] * v[i + 1] + v[i + 2] * v[i + 2]);
    return Math.sqrt(m);
  }

  /** Nodal magnitude of one or two vector fields combined as sqrt(|a|^2 + |b|^2). */
  magnitude(a: Float32Array, b?: Float32Array) {
    const o = new Float32Array(this.nodes);
    for (let i = 0; i < this.nodes; i++) {
      const j = i * 3;
      let s = a[j] * a[j] + a[j + 1] * a[j + 1] + a[j + 2] * a[j + 2];
      if (b) s += b[j] * b[j] + b[j + 1] * b[j + 1] + b[j + 2] * b[j + 2];
      o[i] = Math.sqrt(s);
    }
    return o;
  }

  /** Colours the surface by nodal values mapped linearly from [min, max]. */
  setScalar(values: Float32Array, min: number, max: number) {
    const s = this.scalar.array as Float32Array, k = 1 / Math.max(1e-30, max - min);
    for (let i = 0; i < this.map.length; i++) s[i] = (values[this.map[i]] - min) * k;
    this.scalar.needsUpdate = true;
  }

  /** Moves the nodes to base + ka * a + kb * b (site frame, metres). Pass null to rest. */
  displace(a: Float32Array | null, ka = 0, b: Float32Array | null = null, kb = 0) {
    const np = this.nodePos.array as Float32Array, B = this.base;
    if (!a) np.set(B);
    else for (let i = 0; i < np.length; i++) np[i] = B[i] + ka * a[i] + (b ? kb * b[i] : 0);
    this.nodePos.needsUpdate = true;
    const pos = this.geometry.attributes.position as THREE.BufferAttribute;
    const p = pos.array as Float32Array, m = this.map;
    for (let i = 0; i < m.length; i++) { const j = m[i] * 3, o = i * 3; p[o] = np[j]; p[o + 1] = np[j + 1]; p[o + 2] = np[j + 2]; }
    pos.needsUpdate = true;
  }
}

/** Edges where the surface folds by more than `deg`, plus open boundaries, as node pairs. */
function featureEdges(P: Float32Array, idx: ArrayLike<number>, deg: number) {
  const n = P.length / 3, tris = idx.length / 3;
  const fn = new Float32Array(tris * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < tris; t++) {
    a.fromArray(P, idx[t * 3] * 3); b.fromArray(P, idx[t * 3 + 1] * 3); c.fromArray(P, idx[t * 3 + 2] * 3);
    c.sub(b); b.sub(a); b.cross(c).normalize();
    fn[t * 3] = b.x; fn[t * 3 + 1] = b.y; fn[t * 3 + 2] = b.z;
  }
  const first = new Map<number, number>();
  const out: number[] = [];
  const cos = Math.cos(THREE.MathUtils.degToRad(deg));
  for (let t = 0; t < tris; t++) {
    for (let e = 0; e < 3; e++) {
      const i = idx[t * 3 + e], j = idx[t * 3 + ((e + 1) % 3)];
      const key = Math.min(i, j) * n + Math.max(i, j);
      const f = first.get(key);
      if (f === undefined) { first.set(key, t); continue; }
      first.delete(key);
      const d = fn[f * 3] * fn[t * 3] + fn[f * 3 + 1] * fn[t * 3 + 1] + fn[f * 3 + 2] * fn[t * 3 + 2];
      if (d < cos) out.push(i, j);
    }
  }
  first.forEach((_, key) => out.push(Math.floor(key / n), key % n));
  return new THREE.BufferAttribute(n < 65536 ? new Uint16Array(out) : new Uint32Array(out), 1);
}

/** The nine ANSYS legend colours, low to high, as CSS. */
export const ANSYS_BANDS = ['#0000ff', '#00b2ff', '#00ffff', '#00ffb2', '#00ff00', '#b2ff00', '#ffff00', '#ffb200', '#ff0000'];

/** Ten band boundaries from min to max, formatted to a sensible number of figures. */
export function bandTicks(min: number, max: number, digits = 4) {
  // one number of decimals for the whole scale, set by its largest value, as a printed legend would
  const top = Math.max(Math.abs(min), Math.abs(max)) || 1;
  const dp = Math.max(0, Math.min(6, digits - 1 - Math.floor(Math.log10(top))));
  return Array.from({ length: 10 }, (_, i) => (min + ((max - min) * i) / 9).toFixed(dp));
}
