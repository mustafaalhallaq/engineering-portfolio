/**
 * Baked ambient occlusion for the parametric exhibits.
 *
 * Screen-space AO is the single largest visual difference between the integrated-GPU
 * tiers and ultra, and the most expensive pass. The exhibits are rigid parametric
 * models, so their crevice shading can be computed once, on the CPU, when they load: the
 * assembly is voxelised, a few short rays are marched from every vertex through the
 * voxel grid, and the open fraction is stored as a vertex attribute the material reads.
 * It costs nothing per frame afterwards and works on every tier except low.
 *
 * Parts whose geometry is rebuilt at runtime (the gripper fingers) are skipped.
 */
import * as THREE from 'three';

const DIRS = (() => {
  // a fixed cosine-weighted hemisphere set around +z, rotated onto each normal
  const out: THREE.Vector3[] = []; const n = 12, g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt((i + 0.5) / n), a = i * g;
    out.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - r * r)));
  }
  return out;
})();

export interface BakeOptions { resolution?: number; reach?: number; skip?: (m: THREE.Mesh) => boolean }

/** Bakes occlusion into every exhibit mesh under `root`. Returns the number of vertices baked. */
export function bakeAO(root: THREE.Object3D, o: BakeOptions = {}): number {
  root.updateWorldMatrix(true, true);
  const meshes: THREE.Mesh[] = [];
  root.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh || !m.visible || !m.geometry?.attributes.position || !m.geometry.attributes.normal) return;
    const mat = m.material as THREE.Material & { uniforms?: Record<string, unknown> };
    if (!mat || Array.isArray(mat) || !mat.uniforms || !('uBase' in mat.uniforms)) return; // exhibit materials only
    if (o.skip?.(m)) return;
    meshes.push(m);
  });
  if (!meshes.length) return 0;

  const box = new THREE.Box3();
  meshes.forEach((m) => box.expandByObject(m));
  const size = box.getSize(new THREE.Vector3());
  const N = o.resolution ?? 80;
  const v = Math.max(size.x, size.y, size.z) / N;
  const nx = Math.ceil(size.x / v) + 3, ny = Math.ceil(size.y / v) + 3, nz = Math.ceil(size.z / v) + 3;
  const ox = box.min.x - v, oy = box.min.y - v, oz = box.min.z - v;
  const grid = new Uint8Array(nx * ny * nz);
  const mark = (x: number, y: number, z: number) => {
    const i = Math.floor((x - ox) / v), j = Math.floor((y - oy) / v), k = Math.floor((z - oz) / v);
    if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) grid[i + nx * (j + ny * k)] = 1;
  };
  const occ = (x: number, y: number, z: number) => {
    const i = Math.floor((x - ox) / v), j = Math.floor((y - oy) / v), k = Math.floor((z - oz) / v);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return 0;
    return grid[i + nx * (j + ny * k)];
  };

  // voxelise: sample every triangle at half a voxel
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3();
  const worldPos = meshes.map((m) => {
    const pos = m.geometry.attributes.position as THREE.BufferAttribute;
    const w = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); w[i * 3] = p.x; w[i * 3 + 1] = p.y; w[i * 3 + 2] = p.z; }
    return w;
  });
  meshes.forEach((m, mi) => {
    const w = worldPos[mi], idx = m.geometry.index;
    const tri = idx ? idx.count / 3 : w.length / 9;
    for (let t = 0; t < tri; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.set(w[i0 * 3], w[i0 * 3 + 1], w[i0 * 3 + 2]); b.set(w[i1 * 3], w[i1 * 3 + 1], w[i1 * 3 + 2]); c.set(w[i2 * 3], w[i2 * 3 + 1], w[i2 * 3 + 2]);
      const n = Math.min(40, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / (v * 0.5)));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const u = i / n, s = j / n, r = 1 - u - s;
        mark(a.x * r + b.x * u + c.x * s, a.y * r + b.y * u + c.y * s, a.z * r + b.z * u + c.z * s);
      }
    }
  });

  // march rays from every vertex
  const reach = o.reach ?? 9; // voxels
  const nm = new THREE.Matrix3(), nrm = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), d = new THREE.Vector3();
  let baked = 0;
  meshes.forEach((m, mi) => {
    const g = m.geometry, w = worldPos[mi], nor = g.attributes.normal as THREE.BufferAttribute;
    nm.getNormalMatrix(m.matrixWorld);
    const ao = new Float32Array(nor.count);
    for (let i = 0; i < nor.count; i++) {
      nrm.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      t1.set(Math.abs(nrm.x) < 0.9 ? 1 : 0, Math.abs(nrm.x) < 0.9 ? 0 : 1, 0).cross(nrm).normalize(); t2.crossVectors(nrm, t1);
      const px = w[i * 3] + nrm.x * v * 1.6, py = w[i * 3 + 1] + nrm.y * v * 1.6, pz = w[i * 3 + 2] + nrm.z * v * 1.6;
      let shade = 0;
      for (const q of DIRS) {
        d.copy(t1).multiplyScalar(q.x).addScaledVector(t2, q.y).addScaledVector(nrm, q.z);
        for (let s = 1; s <= reach; s++) {
          if (occ(px + d.x * v * s, py + d.y * v * s, pz + d.z * v * s)) { shade += 1 - (s - 1) / reach; break; }
        }
      }
      ao[i] = 1 - Math.min(1, shade / DIRS.length) * 0.85;
    }
    g.setAttribute('aAo', new THREE.BufferAttribute(ao, 1));
    const mat = m.material as THREE.Material & { defines?: Record<string, string> };
    mat.defines = { ...(mat.defines ?? {}), BAKED_AO: '' };
    mat.needsUpdate = true;
    baked += nor.count;
  });
  return baked;
}

/** Bakes one exhibit after the browser is idle, so loading and the first frame are not delayed. */
export function bakeWhenIdle(root: THREE.Object3D, done?: () => void, o?: BakeOptions) {
  const run = () => { try { bakeAO(root, o); } catch { /* best effort: the exhibit simply keeps the cheap occlusion */ } done?.(); };
  const w = window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: 2500 }); else setTimeout(run, 200);
}
