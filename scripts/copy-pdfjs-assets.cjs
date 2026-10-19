const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const pdfjsDistDir = path.join(rootDir, 'node_modules', 'pdfjs-dist');
const publicDir = path.join(rootDir, 'public');

if (!fs.existsSync(pdfjsDistDir)) {
  console.warn('[copy-pdfjs-assets] Warning: node_modules/pdfjs-dist not found, skipping asset copy.');
  process.exit(0);
}

if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

// 1. Copy pdf.worker.min.mjs
const workerSrc = path.join(pdfjsDistDir, 'build', 'pdf.worker.min.mjs');
const workerDest = path.join(publicDir, 'pdf.worker.min.mjs');
if (fs.existsSync(workerSrc)) {
  fs.copyFileSync(workerSrc, workerDest);
  console.log('[copy-pdfjs-assets] Copied pdf.worker.min.mjs to public/');
}

// 2. Copy cmaps
const cmapsSrc = path.join(pdfjsDistDir, 'cmaps');
const cmapsDest = path.join(publicDir, 'cmaps');
if (fs.existsSync(cmapsSrc)) {
  fs.cpSync(cmapsSrc, cmapsDest, { recursive: true, force: true });
  console.log('[copy-pdfjs-assets] Copied cmaps/ to public/cmaps/');
}

// 3. Copy standard_fonts
const fontsSrc = path.join(pdfjsDistDir, 'standard_fonts');
const fontsDest = path.join(publicDir, 'standard_fonts');
if (fs.existsSync(fontsSrc)) {
  fs.cpSync(fontsSrc, fontsDest, { recursive: true, force: true });
  console.log('[copy-pdfjs-assets] Copied standard_fonts/ to public/standard_fonts/');
}

// 4. Copy wasm (JPEG2000 / JBIG2 decoders)
const wasmSrc = path.join(pdfjsDistDir, 'wasm');
const wasmDest = path.join(publicDir, 'wasm');
if (fs.existsSync(wasmSrc)) {
  fs.cpSync(wasmSrc, wasmDest, { recursive: true, force: true });
  console.log('[copy-pdfjs-assets] Copied wasm/ to public/wasm/');
}

console.log('[copy-pdfjs-assets] PDF.js assets successfully synchronized.');
