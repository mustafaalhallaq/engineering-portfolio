/**
 * Offline ambient occlusion for the parametric exhibits, baked in Blender (Cycles, 128 samples)
 * by scripts/blender/render-all.sh and stored as one byte per vertex in public/models/v5/ao-<name>.bin,
 * with an index (ao-<name>.json) listing each part's id, vertex count and offset.
 *
 * A file is only applied to a mesh whose part id and vertex count both match the index, so a
 * model that has changed since the bake simply keeps (or falls back to) the runtime voxel bake in
 * bake-ao.ts. It costs one small download per exhibit and nothing per frame.
 */
import * as THREE from 'three';
import { withBase } from '../media';

interface Entry { key: string; id: string; vertexCount: number; offset: number }
interface Index { vertices: number; parts: Entry[] }

const index = new Map<string, Promise<Index | null>>();
const bins = new Map<string, Promise<Uint8Array | null>>();
const getIndex = (name: string) => {
  if (!index.has(name)) index.set(name, fetch(withBase(`/models/v5/ao-${name}.json`)).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return index.get(name)!;
};
const getBin = (name: string) => {
  if (!bins.has(name)) bins.set(name, fetch(withBase(`/models/v5/ao-${name}.bin`)).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? new Uint8Array(b) : null)).catch(() => null));
  return bins.get(name)!;
};

/** Every exhibit bake, for pages that do not know which exhibit they show. */
export const AO_FILES = ['wing-report', 'wing', 'car', 'gearbox', 'engine', 'arm', 'gripper', 'building', 'building-basement'];

/** Meshes that carry an exhibit material and belong to a Part, keyed by part id. */
function partMeshes(root: THREE.Object3D) {
  const out = new Map<string, THREE.Mesh>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry?.attributes.position) return;
    const mat = m.material as THREE.Material & { uniforms?: Record<string, unknown> };
    if (!mat || Array.isArray(mat) || !mat.uniforms || !('uBase' in mat.uniforms)) return;
    const id = (m.userData.part as { id?: string } | undefined)?.id;
    if (id && !out.has(id)) out.set(id, m);
  });
  return out;
}

/**
 * Applies the best-matching offline bake among `candidates` to the meshes under `root`.
 * Resolves with the meshes that received it (empty when no file matches well enough).
 * `skip` leaves out meshes whose geometry is rebuilt at runtime (the gripper fingers: a rebuilt
 * geometry would lose the attribute while the material still expects it). `strength` scales the raw Cycles occlusion, which is darker than the voxel bake.
 * `ready`, when given, is awaited after the download and before any material changes.
 */
export async function applyBakedAO(root: THREE.Object3D, candidates: string[], skip?: (m: THREE.Mesh) => boolean, strength = 0.85, ready?: () => Promise<void>): Promise<Set<THREE.Mesh>> {
  const done = new Set<THREE.Mesh>();
  let live = partMeshes(root);
  if (!live.size) return done;
  const heads = await Promise.all(candidates.map(getIndex));
  let best = -1, bestHits = 0;
  heads.forEach((h, i) => {
    if (!h) return;
    const own = h.parts.filter((e) => !e.key.startsWith('~'));
    const hits = own.filter((e) => live.get(e.key)?.geometry.attributes.position.count === e.vertexCount).length;
    // most of the file's parts must be present unchanged, or it belongs to another exhibit or an older model
    if (own.length && hits >= own.length * 0.8 && hits > bestHits) { best = i; bestHits = hits; }
  });
  if (best < 0) return done;
  const bin = await getBin(candidates[best]);
  if (!bin || bin.length !== heads[best]!.vertices) return done;
  // downloaded; the shader change itself can wait for a quiet moment (the meshes are looked up again after it)
  if (ready) { await ready(); live = partMeshes(root); }
  for (const e of heads[best]!.parts) {
    const m = live.get(e.key);
    if (!m || m.geometry.attributes.position.count !== e.vertexCount || m.geometry.attributes.aAo || skip?.(m)) continue;
    const ao = new Float32Array(e.vertexCount);
    for (let i = 0; i < e.vertexCount; i++) ao[i] = 1 - (1 - bin[e.offset + i] / 255) * strength;
    m.geometry.setAttribute('aAo', new THREE.BufferAttribute(ao, 1));
    const mat = m.material as THREE.Material & { defines?: Record<string, string> };
    mat.defines = { ...(mat.defines ?? {}), BAKED_AO: '' };
    mat.needsUpdate = true;
    done.add(m);
  }
  return done;
}
