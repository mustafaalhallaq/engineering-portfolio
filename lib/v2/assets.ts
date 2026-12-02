/**
 * On-demand exhibit assets. Models are glTF binaries compressed with meshopt and are
 * only fetched when the environment that shows them is opened, so the home page and
 * other projects never download them. Results are cached per URL for the session.
 */
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * True only on a private local build (NEXT_PUBLIC_PRIVATE_PREVIEW=1) that has the
 * private assets copied in by scripts/build-private.mjs. Public builds never contain or request them.
 */
export const PRIVATE_PREVIEW = process.env.NEXT_PUBLIC_PRIVATE_PREVIEW === '1';

const cache = new Map<string, Promise<GLTF>>();
let loader: GLTFLoader | null = null;

export function assetUrl(path: string) {
  const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/$/, '');
  return `${base}/models/${path}`;
}

export function loadModel(path: string, onProgress?: (k: number) => void): Promise<GLTF> {
  const url = assetUrl(path);
  let p = cache.get(url);
  if (!p) {
    if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
    const l = loader;
    p = new Promise<GLTF>((res, rej) => l.load(url, res, (e) => { if (e.total) onProgress?.(e.loaded / e.total); }, rej));
    cache.set(url, p);
    p.catch(() => cache.delete(url));
  }
  return p;
}

/** Hands back one merged-ready geometry list from a loaded model, in world space. */
export function meshesOf(gltf: GLTF) {
  const out: { name: string; geometry: THREE.BufferGeometry }[] = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    out.push({ name: m.name || m.parent?.name || 'part', geometry: g });
  });
  return out;
}
