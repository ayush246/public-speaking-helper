// Makes public/audio from recordings of real rooms and things. Every clip is CC0, from Freesound by way of the FSD50K data set.
// Cuts, cleans, evens out, closes loops, and writes how loud each piece is (A-weighted) so that the app can play it at its true level.
// Needs ffmpeg. Usage: node tools/sounds.mjs [folder for the originals]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { average, loudest, weighted } from '../test/lib/loudness.mjs';
const R = 44100, raw = process.argv[2] || 'node_modules/.cache/sounds', out = 'public/audio', XF = 1.5; mkdirSync(raw, { recursive: true });

// Steady sounds: id, from, to, and a filter if the microphone missed the low end (ventilation is brought to the usual curve for rooms). `even` rides the level so that nobody hears the loop come round.
const LOOPS = {
  'talk-few': [[69307, 0, 27], [260121, 0, 26]], 'talk-room': [[260122, 0, 20], [69307, 4, 27]], 'talk-hall': [[424866, 0, 12], [17123, 0, 13]], 'talk-party': [[260123, 0, 22], [414297, 0, 26.5], [266192, 0, 12.5]], 'talk-square': [[340971, 0, 13.5], [199340, 0, 25.5]],
  air: [[362431, 0, 14, 'bass=g=13:f=130'], [330265, 3, 18, 'bass=g=13:f=240']], wind: [[135447, 0, 14], [69509, 0, 9.5]], traffic: [[212186, 0, 28], [394913, 0, 20.5]], crickets: [[395207, 1, 20], [129678, 0.5, 15]],
};
// Single events: id, how many to keep, and optionally shortest, longest and the silence that ends one; or exact times.
const HITS = {
  clap: [[361710, 1], [361712, 1], [361713, 1], [361729, 1]], keys: [[417548, 5, 0.8, 3.5, 0.25], [390459, 3, 0.6, 2.6, 0.2], [360502, 3, 0.25, 2, 0.4]],
  paper: [[319154, 3, 0.04, 0.6, 0.3], [59878, 3, 0.15, 1.4, 0.08], [199347, 2, 0.15, 1.4, 0.08]], creak: [[118570, 4, 0.25, 1.2], [117289, 1, 0.2, 1]], whisper: [[193809, 2, 1, 7]],
  glass: [[119133, 2, 0.05, 1.6], [119839, 1, 0.05, 1.6], [136469, 2, 0.05, 1.8], [178178, 1, 0.05, 2], [272478, 2, 0.05, 1.8]], cutlery: [[11592, 1, 0.05, 1.2], [60475, 1, 0.05, 1.2], [118568, 4, 0.05, 1, 0.1], [193060, 3, 0.05, 1, 0.12]], smash: [[353626, 1]],
  ring: [[138272, 1]], buzz: [[77392, 1, 0.8, 1.4]], door: [[360497, { from: 0.55, to: 5.4 }], [93771, { from: 0.45, to: 4 }]], step: [[388504, 6, 0.08, 0.3], [119914, 4, 0.08, 0.3]], siren: [[203720, { from: 0, to: 11 }]],
  bird: [[431748, 6, 0.2, 1.4], [189523, 1, 0.3, 2.6], [189521, 1, 0.3, 2.6]], 'laugh-soft': [[242240, { from: 0, to: 1.8 }], [242236, { from: 0, to: 2.4 }], [242231, { from: 0, to: 2.3 }]], 'laugh-group': [[337795, { from: 0, to: 6.6 }], [403058, { from: 0, to: 6 }], [324894, { from: 0, to: 3.3 }]], 'laugh-crowd': [[262978, { from: 0, to: 6.7 }], [262979, { from: 0, to: 3.6 }], [262983, { from: 0, to: 3.4 }], [337716, { from: 0, to: 5.4 }]],
  cough: [[87412, 1, 0.1, 1.5], [93031, 1, 0.1, 2], [142604, 2, 0.1, 1.5], [146873, 1, 0.1, 1.6], [155905, 1, 0.1, 2], [142603, 1, 0.1, 1.5]],
  'clap-room': [[432329, { from: 0, to: 6.4 }], [432333, { from: 0, to: 6.7 }], [393571, { from: 2, to: 16 }]], 'clap-hall': [[277021, { from: 0, to: 6.3 }], [277020, { from: 0, to: 6.6 }], [381359, { from: 0, to: 14.5 }]], cheer: [[182571, { from: 0, to: 7.9 }], [397434, { from: 0, to: 12 }]],
};
const LOW = { 'laugh-soft': 130, 'laugh-group': 130, 'laugh-crowd': 130, 'clap-room': 150, 'clap-hall': 150, cheer: 130, cough: 90, door: 45, air: 30, traffic: 30, wind: 60, crickets: 1500, bird: 1200, clap: 150, glass: 500, cutlery: 400, keys: 150, paper: 200, whisper: 200 }; // below this there is only rumble

const get = async (id) => { const f = `${raw}/${id}.wav`; if (existsSync(f)) return; for (const set of ['dev', 'eval']) { const q = await fetch(`https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/${set}/${id}.wav`); if (q.ok) return writeFileSync(f, Buffer.from(await q.arrayBuffer())); } throw new Error(`No clip ${id}`); };
const read = (f, low, more = '') => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-af', `highpass=f=${low},highpass=f=${low}${more && ',' + more}`, '-ac', '1', '-ar', String(R), '-f', 'f32le', '-'], { maxBuffer: 1e9 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const write = (name, x) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(R), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', '4', `${out}/${name}.ogg`], { input: Buffer.from(x.buffer, x.byteOffset, x.byteLength) });
const peak = (x) => { let m = 1e-9; for (const v of x) m = Math.max(m, Math.abs(v)); return m; }, scale = (x, k) => x.map((v) => v * k);
function even(x, share = 0.75) {
  const w = weighted(x, R), k = Math.round(R * 0.1), e = []; for (let i = 0; i < x.length; i += k) { let s = 0, n = 0; for (let j = Math.max(0, i - R); j < Math.min(x.length, i + R); j++, n++) s += w[j] * w[j]; e.push(5 * Math.log10(s / n + 1e-14) * 2); }
  const mid = [...e].sort((a, b) => a - b)[e.length >> 1], g = e.map((v) => 10 ** (Math.max(-15, Math.min(12, (mid - v) * share)) / 20)); return x.map((v, i) => { const p = i / k, a = Math.floor(p), b = Math.min(g.length - 1, a + 1); return v * (g[a] + (g[b] - g[a]) * (p - a)); });
}
/** A lone bang inside a steady sound gives the loop away: hold it down. */
function tame(x, over = 10) { const w = weighted(x, R), k = 441, e = []; for (let i = 0; i < x.length; i += k) { let s = 0; for (let j = i; j < Math.min(x.length, i + k); j++) s += w[j] * w[j]; e.push(10 * Math.log10(s / k + 1e-14)); } const lim = [...e].sort((a, b) => a - b)[e.length >> 1] + over, cut = e.map((v) => Math.min(0, lim - v)), soft = cut.map((_, i) => { let m = 0; for (let j = -2; j <= 6; j++) m = Math.min(m, (cut[i - j] ?? 0) * (j < 0 ? 1 + j / 4 : 1 - j / 8)); return 10 ** (m / 20); }); return x.map((v, i) => { const p = i / k, a = Math.floor(p), b = Math.min(soft.length - 1, a + 1); return v * (soft[a] + (soft[b] - soft[a]) * (p - a)); }); }
function close(x) { const f = Math.round(XF * R), n = x.length - f, y = x.slice(0, n); for (let i = 0; i < f; i++) { const u = (i / f) * Math.PI / 2; y[i] = x[i] * Math.sin(u) + x[n + i] * Math.cos(u); } return y; }
function events(x, count, min = 0.03, max = 3, gap = 0.16) {
  const w = weighted(x, R), k = 220, e = []; for (let i = 0; i + k <= x.length; i += k) { let s = 0; for (let j = i; j < i + k; j++) s += w[j] * w[j]; e.push(10 * Math.log10(s / k + 1e-14)); }
  const top = Math.max(...e), floor = [...e].sort((a, b) => a - b)[Math.floor(e.length * 0.1)], th = Math.max(top - 32, floor + 7), found = []; let on = -1, last = 0;
  e.forEach((v, i) => { if (v > th) { if (on < 0) on = i; last = i; } else if (on >= 0 && i - last > (gap * R) / k) { found.push([on, last]); on = -1; } }); if (on >= 0) found.push([on, last]);
  return found.map(([a, b]) => ({ a: a * k, b: (b + 1) * k, top: Math.max(...e.slice(a, b + 1)) })).filter((v) => v.b - v.a >= min * R && v.b - v.a <= max * R).sort((p, q) => q.top - p.top).slice(0, count).sort((p, q) => p.a - q.a).map((v) => piece(x, v.a / R - 0.006, v.b / R + 0.12, 0.004, 0.11));
}
function piece(x, from, to, fin = 0.02, fout = 0.25) { const y = x.slice(Math.max(0, Math.round(from * R)), Math.min(x.length, Math.round(to * R))), a = Math.round(fin * R), b = Math.min(y.length, Math.round(fout * R)); for (let i = 0; i < a; i++) y[i] *= i / a; for (let i = 0; i < b; i++) y[y.length - 1 - i] *= Math.sin((i / b) * Math.PI / 2); return y; }

const ids = [...new Set([LOOPS, HITS].flatMap((o) => Object.values(o).flatMap((v) => v.map((r) => r[0]))))]; for (let i = 0; i < ids.length; i += 6) await Promise.all(ids.slice(i, i + 6).map(get));
const list = { loops: {}, hits: {} }, round = (v) => +v.toFixed(1); for (const f of readdirSync(out)) if (/\.ogg$/.test(f)) unlinkSync(`${out}/${f}`);
for (const [name, from] of Object.entries(LOOPS)) list.loops[name] = from.map(([id, a, b, more], i) => { let x = read(`${raw}/${id}.wav`, LOW[name] || 90, more).slice(a * R, b * R); x = close(tame(even(x), name.startsWith('talk') ? 8 : 10)); x = scale(x, 0.7 / peak(x)); const file = `${name}-${i + 1}`; write(file, x); return { file, secs: +(x.length / R).toFixed(4), dB: round(average(x, R)) }; });
for (const [name, from] of Object.entries(HITS)) {
  const all = from.flatMap(([id, n, ...o]) => { const x = read(`${raw}/${id}.wav`, LOW[name] || 60), got = typeof n === 'object' ? [piece(x, n.from, n.to)] : events(x, n, ...o); if (!got.length) console.log('nothing found in', name, id); return got.map((y) => scale(y, 0.8 / peak(y))); });
  const pad = Math.round(0.05 * R), buf = new Float32Array(all.reduce((s, y) => s + y.length + pad, pad)); let at = pad; const cuts = all.map((y) => { buf.set(y, at); const c = [+(at / R).toFixed(4), +(y.length / R).toFixed(4), round(loudest(y, R))]; at += y.length + pad; return c; }); write(name, buf); list.hits[name] = { file: name, cuts };
}
writeFileSync(`${out}/sounds.json`, JSON.stringify(list)); writeFileSync(`${raw}/used.json`, JSON.stringify(ids));
for (const [k, v] of Object.entries(list.hits)) console.log(k, v.cuts.map(([, d, l]) => `${d.toFixed(2)}s ${l}`).join(' | ')); for (const [k, v] of Object.entries(list.loops)) console.log(k, v.map((f) => `${f.secs.toFixed(1)}s ${f.dB}`).join(' | '));
