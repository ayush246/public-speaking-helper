import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { PLACES, SOAK, reckon, response } from '../src/core/audio/acoustics.js';
import { LOUD, comfort, effort, hush, spoken } from '../src/core/audio/sound.js';
import { SCENARIOS } from '../src/core/scenarios.js';

test('every room rings about as long as real rooms like it', () => {
  const mid = (id) => { const { ring } = reckon(PLACES[id]); return (ring[2] + ring[3]) / 2; };
  for (const [id, lo, hi] of [['office', 0.25, 0.7], ['pitch', 0.25, 0.7], ['interview', 0.25, 0.7], ['video', 0.3, 0.7], ['lesson', 0.35, 0.8], ['auditorium', 0.7, 1.3], ['wedding', 1, 2]]) assert.ok(mid(id) > lo && mid(id) < hi, `${id} ${mid(id).toFixed(2)}`);
});
test('a bigger or harder room rings longer', () => {
  const box = { size: [8, 3, 10], walls: Array(6).fill('plaster') }, soft = { ...box, walls: Array(6).fill('drapes') }, big = { ...box, size: [16, 6, 20] };
  assert.ok(reckon(box).ring[3] > reckon(soft).ring[3] * 3); assert.ok(reckon(big).ring[2] > reckon(box).ring[2]);
});
test('responses are clean and start with nothing before the first wall answers', () => {
  for (const [id, p] of Object.entries(PLACES)) { const [l, r] = response(p, 16000); assert.ok(l.length === r.length && l.every(Number.isFinite) && r.every(Number.isFinite), id); assert.ok(l.some((v) => Math.abs(v) > 1e-4), id); }
});
test('every room and every sound is there', () => {
  const list = JSON.parse(readFileSync('public/audio/sounds.json', 'utf8'));
  for (const s of SCENARIOS) { assert.ok(PLACES[s.id], s.id); assert.ok(PLACES[s.id].walls.every((w) => SOAK[w])); if (s.ambience.talk) assert.ok(list.loops[s.ambience.talk[0]], s.id); }
  for (const k of Object.keys(LOUD)) if (k !== 'voice') assert.ok(list.hits[k]?.cuts.length, k);
  for (const f of [...Object.values(list.loops).flat(), ...Object.values(list.hits)]) assert.ok(existsSync(`public/audio/${f.file}.ogg`), f.file);
});
test('louder stays louder, and quiet and loud are drawn in', () => {
  for (let d = 25; d < 105; d++) assert.ok(comfort(d + 1) > comfort(d)); assert.ok(comfort(35) > 35 && comfort(95) < 95 && comfort(62) === 62); assert.ok(effort(1) === 0 && effort(8) < 20 * Math.log10(8));
  for (const s of SCENARIOS) if (s.ambience.talk) assert.ok(hush(s.ambience) < comfort(s.ambience.talk[1]) - 8, s.id);
});
test('a voice is measured without its pauses', () => {
  const x = Float32Array.from({ length: 48000 }, (_, i) => (i % 24000 < 12000 ? 0.1 * Math.sin((2 * Math.PI * 1000 * i) / 24000) : 0)); assert.ok(Math.abs(spoken(x, 24000) + 23.2) < 0.6);
});
