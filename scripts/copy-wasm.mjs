// Serve MediaPipe's runtime from this app, so head tracking never needs a CDN.
import fs from 'node:fs';
const from = 'node_modules/@mediapipe/tasks-vision/wasm';
fs.mkdirSync('public/wasm', { recursive: true });
for (const f of fs.readdirSync(from).filter((f) => f.startsWith('vision_'))) fs.copyFileSync(`${from}/${f}`, `public/wasm/${f}`);
