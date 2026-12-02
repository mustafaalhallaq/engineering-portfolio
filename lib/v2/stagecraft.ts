/**
 * Staging shared by the home gallery and the environments: soft contact shadows,
 * drawing-office dimension lines, and the ground each environment stands on.
 * All of it is presentation; none of it is engineering data.
 */
import * as THREE from 'three';

let shadowTex: THREE.Texture | null = null;
function shadowTexture() {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.45, 'rgba(255,255,255,.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  shadowTex = new THREE.CanvasTexture(c);
  return shadowTex;
}

/** A soft elliptical shadow on the ground under a model, so it sits rather than floats. */
export function contactShadow(radius: number, colour: string | THREE.Color, opacity = 0.25, stretch = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2 * stretch, radius * 2), new THREE.MeshBasicMaterial({ map: shadowTexture(), color: colour, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = -1;
  return m;
}

export interface Dimension {
  id: string;
  text: string;
  object: THREE.Group;
  labelAt: () => THREE.Vector3;
  setOpacity: (o: number) => void;
  setColour: (ink: THREE.Color, accent: THREE.Color) => void;
}

/**
 * A dimension in the British drawing convention: extension lines, a dimension line set
 * off from the part, and oblique ticks at the ends. The label is HTML, placed by the page.
 */
export function dimension(a: THREE.Vector3, b: THREE.Vector3, id: string, text: string, side: THREE.Vector3, gap = 0.12): Dimension {
  const off = side.clone().normalize().multiplyScalar(gap);
  const a2 = a.clone().add(off), b2 = b.clone().add(off);
  const along = b.clone().sub(a).normalize();
  const tick = along.clone().add(side.clone().normalize()).normalize().multiplyScalar(gap * 0.16);
  const ext = side.clone().normalize().multiplyScalar(gap * 0.18);
  const pts = [
    a.clone().addScaledVector(off, 0.15), a2.clone().add(ext),
    b.clone().addScaledVector(off, 0.15), b2.clone().add(ext),
    a2, b2,
    a2.clone().sub(tick), a2.clone().add(tick),
    b2.clone().sub(tick), b2.clone().add(tick),
  ];
  const line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ transparent: true, opacity: 0 }));
  const object = new THREE.Group(); object.add(line);
  const mid = a2.clone().add(b2).multiplyScalar(0.5).add(off.clone().multiplyScalar(0.35));
  const tmp = new THREE.Vector3();
  const mat = line.material as THREE.LineBasicMaterial;
  return {
    id, text, object,
    labelAt: () => { object.updateWorldMatrix(true, false); return tmp.copy(mid).applyMatrix4(object.matrixWorld); },
    setOpacity: (o) => { mat.opacity = o * 0.85; object.visible = o > 0.01; },
    setColour: (ink) => { mat.color.copy(ink); },
  };
}

export type GroundKind = 'tunnel' | 'terrain' | 'regolith' | 'track' | 'printbed' | 'bench' | 'site' | 'workshop';

/**
 * The surface each environment stands on, one per discipline. Terrain and rocks are
 * generic and illustrative.
 */
export function ground(kind: GroundKind, ink: string, accent: string, y: number, size = 10, paper?: string) {
  const g = new THREE.Group();
  g.position.y = y;
  const lineMat = (o: number, c = ink) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false });
  const grid = (s: number, n: number, o: number) => { const h = new THREE.GridHelper(s, n, ink, ink); const m = h.material as THREE.LineBasicMaterial; m.transparent = true; m.opacity = o; m.depthWrite = false; return h; };

  if (kind === 'tunnel') {
    // test-section floor: a fine grid with stronger lines every metre
    g.add(grid(size, size * 4, 0.07), grid(size, size, 0.12));
  } else if (kind === 'regolith') {
    // the scene supplies a solid terrain; only the far ridges are drawn here for depth
    [[-8.5, 0.7, 0.3], [-11, 1.1, 0.2], [-14, 1.6, 0.12]].forEach(([z, amp, o], k) => {
      const rp: THREE.Vector3[] = [];
      for (let i = 0; i <= 120; i++) { const x = -18 + i * (36 / 120); rp.push(new THREE.Vector3(x, Math.max(0, amp * (0.55 + 0.45 * Math.sin(x * 0.45 + k * 2) * Math.cos(x * 0.21 + k))), z)); }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(rp), lineMat(o)));
    });
  } else if (kind === 'workshop') {
    // workshop floor: a coarse tile grid and a painted bay outline around the exhibit
    g.add(grid(size * 1.4, 14, 0.06), grid(size * 1.4, 56, 0.025));
    const w = 7.2, d = 3.6, pts: THREE.Vector3[] = [];
    const c = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
    for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; pts.push(new THREE.Vector3(a[0], 0, a[1]), new THREE.Vector3(b[0], 0, b[1])); }
    for (let i = -8; i <= 8; i++) pts.push(new THREE.Vector3(i * 0.42, 0, d / 2 + 0.05), new THREE.Vector3(i * 0.42 + 0.2, 0, d / 2 + 0.25));
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat(0.55, accent)); l.position.y = 0.003; g.add(l);
  } else if (kind === 'terrain') {
    // Regolith with shallow craters, drawn as contour-like grid lines that fade into the
    // distance, plus far ridges for depth. Lines only along x and z keep it light to draw.
    const n = 64, ext = size * 1.6, craters = [[2.4, -1.6, 0.9], [-2.6, 1.8, 1.2], [3.6, 2.6, 0.7], [-3.4, -2.8, 1.0]];
    const hAt = (x: number, z: number) => {
      let h = Math.sin(x * 0.7) * 0.05 + Math.cos(z * 0.55 + x * 0.2) * 0.06 + Math.sin(x * 2.1 + z * 1.7) * 0.012;
      for (const [cx, cz, r] of craters) { const d = Math.hypot(x - cx, z - cz) / r; if (d < 1.4) h += d < 1 ? -0.12 * (1 - d * d) : 0.05 * Math.sin((d - 1) / 0.4 * Math.PI); }
      return h * Math.min(1, Math.hypot(x, z) / 1.6);
    };
    const geo = new THREE.PlaneGeometry(ext, ext, n, n); geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, hAt(p.getX(i), p.getZ(i)));
    g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: ink, transparent: true, opacity: 0.045, depthWrite: false })));
    const inkC = new THREE.Color(ink), farC = new THREE.Color(paper ?? ink);
    const pts: number[] = [], cols: number[] = [];
    const push = (x: number, z: number) => { const f = paper ? Math.min(1, Math.hypot(x, z) / (ext * 0.5)) : 0; const c = inkC.clone().lerp(farC, f * f); pts.push(x, hAt(x, z), z); cols.push(c.r, c.g, c.b); };
    const step = ext / n;
    for (let a = 0; a <= n; a += 2) for (let b = 0; b < n; b++) {
      const u = -ext / 2 + a * step, v0 = -ext / 2 + b * step, v1 = v0 + step;
      push(u, v0); push(u, v1); push(v0, u); push(v1, u);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    lg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.16, depthWrite: false })));
    // far ridges: three silhouettes at increasing distance, each paler than the last
    [[-7.5, 0.55, 0.32], [-9.5, 0.9, 0.2], [-12, 1.3, 0.12]].forEach(([z, amp, o], k) => {
      const rp: THREE.Vector3[] = [];
      for (let i = 0; i <= 90; i++) { const x = -14 + i * (28 / 90); rp.push(new THREE.Vector3(x, Math.max(0, amp * (0.55 + 0.45 * Math.sin(x * 0.45 + k * 2) * Math.cos(x * 0.21 + k))), z)); }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(rp), lineMat(o)));
    });
  } else if (kind === 'track') {
    // asphalt with a racing line and kerb dashes
    g.add(grid(size * 1.4, 28, 0.05));
    const strip = (z: number, w: number, c: string, o: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.4, w).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.position.set(0, 0.002, z); return m; };
    g.add(strip(-1.25, 0.03, accent, 0.55), strip(1.25, 0.03, accent, 0.55));
    for (let i = -7; i <= 7; i++) { const d = strip(1.35, 0.1, i % 2 ? ink : accent, 0.25); d.scale.x = 0.032; d.position.x = i * 0.45; g.add(d); const e = d.clone(); e.position.z = -1.35; g.add(e); }
  } else if (kind === 'printbed') {
    // a square build plate with its own fine grid and a raised edge
    const s = 2.6;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(s, 0.04, s), new THREE.MeshBasicMaterial({ color: ink, transparent: true, opacity: 0.06, depthWrite: false }));
    plate.position.y = -0.02;
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(s, 0.04, s)), lineMat(0.35));
    edge.position.y = -0.02;
    const fine = grid(s, 26, 0.09); fine.position.y = 0.001;
    g.add(plate, edge, fine, grid(size, size * 2, 0.04));
  } else if (kind === 'bench') {
    // a drawing sheet on the bench: border, title-block lines and a centre mark
    g.add(grid(size, size * 4, 0.045));
    const w = 3.4, d = 2.4;
    const rect = (x0: number, z0: number, x1: number, z1: number) => [new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x1, 0, z0), new THREE.Vector3(x1, 0, z0), new THREE.Vector3(x1, 0, z1), new THREE.Vector3(x1, 0, z1), new THREE.Vector3(x0, 0, z1), new THREE.Vector3(x0, 0, z1), new THREE.Vector3(x0, 0, z0)];
    const pts = [...rect(-w / 2, -d / 2, w / 2, d / 2), ...rect(w / 2 - 1.2, d / 2 - 0.4, w / 2, d / 2), new THREE.Vector3(-0.2, 0, 0), new THREE.Vector3(0.2, 0, 0), new THREE.Vector3(0, 0, -0.2), new THREE.Vector3(0, 0, 0.2)];
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat(0.3)); l.position.y = 0.002; g.add(l);
  } else {
    // site plan: structural grid lines with bubble markers, as on a drawing
    g.add(grid(size * 1.5, 60, 0.04));
    const pts: THREE.Vector3[] = [];
    const xs = [-1.8, 0, 1.8], zs = [-1.1, 1.1];
    xs.forEach((x) => pts.push(new THREE.Vector3(x, 0, -2.4), new THREE.Vector3(x, 0, 2.4)));
    zs.forEach((z) => pts.push(new THREE.Vector3(-3.2, 0, z), new THREE.Vector3(3.2, 0, z)));
    const gl = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: '#2e5f8a', dashSize: 0.18, gapSize: 0.06, transparent: true, opacity: 0.45 }));
    gl.computeLineDistances(); gl.position.y = 0.003; g.add(gl);
    const ring = new THREE.EdgesGeometry(new THREE.CircleGeometry(0.16, 28));
    [...xs.map((x) => [x, 2.6]), ...zs.map((z) => [-3.4, z])].forEach(([x, z]) => { const r = new THREE.LineSegments(ring, lineMat(0.6, '#2e5f8a')); r.rotation.x = -Math.PI / 2; r.position.set(x, 0.003, z); g.add(r); });
  }
  return g;
}

/**
 * Exhibition floor: a pool of light under the exhibit that fades into the page colour,
 * so the model stands in a lit space rather than on a flat colour. Purely presentational.
 */
export function lightPool(radius: number, paper: string | THREE.Color, strength = 0.22) {
  const c = new THREE.Color(paper);
  const hsl = { h: 0, s: 0, l: 0 }; c.getHSL(hsl);
  const lift = hsl.l < 0.5 ? new THREE.Color(paper).offsetHSL(0, -0.02, 0.09) : new THREE.Color(paper).offsetHSL(0, 0, 0.05);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    // The colour is chosen as a display (sRGB) value. Converting it to linear and letting the
    // renderer encode it gives the same result whether the frame goes straight to the screen
    // (medium, low) or through the linear post-processing chain (high, ultra), where an
    // unconverted value came out far too bright and washed out the floor.
    uniforms: { uCol: { value: lift.clone().convertSRGBToLinear() }, uStrength: { value: strength } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uCol; uniform float uStrength; varying vec2 vUv;
      void main(){ float d = length(vUv - 0.5) * 2.0; float a = pow(1.0 - smoothstep(0.0, 1.0, d), 1.6) * uStrength; gl_FragColor = vec4(uCol, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -2;
  return mesh;
}

/** Receives real shadows from the key light and nothing else. */
export function shadowCatcher(size: number, opacity = 0.32, colour: THREE.ColorRepresentation = 0x000000) {
  const mat = new THREE.ShadowMaterial({ opacity, color: colour, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  mesh.renderOrder = -1;
  return mesh;
}

/** Lighting mood for each palette: how bright the studio is and the colour of its light. */
export const MOODS: Record<string, { env: number; key: number; keyCol: string; fill: number; fillCol: string; rim: number; rimCol: string; hemiSky: string; hemiGround: string; hemi: number; shadow: number; pool: number }> = {
  bone: { env: 0.6, key: 2.1, keyCol: '#fff4e6', fill: 0.55, fillCol: '#dfe7ff', rim: 1.1, rimCol: '#ffffff', hemiSky: '#ffffff', hemiGround: '#5a5248', hemi: 0.35, shadow: 0.26, pool: 0.5 },
  graphite: { env: 0.45, key: 2.6, keyCol: '#ffffff', fill: 0.35, fillCol: '#a9c3ff', rim: 2.4, rimCol: '#ff6a3a', hemiSky: '#c8d2e0', hemiGround: '#0b0b0d', hemi: 0.25, shadow: 0.55, pool: 0.22 },
  night: { env: 0.32, key: 3.0, keyCol: '#fff3e4', fill: 0.35, fillCol: '#9fb2cc', rim: 0.9, rimCol: '#ffc29e', hemiSky: '#c9d2dc', hemiGround: '#05070a', hemi: 0.18, shadow: 0.55, pool: 0.18 },
  oxide: { env: 0.5, key: 2.6, keyCol: '#ffd9b8', fill: 0.4, fillCol: '#ffb08a', rim: 1.8, rimCol: '#fff0e0', hemiSky: '#ffd8c0', hemiGround: '#3a140c', hemi: 0.4, shadow: 0.38, pool: 0.3 },
  blueprint: { env: 0.55, key: 2.0, keyCol: '#f2f7ff', fill: 0.6, fillCol: '#8fc4ff', rim: 1.6, rimCol: '#bfe3ff', hemiSky: '#dbe9ff', hemiGround: '#08131f', hemi: 0.3, shadow: 0.45, pool: 0.2 },
};
