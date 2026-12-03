#!/usr/bin/env node
/** Copies the PDF.js worker into public/vendor so the certificate viewer can load it from the site itself. */
import { copyFileSync, mkdirSync } from 'node:fs';
const out = new URL('../public/vendor/pdfjs/', import.meta.url);
mkdirSync(out, { recursive: true });
copyFileSync(new URL('../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url), new URL('pdf.worker.min.mjs', out));
console.log('vendor: PDF.js worker copied');
