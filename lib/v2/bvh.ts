/**
 * Bounding-volume trees for picking (three-mesh-bvh). Built in idle time, one mesh per slot,
 * so a click or hover ray tests a few dozen triangles instead of every triangle of the model.
 * Meshes whose geometry is rebuilt while running (the gripper fingers) keep the plain test,
 * because a tree built once would go stale.
 */
import * as THREE from 'three';
import { computeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';

type Geo = THREE.BufferGeometry & { boundsTree?: unknown; computeBoundsTree?: typeof computeBoundsTree };
let patched = false;
const idle = (fn: () => void) => ((window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 30)))(fn, { timeout: 1500 });

/** Returns a cancel function: call it when the scene is disposed so queued builds stop. */
export function accelerate(list: THREE.Object3D[]) {
  if (!patched) { (THREE.BufferGeometry.prototype as Geo).computeBoundsTree = computeBoundsTree; patched = true; }
  const meshes: THREE.Mesh[] = [];
  list.forEach((o) => o.traverse((m) => {
    const mesh = m as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry?.attributes.position) return;
    if (/^finger/.test((mesh.userData.part as { id?: string } | undefined)?.id ?? '')) return;
    if (mesh.geometry.attributes.position.count < 600) return;
    meshes.push(mesh);
  }));
  let stopped = false;
  const next = () => {
    if (stopped) return;
    const m = meshes.shift(); if (!m) return;
    const g = m.geometry as Geo;
    if (!g.boundsTree) { try { g.computeBoundsTree!({ indirect: true }); m.raycast = acceleratedRaycast; } catch { /* keep the plain test */ } }
    else m.raycast = acceleratedRaycast;
    idle(next);
  };
  idle(next);
  return () => { stopped = true; meshes.length = 0; };
}
