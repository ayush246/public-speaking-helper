// Serve the runtimes for head tracking and PDF slides from this app, so nothing is fetched from a CDN.
import fs from 'node:fs';
const from = 'node_modules/@mediapipe/tasks-vision/wasm';
fs.mkdirSync('public/wasm', { recursive: true });
for (const f of fs.readdirSync(from).filter((f) => f.startsWith('vision_'))) fs.copyFileSync(`${from}/${f}`, `public/wasm/${f}`);
fs.copyFileSync('node_modules/pdfjs-dist/build/pdf.worker.min.mjs', 'public/wasm/pdf.worker.min.mjs');
