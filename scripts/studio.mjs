#!/usr/bin/env node
/**
 * Portfolio Studio: a private editor that runs only on your own computer.
 *
 *   npm run studio        then open http://localhost:4321
 *
 * It edits the JSON in /content, adds media to /public/media, replaces the CV and
 * starts a local preview that includes drafts. It is never part of the built site:
 * `npm run build` only exports /app, /components, /content and /public, so visitors
 * can never reach these controls. The server listens on 127.0.0.1 and refuses any
 * request whose Host or Origin is not this machine.
 *
 * Every save keeps the previous version in private/backups/ (ignored by git).
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync, execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { optimise } from './optimise-media.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.STUDIO_PORT || 4321);
const PREVIEW_PORT = Number(process.env.PREVIEW_PORT || 3000);
const PROJECTS = path.join(ROOT, 'content', 'projects');
const BACKUPS = path.join(ROOT, 'private', 'backups');
const MAX_UPLOAD = 300 * 1024 * 1024;
const SAFE_NAME = /^[a-z0-9][a-z0-9-]*$/;
let preview = null;

const rel = (...p) => path.join(ROOT, ...p);
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function backup(file) {
  if (!fs.existsSync(file)) return;
  fs.mkdirSync(BACKUPS, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  fs.copyFileSync(file, path.join(BACKUPS, `${stamp}__${path.basename(file)}`));
}
function writeJson(file, data) {
  backup(file);
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}
function projectFiles() {
  return fs.readdirSync(PROJECTS).filter((f) => f.endsWith('.json') && !f.startsWith('_'));
}
function state() {
  const projects = projectFiles().map((file) => ({ file, json: readJson(path.join(PROJECTS, file)) }))
    .sort((a, b) => (a.json.order ?? 99) - (b.json.order ?? 99));
  return {
    projects,
    site: readJson(rel('content/site.json')),
    profile: readJson(rel('content/profile.json')),
    home: readJson(rel('content/home.json')),
    'skills-evidence': readJson(rel('content/skills-evidence.json')),
    credentials: readJson(rel('content/credentials.json')),
    timeline: readJson(rel('content/timeline.json')),
    experience: fs.readdirSync(rel('content/experience')).filter((f) => f.endsWith('.json') && !f.startsWith('_')).map((file) => ({ file, json: readJson(rel('content/experience', file)) })),
    media: Object.keys(readJson(rel('public/media/manifest.json'))),
    preview: preview ? `http://localhost:${PREVIEW_PORT}` : null,
  };
}
function body(req, limit = 5 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('Upload too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
function send(res, code, data, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY' });
  res.end(type === 'application/json' ? JSON.stringify(data) : data);
}
function runCheck() {
  return new Promise((resolve) => execFile(process.execPath, [rel('scripts/check-content.mjs')], { cwd: ROOT }, (e, out, errOut) => resolve({ ok: !e, output: out + errOut })));
}
function projectPath(file) {
  if (!/^[a-z0-9-]+\.json$/.test(file)) throw new Error('Bad project file name');
  return path.join(PROJECTS, file);
}

let ffmpegOk = null;
function hasFfmpeg() {
  if (ffmpegOk === null) ffmpegOk = spawnSync('ffmpeg', ['-version']).status === 0;
  return ffmpegOk;
}

async function api(req, res, url) {
  const m = req.method;
  const p = url.pathname;
  if (m === 'GET' && p === '/api/state') return send(res, 200, state());

  if (m === 'PUT' && p.startsWith('/api/project/')) {
    const file = decodeURIComponent(p.slice('/api/project/'.length));
    const data = JSON.parse((await body(req)).toString('utf8'));
    if (`${data.slug}.json` !== file) throw new Error(`The slug must match the file name (${file}). Create a new project to change a slug.`);
    writeJson(projectPath(file), data);
    return send(res, 200, { saved: file });
  }
  if (m === 'POST' && p === '/api/project') {
    const { slug } = JSON.parse((await body(req)).toString('utf8'));
    if (!SAFE_NAME.test(slug || '')) throw new Error('Use lowercase letters, digits and hyphens for the slug.');
    const file = projectPath(`${slug}.json`);
    if (fs.existsSync(file)) throw new Error('A project with that slug already exists.');
    const t = readJson(path.join(PROJECTS, '_template.json'));
    const n = projectFiles().length + 1;
    Object.assign(t, { slug, order: n, number: String(n).padStart(2, '0'), draft: true });
    t.cover.src = `${slug}/cover`;
    t.sections.forEach((s) => (s.figures ?? []).forEach((f) => { f.src = `${slug}/${f.src.split('/')[1]}`; }));
    writeJson(file, t);
    return send(res, 200, { created: `${slug}.json` });
  }
  if (m === 'POST' && p === '/api/order') {
    const { files } = JSON.parse((await body(req)).toString('utf8'));
    files.forEach((file, i) => {
      const fp = projectPath(file); const j = readJson(fp);
      if (j.order !== i + 1) { j.order = i + 1; writeJson(fp, j); }
    });
    return send(res, 200, { ordered: files.length });
  }
  if (m === 'PUT' && p.startsWith('/api/experience/')) {
    const file = decodeURIComponent(p.slice('/api/experience/'.length));
    if (!/^[a-z0-9-]+\.json$/.test(file)) return send(res, 400, { error: 'Bad file name' });
    const data = JSON.parse((await body(req)).toString('utf8'));
    writeJson(rel('content/experience', file), data);
    return send(res, 200, { saved: file });
  }
  if (m === 'PUT' && (p === '/api/site' || p === '/api/profile' || p === '/api/home' || p === '/api/skills-evidence' || p === '/api/credentials' || p === '/api/timeline')) {
    const data = JSON.parse((await body(req)).toString('utf8'));
    writeJson(rel(`content/${p.slice(5)}.json`), data);
    return send(res, 200, { saved: p.slice(5) });
  }
  if (m === 'POST' && p === '/api/upload') {
    const kind = url.searchParams.get('kind');
    const name = (url.searchParams.get('name') || '').toLowerCase();
    const original = path.basename(decodeURIComponent(req.headers['x-filename'] || 'upload'));
    const ext = path.extname(original).toLowerCase();
    const buf = await body(req, MAX_UPLOAD);
    const tmp = path.join(ROOT, 'private', `upload-${Date.now()}${ext}`);
    fs.mkdirSync(path.dirname(tmp), { recursive: true });
    fs.writeFileSync(tmp, buf);
    try {
      if (kind === 'media') {
        const slug = url.searchParams.get('slug') || '';
        if (!SAFE_NAME.test(slug) || !SAFE_NAME.test(name)) throw new Error('Choose a project and a figure name (lowercase, hyphens).');
        if (['.mp4', '.webm', '.mov'].includes(ext) && hasFfmpeg()) {
          // videos: re-encoded for the web (H.264, no audio, fast start) with a poster frame,
          // so a figure entry can be pasted as it is
          const dest = rel('public/media', slug, `${name}.mp4`);
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          const enc = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-an', '-c:v', 'libx264', '-crf', '27', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-vf', 'scale=min(1600\\,iw):-2', '-movflags', '+faststart', dest]);
          if (enc.status !== 0) throw new Error(`Video could not be converted: ${String(enc.stderr).slice(0, 300)}`);
          const still = path.join(ROOT, 'private', `poster-${Date.now()}.png`);
          spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', '1', '-i', tmp, '-frames:v', '1', still]);
          let poster = '';
          if (fs.existsSync(still)) { const r = await optimise(still, `${slug}/${name}`, original); poster = r.key; fs.rmSync(still, { force: true }); }
          const kb = Math.round(fs.statSync(dest).size / 1024);
          return send(res, 200, { message: `Video saved (${kb} KB). Add to a section's figures: { "src": "${poster || `${slug}/<poster image>`}", "video": "${slug}/${name}.mp4", "alt": "...", "caption": "...", "source": "..." }` });
        }
        if (['.mp4', '.webm', '.stl', '.glb'].includes(ext)) {
          const dest = rel('public/media', slug, `${name}${ext}`);
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.copyFileSync(tmp, dest);
          const hint = ['.stl', '.glb'].includes(ext)
            ? `3D model saved. Add it to a section: "models": [{ "src": "${slug}/${name}${ext}", "title": "...", "caption": "...", "units": "mm" }].`
            : `Video saved. Add "video": "${slug}/${name}${ext}" to a figure, with an image "src" as its poster.`;
          return send(res, 200, { message: hint });
        }
        if (!['.png', '.jpg', '.jpeg', '.webp', '.tif', '.tiff', '.gif'].includes(ext)) throw new Error('Images: PNG, JPEG, WebP, TIFF. Videos: MP4, WebM. 3D models: STL, GLB.');
        const r = await optimise(tmp, `${slug}/${name}`, original);
        return send(res, 200, { message: `Saved ${r.file} (${r.w} x ${r.h}). Use "src": "${r.key}".` });
      }
      if (kind === 'document') {
        if (!SAFE_NAME.test(name)) throw new Error('Choose a file name (lowercase, hyphens).');
        if (!['.pdf', '.step', '.stp', '.stl', '.zip'].includes(ext)) throw new Error('Documents: PDF, STEP, STL or ZIP.');
        const dest = rel('public/documents', `${name}${ext}`);
        backup(dest); fs.copyFileSync(tmp, dest);
        return send(res, 200, { message: `Saved. Link it with "href": "/documents/${name}${ext}" in a project's documents. Anything in public/ is downloadable by visitors once deployed.` });
      }
      if (kind === 'certificate') {
        // an original certificate PDF, copied byte for byte; it stays unpublished until you set "approved": true
        if (!SAFE_NAME.test(name)) throw new Error('Choose a file name (lowercase, hyphens), e.g. ansys-fsae-2025.');
        if (ext !== '.pdf' || buf.subarray(0, 5).toString() !== '%PDF-') throw new Error('Certificates must be the original PDF from the issuer.');
        const dest = rel('public/documents/certificates', `${name}.pdf`);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        backup(dest); fs.copyFileSync(tmp, dest);
        const sha256 = createHash('sha256').update(buf).digest('hex');
        let pages = 1, width = 0, height = 0, previewNote = '';
        const info = spawnSync('pdfinfo', [dest]);
        if (info.status === 0) { const mm = /Pages:\s+(\d+)/.exec(String(info.stdout)); if (mm) pages = Number(mm[1]); }
        const png = path.join(ROOT, 'private', `cert-${Date.now()}`);
        const r = spawnSync('pdftoppm', ['-png', '-r', '200', '-f', '1', '-l', '1', '-singlefile', dest, png]);
        if (r.status === 0 && fs.existsSync(`${png}.png`)) {
          const sharp = (await import('sharp')).default;
          const outDir = rel('public/media/certificates'); fs.mkdirSync(outDir, { recursive: true });
          for (const w of [1400, 700]) {
            const o = await sharp(`${png}.png`).resize({ width: w }).webp({ quality: 82 }).toFile(path.join(outDir, `${name}-${w}.webp`));
            if (w === 1400) { width = o.width; height = o.height; }
          }
          fs.rmSync(`${png}.png`, { force: true });
        } else previewNote = ' pdftoppm (Poppler) was not found, so make the two previews by hand: public/media/certificates/NAME-1400.webp and NAME-700.webp.';
        const doc = { pdf: `/documents/certificates/${name}.pdf`, preview: `/media/certificates/${name}`, width, height, pages, bytes: buf.length, sha256, source: 'Original PDF from the issuer, published unchanged. Record where it was found in the private certificate register, not here.', privacy: 'Describe what the document shows and confirm there are no ID numbers, QR codes, contact details or metadata you would not publish.', approved: false };
        return send(res, 200, { message: `Certificate copied unchanged (SHA-256 ${sha256.slice(0, 12)}...).${previewNote} Paste this as the "document" of its entry in credentials.json, check it, then set "approved": true: ${JSON.stringify(doc)}` });
      }
      if (kind === 'cv') {
        if (ext !== '.pdf' || buf.subarray(0, 5).toString() !== '%PDF-') throw new Error('The CV must be a PDF.');
        const site = readJson(rel('content/site.json'));
        const dest = rel('public', site.cv.replace(/^\//, ''));
        backup(dest); fs.copyFileSync(tmp, dest);
        site.cvUpdated = new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
        writeJson(rel('content/site.json'), site);
        return send(res, 200, { message: `CV replaced and dated ${site.cvUpdated}. The old file is in private/backups/.` });
      }
      throw new Error('Unknown upload type');
    } finally { fs.rmSync(tmp, { force: true }); }
  }
  if (m === 'POST' && p === '/api/check') return send(res, 200, await runCheck());
  if (m === 'POST' && p === '/api/preview') {
    if (!preview) {
      preview = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['next', 'dev', '-p', String(PREVIEW_PORT), '-H', '127.0.0.1'], {
        cwd: ROOT, env: { ...process.env, SHOW_DRAFTS: '1', NEXT_TELEMETRY_DISABLED: '1' }, stdio: 'inherit',
      });
      preview.on('exit', () => { preview = null; });
    }
    return send(res, 200, { url: `http://localhost:${PREVIEW_PORT}` });
  }
  send(res, 404, { error: 'Not found' });
}

const server = http.createServer(async (req, res) => {
  const host = (req.headers.host || '').toLowerCase();
  const allowed = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
  const origin = req.headers.origin;
  if (!allowed.includes(host) || (origin && !allowed.some((a) => origin === `http://${a}`))) return send(res, 403, { error: 'Studio only accepts requests from this computer.' });
  const url = new URL(req.url, `http://${host}`);
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (url.pathname.startsWith('/media/')) {
      const f = path.normalize(rel('public', url.pathname));
      if (!f.startsWith(rel('public', 'media')) || !fs.existsSync(f)) return send(res, 404, 'Not found', 'text/plain');
      res.writeHead(200, { 'Content-Type': f.endsWith('.webp') ? 'image/webp' : 'application/octet-stream' });
      return fs.createReadStream(f).pipe(res);
    }
    return send(res, 200, fs.readFileSync(rel('scripts', 'studio.html')), 'text/html; charset=utf-8');
  } catch (e) {
    send(res, 400, { error: e.message });
  }
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Portfolio Studio: http://localhost:${PORT}  (local only; Ctrl+C to stop)`);
});
process.on('SIGINT', () => { preview?.kill(); process.exit(0); });
