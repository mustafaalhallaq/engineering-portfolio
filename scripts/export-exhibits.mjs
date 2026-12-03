#!/usr/bin/env node
/**
 * Exports every exhibit the site builds procedurally (lib/v2/models.ts, lib/v2/arm-v4.ts)
 * and the report wing mesh (public/models/uav-report-geom.bin via lib/v2/fea.ts) to a plain
 * intermediate dump for the offline Blender pipeline in scripts/blender/.
 *
 *   node scripts/export-exhibits.mjs [--out DIR] [--only a,b]
 *   node scripts/export-exhibits.mjs --verify-ao public/models/v5
 *
 * --verify-ao rebuilds every exhibit from the live builders and checks each ao-<exhibit>.json /
 * .bin against it: same meshes in the same order, same vertex count per mesh, same total.
 *
 * Per exhibit it writes DIR/<exhibit>.json and DIR/<exhibit>.bin. For every mesh that carries
 * an exhibit material (the same set lib/v2/bake-ao.ts bakes) the JSON lists its key, part id,
 * label, finish, base colour, opacity, vertex and index counts, byte offsets into the .bin,
 * the world matrix in the rest pose, and one world matrix per clip frame (the clip
 * choreography is computed here, with the models' own setAngle / turn / setJoints / setGrip /
 * setExplode, so Blender only replays rigid transforms).
 *
 * Geometry is written exactly as the builders produce it: same vertex order, same index, so a
 * per-vertex bake can be mapped back onto the live meshes one to one.
 *
 * Mesh keys: a Part's mesh is keyed by its part id. A mesh with an exhibit material that is not
 * a Part (the gripper's pivot pins and test object) is keyed '~<n>:<name>', n counting such
 * meshes in depth-first traversal order of asm.root, as Object3D.traverse visits them.
 *
 * Nothing in the dump is new engineering data: it is the site's own illustrative geometry.
 */
import { register } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
register(pathToFileURL(join(here, 'blender/ts-hooks.mjs')).href, import.meta.url);

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const OUT = opt('--out', process.env.EXHIBIT_DUMP || join(tmpdir(), 'portfolio-exhibits'));
const ONLY = opt('--only', '') ? opt('--only', '').split(',') : null;
const FRAMES = Number(opt('--frames', 120)); // 5 s at 24 fps
const VERIFY = opt('--verify-ao', '');

// lib/v2/fea.ts fetches /models/<file>; serve it from public/ in Node
globalThis.fetch = async (url) => {
  const rel = String(url).replace(/^.*?\/models\//, 'models/');
  const buf = readFileSync(join(ROOT, 'public', rel));
  return { ok: true, status: 200, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
};

const THREE = await import('three');
const M = await import(pathToFileURL(join(ROOT, 'lib/v2/models.ts')).href);
const { buildArmV4 } = await import(pathToFileURL(join(ROOT, 'lib/v2/arm-v4.ts')).href);
const { Assembly, PALETTES } = await import(pathToFileURL(join(ROOT, 'lib/v2/ink.ts')).href);
const { loadFea, ReportWing } = await import(pathToFileURL(join(ROOT, 'lib/v2/fea.ts')).href);

const base = PALETTES.bone; // the home page palette
const smooth = (a, b, t) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

/**
 * Exhibit definitions. `unit` is metres per scene unit, used by Blender for a physically
 * scaled camera (depth of field); it is a display scale, not a dimension of the design.
 * `animate(k)` poses the model for normalised clip time k in [0, 1]; `rest()` restores the
 * pose the live site shows first, which is also the pose the AO is baked in.
 */
const EXHIBITS = {
  'wing-report': async () => {
    const report = new ReportWing(await loadFea('uav-report-geom.bin'));
    const asm = new Assembly(base);
    asm.add('wing', 'UAV wing and body, report mesh (ANSYS)', report.geometry, { base: '#80868e', finish: 'satin', edges: report.featureEdges });
    return { asm, unit: 1, note: 'Home hero: lib/v2/scenes/assembly.ts, ReportWing(uav-report-geom.bin)', rest() {}, animate() {} };
  },
  wing: async () => {
    const w = M.buildWing(base, '#80868e');
    return { asm: w.asm, unit: 1, note: 'buildWing(palette, #80868e): the fallback and /projects aerospace view', rest() { w.deform(0, 0); }, animate() {} };
  },
  car: async () => {
    const g = M.buildGearbox(base, true);
    return {
      asm: g.asm, unit: 0.1, note: 'buildGearbox(palette, true): the motorsport chapter car',
      rest() { g.asm.setExplode(0); g.turn(0); },
      animate(k) { g.turn(k * Math.PI * 2 * 3); g.asm.setExplode(0.6 * smooth(0.18, 0.78, k)); },
    };
  },
  gearbox: async () => {
    const g = M.buildGearbox(base, false);
    return {
      asm: g.asm, unit: 0.1, note: 'buildGearbox(palette, false): the home gear-train exhibit',
      rest() { g.asm.setExplode(0); g.turn(0); },
      animate(k) { g.turn(k * Math.PI * 2 * 2); g.asm.setExplode(0.6 * smooth(0.2, 0.8, k)); },
    };
  },
  engine: async () => {
    const e = M.buildEngine(base);
    const pose = (th, ex) => { e.setAngle(th); e.asm.setExplode(ex); };
    return {
      asm: e.asm, unit: 0.1, note: 'buildEngine(palette): home and /projects engine',
      rest() { pose(0, 0); },
      animate(k) { pose(k * Math.PI * 2 * 2, 0); },
    };
  },
  arm: async () => {
    const a = buildArmV4(base, { deck: true });
    const home = [0.5, -0.5, -1.2, -0.5, 0, 0.5], stow = [0.1, -0.35, -1.5, -0.7, 0, 0.6];
    const reach = a.ik(new THREE.Vector3(0.78, 0.3, 0.32)) ?? home;
    return {
      asm: a.asm, unit: 0.5, note: 'buildArmV4(palette, { deck: true }), home pose setJoints([0.5, -0.5, -1.2, -0.5, 0, 0.5]). Illustrative arm, not the team design.',
      rest() { a.asm.setExplode(0); a.setJoints(home); },
      animate(k) {
        const q = k < 0.5 ? lerp(stow, home, smooth(0.05, 0.5, k)) : lerp(home, reach, smooth(0.5, 0.95, k));
        a.setJoints(q);
      },
    };
  },
  gripper: async () => {
    const g = M.buildGripper(base);
    g.asm.root.add(g.object); // the home exhibit hangs the test object inside the assembly
    return {
      asm: g.asm, unit: 0.1, note: 'buildGripper(palette) with its test object, as on the home page. Fingers in the open pose (setGrip(0)).',
      rest() { g.setGrip(0); g.setRotation(0); },
      // grip kept below 0.55 so the fingers stay rigid (above that the live model swaps in bent finger meshes)
      animate(k) { g.setGrip(0.5 * smooth(0.25, 0.8, k)); g.setRotation(-0.25 + 0.5 * smooth(0, 1, k)); },
    };
  },
  building: async () => {
    const b = M.buildBuilding(base);
    b.clash.marker.visible = false; // as on the home page
    return {
      asm: b.asm, unit: 1, note: 'buildBuilding(palette): the home BIM exhibit, clash marker hidden. Generic, illustrative.',
      rest() { b.asm.setExplode(0); },
      animate(k) { b.asm.setExplode(0.7 * smooth(0.2, 0.75, k)); },
    };
  },
  'building-basement': async () => {
    const b = M.buildBuilding(base, { basement: true });
    return { asm: b.asm, unit: 1, note: 'buildBuilding(palette, { basement: true }): the /projects BIM scene.', rest() { b.asm.setExplode(0); }, animate(k) { b.asm.setExplode(0.7 * smooth(0.2, 0.75, k)); } };
  },
};

const hex = (c) => '#' + c.getHexString();
if (!VERIFY) mkdirSync(OUT, { recursive: true });
const summary = [];
let failures = 0;
for (const [name, make] of Object.entries(EXHIBITS)) {
  if (ONLY && !ONLY.includes(name)) continue;
  const ex = await make();
  const { asm } = ex;
  asm.setMode('solid');
  ex.rest();
  asm.root.updateMatrixWorld(true);
  // collect meshes as lib/v2/bake-ao.ts does: visible meshes with an exhibit material
  const meshes = [];
  let extra = 0;
  asm.root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const mat = o.material;
    if (!mat || Array.isArray(mat) || !mat.uniforms || !('uBase' in mat.uniforms)) return;
    const part = o.userData.part;
    const key = part ? part.id : `~${extra++}:${o.name || o.parent?.name || 'mesh'}`;
    meshes.push({ o, part, key });
  });
  if (VERIFY) {
    const jf = join(VERIFY, `ao-${name}.json`);
    let head;
    try { head = JSON.parse(readFileSync(jf, 'utf8')); } catch { summary.push(`${name}: no AO file`); continue; }
    const bin = readFileSync(join(VERIFY, `ao-${name}.bin`));
    const live = meshes.map(({ o, key }) => ({ key, n: o.geometry.attributes.position.count }));
    const bad = [];
    if (head.parts.length !== live.length) bad.push(`${head.parts.length} meshes in the file, ${live.length} live`);
    let off = 0;
    live.forEach((m, i) => {
      const e = head.parts[i];
      if (!e || e.key !== m.key) bad.push(`mesh ${i}: file ${e?.key} live ${m.key}`);
      else if (e.vertexCount !== m.n) bad.push(`${m.key}: file ${e.vertexCount} live ${m.n}`);
      else if (e.offset !== off) bad.push(`${m.key}: offset ${e.offset}, expected ${off}`);
      off += m.n;
    });
    if (bin.length !== off) bad.push(`bin has ${bin.length} bytes, live total ${off}`);
    failures += bad.length ? 1 : 0;
    summary.push(`${name}: ${bad.length ? 'MISMATCH ' + bad.slice(0, 5).join('; ') : `ok, ${live.length} meshes, ${off} vertices match the live geometry`}`);
    continue;
  }
  const chunks = []; let off = 0;
  const push = (arr) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const at = off; chunks.push(b); off += b.length; const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } return at; };
  const parts = meshes.map(({ o, part, key }) => {
    const g = o.geometry;
    const pos = g.attributes.position;
    let nor = g.attributes.normal;
    const hadNormals = !!nor;
    if (!nor) { const c = g.clone(); c.computeVertexNormals(); nor = c.attributes.normal; }
    const P = Float32Array.from(pos.array.slice(0, pos.count * 3));
    const N = Float32Array.from(nor.array.slice(0, nor.count * 3));
    const I = g.index ? Uint32Array.from(g.index.array) : null;
    const u = o.material.uniforms;
    return {
      key, id: part?.id ?? null, label: part?.label ?? null,
      finish: o.material.finish ?? 'satin', base: hex(u.uBase.value), opacity: u.uOpacity.value,
      visible: o.visible && (o.parent ? o.parent.visible !== false : true),
      skipLiveBake: /^finger/.test(part?.id ?? ''),
      vertexCount: pos.count, indexCount: I ? I.length : 0, hadNormals,
      position: push(P), normal: push(N), index: I ? push(I) : -1,
      matrix: Array.from(o.matrixWorld.elements),
    };
  });
  // clip track: one world matrix per frame per mesh
  const track = new Float32Array(FRAMES * meshes.length * 16);
  for (let f = 0; f < FRAMES; f++) {
    ex.animate(f / (FRAMES - 1));
    asm.root.updateMatrixWorld(true);
    meshes.forEach(({ o }, i) => track.set(o.matrixWorld.elements, (f * meshes.length + i) * 16));
  }
  const trackOffset = push(track);
  ex.rest(); asm.root.updateMatrixWorld(true);
  writeFileSync(join(OUT, `${name}.bin`), Buffer.concat(chunks));
  const verts = parts.reduce((s, p) => s + p.vertexCount, 0);
  writeFileSync(join(OUT, `${name}.json`), JSON.stringify({ exhibit: name, note: ex.note, unit: ex.unit, frames: FRAMES, fps: 24, trackOffset, vertices: verts, parts }, null, 1));
  summary.push(`${name}: ${parts.length} meshes, ${verts} vertices`);
}
console.log(`export-exhibits: ${VERIFY ? 'AO check against the live builders' : 'wrote ' + OUT}\n  ` + summary.join('\n  '));
if (failures) process.exit(1);
