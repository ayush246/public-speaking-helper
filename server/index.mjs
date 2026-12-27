// The local half of the app: hears you, gives the audience voices, and passes questions to
// the language model. Listens on this computer only. Also serves the built app.
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Pronouncer } from './speech.mjs';
import { MODELS, MIND, REVIEW, OLLAMA, have, choose } from './models.mjs';
import { wakeOllama } from './ollama.mjs';
import { Gate } from './gate.mjs';

const PORT = Number(process.env.GREENROOM_PORT || 5210), quiet = process.env.QUIET;
const sherpa = createRequire(import.meta.url)('sherpa-onnx-node');
const log = (...a) => quiet || console.log('[greenroom]', ...a);

/* ---------- Models ---------- */
let ears = null, voice = null, say = null, installed = [], voiceQueue = Promise.resolve();
let loaded = null; // a status answer waits for the models, so nobody is told they are missing while they load
const load = async () => {
  if (have(MODELS.hear)) {
    const d = MODELS.hear.path;
    ears = new sherpa.OnlineRecognizer({
      featConfig: { sampleRate: 16000, featureDim: 80 },
      modelConfig: { transducer: { encoder: join(d, 'encoder.int8.onnx'), decoder: join(d, 'decoder.int8.onnx'), joiner: join(d, 'joiner.int8.onnx') }, tokens: join(d, 'tokens.txt'), numThreads: 4, provider: 'cpu', debug: 0 },
    });
  }
  if (have(MODELS.speak)) {
    const d = MODELS.speak.path;
    voice = await sherpa.OfflineTts.createAsync({ model: { kokoro: { model: join(d, 'model.onnx'), voices: join(d, 'voices.bin'), tokens: join(d, 'tokens.txt'), lexicon: join(d, 'lexicon-us-en.txt') }, numThreads: 6, provider: 'cpu', debug: 0 }, maxNumSentences: 1 });
    say = new Pronouncer(d, join(MODELS.words.path, MODELS.words.check));
  }
  log('hearing', ears ? 'ready' : 'missing (npm run setup)', '| voices', voice ? 'ready' : 'missing (npm run setup)');
};
const checkMind = async () => {
  try { const t = await (await fetch(OLLAMA + '/api/tags', { signal: AbortSignal.timeout(2000) })).json(); installed = t.models.map((m) => m.name); } catch { installed = []; }
  return installed.includes(MIND);
};

/* ---------- HTTP ---------- */
// Other websites open in the same browser must not be able to use this server.
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const trusted = (req) => LOCAL.test('http://' + (req.headers.host || '')) && (!req.headers.origin || LOCAL.test(req.headers.origin));
const ROOT = fileURLToPath(new URL('../dist/greenroom/browser/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.md': 'text/plain; charset=utf-8' };

const server = http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (!trusted(req)) { res.writeHead(403).end(); return; }
  if (path === '/local/status') { await loaded; res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ hear: !!ears, speak: !!voice, mind: await checkMind(), model: MIND, review: choose(true, installed)[0] })); return; }
  if (path === '/local/mind' && req.method === 'POST') return think(req, res);
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  let file; try { file = normalize(join(ROOT, decodeURIComponent(path))); } catch { res.writeHead(400).end(); return; }
  if (!file.startsWith(ROOT.replace(/[\\/]$/, '') + sep)) { res.writeHead(403).end(); return; }
  if (!existsSync(file) || statSync(file).isDirectory()) file = extname(file) ? '' : join(ROOT, 'index.html');
  if (!file || !existsSync(file)) { res.writeHead(404, { 'content-type': 'text/plain' }).end(path === '/' ? 'Run "npm run build" first.' : 'Not found'); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'content-length': statSync(file).size });
  if (req.method === 'HEAD') res.end(); else createReadStream(file).on('error', () => res.destroy()).pipe(res);
});

const hold = (model, keep_alive) => fetch(OLLAMA + '/api/chat', { method: 'POST', body: JSON.stringify({ model, keep_alive, options: { num_ctx: 6144 }, messages: [] }) });
/** Gets the quick model into memory before it is needed, and a larger one out of its way. */
async function wakeMind() { try { if (!installed.includes(MIND)) return; if (choose(true, installed).length > 1) await hold(REVIEW, 0); await hold(MIND, '20m'); return true; } catch { /* the audience stays quiet */ } }

/** Streams plain text from the language model. Closing the request stops the generation. */
async function think(req, res) {
  let body = ''; for await (const c of req) { body += c; if (body.length > 2e5) { res.writeHead(413).end(); return; } }
  const stop = new AbortController(); res.on('close', () => stop.abort());
  try {
    const { system, prompt, temperature = 0.7, max = 120, schema, halt, deep } = JSON.parse(body);
    const ask = (model) => fetch(OLLAMA + '/api/chat', { method: 'POST', signal: stop.signal, body: JSON.stringify({ model, think: false, stream: true, keep_alive: model === MIND ? '20m' : '2m', format: schema, options: { temperature, num_ctx: 6144, num_predict: max, stop: halt }, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] }) });
    let r; for (const model of choose(deep, installed)) { r = await ask(model); if (r.ok) break; log('mind:', model, 'answered', r.status); } // too large for this computer? The quick one can do it
    if (!r.ok) { res.writeHead(502).end(); return; }
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    let rest = ''; const dec = new TextDecoder();
    for await (const chunk of r.body) { rest += dec.decode(chunk, { stream: true }); const lines = rest.split('\n'); rest = lines.pop(); for (const l of lines) if (l) { const t = JSON.parse(l).message?.content; if (t) res.write(t); } }
    res.end();
  } catch (e) { if (stop.signal.aborted) return; log('mind:', e.message); if (!res.headersSent) res.writeHead(502); res.end(); }
}

/* ---------- One live stream per page ---------- */
const wss = new WebSocketServer({ server, path: '/local/stream', maxPayload: 1 << 20, verifyClient: ({ req }) => trusted(req) });
wss.on('connection', (ws) => {
  let stream = null, gate = null, last = ''; const cancelled = new Set();
  const send = (o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
  // One unbroken stream per performance: restarting it at pauses would lose the first word after each one.
  const read = () => { const text = ears.getResult(stream).text.trim(); if (text && text !== last) { last = text; send({ type: 'heard', text }); } };
  ws.on('message', (data, binary) => {
    try {
      if (binary) {
        if (!stream) return;
        const n = data.length >> 1, x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = data.readInt16LE(i * 2) / 32768;
        for (const y of gate.pass(x)) stream.acceptWaveform({ samples: y, sampleRate: 16000 }); while (ears.isReady(stream)) ears.decode(stream);
        read(); return;
      }
      const m = JSON.parse(data);
      if (m.type === 'listen' && ears) { stream = ears.createStream(); gate = new Gate(); last = ''; wakeMind(); }
      else if (m.type === 'flush') { if (stream) { stream.acceptWaveform({ samples: new Float32Array(8000), sampleRate: 16000 }); while (ears.isReady(stream)) ears.decode(stream); read(); } stream = null; send({ type: 'flushed' }); }
      else if (m.type === 'cancel') cancelled.add(m.id);
      else if (m.type === 'say') voiceQueue = voiceQueue.then(() => speak(m)).catch((e) => { log('voice:', e.message); send({ type: 'said', id: m.id }); });
    } catch (e) { log('stream:', e.message); }
  });
  ws.on('close', () => { stream = null; cancelled.add('all'); });
  // Each sentence is sent as soon as it is ready, so long lines start quickly.
  async function speak({ id, text, voice: sid = 0, speed = 1 }) {
    const off = () => cancelled.has(id) || cancelled.has('all');
    if (voice && !off()) for (const part of String(text).slice(0, 600).match(/[^.!?…]+[.!?…]*["”’]?\s*/g) || []) {
      if (off()) break; const sounds = say.codepoints(part); if (!sounds.length) continue;
      const a = await voice.generateAsync({ text: '', enableExternalBuffer: false, generationConfig: { sid: Math.min(53, Math.max(0, sid | 0)), speed: Math.min(1.5, Math.max(0.6, speed)), phonemeCodepoints: [sounds] } });
      if (off() || ws.readyState !== 1) break;
      const out = Buffer.alloc(8 + a.samples.length * 2); out.writeUInt32LE(id, 0); out.writeUInt32LE(a.sampleRate, 4);
      for (let i = 0; i < a.samples.length; i++) out.writeInt16LE(Math.max(-1, Math.min(1, a.samples[i])) * 32767 | 0, 8 + i * 2);
      ws.send(out);
    }
    send({ type: 'said', id });
  }
});

server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Is the app already running?` : e); process.exit(1); });
server.listen(PORT, '127.0.0.1', () => log(`http://localhost:${PORT}`));
const mindUp = wakeOllama(); await (loaded = Promise.all([load(), mindUp]));
// Wake the language model so the first reaction isn't slow.
await checkMind(); if (await wakeMind()) log('audience minds ready', MIND, choose(true, installed).length > 1 ? '| feedback ' + REVIEW : ''); else log('audience minds missing: install Ollama and run npm run setup');
