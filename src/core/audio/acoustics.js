// How a place sounds, worked out from its size and what it is made of.
// The first reflections come from mirror images of the source in every wall; the tail follows from how much sound the room soaks up, per octave.
export const BANDS = [125, 250, 500, 1000, 2000, 4000];
/** Share of the sound each material swallows at 125 Hz … 4 kHz. Usual textbook values. */
export const SOAK = {
  carpet: [0.02, 0.06, 0.14, 0.37, 0.6, 0.65], tiles: [0.45, 0.5, 0.6, 0.75, 0.85, 0.8], plasterboard: [0.29, 0.1, 0.05, 0.04, 0.07, 0.09], plaster: [0.01, 0.02, 0.02, 0.03, 0.04, 0.05], glass: [0.18, 0.06, 0.04, 0.03, 0.02, 0.02], panels: [0.28, 0.22, 0.17, 0.09, 0.1, 0.11],
  parquet: [0.04, 0.04, 0.07, 0.06, 0.06, 0.07], seats: [0.52, 0.68, 0.85, 0.97, 0.93, 0.85], drapes: [0.14, 0.35, 0.55, 0.72, 0.7, 0.65], paving: [0.02, 0.02, 0.03, 0.03, 0.04, 0.05], front: [0.4, 0.4, 0.42, 0.45, 0.48, 0.5], grass: [0.11, 0.26, 0.6, 0.69, 0.92, 0.95], hedge: [0.6, 0.65, 0.75, 0.8, 0.88, 0.92], sky: [1, 1, 1, 1, 1, 1],
};
const PERSON = [0.2, 0.3, 0.4, 0.45, 0.5, 0.45], AIR = [0, 0, 0.002, 0.004, 0.009, 0.029], C = 343;
// size: width, height, depth in metres. at: where you stand, from the left wall, the floor and the wall you face. source: how far off a typical listener sits.
// walls: left, right, floor, ceiling, facing, behind. soft: extra square metres of a material inside.
export const PLACES = {
  office: { size: [9.2, 2.95, 11.5], at: [4.6, 1.62, 9.5], source: 4, people: 10, walls: ['plasterboard', 'glass', 'carpet', 'tiles', 'panels', 'plasterboard'], soft: { seats: 4 } },
  pitch: { size: [8, 2.9, 9], at: [4, 1.62, 7], source: 4, people: 6, walls: ['panels', 'plasterboard', 'carpet', 'tiles', 'glass', 'plasterboard'], soft: { seats: 3 } },
  video: { size: [3.6, 2.5, 4.4], at: [1.8, 1.2, 1.2], source: 0.7, people: 1, walls: ['plasterboard', 'plasterboard', 'parquet', 'plasterboard', 'glass', 'plasterboard'], soft: { seats: 4, drapes: 6 } },
  auditorium: { size: [20, 8, 25], at: [10, 2.25, 20], source: 8, people: 0, walls: ['panels', 'panels', 'carpet', 'plasterboard', 'drapes', 'drapes'], soft: { seats: 230 } },
  square: { size: [34, 14, 52], at: [17, 1.68, 44], source: 7, people: 0, open: true, walls: ['front', 'front', 'paving', 'sky', 'front', 'front'] },
  family: { size: [16, 5, 20], at: [8, 1.62, 14], source: 3, people: 0, open: true, walls: ['hedge', 'hedge', 'grass', 'sky', 'front', 'front'] },
  wedding: { size: [11, 5.5, 18], at: [5.5, 1.64, 14.5], source: 5, people: 60, walls: ['plaster', 'plaster', 'parquet', 'plaster', 'plaster', 'plaster'], soft: { drapes: 75, seats: 10 } },
  interview: { size: [8, 2.9, 9], at: [4, 1.25, 6], source: 2.2, people: 4, walls: ['plasterboard', 'glass', 'carpet', 'tiles', 'plasterboard', 'plasterboard'], soft: { seats: 2 } },
  lesson: { size: [8.4, 3.1, 12], at: [4.2, 1.62, 10], source: 5, people: 22, walls: ['plaster', 'glass', 'parquet', 'tiles', 'plaster', 'plaster'], soft: { drapes: 4 } },
};
/** Square metres of perfect absorber the room amounts to, and how long it rings (seconds to fall 60 dB), per octave. */
export function reckon({ size: [w, h, d], walls, people = 0, soft = {} }) {
  const area = [h * d, h * d, w * d, w * d, w * h, w * h], S = area.reduce((a, b) => a + b), V = w * h * d;
  const soak = BANDS.map((_, k) => { const a = walls.reduce((s, m, i) => s + area[i] * SOAK[m][k], 0) / S; return -S * Math.log(1 - Math.min(0.99, a)) + people * PERSON[k] + Object.entries(soft).reduce((s, [m, n]) => s + n * SOAK[m][k], 0) + AIR[k] * V; });
  return { soak, ring: soak.map((a) => (0.161 * V) / a) };
}
/** Splits a signal into octaves that add up to exactly the signal again. */
function band(x, rate, k) {
  const low = (f) => { let y = x; for (const q of [0.541, 1.307]) { const w = (2 * Math.PI * f) / rate, c = Math.cos(w), a = Math.sin(w) / (2 * q), n = 1 + a, b0 = (1 - c) / 2 / n, a1 = (-2 * c) / n, a2 = (1 - a) / n, o = new Float32Array(y.length); let s1 = 0, s2 = 0; for (let i = 0; i < y.length; i++) { const v = y[i], r = b0 * v + s1; s1 = 2 * b0 * v - a1 * r + s2; s2 = b0 * v - a2 * r; o[i] = r; } y = o; } return y; };
  const hi = k < 5 ? low(BANDS[k] * Math.SQRT2) : x, lo = k ? low(BANDS[k] / Math.SQRT2) : null; return lo ? hi.map((v, i) => v - lo[i]) : hi;
}
/** What reaches your two ears after the direct sound, for a source that is 1 loud at one metre. */
export function response(place, rate, random = Math.random) {
  const { size, walls, at, source, open } = place, { soak, ring } = reckon(place), V = size[0] * size[1] * size[2], mix = open ? 0.75 : Math.max(0.018, (2 * Math.sqrt(V)) / 1000), secs = open ? 0.8 : Math.min(3, Math.max(...ring) * 1.15 + 0.05), n = Math.ceil(secs * rate);
  const src = [at[0] + 0.4, 1.25, Math.max(0.3, at[2] - source)], direct = Math.hypot(...src.map((v, i) => v - at[i])), t0 = direct / C, far = (mix + t0) * C, bands = BANDS.map(() => [new Float32Array(n), new Float32Array(n)]), reach = size.map((s) => Math.ceil(far / (2 * s)) + 1);
  const put = (s, e, k, v) => { const i = Math.round(s); if (i >= 0 && i < n) bands[k][e][i] += v; };
  for (let ix = -reach[0]; ix <= reach[0]; ix++) for (let iy = -reach[1]; iy <= reach[1]; iy++) for (let iz = -reach[2]; iz <= reach[2]; iz++) for (let m = 0; m < 8; m++) {
    const flip = [m & 1, (m >> 1) & 1, m >> 2], i3 = [ix, iy, iz], p = i3.map((q, a) => 2 * q * size[a] + (flip[a] ? -src[a] : src[a]) - at[a]), dist = Math.hypot(...p); if (dist > far) continue;
    const hits = i3.flatMap((q, a) => [Math.abs(q - flip[a]), Math.abs(q)]), order = hits.reduce((a, b) => a + b); if (!order) continue; // walls in pairs: left/right, floor/ceiling, facing/behind
    const side = p[0] / dist, t = (dist / C - t0) * rate, rough = Array.from({ length: 10 }, () => [random() * order * 0.0016 * rate, random() < 0.5 ? -1 : 1]);
    for (let k = 0; k < 6; k++) { let g = 1 / dist; hits.forEach((c, i) => { if (c) g *= (1 - SOAK[walls[i]][k]) ** (c / 2); }); if (g < 1e-5) continue; g *= 10 ** ((-4.343 * AIR[k] * dist) / 20);
      for (let e = 0; e < 2; e++) { const s = e ? side : -side, ear = g * (1 - Math.max(0, -s) * [0.05, 0.1, 0.2, 0.35, 0.5, 0.6][k]), at0 = t - s * 0.00033 * rate + 0.00033 * rate; put(at0, e, k, ear * 0.75); for (const [late, sign] of rough) put(at0 + late, e, k, (sign * ear * 0.66) / Math.sqrt(10)); } }
  }
  if (!open) for (let k = 0; k < 6; k++) { const q = 13.8155 / ring[k], a = Math.sqrt((((16 * Math.PI) / soak[k]) * q) / rate); for (let e = 0; e < 2; e++) for (let i = 0; i < n; i++) { const t = i / rate; if (t < mix * 0.6) continue; const u = Math.min(1, (t - mix * 0.6) / (mix * 0.6)); bands[k][e][i] += a * Math.exp((-q * (t + t0)) / 2) * u * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()); } }
  return [0, 1].map((e) => { const out = new Float32Array(n); for (let k = 0; k < 6; k++) { const y = band(bands[k][e], rate, k); for (let i = 0; i < n; i++) out[i] += y[i]; } const f = Math.round(0.02 * rate); for (let i = 0; i < f; i++) out[n - 1 - i] *= i / f; return out; });
}
/** Power of a response from 250 Hz to 2 kHz, where voices live, against a single click of height 1. */
export function energy(pair, rate) { let sum = 0; for (const x of pair) for (let k = 1; k < 5; k++) { const y = band(x, rate, k); let e = 0; for (const v of y) e += v * v; sum += e / ((BANDS[k] * Math.SQRT1_2 * 2) / rate) / 8; } return sum; }
