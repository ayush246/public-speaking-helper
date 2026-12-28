// Loudness the way a sound level meter shows it: A-weighted, in dB. Shared by the sound tool and the sound check.
const first = (x, [b0, b1, a1]) => { let px = 0, py = 0; for (let i = 0; i < x.length; i++) { const v = x[i]; py = b0 * v + b1 * px - a1 * py; px = v; x[i] = py; } return x; };
export function weighted(pcm, rate) {
  const x = Float64Array.from(pcm), k = (f) => Math.tan((Math.PI * f) / rate), hp = (f) => { const w = k(f); return [1 / (1 + w), -1 / (1 + w), (w - 1) / (1 + w)]; }, lp = (f) => { const w = k(Math.min(f, rate * 0.45)); return [w / (1 + w), w / (1 + w), (w - 1) / (1 + w)]; };
  for (const s of [hp(20.6), hp(20.6), hp(107.7), hp(737.9), lp(12194), lp(12194)]) first(x, s);
  return x.map((v) => v * 1.2589);
}
const dB = (p) => 10 * Math.log10(p + 1e-14);
/** Average level (LAeq). */
export const average = (pcm, rate) => { let s = 0; for (const v of weighted(pcm, rate)) s += v * v; return dB(s / pcm.length); };
/** The highest a meter set to "fast" would show (LAFmax). */
export const loudest = (pcm, rate) => { const a = 1 - Math.exp(-1 / (0.125 * rate)); let y = 0, m = 0; for (const v of weighted(pcm, rate)) { y += a * (v * v - y); if (y > m) m = y; } return dB(m); };
/** Level of each stretch of `secs`. */
export const course = (pcm, rate, secs = 1) => { const x = weighted(pcm, rate), k = Math.round(secs * rate), out = []; for (let i = 0; i + k <= x.length; i += k) { let s = 0; for (let j = i; j < i + k; j++) s += x[j] * x[j]; out.push(dB(s / k)); } return out; };
