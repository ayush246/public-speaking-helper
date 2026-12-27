// Turn-taking: when has the speaker finished a thought, and whose turn is it. No browser APIs.
const words = (t) => t.toLowerCase().match(/[\p{L}\p{N}'’]+/gu) || [];
const cap = (t) => t[0].toUpperCase() + t.slice(1), DANGLING = /\b(and|but|so|because|or|if|when|um+|uh+|the|to|of|a|an|my|our|your|is|was|with|for|in|on|at|i|we|they|that)[.?!,]?\s*$/i;
export const countWords = (t) => words(t).length;

/** Cuts the running transcript into thoughts the audience can react to while the speaker keeps going. */
export class ClauseFeed {
  constructor(onClause, clean = (t) => t) { this.onClause = onClause; this.clean = clean; this.text = ''; this.sent = 0; this.done = ''; }
  /** text is everything recognised since listening began. */
  hear(text) {
    this.text = text; if (this.sent > text.length) this.sent = text.length; // the recogniser took something back
    const fresh = text.slice(this.sent); let cut = 0; for (const m of fresh.matchAll(/[.?!](?=\s)/g)) cut = m.index + 1;
    if (cut && countWords(fresh.slice(0, cut)) >= 3) return this.emit(this.sent + cut);
    if (countWords(fresh) >= 16) { const at = [...fresh.matchAll(/, | (?=(?:and|but|so|because|which|who|when|if|then) )/gi)].map((m) => m.index).filter((i) => countWords(fresh.slice(0, i)) >= 6).pop(); if (at || countWords(fresh) >= 26) this.emit(this.sent + (at ?? fresh.lastIndexOf(' '))); }
  }
  /** The speaker paused: whatever has been said so far counts as a thought. */
  pause() { if (countWords(this.fresh)) { this.emit(this.text.length); this.breath = true; } }
  /** Listening started again from nothing (a lost connection). */
  restart() { this.pause(); this.text = ''; this.sent = 0; }
  get fresh() { return this.text.slice(this.sent).replace(/^[\s.?!,;:]+/, '').trim(); }
  emit(to) { if (/\w$/.test(this.text.slice(0, this.sent)) && /^\w/.test(this.text.slice(this.sent))) { const rest = this.text.slice(this.sent).match(/^\w+/)[0]; if (this.done) this.done += rest; this.sent += rest.length; if (this.sent >= to) return; } // the end of a word already passed on
    const raw = this.text.slice(this.sent, to).trim(), stop = raw.match(/^[.?!,;:]+/)?.[0], part = this.clean(raw.slice(stop?.length || 0).trim()); this.sent = to; if (stop && this.done && !/[.?!,;:]$/.test(this.done)) this.done += stop[0]; if (countWords(part)) { const before = this.done; this.done = this.join(part); this.breath = false; this.onClause(part, before); } }
  /** The recogniser leaves out most full stops, but the pauses say where they belong. */
  join(part) {
    if (!this.done) return cap(part); if (!this.breath || /[.?!,;:]$/.test(this.done)) return `${this.done} ${/[.?!]$/.test(this.done) ? cap(part) : part}`;
    return DANGLING.test(this.done) ? `${this.done} ${part}` : /^(and|but|or|which|that|who|because|to|of|with|for|in|on|at|until|than)\b/i.test(part) ? `${this.done}, ${part}` : `${this.done}. ${cap(part)}`;
  }
  /** Everything said, including the unfinished end. */
  get all() { return this.fresh ? this.join(this.fresh) : this.done; }
}

/** The whole sentence around a thought, for quoting it later. */
export function sentenceAt(all, from, part) {
  const at = all.toLowerCase().indexOf(part.toLowerCase(), Math.max(0, from - 3)); if (at < 0) return cap(part); let a = at, b = at + part.length; while (a > 0 && !/[.?!]\s$/.test(all.slice(0, a))) a--; while (b < all.length && !/[.?!]$/.test(all.slice(0, b))) b++;
  const whole = all.slice(a, b); return cap(countWords(whole) <= 34 ? whole : part);
}

/** True if what the microphone heard is really the audience coming out of the loudspeakers. */
export function isEcho(heard, spoken) {
  const h = words(heard), s = new Set(words(spoken)); if (h.length < 2 || !s.size) return false;
  return h.filter((w) => s.has(w)).length / h.length >= 0.7;
}

/** Removes an audience line that leaked from the loudspeakers into the start or end of what was heard. */
export function stripEcho(heard, spoken) {
  const line = words(spoken); if (!line.length) return heard; const parts = [...heard.matchAll(/[\p{L}\p{N}'’]+/gu)].map((m) => ({ w: m[0].toLowerCase(), a: m.index, b: m.index + m[0].length }));
  // The longest run that follows the line in order, allowing for a few misheard words.
  const follow = (seq, ref, from) => { let best = 0, hits = 0, at = from; seq.forEach((w, i) => { const k = ref.indexOf(w, at); if (k >= 0 && k - at < 4) { hits++; at = k + 1; if (hits / (i + 1) >= 0.7) best = i + 1; } }); return best; };
  const run = (seq, ref) => { const best = Math.max(0, ...ref.map((w, i) => (w === seq[0] ? follow(seq, ref, i) : 0))); return best >= Math.min(3, ref.length) ? best : 0; };
  const w = parts.map((p) => p.w), head = run(w, line), tail = head === w.length ? 0 : run([...w].reverse(), [...line].reverse());
  if (head + tail >= w.length) return ''; return heard.slice(head ? parts[head].a : 0, tail ? parts[parts.length - tail - 1].b : undefined).trim();
}

/** How long a silence has to be before the other person takes over. People wait longer when a sentence was left hanging. */
export function patience(answer, mood = 'neutral') {
  const n = countWords(answer); return (DANGLING.test(answer) ? 2.6 : n < 4 ? 1.9 : /[.?!]\s*$/.test(answer) ? 1.1 : 1.35) * ({ tough: 0.85, friendly: 1.1 }[mood] || 1);
}

const COMMON = new Set('what when where which that this with from have does your about would could there they their them then were been being just really actually because into more some will like know think mean said says mentioned tell okay right sorry thing things anything'.split(' '));
const gist = (t) => new Set(words(t).filter((w) => w.length > 3 && !COMMON.has(w)).map((w) => w.slice(0, 5)));
/** True if a question asks much the same as one of those already asked. */
export function askedBefore(text, asked) {
  const a = gist(text); if (a.size < 2) return asked.includes(text);
  return asked.some((q) => { const b = gist(q); if (b.size < 2) return q === text; return [...a].filter((w) => b.has(w)).length / Math.min(a.size, b.size) >= 0.6; });
}
/** True if someone in the audience tells the speaker's own story as if it were theirs ("my mother" when it is yours). */
export function borrowed(text, speech) { const own = new Set([...speech.toLowerCase().matchAll(/\bmy ([a-z]+)/g)].map((m) => m[1])); return [...text.toLowerCase().matchAll(/\bmy ([a-z]+)/g)].some((m) => own.has(m[1])); }
const FIGURE = /\b(\d[\d.,]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|half|halved|doubled?|thirds?|quarters?|twice|percent)\b/gi;
/** Enough figures in one breath that they could contradict each other. */
export const hasSum = (text) => new Set((text.toLowerCase().match(FIGURE) || [])).size >= 3;

/** Which reaction makes someone want to cut in, and how badly (0 = not at all). */
export function urge(act, kind, quick) {
  const base = { puzzled: 0.6, shake: 0.7, surprised: 0.45, lean: 0.25, laugh: 0.2 }[act] || 0, k = { false: 1.5, jargon: 1.3, news: 1.3, claim: 1, joke: 0.6, personal: 0.3, plain: 0.2, story: 0.5 }[kind] ?? 0.7;
  return Math.min(1, base * k * (0.6 + 0.4 * quick));
}
