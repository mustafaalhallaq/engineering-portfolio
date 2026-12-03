#!/usr/bin/env node
/**
 * Public build gate. Runs after every `npm run build` (and so in the Pages workflow) and
 * fails the build if the static export contains anything from the private development
 * package: private CAD exports, the asset lab page, or references to either.
 *
 * Every 3D model file in the export must also be on the allowlist in
 * scripts/public-models.json, by path and SHA-256, so team CAD, third-party downloads or a
 * stale export cannot slip in under a new name. Archives (zip, bundle, 7z, rar, tar) are
 * never allowed in the public build.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';

const root = process.argv[2] || 'out';
if (!existsSync(root)) { console.error(`check-public: ${root}/ not found`); process.exit(1); }

const forbiddenPaths = [/^models\/private(\/|$)/, /^lab(\/|$)/, /\.(sldprt|sldasm|step|stp|x_t|igs|iges)$/i];
const forbiddenText = [/models\/private/, /private\/aircraft/, /aircraft\.glb/, /rc-gearbox/, /gripper-assembly/, /Asset lab/, /grabcad/i, /third-party\//, /airbus-a320/i];
const modelExt = /\.(glb|gltf|stl|obj|fbx|3mf|ply|usdz|dae|bin|vtk|vtp|vtu)$/i;
const archiveExt = /\.(zip|bundle|7z|rar|tar|gz|tgz)$/i;
const allow = JSON.parse(readFileSync(new URL('./public-models.json', import.meta.url), 'utf8')).models ?? [];
const textExt = /\.(html|js|txt|json|css|xml|map)$/i;
// files that must never appear under any name: the third-party wing download excluded on 2 Dec 2026
const blockedHashes = new Set(['8cc6cdf1c6eb924f55713719a559e30d3ef6ceeb4d8549e75d312a83309664ce']);

// Certificate PDFs: only approved credentials, byte for byte. Other PDFs: only the CV.
const creds = JSON.parse(readFileSync(new URL('../content/credentials.json', import.meta.url), 'utf8')).credentials ?? [];
const approvedPdf = new Map(creds.filter((c) => c.document?.approved).map((c) => [c.document.pdf.replace(/^\//, ''), c.document.sha256]));
// the CV named in site.json, and any PDF a published project links in its documents list
const siteCv = JSON.parse(readFileSync(new URL('../content/site.json', import.meta.url), 'utf8')).cv ?? '/documents/Mustafa_Alhallaq_CV.pdf';
const projDir = new URL('../content/projects/', import.meta.url);
const linkedPdfs = readdirSync(projDir).filter((f) => f.endsWith('.json') && !f.startsWith('_'))
  .map((f) => JSON.parse(readFileSync(new URL(f, projDir), 'utf8')))
  .filter((j) => !j.draft)
  .flatMap((j) => (j.documents ?? []).map((d) => d.href).filter((h) => typeof h === 'string' && /^\/documents\/[^/]+\.pdf$/i.test(h)));
const allowedPdf = new Set([siteCv, ...linkedPdfs].map((h) => h.replace(/^\//, '')));

const problems = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const rel = relative(root, p).split('\\').join('/');
    if (forbiddenPaths.some((r) => r.test(rel))) { problems.push(`file: ${rel}`); continue; }
    if (statSync(p).isDirectory()) { walk(p); continue; }
    if (statSync(p).size > 1e5 && blockedHashes.has(createHash('sha256').update(readFileSync(p)).digest('hex'))) { problems.push(`blocked third-party file: ${rel}`); continue; }
    if (archiveExt.test(name)) { problems.push(`archive: ${rel}`); continue; }
    if (/\.pdf$/i.test(name)) {
      const want = approvedPdf.get(rel);
      if (want) { if (createHash('sha256').update(readFileSync(p)).digest('hex') !== want) problems.push(`certificate PDF differs from the approved copy: ${rel}`); }
      else if (!allowedPdf.has(rel)) problems.push(`PDF not approved for publication: ${rel}`);
      continue;
    }
    if (modelExt.test(name)) {
      const hash = createHash('sha256').update(readFileSync(p)).digest('hex');
      const ok = allow.find((m) => m.path === rel && m.sha256 === hash);
      if (!ok) problems.push(`model not on the allowlist (scripts/public-models.json): ${rel} sha256 ${hash.slice(0, 16)}…`);
      else if (!ok.approved && process.env.PREVIEW !== '1') problems.push(`model awaiting the owner's approval (preview builds only): ${rel}`);
      continue;
    }
    if (!textExt.test(name)) continue;
    const s = readFileSync(p, 'utf8');
    for (const r of forbiddenText) if (r.test(s)) problems.push(`text ${r} in ${rel}`);
    // production only: no development build, overlay or framework badge may reach the export
    if (/\.html$/.test(name) && /nextjs-portal|_next\/static\/development|__nextDevOverlay|react-refresh/.test(s)) problems.push(`development build or overlay in ${rel}`);
  }
};
walk(root);
// The approved models are required, not optional: the live aerospace page must never fall back silently.
for (const m of allow) {
  const f = join(root, m.path);
  if (!existsSync(f)) { problems.push(`approved model missing from the build: ${m.path}`); continue; }
  const h = createHash('sha256').update(readFileSync(f)).digest('hex');
  if (h !== m.sha256) problems.push(`approved model has changed: ${m.path}`);
}
if (problems.length) {
  console.error('check-public: the public build contains private material:\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log(`check-public: ${root}/ is clean (no private CAD, lab page or references)`);
