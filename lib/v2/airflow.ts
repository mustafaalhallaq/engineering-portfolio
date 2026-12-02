/**
 * ILLUSTRATIVE airflow around the flying wing: thousands of short glowing streaks that
 * travel downstream, part over and under the wing, rise ahead of the leading edge and
 * fall behind the trailing edge, and curl into a vortex at each winglet. It is a visual
 * sketch of how air moves around a lifting wing, computed from a simple analytic field
 * in the vertex shader. It is NOT the Fluent solution and is always labelled as such.
 *
 * Stateless: every streak's position is a function of its seed and time, so there is no
 * simulation state, no CPU work per frame and no cost when the scene is idle.
 */
import * as THREE from 'three';

export interface AirflowOptions {
  count?: number;
  /** Wing geometry in wing-local units (see buildWing). */
  span?: number; half?: number; sweep?: number; rootChord?: number; tipChord?: number; bodyChord?: number;
  /** Colours: freestream, accelerated flow, vortex. */
  cool?: string; warm?: string; core?: string;
}

export function airflow(o: AirflowOptions = {}) {
  const count = o.count ?? 2600;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
  g.setAttribute('aEnd', new THREE.Float32BufferAttribute([0, 1], 1));
  const seeds = new Float32Array(count * 4);
  let r = 12345;
  const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (let i = 0; i < count; i++) {
    const tipStreak = i % 7 === 0; // some seeds start close to a wing tip, for the vortex
    seeds[i * 4] = tipStreak ? (rnd() < 0.5 ? -1 : 1) * (0.94 + rnd() * 0.12) : rnd() * 2 - 1; // spanwise, -1..1 of the domain
    const yy = rnd() * 2 - 1;
    seeds[i * 4 + 1] = tipStreak ? yy * 0.25 : Math.sign(yy) * Math.pow(Math.abs(yy), 1.6); // denser close to the wing
    seeds[i * 4 + 2] = rnd(); // phase along the stream
    seeds[i * 4 + 3] = tipStreak ? 1 + rnd() : rnd() * 0.9; // > 1 marks a vortex streak
  }
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  g.instanceCount = count;

  const span = o.span ?? 1.5, half = o.half ?? 0.05, sweep = o.sweep ?? 0.62;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uOpacity: { value: 1 },
      uSpan: { value: span }, uHalf: { value: half }, uSweep: { value: sweep },
      uRoot: { value: o.rootChord ?? 0.4454 }, uTip: { value: o.tipChord ?? 0.27 }, uBody: { value: o.bodyChord ?? 0.8908 },
      uCool: { value: new THREE.Color(o.cool ?? '#6fb6ff') }, uWarm: { value: new THREE.Color(o.warm ?? '#fff1e0') }, uCore: { value: new THREE.Color(o.core ?? '#ff5a36') },
    },
    vertexShader: /* glsl */`
      attribute float aEnd; attribute vec4 aSeed;
      uniform float uTime, uSpan, uHalf, uSweep, uRoot, uTip, uBody;
      varying float vA; varying float vHot; varying float vVort;
      const float L = 3.2; const float X0 = -1.1;
      // leading edge and chord at a spanwise position
      void planform(float z, out float xle, out float c) {
        float az = abs(z);
        if (az < uHalf) { xle = -0.22; c = uBody; return; }
        float k = clamp((az - uHalf) / uSpan, 0.0, 1.0);
        xle = uSweep * k; c = mix(uRoot, uTip, k);
        float blend = smoothstep(uHalf + 0.12, uHalf, az); // fairing into the body
        xle = mix(xle, -0.22, blend * 0.6); c = mix(c, uBody, blend * 0.6);
      }
      vec3 flowAt(float ph) {
        float zs = aSeed.x * (uHalf + uSpan + 0.25);
        float y0 = aSeed.y * 0.42;
        float x = X0 + fract(ph) * L;
        float xle, c; planform(zs, xle, c);
        float inside = step(abs(zs), uHalf + uSpan);
        float s = (x - xle) / c;                       // chordwise position, 0 at LE, 1 at TE
        float near = exp(-abs(y0) / (0.09 + 0.25 * c)) * inside;
        // thickness: streaks part around a 12 % section
        float sc = clamp(s, 0.0, 1.0);
        float th = 0.6 * (0.2969 * sqrt(sc) - 0.126 * sc - 0.3516 * sc * sc + 0.2843 * sc * sc * sc - 0.1036 * sc * sc * sc * sc);
        th *= step(0.0, s) * step(s, 1.0);
        float y = y0 + sign(y0 + 1e-4) * th * c * near * 1.2;
        // circulation: upwash ahead, downwash behind, decaying away from the wing
        y -= 0.07 * c * tanh((s - 0.3) * 2.2) * near * (1.0 - 0.4 * step(0.0, -y0));
        vHot = (y0 > 0.0 ? 1.0 : 0.35) * near * exp(-pow((s - 0.2) * 2.4, 2.0)) * inside;
        vec3 p = vec3(x, y + 0.05 * clamp((abs(zs) - uHalf) / uSpan, 0.0, 1.0), zs);
        // winglet vortex: streaks seeded near a tip spiral about an axis trailing from it
        vVort = 0.0;
        if (aSeed.w > 1.0) {
          float side = sign(aSeed.x);
          float tipZ = side * (uHalf + uSpan);
          float xTE = uSweep + uTip;
          float d = max(0.0, x - (xTE - 0.15));
          float ang = d * 9.0 * side + aSeed.w * 6.2831;
          float rad = (0.012 + 0.045 * (1.0 - exp(-d * 2.0))) * (0.6 + 0.4 * fract(aSeed.w * 7.31));
          vec3 axis = vec3(x, 0.05 + 0.06 - 0.02 * d, tipZ - side * 0.02 * d);
          float k = smoothstep(xTE - 0.35, xTE + 0.1, x);
          p = mix(p, axis + vec3(0.0, sin(ang) * rad, cos(ang) * rad), k);
          vVort = k;
        }
        return p;
      }
      void main() {
        float speed = 0.16 * (1.0 + 0.25 * aSeed.z);
        float ph = aSeed.z + uTime * speed - aEnd * (aSeed.w > 1.0 ? 0.06 : (0.018 + 0.03 * aSeed.z));
        vec3 p = flowAt(ph);
        float f = fract(ph);
        vA = smoothstep(0.0, 0.12, f) * (1.0 - smoothstep(0.85, 1.0, f)) * (1.0 - aEnd);
        // streaks far above or below the wing fade, so the flow reads as a sheet around it
        vA *= mix(0.25, 1.0, exp(-abs(aSeed.y) * 2.2));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uCool, uWarm, uCore; uniform float uOpacity;
      varying float vA; varying float vHot; varying float vVort;
      void main() {
        vec3 c = mix(uCool, uWarm, clamp(vHot * 1.4, 0.0, 1.0));
        c = mix(c, uCore, vVort * 0.4);
        gl_FragColor = vec4(c * (0.55 + vHot), vA * uOpacity * (0.22 + 0.55 * vHot + 0.25 * vVort));
      }`,
  });
  const lines = new THREE.LineSegments(g, m);
  lines.frustumCulled = false;
  lines.name = 'airflow-illustrative';
  return { object: lines, material: m, setTime: (t: number) => { m.uniforms.uTime.value = t; }, setOpacity: (a: number) => { m.uniforms.uOpacity.value = a; } };
}
