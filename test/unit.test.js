import test from 'node:test';
import assert from 'node:assert/strict';
import { SpeechEngine, gazeSpread, engagementTarget, scoreSignals } from '../src/core/analysis/engine.js';
import { findFillers, saysThanks, wordCount, keyTerms } from '../src/core/analysis/text.js';
import { buildReport } from '../src/core/analysis/report.js';

const HOP = 0.0213;
// Synthetic talker: syllables at a given rate, with sentence breaks and pitch movement.
function talk(e, secs, { rate = 3.6, db = -30, swing = 3, breaks = true, start = 0 } = {}) {
  for (let t = 0; t < secs; t += HOP) {
    const resting = breaks && t % 5 > 4.2;
    const env = Math.sin(Math.PI * ((t * rate) % 1));
    e.push({ t: start + t, db: resting ? -70 : db - 9 + 12 * env, f0: resting ? 0 : 120 * 2 ** ((swing * Math.sin(t * 2.1)) / 12), zcr: 0.05 + 0.03 * env });
  }
  return start + secs;
}
const quiet = (e, secs, start) => { for (let t = 0; t < secs; t += HOP) e.push({ t: start + t, db: -70, f0: 0, zcr: 0 }); return start + secs; };
const cal = { baselineDb: -30, noiseDb: -65 };

test('steady lively talk engages; pace is about right', () => {
  const e = new SpeechEngine(cal); talk(e, 30);
  const s = e.live(1);
  assert.ok(s.wpm > 130 && s.wpm < 180, `wpm ${s.wpm}`);
  assert.ok(s.target > 0.75, `target ${s.target}`);
  assert.equal(e.hums.length, 0);
});
test('whispering, monotone, rushing and freezing each raise their own issue', () => {
  const run = (o) => { const e = new SpeechEngine(cal); talk(e, 30, o); return e.live(1); };
  assert.equal(run({ db: -43 }).issue, 'quiet');
  assert.equal(run({ swing: 0.3 }).issue, 'flat');
  assert.equal(run({ rate: 5.5 }).issue, 'fast');
  assert.equal(run({ breaks: false }).issue, 'nopause');
  const e = new SpeechEngine(cal); const before = (talk(e, 14), e.live(1).target); quiet(e, 8, 14);
  assert.equal(e.live(1).issue, 'silence');
  assert.ok(e.live(1).target < before * 0.6);
});
test('a louder room needs more voice', () => {
  const e = new SpeechEngine({ ...cal, projection: 6 }); talk(e, 20, { db: -35 });
  assert.ok(e.live(1).scores.volume < 0.4);
});
test('drawn-out steady tone counts as one filler', () => {
  const e = new SpeechEngine(cal); talk(e, 4);
  for (let t = 0; t < 0.7; t += HOP) e.push({ t: 4 + t, db: -30, f0: 110, zcr: 0.02 });
  assert.equal(e.hums.length, 1);
});
test('listening goes on while others speak, but your silence is not counted', () => {
  const e = new SpeechEngine(cal); let t = talk(e, 10); e.yield(true); t = quiet(e, 9, t); e.yield(false);
  assert.ok(e.live().silence < 0.1); assert.ok(e.summary().duration < 11.5, `duration ${e.summary().duration}`); assert.equal(e.summary().longPauses, 0); quiet(e, 6, t); assert.equal(e.live().issue, 'silence');
});
test('gaze spread', () => {
  assert.ok(gazeSpread({ left: 10, centre: 10, right: 10, away: 0 }) > 0.95);
  assert.ok(gazeSpread({ left: 0, centre: 30, right: 0, away: 0 }) < 0.1);
  assert.ok(gazeSpread({ left: 5, centre: 5, right: 5, away: 30 }) < 0.6);
  assert.equal(gazeSpread({ left: 0, centre: 1, right: 0, away: 0 }), null);
});
test('missing signals never produce NaN', () => {
  const s = { loudness: null, wpm: null, variety: null, fillersPerMin: 0, gaze: null, silence: 0 };
  s.scores = scoreSignals(s); assert.ok(Number.isFinite(engagementTarget(s)));
});
test('fillers', () => {
  const w = (t) => findFillers(t).map((f) => f.word);
  assert.deepEqual(w('So um we were, like, basically done, you know'), ['um', 'like', 'basically', 'you know']);
  assert.deepEqual(w('I would like to say it looks like rain and you know that we like dogs'), []);
  assert.ok(saysThanks('That is all. Thank you very much.')); assert.ok(!saysThanks('I thank you for coming, now let me begin with the results'));
  assert.equal(wordCount("don't stop, it’s 5 pm"), 5);
  assert.equal(keyTerms('customers love pricing; customers left')[0].word, 'customers');
});
test('report: scored when there is speech, unscored when there is not', () => {
  const e = new SpeechEngine(cal); talk(e, 60, { swing: 0.4 });
  const base = { transcript: '', gaze: 0.9, attention: [{ t: 1, v: 0.6 }], scenario: 'office', targetSeconds: 60 };
  const r = buildReport({ ...base, summary: e.summary() });
  assert.ok(r.score > 30 && r.score < 95); assert.equal(r.tips[0].id, 'variety');
  const none = new SpeechEngine(cal); quiet(none, 20, 0);
  assert.equal(buildReport({ ...base, gaze: null, summary: none.summary() }).score, null);
});
