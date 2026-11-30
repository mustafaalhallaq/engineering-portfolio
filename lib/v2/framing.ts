/**
 * Camera framing shared by the home assembly and the project environments. A model is
 * reduced to a few hundred points on its surface; the camera distance is then found
 * by bisection so that every point lands inside the free part of the screen.
 */
import * as THREE from 'three';

export interface Rect { top: number; right: number; bottom: number; left: number }

/** Up to ~120 points per mesh, in world space, from everything visible under obj. */
export function samplePoints(obj: THREE.Object3D, perMesh = 120): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  obj.updateWorldMatrix(true, true);
  obj.traverse((m) => {
    const mesh = m as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    const pos = mesh.geometry.attributes.position; if (!pos) return;
    const step = Math.max(1, Math.ceil(pos.count / perMesh));
    for (let i = 0; i < pos.count; i += step) out.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
  });
  return out;
}

const scratch = new THREE.PerspectiveCamera();
const v = new THREE.Vector3();

/**
 * Smallest distance from target along dir at which all points fall inside the window
 * (insets in CSS pixels from a w × h canvas). The projection, including any view offset,
 * is taken from `camera`, so call it after the offset for this framing is applied.
 */
export function fitPoints(camera: THREE.PerspectiveCamera, w: number, h: number, pts: THREE.Vector3[], target: THREE.Vector3, dir: THREE.Vector3, ins: Rect, margin = 16, scale = 1, centre?: THREE.Vector3) {
  scratch.copy(camera, false);
  const x0 = ins.left + margin, x1 = w - ins.right - margin, y0 = ins.top + margin, y1 = h - ins.bottom - margin;
  const c = centre ?? target;
  let size = 0;
  for (const p of pts) size = Math.max(size, p.distanceTo(c));
  size = Math.max(size * scale, 1e-3);
  const inside = (d: number) => {
    scratch.position.copy(target).addScaledVector(dir, d);
    scratch.lookAt(target);
    scratch.updateMatrixWorld();
    scratch.matrixWorldInverse.copy(scratch.matrixWorld).invert();
    for (const p of pts) {
      v.copy(p);
      if (scale !== 1) v.sub(c).multiplyScalar(scale).add(c);
      v.project(scratch);
      if (v.z > 1 || v.z < -1) return false;
      const px = (v.x * 0.5 + 0.5) * w, py = (-v.y * 0.5 + 0.5) * h;
      if (px < x0 || px > x1 || py < y0 || py > y1) return false;
    }
    return true;
  };
  let lo = size * 0.2, hi = size * 60;
  for (let i = 0; i < 28; i++) { const mid = (lo + hi) / 2; if (inside(mid)) hi = mid; else lo = mid; }
  return hi;
}

/** View offset that centres the free window: subject at the middle of what the insets leave. */
export function windowShift(w: number, h: number, ins: Rect) {
  const cx = ins.left + (w - ins.left - ins.right) / 2;
  const cy = ins.top + (h - ins.top - ins.bottom) / 2;
  return { x: cx - w / 2, y: cy - h / 2 };
}
