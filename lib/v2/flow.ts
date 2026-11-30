/**
 * Animated flow lines: dashes that travel along a polyline. Used for illustrative
 * airflow, compressed-air paths, power transmission and building services. Every
 * use is labelled as illustrative in the interface; none of them is a solver result.
 */
import * as THREE from 'three';

const vert = /* glsl */ `
attribute float along;
varying float vAlong;
void main() {
  vAlong = along;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const frag = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
uniform float uDensity;
uniform float uOpacity;
uniform float uDuty;
varying float vAlong;
void main() {
  float d = fract(vAlong * uDensity - uTime);
  float a = step(d, uDuty);
  if (a < 0.5) discard;
  gl_FragColor = vec4(uColor, uOpacity);
  #include <colorspace_fragment>
}`;

export type FlowMaterial = THREE.ShaderMaterial & { uniforms: { uColor: THREE.IUniform<THREE.Color>; uTime: THREE.IUniform<number>; uDensity: THREE.IUniform<number>; uOpacity: THREE.IUniform<number>; uDuty: THREE.IUniform<number> } };

export function flowMaterial(color: string, density = 6, opacity = 0.9, duty = 0.35): FlowMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false,
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uDensity: { value: density }, uOpacity: { value: opacity }, uDuty: { value: duty } },
  }) as FlowMaterial;
}

/** Builds one LineSegments object from many polylines, with arc length in `along`. */
export function flowLines(lines: THREE.Vector3[][], mat: FlowMaterial): THREE.LineSegments {
  const pos: number[] = [], along: number[] = [];
  lines.forEach((pts) => {
    let s = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const len = a.distanceTo(b);
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      along.push(s, s + len);
      s += len;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  return new THREE.LineSegments(g, mat);
}

/**
 * Illustrative streamlines past an airfoil of unit chord placed at x 0..1. The
 * displacement follows the section thickness and decays with distance. This is a
 * drawing aid, not a flow solution.
 */
export function airfoilStreamlines(thickness: (x: number) => number, rows: number[], x0 = -0.6, x1 = 1.8, n = 80): THREE.Vector3[][] {
  return rows.map((y0) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      const inside = x >= 0 && x <= 1;
      const th = inside ? thickness(x) : x < 0 ? thickness(0.0) * Math.exp(x * 6) : thickness(1) * Math.exp(-(x - 1) * 3);
      const side = y0 >= 0 ? 1 : -1;
      const decay = Math.exp(-Math.abs(y0) * 5);
      const camberLift = 0.04 * Math.exp(-Math.pow((x - 0.4) / 0.6, 2));
      const y = y0 + side * th * decay * 1.05 + camberLift * Math.exp(-Math.abs(y0) * 3) - (x > 1 ? 0.02 * (x - 1) * Math.exp(-Math.abs(y0) * 4) : 0);
      pts.push(new THREE.Vector3(x, y, 0));
    }
    return pts;
  });
}
