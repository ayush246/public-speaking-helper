// Turns written lines into the sounds Kokoro speaks. Its own dictionary lacks many everyday forms
// ("payments", "emailing") and would silently skip them, so those are worked out here.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = ['', '', ...'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')];
export function spell(n) {
  if (n < 20) return ONES[n]; if (n < 100) return TENS[(n / 10) | 0] + (n % 10 ? ' ' + ONES[n % 10] : ''); if (n < 1000) return `${ONES[(n / 100) | 0]} hundred${n % 100 ? ' and ' + spell(n % 100) : ''}`;
  for (const [v, w] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']]) if (n >= v) return `${spell(Math.floor(n / v))} ${w}${n % v ? (n % v < 100 ? ' and ' : ' ') + spell(n % v) : ''}`; return String(n);
}
const year = (n) => (n >= 2000 && n < 2010 ? spell(n) : `${spell((n / 100) | 0)} ${n % 100 ? (n % 100 < 10 ? 'oh ' : '') + spell(n % 100) : 'hundred'}`);
const number = (s) => { const [a, b] = s.replace(/,/g, '').split('.'), n = Number(a); if (!Number.isSafeInteger(n) || n >= 1e15) return [...a].map((d) => ONES[d]).join(' '); return spell(n) + (b ? ' point ' + [...b].map((d) => ONES[d]).join(' ') : ''); };
const ORD = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
/** Digits, money and symbols as words. */
export function wordsFor(text) {
  const N = '(\\d[\\d,]*(?:\\.\\d+)?)', big = { k: 'thousand', m: 'million', bn: 'billion', b: 'billion' };
  return text.replace(/[’‘]/g, "'").replace(/[–—]/g, ' — ').replace(/&/g, ' and ').replace(/(\w)\/(\w)/g, '$1 $2')
    .replace(new RegExp(`([$£€])${N}\\s?(k|m|bn|b|thousand|million|billion|trillion)?\\b`, 'gi'), (_, c, n, u) => `${number(n)} ${u ? (big[u.toLowerCase()] || u) + ' ' : ''}${{ $: 'dollar', '£': 'pound', '€': 'euro' }[c]}${n === '1' && !u ? '' : 's'}`)
    .replace(new RegExp(`${N}\\s?%`, 'g'), (_, n) => number(n) + ' percent').replace(/\b(\d+)(?:st|nd|rd|th)\b/gi, (_, n) => { const w = spell(Number(n)).split(' '), l = w.pop(); return [...w, ORD[l] || (l.endsWith('y') ? l.slice(0, -1) + 'ieth' : l + 'th')].join(' '); })
    .replace(/\b(1[1-9]\d\d|20\d\d)\b(?![,.]\d)/g, (_, y) => year(Number(y))).replace(/\b(\d{1,2}):(\d\d)\b/g, (_, h, m) => `${spell(Number(h))} ${m === '00' ? "o'clock" : (Number(m) < 10 ? 'oh ' : '') + spell(Number(m))}`).replace(new RegExp(N, 'g'), (_, n) => ' ' + number(n) + ' ');
}

// CMU's phone names in Kokoro's alphabet.
const ARPA = { AA: 'ɑ', AE: 'æ', AH: 'ʌ', AO: 'ɔ', AW: 'W', AY: 'I', B: 'b', CH: 'ʧ', D: 'd', DH: 'ð', EH: 'ɛ', ER: 'ɜɹ', EY: 'A', F: 'f', G: 'ɡ', HH: 'h', IH: 'ɪ', IY: 'i', JH: 'ʤ', K: 'k', L: 'l', M: 'm', N: 'n', NG: 'ŋ', OW: 'O', OY: 'Y', P: 'p', R: 'ɹ', S: 's', SH: 'ʃ', T: 't', TH: 'θ', UH: 'ʊ', UW: 'u', V: 'v', W: 'w', Y: 'j', Z: 'z', ZH: 'ʒ' };
const arpa = (s) => s.split(' ').map((p) => { const m = p.match(/^([A-Z]+)(\d?)$/), v = ARPA[m[1]]; return m[2] === '1' ? 'ˈ' + v : m[2] === '2' ? 'ˌ' + v : m[1] === 'AH' && m[2] === '0' ? 'ə' : m[1] === 'ER' ? 'əɹ' : v; }).join('');
// A last resort for invented names: letters roughly as English says them.
const RULES = [['tion', 'ʃən'], ['ough', 'O'], ['igh', 'I'], ['tch', 'ʧ'], ['sch', 'sk'], ['ch', 'ʧ'], ['sh', 'ʃ'], ['th', 'θ'], ['ph', 'f'], ['wh', 'w'], ['ck', 'k'], ['ng', 'ŋ'], ['qu', 'kw'], ['ee', 'i'], ['ea', 'i'], ['oo', 'u'], ['ou', 'W'], ['ow', 'O'], ['ai', 'A'], ['ay', 'A'], ['oa', 'O'], ['oi', 'Y'], ['oy', 'Y'], ['au', 'ɔ'], ['aw', 'ɔ'], ['er', 'əɹ'], ['ar', 'ɑɹ'], ['or', 'ɔɹ'], ...Object.entries({ a: 'æ', b: 'b', c: 'k', d: 'd', e: 'ɛ', f: 'f', g: 'ɡ', h: 'h', i: 'ɪ', j: 'ʤ', k: 'k', l: 'l', m: 'm', n: 'n', o: 'ɑ', p: 'p', q: 'k', r: 'ɹ', s: 's', t: 't', u: 'ʌ', v: 'v', w: 'w', x: 'ks', y: 'i', z: 'z' })];
const guess = (w) => { let out = '', stress = true, i = 0; const s = w.replace(/([^aeiou])e$/, '$1').replace(/(.)\1/g, '$1'); while (i < s.length) { const [k, v] = RULES.find(([x]) => s.startsWith(x, i)) || [s[i], '']; out += stress && /^[aeiouy]/.test(k) ? ((stress = false), 'ˈ' + v) : v; i += k.length; } return out; };

export class Pronouncer {
  constructor(kokoroDir, cmuFile) {
    this.base = new Map(); for (const l of readFileSync(join(kokoroDir, 'lexicon-us-en.txt'), 'utf8').split('\n')) { const i = l.indexOf(' '); if (i > 0) { const w = l.slice(0, i); if (!this.base.has(w)) this.base.set(w, l.slice(i + 1).trim().replace(/ /g, '')); } }
    this.cmu = new Map(); if (existsSync(cmuFile)) for (const l of readFileSync(cmuFile, 'utf8').split('\n')) { const i = l.indexOf(' '); if (i > 0) this.cmu.set(l.slice(0, i), l.slice(i + 1).split('#')[0].trim()); }
    this.known = new Set(readFileSync(join(kokoroDir, 'tokens.txt'), 'utf8').split('\n').map((l) => l.replace(/ \d+\s*$/, '')).filter((c) => c.length === 1).map((c) => c));
  }
  word(raw) {
    const w = raw.toLowerCase(), b = this.base; if (/^[A-Z]{2,5}$/.test(raw) && !b.has(w) && !this.cmu.has(w) || /^[B-DF-HJ-NP-TV-XZ]{2,6}s?$/.test(raw)) return [...raw.replace(/s$/, '')].map((c) => this.letter(c)).join(' ') + (/s$/.test(raw) ? 'z' : '');
    if (b.has(w)) return b.get(w); const z = (p) => p + (/[ptkfθ]$/.test(p) ? 's' : /[szʃʒʧʤ]$/.test(p) ? 'ᵻz' : 'z'), d = (p) => p + (/[td]$/.test(p) ? 'ᵻd' : /[pkfθsʃʧ]$/.test(p) ? 't' : 'd'), stem = (...c) => c.find((x) => x.length > 1 && b.has(x)); let r;
    if ((r = w.match(/^(.+)'s$/)) && (b.has(r[1]) || this.cmu.has(r[1]))) return z(this.word(r[1])); if ((r = w.match(/^(.+)s'$/))) return this.word(r[1] + 's');
    if (/s$/.test(w) && !/ss$/.test(w) && (r = stem(w.slice(0, -1), /ies$/.test(w) ? w.slice(0, -3) + 'y' : '', /es$/.test(w) ? w.slice(0, -2) : ''))) return z(b.get(r));
    if (/ed$/.test(w) && (r = stem(w.slice(0, -2), w.slice(0, -1), w.slice(0, -3), /ied$/.test(w) ? w.slice(0, -3) + 'y' : ''))) return d(b.get(r));
    if (/ing$/.test(w) && (r = stem(w.slice(0, -3), w.slice(0, -3) + 'e', w.slice(0, -4)))) return b.get(r) + 'ɪŋ'; if (/ly$/.test(w) && (r = stem(w.slice(0, -2)))) return b.get(r) + 'li';
    if (this.cmu.has(w)) return arpa(this.cmu.get(w)); return guess(w.replace(/[^a-z]/g, ''));
  }
  letter(c) { return { A: 'ˈA', W: 'dˈʌbᵊlju' }[c] || this.base.get(c.toLowerCase()) || guess(c.toLowerCase()); }
  /** One array of code points per sentence, as the voice model wants them. */
  codepoints(text) {
    let out = ''; for (const t of wordsFor(text).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').match(/[A-Za-z]+(?:'[A-Za-z]+)*'?|[.,!?;:…—]+/g) || []) { if (/[a-z]/i.test(t)) out += (out ? ' ' : '') + this.word(t); else out = out.trimEnd() + (t[0] === '—' ? ' —' : t.includes('?') ? '?' : t[0]); }
    return [...out.trim()].filter((c) => this.known.has(c) || c === ' ').map((c) => c.codePointAt(0));
  }
}
