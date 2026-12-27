// Transcript analysis (English).
const FILLERS = [
  /\b(?:u+m+|u+h+|e+r+m*|h+m+|a+h+)\b/gi,
  /\byou know\b(?! (?:what|how|why|that|the|who|where|when))/gi,
  /\bi mean\b/gi, /\b(?:sort|kind) of\b/gi,
  /\b(?:basically|literally|actually|honestly|obviously)\b/gi,
  /(?<!\b(?:would|i|you|we|they|look|looks|looked|feel|feels|felt|sound|sounds|seem|seems|something|things|stuff|was|is|it's|be|really|don't|didn't|do|did|more|much|just|people|people's)\s)\blike\b(?! (?:to|this|that)\b)/gi,
];

/** @returns {{start:number,end:number,word:string}[]} non-overlapping, in order */
export function findFillers(text) {
  const hits = [];
  for (const re of FILLERS) for (const m of text.matchAll(re)) hits.push({ start: m.index, end: m.index + m[0].length, word: m[0].toLowerCase() });
  hits.sort((a, b) => a.start - b.start);
  return hits.filter((h, i) => !i || h.start >= hits[i - 1].end);
}

export const wordCount = (text) => (text.match(/[\p{L}\p{N}’']+/gu) || []).length;

const STOP = new Set('about above after again also although always because been before being between both could does doing down during each even every from going gonna have having here into itself just know like made make many maybe more most much must only other our ours really right said same shall should some something still such than thank thanks that their them then there these they thing things think this those through today together under until upon very want well were what when where which while will with would year years your yours good morning evening everyone hello welcome people little actually basically'.split(' '));

/** Words the speaker leaned on, most used first. */
export function keyTerms(text, n = 5) {
  const c = new Map();
  for (const w of text.toLowerCase().match(/[a-z][a-z'-]{4,}/g) || []) if (!STOP.has(w)) c.set(w, (c.get(w) || 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1]).slice(0, n).map(([word, count]) => ({ word, count }));
}

export const saysThanks = (text) => /\bthank(?:s| you)\b(?:\W+\w+){0,4}\W*$/i.test(text.trim());
