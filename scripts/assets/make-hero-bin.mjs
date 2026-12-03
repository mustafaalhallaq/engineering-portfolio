// Derives public/models/uav-hero.bin from the approved public/models/uav-report-fea.bin:
// the same skin mesh with only what the home page's test section shows (imported pressure,
// mode 1 and mode 3). No value is changed; arrays are copied byte for byte.
// Usage: node scripts/assets/make-hero-bin.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync('public/models/uav-report-fea.bin');
const n = src.readUInt32LE(4);
const h = JSON.parse(src.subarray(8, 8 + n).toString());
const body = 8 + n;
const keep = ['position', 'index', 'pressure', 'mode_1', 'mode_3'];
const size = { float32: 4, int16: 2, uint16: 2, uint32: 4 };
const parts = []; const arrays = {}; let off = 0;
for (const k of keep) {
  const a = h.arrays[k];
  const bytes = a.length * size[a.dtype];
  parts.push(src.subarray(body + a.offset, body + a.offset + bytes));
  arrays[k] = { ...a, offset: off };
  off += bytes; const pad = (4 - (bytes % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; }
}
const header = { ...h, arrays, source: h.source + '; subset for the home page (scripts/assets/make-hero-bin.mjs)' };
let hj = Buffer.from(JSON.stringify(header));
const hp = (4 - ((8 + hj.length) % 4)) % 4; hj = Buffer.concat([hj, Buffer.from(' '.repeat(hp))]);
const pre = Buffer.alloc(8); pre.write('UFEA', 0); pre.writeUInt32LE(hj.length, 4);
writeFileSync('public/models/uav-hero.bin', Buffer.concat([pre, hj, ...parts]));
console.log('wrote public/models/uav-hero.bin', 8 + hj.length + off, 'bytes');
