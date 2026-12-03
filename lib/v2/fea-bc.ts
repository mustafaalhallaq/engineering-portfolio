/**
 * Boundary-condition display for the report wing, read from the solver's own result.
 *
 * The report states a fixed support at the fuselage attachment. It is found here from the
 * static result itself: the nodes whose displacement is exactly zero in the MAPDL file are the
 * constrained ones. In this model they lie on two internal faces across the body, so on the
 * outer skin they appear as two closed loops where those faces meet it. Each skin edge whose
 * two nodes are both constrained is drawn as a thin tube in the colour ANSYS Mechanical uses
 * for a fixed support. Nothing is placed by hand.
 */
import * as THREE from 'three';
import type { ReportWing } from './fea';
import { mergeGeometries, rod } from './geometry';

export function fixedSupport(fea: ReportWing, colour = '#6a5cff'): THREE.Mesh | null {
  if (!fea.file.has('static_u')) return null;
  const u = fea.vector('static_u');
  const idx = fea.file.indices('index');
  const fixed = (n: number) => u[n * 3] === 0 && u[n * 3 + 1] === 0 && u[n * 3 + 2] === 0;
  const seen = new Set<number>();
  const rods: THREE.BufferGeometry[] = [];
  const P = (n: number) => new THREE.Vector3(fea.base[n * 3], fea.base[n * 3 + 1], fea.base[n * 3 + 2]);
  for (let i = 0; i < idx.length; i += 3) {
    for (const [a, b] of [[idx[i], idx[i + 1]], [idx[i + 1], idx[i + 2]], [idx[i + 2], idx[i]]]) {
      if (!fixed(a) || !fixed(b)) continue;
      const key = Math.min(a, b) * 65536 + Math.max(a, b);
      if (seen.has(key)) continue;
      seen.add(key);
      rods.push(rod(P(a), P(b), 0.0028, 6));
    }
  }
  if (!rods.length) return null;
  const mesh = new THREE.Mesh(mergeGeometries(rods), new THREE.MeshBasicMaterial({ color: colour }));
  mesh.name = 'fixed-support';
  return mesh;
}
