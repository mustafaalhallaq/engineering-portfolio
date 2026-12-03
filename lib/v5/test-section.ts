/**
 * V5 home: the test section.
 *
 * The report wing from my ANSYS project stands in a dark wind-tunnel test section. A light
 * sheet sweeps along the span; where it has passed, the surface shows the Fluent pressure
 * that was imported into Mechanical for the structural runs, and where it stands it cuts the
 * real mesh, so the section outline and the chordwise pressure at that station are read
 * directly from the solver export. Nothing is simulated in the browser.
 *
 * It has its own small renderer (no post-processing) so it can draw the first frame quickly,
 * renders only while something moves, and stops when it is scrolled out of view.
 */
import * as THREE from 'three';
import { loadFea, toSite, type FeaFile } from '../v2/fea';
import { studioEnvironment } from '../v2/studio-env';

export interface SectionSample { x: number; y: number; p: number }
export type Layer = 'mode1' | 'mode3' | 'pressure';
export const LAYERS: Record<Layer, { label: string; freq?: number }> = {
  mode1: { label: 'Mode 1' }, mode3: { label: 'Mode 3' }, pressure: { label: 'Imported pressure' },
};
export interface SectionReading {
  layer: Layer;
  /** spanwise station from the centreline, m */
  station: number;
  chord: number;
  upper: SectionSample[];
  lower: SectionSample[];
  pMin: number; pMax: number;
}
export interface TestSection {
  setStation: (z: number) => void;
  setLayer: (l: Layer) => void;
  freqs: Record<Layer, number | null>;
  /** 0..1 along the half span */
  span: number;
  range: { pMin: number; pMax: number; halfSpan: number };
  onReading: (fn: (r: SectionReading) => void) => void;
  onIdle: (fn: () => void) => void;
  stopAuto: () => void;
  dispose: () => void;
}

/** Sequential ramp for pressure: deep blue, teal, pale sand, amber, vermilion. */
const RAMP = ['#14306e', '#1f6f9a', '#39a8a4', '#d9d2b4', '#f0a640', '#e0401c'].map((c) => new THREE.Color(c));
export const RAMP_CSS = ['#14306e', '#1f6f9a', '#39a8a4', '#d9d2b4', '#f0a640', '#e0401c'];
function ramp(k: number, out: THREE.Color) {
  const t = Math.min(0.9999, Math.max(0, k)) * (RAMP.length - 1);
  const i = Math.floor(t);
  return out.copy(RAMP[i]).lerp(RAMP[i + 1], t - i);
}

const sm = (x: number) => x * x * (3 - 2 * x);

export async function mountTestSection(host: HTMLElement, opts: { reduced: boolean; mobile: () => boolean; onFirstFrame?: () => void; rect?: (W: number, H: number) => { left: number; top: number; right: number; bottom: number } }): Promise<TestSection> {
  const file: FeaFile = await loadFea('uav-hero.bin');
  const cx = file.header.extra.centre_x;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  const coarse = matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 2 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor('#07090c');
  renderer.domElement.className = 'ts-canvas';
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#07090c', 5.5, 15);
  const env = studioEnvironment(renderer);
  scene.environment = env;
  const camera = new THREE.PerspectiveCamera(24, 1, 0.05, 60);

  // ---------- the wing, in the site frame (x chordwise, nose at -x; y up; z spanwise) ----------
  const P = file.get('position'), pr = file.get('pressure'), idx = file.indices('index');
  const nodes = P.length / 3;
  const pos = new Float32Array(P.length);
  const v = new THREE.Vector3();
  for (let i = 0; i < nodes; i++) { toSite(cx, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], v); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
  let pMin = Infinity, pMax = -Infinity;
  for (let i = 0; i < nodes; i++) { pMin = Math.min(pMin, pr[i]); pMax = Math.max(pMax, pr[i]); }
  const c = new THREE.Color();
  // mode shapes in the site frame, scaled so the largest nodal movement is `show` metres on screen
  const modeVec = (name: string) => {
    const m = file.get(name), o = new Float32Array(m.length);
    let mx = 0;
    for (let i = 0; i < m.length; i += 3) { o[i] = -m[i + 2]; o[i + 1] = m[i + 1]; o[i + 2] = m[i]; mx = Math.max(mx, Math.hypot(o[i], o[i + 1], o[i + 2])); }
    const k = 1 / (mx || 1);
    for (let i = 0; i < o.length; i++) o[i] *= k;
    return o;
  };
  const vecs: Record<Layer, Float32Array | null> = { mode1: modeVec('mode_1'), mode3: modeVec('mode_3'), pressure: null };
  const freqs: Record<Layer, number | null> = { mode1: file.header.arrays.mode_1.freq ?? null, mode3: file.header.arrays.mode_3.freq ?? null, pressure: null };
  const colours = (l: Layer) => {
    const o = new Float32Array(nodes * 3), v = vecs[l];
    for (let i = 0; i < nodes; i++) {
      const k = v ? Math.hypot(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]) : (pr[i] - pMin) / (pMax - pMin);
      ramp(k, c); o[i * 3] = c.r; o[i * 3 + 1] = c.g; o[i * 3 + 2] = c.b;
    }
    return o;
  };
  let layer: Layer = 'mode1';
  const col = colours(layer);
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos.slice(), 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  const live = posAttr.array as Float32Array;
  const colAttr = new THREE.BufferAttribute(col, 3);
  geo.setAttribute('pcol', colAttr);
  geo.setIndex(new THREE.BufferAttribute(idx instanceof Uint16Array ? new Uint16Array(idx) : new Uint32Array(idx), 1));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  const bb = geo.boundingBox!.clone();
  geo.computeBoundingSphere(); geo.boundingSphere!.radius *= 1.3;
  const halfSpan = Math.max(-bb.min.z, bb.max.z);

  // satin graphite ahead of the sheet, pressure map behind it, a thin hot seam at the sheet
  const uniforms = { uCut: { value: -halfSpan }, uFrom: { value: 1 }, uSeam: { value: 0.012 }, uSeamZ: { value: -halfSpan } };
  const mat = new THREE.MeshPhysicalMaterial({ color: '#6a707a', roughness: 0.34, metalness: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.2, side: THREE.DoubleSide, envMapIntensity: 1.25 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 pcol;\nvarying vec3 vP;\nvarying float vZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = pcol; vZ = position.z;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uCut; uniform float uFrom; uniform float uSeam; uniform float uSeamZ;\nvarying vec3 vP;\nvarying float vZ;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float side = (vZ - uCut) * uFrom;
        float shown = smoothstep(0.0, 0.035, side);
        diffuseColor.rgb = mix(diffuseColor.rgb, vP, shown);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float seam = 1.0 - smoothstep(0.0, uSeam, abs(vZ - uSeamZ));
        totalEmissiveRadiance += vec3(1.0, 0.36, 0.12) * seam * 2.2;`);
  };
  const wing = new THREE.Mesh(geo, mat);
  scene.add(wing);

  // ---------- the test section: floor, light sheet, frames receding downstream ----------
  const floorY = bb.min.y - 0.32;
  const floorMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uFade: { value: 0 } },
    vertexShader: 'varying vec2 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec2 vW; uniform float uFade;
      float line(float x, float w){ float d = abs(fract(x) - 0.5); float f = fwidth(x); return 1.0 - smoothstep(w - f, w + f, 0.5 - d); }
      void main(){
        float g = max(line(vW.x * 4.0, 0.012), line(vW.y * 4.0, 0.012)) * 0.35 + max(line(vW.x, 0.006), line(vW.y, 0.006)) * 0.6;
        float r = length(vW * vec2(0.42, 0.55));
        float a = (g * 0.16 + 0.05) * (1.0 - smoothstep(0.6, 2.6, r)) * uFade;
        gl_FragColor = vec4(vec3(0.72, 0.76, 0.82), a);
      }`,
    extensions: { derivatives: true } as unknown as THREE.ShaderMaterialParameters['extensions'],
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0.3, floorY, 0);
  scene.add(floor);
  // soft contact pool under the wing
  const poolMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv*2.0-1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec2 vU; void main(){ float r = length(vU); gl_FragColor = vec4(0.0,0.0,0.0, 0.55*(1.0-smoothstep(0.2,1.0,r))); }',
  });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.0, halfSpan * 2.3), poolMat);
  pool.rotation.x = -Math.PI / 2; pool.position.set((bb.min.x + bb.max.x) / 2, floorY + 0.002, 0);
  scene.add(pool);

  // test-section frames: thin rectangular ribs every 0.9 m along the flow, fading into the fog
  const ribs = new THREE.Group();
  const ribMat = new THREE.LineBasicMaterial({ color: '#8a93a3', transparent: true, opacity: 0.3, fog: true });
  const H = 2.2, Wd = halfSpan * 2 + 1.4;
  for (let i = -4; i <= 8; i++) {
    const x = i * 0.9;
    const g = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x, floorY, -Wd / 2), new THREE.Vector3(x, floorY + H, -Wd / 2),
      new THREE.Vector3(x, floorY + H, -Wd / 2), new THREE.Vector3(x, floorY + H, Wd / 2),
      new THREE.Vector3(x, floorY + H, Wd / 2), new THREE.Vector3(x, floorY, Wd / 2),
    ]);
    ribs.add(new THREE.LineSegments(g, ribMat));
  }
  // longerons along the flow at the corners, and the tunnel centreline on the floor
  const lg = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-3.6, floorY + H, -Wd / 2), new THREE.Vector3(7.2, floorY + H, -Wd / 2),
    new THREE.Vector3(-3.6, floorY + H, Wd / 2), new THREE.Vector3(7.2, floorY + H, Wd / 2),
  ]);
  ribs.add(new THREE.LineSegments(lg, ribMat));
  const cl = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-3.6, floorY + 0.003, 0), new THREE.Vector3(7.2, floorY + 0.003, 0)]),
    new THREE.LineDashedMaterial({ color: '#e0401c', dashSize: 0.12, gapSize: 0.08, transparent: true, opacity: 0.55 }));
  cl.computeLineDistances(); ribs.add(cl);
  scene.add(ribs);

  // the light sheet: a vertical plane of light at the current station, with a soft vertical falloff
  const sheetMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uO: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec2 vU; uniform float uO;
      void main(){
        float y = smoothstep(0.0, 0.25, vU.y) * (1.0 - smoothstep(0.55, 1.0, vU.y));
        float x = smoothstep(0.0, 0.18, vU.x) * (1.0 - smoothstep(0.82, 1.0, vU.x));
        float scan = 0.85 + 0.15 * sin(vU.y * 380.0);
        gl_FragColor = vec4(vec3(1.0, 0.42, 0.16) * 0.1 * y * x * scan * uO, 1.0);
      }`,
  });
  const sheetH = (bb.max.y - floorY) + 0.5;
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(bb.max.x - bb.min.x + 0.9, sheetH), sheetMat);
  sheet.position.set((bb.min.x + bb.max.x) / 2, floorY + sheetH / 2, 0);
  scene.add(sheet);

  // the section outline itself, cut from the mesh each time the station changes
  const cutGeo = new THREE.BufferGeometry();
  const cutPos = new THREE.BufferAttribute(new Float32Array(6 * 4000), 3);
  cutPos.setUsage(THREE.DynamicDrawUsage);
  cutGeo.setAttribute('position', cutPos);
  const cutLine = new THREE.LineSegments(cutGeo, new THREE.LineBasicMaterial({ color: '#ffb48a', transparent: true, opacity: 1, depthTest: false, toneMapped: false }));
  cutLine.renderOrder = 5;
  scene.add(cutLine);

  // lights: the environment carries most of it; a cool key from above and a warm rim downstream
  const key = new THREE.DirectionalLight('#e8eefc', 1.6); key.position.set(-1.5, 4, 2); scene.add(key);
  const rim = new THREE.DirectionalLight('#ffb08a', 1.1); rim.position.set(4, 1.2, -3); scene.add(rim);
  scene.add(new THREE.HemisphereLight('#9aa6bb', '#0b0c0e', 0.25));

  // ---------- section cut ----------
  const readers = new Set<(r: SectionReading) => void>();
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  function cut(z: number): SectionReading {
    const arr = cutPos.array as Float32Array;
    const pts: SectionSample[] = [];
    let n = 0;
    const tris = idx.length / 3;
    for (let t = 0; t < tris && n < arr.length / 6; t++) {
      const i0 = idx[t * 3], i1 = idx[t * 3 + 1], i2 = idx[t * 3 + 2];
      const z0 = live[i0 * 3 + 2] - z, z1 = live[i1 * 3 + 2] - z, z2 = live[i2 * 3 + 2] - z;
      if ((z0 > 0 && z1 > 0 && z2 > 0) || (z0 < 0 && z1 < 0 && z2 < 0)) continue;
      const hit: SectionSample[] = [];
      const edge = (i: number, j: number, zi: number, zj: number) => {
        if ((zi > 0) === (zj > 0) || zi === zj) return;
        const k = zi / (zi - zj);
        hit.push({ x: live[i * 3] + (live[j * 3] - live[i * 3]) * k, y: live[i * 3 + 1] + (live[j * 3 + 1] - live[i * 3 + 1]) * k, p: pr[i] + (pr[j] - pr[i]) * k });
      };
      edge(i0, i1, z0, z1); edge(i1, i2, z1, z2); edge(i2, i0, z2, z0);
      if (hit.length < 2) continue;
      a.set(hit[0].x, hit[0].y, z); b.set(hit[1].x, hit[1].y, z);
      a.toArray(arr, n * 6); b.toArray(arr, n * 6 + 3); n++;
      pts.push(hit[0], hit[1]);
    }
    cutGeo.setDrawRange(0, n * 2);
    cutPos.needsUpdate = true;
    // split upper and lower surfaces about the chord line from leading to trailing edge
    let le = pts[0], te = pts[0];
    for (const q of pts) { if (q.x < le.x) le = q; if (q.x > te.x) te = q; }
    const chord = te && le ? te.x - le.x : 0;
    const upper: SectionSample[] = [], lower: SectionSample[] = [];
    let lo = Infinity, hi = -Infinity;
    if (chord > 0.01) {
      const seen = new Set<string>();
      for (const q of pts) {
        const key = `${q.x.toFixed(4)}:${q.y.toFixed(4)}`; if (seen.has(key)) continue; seen.add(key);
        const yc = le.y + ((te.y - le.y) * (q.x - le.x)) / chord;
        const s = { x: (q.x - le.x) / chord, y: q.y, p: q.p };
        (q.y >= yc ? upper : lower).push(s);
        lo = Math.min(lo, q.p); hi = Math.max(hi, q.p);
      }
      upper.sort((m, k) => m.x - k.x); lower.sort((m, k) => m.x - k.x);
    }
    return { layer, station: Math.abs(z), chord, upper, lower, pMin: lo, pMax: hi };
  }

  // ---------- camera framing ----------
  // The wing is fitted into the part of the screen the copy leaves free, then the projection
  // is shifted so that part, not the canvas centre, is where the wing sits.
  const target = new THREE.Vector3();
  bb.getCenter(target);
  const camPos = new THREE.Vector3();
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.Vector3(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z));
  const tmp = new THREE.Vector3();
  const frame = () => {
    const W = host.clientWidth || 1, Hh = host.clientHeight || 1;
    renderer.setSize(W, Hh, false);
    camera.aspect = W / Hh;
    const m = opts.mobile();
    const r = opts.rect?.(W, Hh) ?? { left: 0, top: 0, right: W, bottom: Hh };
    const dir = m ? new THREE.Vector3(-0.8, 0.62, 0.3).normalize() : new THREE.Vector3(-0.88, 0.36, 0.3).normalize();
    camera.fov = m ? 30 : 22;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    let d = 6;
    for (let k = 0; k < 8; k++) {
      camera.position.copy(target).addScaledVector(dir, d);
      camera.lookAt(target); camera.updateMatrixWorld();
      let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
      for (const c of corners) { tmp.copy(c).project(camera); x0 = Math.min(x0, tmp.x); x1 = Math.max(x1, tmp.x); y0 = Math.min(y0, tmp.y); y1 = Math.max(y1, tmp.y); }
      const fx = ((x1 - x0) / 2) / ((r.right - r.left) / W), fy = ((y1 - y0) / 2) / ((r.bottom - r.top) / Hh);
      d *= Math.pow(Math.max(fx, fy), 0.8);
    }
    camPos.copy(target).addScaledVector(dir, d);
    (scene.fog as THREE.Fog).near = d * 0.9; (scene.fog as THREE.Fog).far = d + 9;
    const cxp = (r.left + r.right) / 2, cyp = (r.top + r.bottom) / 2;
    camera.setViewOffset(W, Hh, W / 2 - cxp, Hh / 2 - cyp, W, Hh);
    camera.updateProjectionMatrix();
    dirty = true;
  };

  // ---------- run loop: renders only while something changes ----------
  let station = opts.reduced ? -0.45 : -halfSpan * 0.98;
  let shown = station;
  let revealed = halfSpan * 1.1;
  let auto = !opts.reduced;
  let autoT = 0;
  let intro = opts.reduced ? 1 : 0;
  let dirty = true, running = false, visible = true, raf = 0, last = performance.now(), first = true;
  const pointer = new THREE.Vector2(), pointerS = new THREE.Vector2();
  const idleFns = new Set<() => void>();

  const emit = () => { const r = cut(shown); readers.forEach((f) => f(r)); };
  // mode animation: shown slowed and exaggerated, only while the visitor is engaging with it
  let energy = opts.reduced ? 0 : 1, lastInput = performance.now(), phase = 0, wasDeformed = false;
  const SHOW = 0.11;
  const deform = (amp: number) => {
    const v = vecs[layer];
    if (!v || Math.abs(amp) < 1e-5) { if (wasDeformed) { live.set(pos); posAttr.needsUpdate = true; wasDeformed = false; } return false; }
    for (let i = 0; i < live.length; i++) live[i] = pos[i] + v[i] * amp;
    posAttr.needsUpdate = true; wasDeformed = true;
    return true;
  };

  const tick = () => {
    raf = 0;
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    let moving = false;
    if (intro < 1) { intro = Math.min(1, intro + dt * 0.45); moving = true; }
    if (auto) {
      autoT += dt;
      // one slow pass from one tip to the other, then hold at the root section of the study
      const k = Math.min(1, autoT / 9);
      const e = k < 0.78 ? sm(k / 0.78) : 1;
      station = k < 0.78 ? THREE.MathUtils.lerp(-halfSpan * 0.98, halfSpan * 0.98, e) : THREE.MathUtils.lerp(halfSpan * 0.98, -0.45, sm((k - 0.78) / 0.22));
      if (k >= 1) { auto = false; idleFns.forEach((f) => f()); }
      moving = true;
    }
    const ds = station - shown;
    if (Math.abs(ds) > 1e-4) { shown += ds * Math.min(1, dt * (auto ? 60 : 10)); moving = true; emit(); }
    else if (first) emit();
    // excitation decays to rest a few seconds after the last input
    const quiet = (now - lastInput) / 1000;
    const want = opts.reduced || layer === 'pressure' ? 0 : auto || quiet < 6 ? 1 : 0;
    energy += (want - energy) * Math.min(1, dt * (want ? 3 : 1.2));
    if (energy < 0.004 && want === 0) energy = 0;
    if (energy > 0) { phase += dt * (layer === 'mode1' ? 0.55 : 0.9) * Math.PI * 2; moving = true; }
    if (deform(SHOW * energy * Math.sin(phase)) || energy > 0) { const r = cut(shown); void r; }
    pointerS.lerp(pointer, Math.min(1, dt * 4));
    if (pointerS.distanceToSquared(pointer) > 1e-6) moving = true;

    // where the sheet has passed, the pressure map stays; it always reveals from the left tip
    revealed = Math.max(revealed, shown);
    uniforms.uCut.value = revealed;
    uniforms.uSeamZ.value = shown;
    uniforms.uFrom.value = -1;
    sheet.position.z = shown;
    const ie = sm(intro);
    sheetMat.uniforms.uO.value = ie;
    floorMat.uniforms.uFade.value = ie;
    ribMat.opacity = 0.3 * ie;

    // a slow dolly in on arrival, with a little parallax from the pointer
    const d = camPos.clone().sub(target);
    d.multiplyScalar(1 + (1 - ie) * 0.18);
    const side = new THREE.Vector3().crossVectors(d, camera.up).normalize();
    camera.position.copy(target).add(d).addScaledVector(side, pointerS.x * 0.18).addScaledVector(camera.up, pointerS.y * 0.1 + (1 - ie) * 0.25);
    camera.lookAt(target);

    if (moving || dirty) { renderer.render(scene, camera); dirty = false; if (first) { first = false; opts.onFirstFrame?.(); } }
    if ((moving || dirty) && visible && !document.hidden) raf = requestAnimationFrame(tick);
    else running = false;
  };
  const wake = () => { if (!visible || document.hidden) return; dirty = true; if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(tick); } };

  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }, { threshold: 0 });
  io.observe(host);
  const onVis = () => { if (!document.hidden) wake(); };
  document.addEventListener('visibilitychange', onVis);
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const r = host.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
    lastInput = performance.now();
    wake();
  };
  if (!opts.reduced) window.addEventListener('pointermove', onMove, { passive: true });
  const ro = new ResizeObserver(() => { frame(); wake(); });
  ro.observe(host);
  frame();
  wake();

  return {
    get span() { return Math.abs(shown) / halfSpan; },
    range: { pMin, pMax, halfSpan },
    freqs,
    setLayer(l: Layer) {
      if (l === layer) return;
      layer = l; deform(0); phase = 0;
      colAttr.array.set(colours(l)); colAttr.needsUpdate = true;
      lastInput = performance.now(); emit(); wake();
    },
    setStation(z: number) { lastInput = performance.now(); auto = false; station = THREE.MathUtils.clamp(z, -halfSpan * 0.99, halfSpan * 0.99); wake(); },
    onReading(fn) { readers.add(fn); fn(cut(shown)); },
    onIdle(fn) { idleFns.add(fn); },
    stopAuto() { if (auto) { auto = false; idleFns.forEach((f) => f()); } },
    dispose() {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pointermove', onMove);
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mm = m.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mm)) mm.forEach((x) => x.dispose()); else mm?.dispose(); });
      env.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
