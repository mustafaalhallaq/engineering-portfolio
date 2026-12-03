// Release regression suite for the built site. Not part of the build.
//
//   npm i --no-save playwright            (and: npx playwright install firefox webkit)
//   node scripts/regress.mjs <base-url> <browser> [out-dir]
//
// <base-url> is the served export, with its base path, e.g. http://localhost:3200 or
// http://localhost:3200/engineering-portfolio. <browser> is chromium, msedge, chrome,
// firefox or webkit. WebKit is Playwright's WebKit build: it shares Safari's engine but is
// not Safari, so its results are reported as WebKit, never as Safari.
//
// Checks: every page at 1440 and 390 px (status, console errors, failed requests, broken
// images, horizontal scroll, development overlays), the three approved aerospace files and
// the July revision, the ANSYS result stations, mechanical animation, Laboratory controls
// and charts, the drawing register and the sheet transition, Quick View, the CV, the Khutwa
// links, indexing tags, reduced motion and the no-WebGL fallback. Prints PASS/FAIL lines and
// a summary; exits 1 if anything fails.
import { createRequire } from 'module';
import { mkdirSync } from 'fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('playwright-core'); }

const [, , B0 = 'http://localhost:3200', which = 'chromium', OUT = 'regress-out'] = process.argv;
const B = B0.replace(/\/$/, '');
mkdirSync(OUT, { recursive: true });
const engine = which === 'firefox' ? pw.firefox : which === 'webkit' ? pw.webkit : pw.chromium;
const launch = (noGL = false) => engine.launch({
  ...(which === 'msedge' || which === 'chrome' ? { channel: which } : {}),
  ...(which === 'chromium' && !noGL ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } : {}),
  ...(noGL && engine === pw.chromium ? { args: ['--disable-webgl', '--disable-webgl2', '--disable-3d-apis'] } : {}),
  ...(noGL && which === 'firefox' ? { firefoxUserPrefs: { 'webgl.disabled': true } } : {}),
});
const R = [];
const ok = (name, pass, info = '') => { R.push({ name, pass }); console.log(`${pass ? 'PASS' : 'FAIL'} [${which}] ${name}${info ? '  ' + info : ''}`); };
let b = await launch();
const page = async (w = 1440, h = 900, opts = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, ...(opts.mobile && which !== 'firefox' ? { isMobile: true, hasTouch: true } : {}), ...(opts.reduced ? { reducedMotion: 'reduce' } : {}) });
  await ctx.addInitScript(() => { try { localStorage.setItem('gfx-quality', 'medium'); } catch { /* private mode */ } });
  const p = await ctx.newPage(); p.errs = []; p.bad = []; p.models = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') p.errs.push(m.text()); });
  p.on('response', (r) => { if (r.status() >= 400) p.bad.push(`${r.status()} ${r.url()}`); if (/\/models\//.test(r.url())) p.models.push(`${r.status()} ${r.url().split('/').pop()}`); });
  return p;
};
const clean = (p) => { p.errs.length = 0; p.bad.length = 0; };
const PAGES = ['/', '/projects/', '/projects/morphing-uav-wing/', '/projects/htu-mars-rover-arm/', '/projects/rc-car/', '/projects/adaptive-gripper/', '/projects/compressed-air-engine/', '/experience/', '/experience/epsilon/', '/khutwa/', '/about/', '/cv/', '/recruiter/', '/certificates/'];
const ENVS = ['/projects/morphing-uav-wing/', '/projects/htu-mars-rover-arm/', '/projects/rc-car/', '/projects/adaptive-gripper/', '/projects/compressed-air-engine/', '/experience/epsilon/', '/khutwa/'];
const slow = (u) => /projects\/.|epsilon/.test(u);

// 0. no horizontal scroll at the in-between sizes: tablet portrait, phone landscape, short laptop
{
  const sizes = [[768, 1024], [844, 390], [1024, 768], [1366, 680]];
  const over = [];
  for (const [w, h] of sizes) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage();
    for (const u of PAGES) { await p.goto(B + u, { waitUntil: 'domcontentloaded', timeout: 120000 }); const sw = await p.evaluate(() => document.documentElement.scrollWidth); if (sw > w) over.push(`${w}x${h} ${u} ${sw}`); }
    await ctx.close();
  }
  ok('no horizontal scroll at 768x1024, 844x390, 1024x768, 1366x680', !over.length, over.slice(0, 4).join(' | '));
}

// 1. every page, desktop and phone
for (const [w, h, mobile] of [[1440, 900, false], [390, 844, true]]) {
  const p = await page(w, h, { mobile });
  for (const u of PAGES) {
    const r = await p.goto(B + u, { waitUntil: 'load', timeout: 120000 }); await p.waitForTimeout(slow(u) ? 6000 : 2500);
    const i = await p.evaluate(() => ({
      broken: [...document.images].filter((x) => x.complete && x.naturalWidth === 0 && x.loading !== 'lazy').map((x) => x.src.split('/').pop()),
      overlay: !!document.querySelector('nextjs-portal, [data-nextjs-toast], #__next-build-watcher, [data-nextjs-dev-tools-button]'),
      hscroll: document.documentElement.scrollWidth > innerWidth + 1,
      robots: document.querySelector('meta[name=robots]')?.getAttribute('content') ?? '',
      title: document.title,
    }));
    ok(`${w}px ${u}`, r.status() === 200 && !p.errs.length && !p.bad.length && !i.broken.length && !i.overlay && !i.hscroll && !/noindex/.test(i.robots),
      JSON.stringify({ errs: p.errs.slice(0, 2), bad: p.bad.slice(0, 2), broken: i.broken, overlay: i.overlay, hscroll: i.hscroll, robots: i.robots }));
    await p.screenshot({ path: `${OUT}/${which}-${w}${u.replace(/\//g, '_') || '_'}.png` });
    clean(p);
  }
  await p.context().close();
}

// 2. indexing: robots.txt and sitemap allow crawling
{
  const p = await page();
  const [robots, sitemap] = await Promise.all(['/robots.txt', '/sitemap.xml'].map((f) => p.request.get(B + f).then(async (r) => `${r.status()} ${(await r.text()).replace(/\s+/g, ' ').slice(0, 160)}`)));
  ok('robots.txt allows crawling', /^200/.test(robots) && !/Disallow: \/\s*($|User|Sitemap)/.test(robots), robots);
  ok('sitemap.xml lists the pages', /^200/.test(sitemap) && (sitemap.match(/<loc>/g) || []).length >= 1, sitemap.slice(0, 120));
  await p.context().close();
}

// 3. aerospace: files, July revision, ANSYS stations, laboratory charts
{
  const p = await page();
  await p.goto(B + '/projects/morphing-uav-wing/', { waitUntil: 'load' }); await p.waitForTimeout(8000);
  const files = await p.evaluate(async (b) => Promise.all(['july-wing-2026.glb', 'uav-report-fea.bin', 'uav-report-geom.bin'].map(async (f) => `${f}:${(await fetch(b + '/models/' + f)).status}`)), B);
  ok('aerospace: three approved model files served', files.every((x) => x.endsWith(':200')), files.join(' '));
  const st = await p.locator('.env-views button').allTextContents();
  const seen = [];
  for (let i = 0; i < st.length; i++) {
    await p.locator('.env-views button').nth(i).click(); await p.waitForTimeout(3000);
    seen.push(`${st[i].trim()}=${((await p.locator('.env-legend-float').first().textContent().catch(() => '')) || '').slice(0, 20)}`);
    if (/Pressure|Stress|Mode/.test(st[i])) await p.screenshot({ path: `${OUT}/${which}-aero-${i}.png` });
  }
  ok('aerospace: ANSYS pressure, stress and mode legends', ['Pressure', 'von Mises', 'Relative'].every((k) => seen.some((s) => s.includes(k))), seen.join(' | '));
  await p.getByRole('button', { name: 'Laboratory' }).click(); await p.waitForTimeout(1200);
  const charts = await p.locator('#env-tech svg path, #env-tech svg circle').count();
  ok('aerospace: laboratory solver charts drawn', charts > 0, `${charts} marks`);
  const july = p.locator('#env-tech button, #env-tech label').filter({ hasText: /July/ }).first();
  if (await july.count()) { await july.click(); await p.waitForTimeout(6000); }
  const cap = (await p.locator('.env-caption-k').first().textContent().catch(() => '')) || '';
  ok('aerospace: July 2026 revision', /July 2026 revision/.test(cap) && p.models.some((m) => m.startsWith('200') && m.includes('july-wing-2026.glb')), cap);
  await p.screenshot({ path: `${OUT}/${which}-aero-july.png` });
  ok('aerospace: no console errors', !p.errs.length, p.errs.slice(0, 2).join(' | '));
  await p.context().close();
}

// 4. mechanical animation and laboratory controls
for (const u of ['/projects/compressed-air-engine/', '/projects/adaptive-gripper/', '/projects/rc-car/', '/projects/htu-mars-rover-arm/', '/experience/epsilon/']) {
  const p = await page();
  await p.goto(B + u, { waitUntil: 'load' }); await p.waitForTimeout(7000);
  const canvas = p.locator('.env-canvas canvas');
  const a = await canvas.screenshot(); await p.waitForTimeout(900); const c = await canvas.screenshot();
  const moving = Buffer.compare(a, c) !== 0;
  await p.getByRole('button', { name: 'Laboratory' }).click(); await p.waitForTimeout(800);
  const n = await p.locator('#env-tech input[type=range]').count();
  const before = await p.locator('#env-tech output').allTextContents();
  if (n) await p.locator('#env-tech input[type=range]').first().evaluate((el) => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, String(+el.min + (+el.max - +el.min) * 0.8)); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  await p.waitForTimeout(700);
  const after = await p.locator('#env-tech output').allTextContents();
  const charts = await p.locator('#env-tech svg path, #env-tech svg circle, #env-tech canvas').count();
  const auto = /engine|gripper|rc-car/.test(u);
  ok(`${u}: ${auto ? 'animates on its own, ' : ''}${n} sliders respond, chart drawn`, (!auto || moving) && (n === 0 || JSON.stringify(before) !== JSON.stringify(after)) && (charts > 0 || /epsilon/.test(u)) && !p.errs.length,
    `moving ${moving}, charts ${charts}, errs ${p.errs.slice(0, 1)}`);
  await p.screenshot({ path: `${OUT}/${which}-lab${u.replace(/\//g, '_')}.png` });
  await p.context().close();
}

// 5. register on every environment, and the sheet transition end to end
{
  const p = await page();
  for (const u of ENVS) {
    await p.goto(B + u, { waitUntil: 'domcontentloaded' });
    const r = await p.evaluate(() => ({ tabs: document.querySelectorAll('.reg-tabs a').length, cur: document.querySelector('.reg-tabs a[aria-current=page]')?.getAttribute('aria-label'), prev: document.querySelector('.reg-prev')?.getAttribute('href'), next: document.querySelector('.reg-next')?.getAttribute('href') }));
    const rel = await p.evaluate(() => [...document.querySelectorAll('section[aria-label*="related"] a[href*="/projects/"]')].map((a) => a.getAttribute('href')));
    const dup = rel.filter((h) => h === r.prev || h === r.next);
    ok(`register ${u}`, r.tabs === 7 && !!r.cur && !!r.prev && !!r.next && !dup.length, JSON.stringify({ ...r, relatedDuplicates: dup }));
  }
  await p.goto(B + '/projects/adaptive-gripper/', { waitUntil: 'load' }); await p.waitForTimeout(7000);
  await p.evaluate(() => { window.__sheet = []; new MutationObserver(() => { const v = document.documentElement.dataset.sheet; if (v && window.__sheet.at(-1) !== v) window.__sheet.push(v); }).observe(document.documentElement, { attributes: true }); });
  // downloads cancelled by the quick page changes above are not errors of the transition
  clean(p);
  await p.locator('.reg-next').click();
  await p.waitForURL(/compressed-air-engine/, { timeout: 15000 }).catch(() => {});
  await p.waitForFunction(() => (window.__sheet || []).includes('reveal'), null, { timeout: 9000 }).catch(() => {});
  await p.waitForTimeout(1500);
  const phases = await p.evaluate(() => window.__sheet || []);
  const drawn = await p.evaluate(() => !!document.querySelector('.env-canvas canvas'));
  ok('sheet transition gripper to engine', /compressed-air-engine/.test(p.url()) && phases.includes('cover') && phases.includes('reveal') && drawn && !p.errs.length, `phases ${phases.join('>')}, errs ${p.errs.slice(0, 1)}`);
  await p.context().close();
}

// 6. Quick View, CV, Khutwa links
{
  const p = await page();
  await p.goto(B + '/', { waitUntil: 'load' }); await p.waitForTimeout(2000);
  await p.getByRole('button', { name: 'Quick view' }).first().click(); await p.waitForTimeout(700);
  const qv = await p.evaluate(() => !!document.querySelector('dialog[open]'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  const closed = await p.evaluate(() => !document.querySelector('dialog[open]'));
  ok('Recruiter Quick View opens and closes', qv && closed);
  const cv = await p.request.get(B + '/documents/Mustafa_Alhallaq_CV.pdf');
  const cvBody = await cv.body();
  await p.goto(B + '/cv/', { waitUntil: 'domcontentloaded' });
  ok('CV PDF served, dated December 2026', cv.status() === 200 && cvBody.subarray(0, 5).toString() === '%PDF-' && /December 2026/.test(await p.content()), `${cv.status()} ${cvBody.length} bytes`);
  const links = {};
  for (const u of ['/', '/khutwa/', '/about/', '/recruiter/', '/experience/', '/cv/']) {
    await p.goto(B + u, { waitUntil: 'domcontentloaded' });
    links[u] = await p.evaluate(() => [...document.querySelectorAll('a[href^="https://khutwajo.com"]')].map((a) => `${a.target}|${a.rel}`));
  }
  const allOk = Object.values(links).every((l) => l.length > 0 && l.every((x) => x.startsWith('_blank') && /noopener/.test(x)));
  ok('Khutwa links on home, Khutwa, About, Recruiter, Experience and CV open khutwajo.com in a new tab', allOk, JSON.stringify(Object.fromEntries(Object.entries(links).map(([k, v]) => [k, v.length]))));
  await p.context().close();
}

// 6b. V5: certificate archive, PDF viewer, evidence centre, structured data
{
  const p = await page();
  const creds = JSON.parse((await import('fs')).readFileSync(new URL('../content/credentials.json', import.meta.url), 'utf8')).credentials.filter((c) => c.document?.approved);
  const served = await Promise.all(creds.map(async (c) => { const r = await p.request.get(B + c.document.pdf); const body = await r.body(); return r.status() === 200 && body.length === c.document.bytes; }));
  ok('certificates: every approved PDF served byte for byte in size', served.length > 0 && served.every(Boolean), `${served.filter(Boolean).length}/${served.length}`);
  await p.goto(B + '/certificates/', { waitUntil: 'load' }); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'View certificate' }).first().click();
  let drawn = false;
  for (let i = 0; i < 20 && !drawn; i++) { await p.waitForTimeout(500); drawn = await p.evaluate(() => { const c = document.querySelector('dialog.pdfv[open] canvas'); return !!c && !c.hidden && c.width > 200; }); }
  await p.screenshot({ path: `${OUT}/${which}-certificate-viewer.png` });
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  const closed = await p.evaluate(() => !document.querySelector('dialog.pdfv[open]'));
  ok('certificates: PDF viewer renders the original and closes with Esc', drawn && closed && !p.errs.length, p.errs.slice(0, 2).join(' | '));
  await p.goto(B + '/recruiter/', { waitUntil: 'load' });
  const ev = await p.evaluate(() => ({ projects: document.querySelectorAll('.evc-project').length, rows: document.querySelectorAll('.evc-table tbody tr').length, basis: [...document.querySelectorAll('.evc-table .ev')].every((e) => e.textContent.trim().length > 0) }));
  ok('recruiter: evidence centre lists every project and the basis of each figure', ev.projects >= 5 && ev.rows > 20 && ev.basis, JSON.stringify(ev));
  await p.goto(B + '/', { waitUntil: 'domcontentloaded' });
  const ld = await p.evaluate(() => { try { const j = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent); return (j['@graph'] || []).map((x) => x['@type']).join(','); } catch (e) { return 'invalid ' + e.message; } });
  ok('structured data: Person and WebSite JSON-LD parse', /Person/.test(ld) && /WebSite/.test(ld), ld);
  await p.context().close();
}

// 7. reduced motion: no sheet, no arrival sweep
{
  const p = await page(1440, 900, { reduced: true });
  await p.goto(B + '/projects/adaptive-gripper/', { waitUntil: 'load' }); await p.waitForTimeout(5000);
  await p.evaluate(() => { window.__sheetSeen = false; new MutationObserver(() => { if (document.querySelector('.sheet-tx') || document.documentElement.dataset.sheet) window.__sheetSeen = true; }).observe(document.body, { childList: true, subtree: true }); });
  await p.locator('.reg-next').click();
  await p.waitForURL(/compressed-air-engine/, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(1500);
  const seen = await p.evaluate(() => window.__sheetSeen === true);
  ok('reduced motion: navigation works without the sheet transition', /compressed-air-engine/.test(p.url()) && !seen && !p.errs.length, `sheet seen ${seen}`);
  await p.context().close();
}

// 8. no WebGL: still images and a plain message instead of a blank canvas
{
  await b.close(); b = await launch(true);
  const p = await page();
  // WebKit has no switch to turn WebGL off, so there the page is told no WebGL context can be made
  if (which === 'webkit') await p.context().addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/i.test(t) ? null : g.call(this, t, ...a); }; });
  await p.goto(B + '/projects/compressed-air-engine/', { waitUntil: 'load' }); await p.waitForTimeout(4000);
  const env = await p.evaluate(() => ({ status: document.querySelector('.env-status')?.textContent ?? '', img: !!document.querySelector('.env-fallback') && document.querySelector('.env-fallback').naturalWidth > 0 }));
  await p.screenshot({ path: `${OUT}/${which}-nowebgl-engine.png` });
  await p.goto(B + '/', { waitUntil: 'load' }); await p.waitForTimeout(3000);
  const home = await p.evaluate(() => ({ cls: document.querySelector('.home')?.className ?? '', posters: [...document.querySelectorAll('.home-posters img')].filter((i) => i.naturalWidth > 0).length }));
  await p.screenshot({ path: `${OUT}/${which}-nowebgl-home.png` });
  ok('no WebGL: environment shows its still image and message; home shows poster frames', /not available/.test(env.status) && env.img && (/no-webgl/.test(home.cls) || home.posters > 0) && !p.errs.filter((e) => !/WebGL|webgl/.test(e)).length,
    JSON.stringify({ ...env, ...home, errs: p.errs.slice(0, 2) }));
  await p.context().close();
}

await b.close();
const fails = R.filter((r) => !r.pass);
console.log(`\n[${which}] ${R.length - fails.length}/${R.length} passed${fails.length ? '; failed: ' + fails.map((f) => f.name).join(', ') : ''}`);
process.exit(fails.length ? 1 : 0);
