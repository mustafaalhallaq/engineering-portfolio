#!/usr/bin/env node
/**
 * Checks the content before a build. Run with `npm run check`.
 * Errors stop the build; warnings are things to look at before publishing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const errors = [];
const warnings = [];
const drafts = new Set();
const err = (f, m) => (drafts.has(f) ? warnings : errors).push(`${f}: ${drafts.has(f) ? '(draft) ' : ''}${m}`);
const warn = (f, m) => warnings.push(`${f}: ${m}`);

const EVIDENCE = ['measured', 'calculated', 'simulated', 'design target', 'reported', 'from CAD'];
const WIDGETS = ['modal-chart', 'harmonic-chart', 'gear-train', 'shaft-loading', 'before-after', 'timeline', 'pressure-torque', 'data-chart'];
const LAYOUTS = ['flagship', 'drawing', 'split', 'compact', 'programme'];
const STATUS = ['completed', 'in development', 'planned'];
const REQUIRED = ['slug', 'number', 'title', 'shortTitle', 'summary', 'categories', 'status', 'featured', 'order', 'layout', 'period', 'context', 'myRole', 'tools', 'keyFacts', 'sections'];
// Words that make a portfolio sound generated or inflated. Extend as needed.
const PHRASES = [/cutting[- ]edge/i, /passionate about/i, /engineering the future/i, /where innovation meets/i, /world[- ]class/i, /state[- ]of[- ]the[- ]art/i, /seamless/i, /leverag/i, /game[- ]chang/i, /\bdelve/i, /(?<!not |never |been )\bvalidated\b/i, /\bflutter analysis was/i];

const manifest = fs.existsSync(path.join(ROOT, 'public/media/manifest.json')) ? rd('public/media/manifest.json') : {};
const publicFile = (href) => fs.existsSync(path.join(ROOT, 'public', href.replace(/^\//, '')));

function scanText(file, value, where = '') {
  if (typeof value === 'string') {
    if (value.includes('—')) err(file, `em dash in ${where || 'text'}: "${value.slice(0, 60)}"`);
    if (value.includes('–')) warn(file, `en dash in ${where || 'text'}; prefer "to" for ranges`);
    for (const re of PHRASES) if (re.test(value)) warn(file, `wording "${value.match(re)[0]}" in ${where}; check it is accurate and not inflated`);
  } else if (Array.isArray(value)) value.forEach((v, i) => scanText(file, v, `${where}[${i}]`));
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) if (k !== 'tex' && k !== 'data') scanText(file, v, where ? `${where}.${k}` : k);
}

function checkFigure(file, f, where) {
  if (!f?.src) return err(file, `${where} has no src`);
  if (!manifest[f.src]) err(file, `${where} "${f.src}" is not in public/media/manifest.json (run npm run media)`);
  if (!publicFile(`/media/${f.src}.webp`)) err(file, `${where} file public/media/${f.src}.webp is missing`);
  if (!f.alt || f.alt.length < 8) err(file, `${where} needs descriptive alt text`);
  if (!f.caption) warn(file, `${where} has no caption`);
  if (!f.source && !f.credit) warn(file, `${where} has no source or credit`);
  if (f.video && !publicFile(`/media/${f.video}`)) err(file, `${where} video public/media/${f.video} is missing`);
}

// Site and profile
const site = rd('content/site.json');
const profile = rd('content/profile.json');
scanText('site.json', site);
scanText('profile.json', profile);
if (!publicFile(site.cv)) err('site.json', `CV file ${site.cv} does not exist in public/`);
const url = process.env.SITE_URL || site.siteUrl || '';
const RELEASE = process.argv.includes('--release');
if (!/^https:\/\//.test(url) || /example\.(com|org)/.test(url)) {
  (RELEASE ? err : warn)('site.json', 'no public address yet (siteUrl or SITE_URL). The build is a private preview: noindex, and robots.txt blocks crawlers.');
}

// Projects
const dir = path.join(ROOT, 'content/projects');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('_'));
const projects = [];
for (const f of files) {
  let p;
  try { p = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { err(f, `invalid JSON: ${e.message}`); continue; }
  projects.push([f, p]);
  if (p.draft) drafts.add(f);
  for (const k of REQUIRED) if (p[k] === undefined) err(f, `missing "${k}"`);
  if (p.slug && f !== `${p.slug}.json`) err(f, `file name should be ${p.slug}.json`);
  if (p.slug && !/^[a-z0-9-]+$/.test(p.slug)) err(f, 'slug must be lowercase letters, digits and hyphens');
  if (p.layout && !LAYOUTS.includes(p.layout)) err(f, `unknown layout "${p.layout}"`);
  if (p.status && !STATUS.includes(p.status)) err(f, `unknown status "${p.status}"`);
  if (p.cover) checkFigure(f, p.cover, 'cover');
  else if (p.layout !== 'programme') warn(f, 'no cover image');
  for (const k of p.keyFacts ?? []) if (!EVIDENCE.includes(k.evidence)) err(f, `key fact "${k.label}" has evidence "${k.evidence}"`);
  const ids = new Set();
  (p.sections ?? []).forEach((s, i) => {
    const w = `sections[${i}] (${s.id})`;
    if (!s.id || !s.heading) err(f, `${w} needs id and heading`);
    if (ids.has(s.id)) err(f, `${w} duplicate id`);
    ids.add(s.id);
    if (s.widget && !WIDGETS.includes(s.widget)) err(f, `${w} unknown widget "${s.widget}"`);
    if (s.widget === 'data-chart') {
      const c = p.data?.charts?.[s.chart];
      if (!c) err(f, `${w} chart "${s.chart}" is not in data.charts`);
      else { if (!EVIDENCE.includes(c.evidence)) err(f, `${w} chart needs an evidence label`); if (!c.source) warn(f, `${w} chart has no source`); }
    }
    (s.facts ?? []).forEach((k) => { if (!EVIDENCE.includes(k.evidence)) err(f, `${w} fact "${k.label}" has evidence "${k.evidence}"`); });
    (s.figures ?? []).forEach((fig, j) => checkFigure(f, fig, `${w} figure ${j + 1}`));
    (s.models ?? []).forEach((m, j) => {
      const mw = `${w} model ${j + 1}`;
      if (!/\.(stl|glb|gltf)$/i.test(m.src || '')) err(f, `${mw} must be an .stl, .glb or .gltf file`);
      else if (!publicFile(`/media/${m.src}`)) err(f, `${mw} file public/media/${m.src} is missing`);
      else { const mb = fs.statSync(path.join(ROOT, 'public/media', m.src)).size / 1048576; if (mb > 20) warn(f, `${mw} is ${mb.toFixed(0)} MB; export a coarser mesh or GLB to keep the page fast`); }
      if (/\.gltf$/i.test(m.src || '')) warn(f, `${mw}: a .gltf may reference separate .bin and texture files; a single .glb is safer`);
      if (m.poster && !manifest[m.poster]) err(f, `${mw} poster "${m.poster}" is not in the media manifest`);
      if (!m.title || !m.caption) err(f, `${mw} needs a title and caption`);
    });
  });
  // Images used by widgets live in project.data as keys such as "slug/name".
  const walk = (v, w) => {
    if (typeof v === 'string') { if (/^[a-z0-9-]+\/[a-z0-9-]+$/.test(v) && !manifest[v]) err(f, `data${w} image "${v}" is not in the media manifest`); }
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${w}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${w}.${k}`);
  };
  walk(p.data, '');
  for (const d of p.documents ?? []) if (d.href && d.href.startsWith('/') && !publicFile(d.href)) err(f, `document ${d.href} is missing from public/`);
  scanText(f, p);
}
// v2 environments, home chapters and role pages
const SCENES = ['aero', 'rover', 'motorsport', 'gripper', 'engine', 'bim'];
function checkEnv(file, env) {
  if (!env) return;
  if (!SCENES.includes(env.scene)) err(file, `environment.scene "${env.scene}" is not one of ${SCENES.join(', ')}`);
  if (!env.basis?.length) err(file, 'environment.basis must say what the 3D model is (parametric, illustrative or actual)');
  for (const [id, st] of Object.entries(env.stations ?? {})) if (st.figure && !manifest[st.figure]) err(file, `environment.stations.${id}.figure "${st.figure}" is not in the media manifest`);
  if (env.fallback && !manifest[env.fallback]) err(file, `environment.fallback "${env.fallback}" is not in the media manifest`);
}
for (const [f, p] of projects) checkEnv(f, p.environment);
const home = rd('content/home.json');
scanText('home.json', home);
for (const c of home.chapters ?? []) if (c.project && !projects.some(([, p]) => p.slug === c.project)) err('home.json', `chapter ${c.id} points to missing project ${c.project}`);
for (const f of fs.readdirSync(path.join(ROOT, 'content', 'experience')).filter((x) => x.endsWith('.json') && !x.startsWith('_'))) {
  const e = rd(`content/experience/${f}`); scanText(f, e); checkEnv(f, e.environment);
}
const live = projects.filter(([, p]) => !p.draft);
const slugs = new Set(projects.map(([, p]) => p.slug));
for (const [f, p] of projects) for (const r of p.related ?? []) if (!slugs.has(r)) err(f, `related project "${r}" does not exist`);
for (const [f, p] of live) for (const r of p.related ?? []) if (projects.find(([, q]) => q.slug === r)?.[1].draft) warn(f, `related project "${r}" is a draft and will be hidden`);
const dup = (key) => { const seen = {}; for (const [f, p] of live) { if (seen[p[key]]) err(f, `${key} ${p[key]} is also used by ${seen[p[key]]}`); seen[p[key]] = f; } };
dup('order'); dup('number'); dup('slug');
if (!live.some(([, p]) => p.layout === 'flagship')) warn('projects', 'no published project uses the flagship layout');

for (const w of warnings) console.log(`warn  ${w}`);
for (const e of errors) console.log(`error ${e}`);
console.log(`\n${live.length} published project(s), ${projects.length - live.length} draft(s). ${errors.length} error(s), ${warnings.length} warning(s).`);
process.exit(errors.length ? 1 : 0);
