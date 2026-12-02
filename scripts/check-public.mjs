#!/usr/bin/env node
/**
 * Public build gate. Runs after every `npm run build` (and so in the Pages workflow) and
 * fails the build if the static export contains anything from the private development
 * package: private CAD exports, the asset lab page, or references to either.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.argv[2] || 'out';
if (!existsSync(root)) { console.error(`check-public: ${root}/ not found`); process.exit(1); }

const forbiddenPaths = [/^models\/private(\/|$)/, /^lab(\/|$)/, /\.(sldprt|sldasm|step|stp|x_t|igs|iges)$/i];
const forbiddenText = [/models\/private/, /private\/aircraft/, /aircraft\.glb/, /rc-gearbox/, /gripper-assembly/, /Asset lab/, /Final Wing/i];
const textExt = /\.(html|js|txt|json|css|xml|map)$/i;

const problems = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const rel = relative(root, p).split('\\').join('/');
    if (forbiddenPaths.some((r) => r.test(rel))) { problems.push(`file: ${rel}`); continue; }
    if (statSync(p).isDirectory()) { walk(p); continue; }
    if (!textExt.test(name)) continue;
    const s = readFileSync(p, 'utf8');
    for (const r of forbiddenText) if (r.test(s)) problems.push(`text ${r} in ${rel}`);
  }
};
walk(root);
if (problems.length) {
  console.error('check-public: the public build contains private material:\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log(`check-public: ${root}/ is clean (no private CAD, lab page or references)`);
