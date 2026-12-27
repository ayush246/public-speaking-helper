// Which points on the notes card have been said? No browser APIs.
const SMALL = new Set('the and for with that this from our your their about into have has was were are is of to in on at a an my we it be by or as i you they not but will can more than then so do if'.split(' '));
const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const stem = (w) => (w.length > 4 ? w.replace(/(?:ments?|ings?|ures?|ions?|ers?|ies|ed|es|ly|s|e|y)$/, '') : w.replace(/s$/, ''));
const terms = (t) => (t.toLowerCase().replace(/%/g, ' percent ').replace(/(\d)[,.](?=\d)/g, '$1').match(/[\p{L}\p{N}]+/gu) || []).map((w) => String(NUMBERS[w] ?? w)).filter((w) => !SMALL.has(w)).map(stem).filter(Boolean);
const same = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));

/** One point per line of the notes card. Lines starting with # are headings. Lines without any telling word are left alone. */
export const parsePoints = (notes) => (notes || '').split('\n').map((l) => l.replace(/^\s*(?:[-*•–]|\d+[.)])\s*/, '').trim()).filter((l) => l && !l.startsWith('#')).map((text) => ({ text, terms: [...new Set(terms(text.replace(/\[[^\]]*\]/g, ' ')))] })).filter((p) => p.terms.length).slice(0, 12);

/** Said, if most of its telling words came up close together. */
export function covered(point, speech, reach = 40) {
  const said = terms(speech), need = Math.max(1, Math.ceil(point.terms.length * 0.6)), hits = []; said.forEach((w, i) => point.terms.forEach((t, k) => { if (same(t, w)) hits.push([i, k]); }));
  return hits.some(([from], a) => new Set(hits.slice(a).filter(([i]) => i - from <= reach).map(([, k]) => k)).size >= need);
}
