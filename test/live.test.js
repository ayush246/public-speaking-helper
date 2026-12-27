import test from 'node:test';
import assert from 'node:assert/strict';
import { ClauseFeed, stripEcho, isEcho, patience, sentenceAt, urge, askedBefore, hasSum, borrowed } from '../src/core/live/flow.js';
import { reactionReader, tidy } from '../src/core/live/mind.js';
import { covered, parsePoints } from '../src/core/live/points.js';
import { introduce, opinions } from '../src/core/live/session.js';
import { buildReport } from '../src/core/analysis/report.js';
import { SCENARIOS } from '../src/core/scenarios.js';
import { cueFor } from '../src/core/analysis/engine.js';
import { DrillScore, streak } from '../src/core/drills.js';
import { Gate } from '../server/gate.mjs';
import { choose } from '../server/models.mjs';
import { spell, wordsFor } from '../server/speech.mjs';

const stream = (f, text) => { const w = text.split(' '); for (let i = 1; i <= w.length; i++) f.hear(w.slice(0, i).join(' ')); };
test('the running transcript is cut into thoughts and nothing is lost', () => {
  const got = [], f = new ClauseFeed((c) => got.push(c)); const said = 'Good morning everyone. We cut failed payments by forty percent and nobody noticed at all until the finance team looked at it in June'; stream(f, said); f.pause();
  assert.ok(got.length >= 3, got.join('|')); assert.equal(got.join(' '), said); assert.equal(f.all, said);
});
test('pauses become sentence breaks, and a late full stop is not doubled', () => {
  const f = new ClauseFeed(() => {}); f.hear('we won the prize'); f.pause(); f.hear('we won the prize. nobody told me'); f.pause(); f.hear('we won the prize. nobody told me and I was glad'); f.pause();
  assert.equal(f.all, 'We won the prize. Nobody told me, and I was glad');
  const g = new ClauseFeed(() => {}); g.hear('I wanted to'); g.pause(); g.hear('I wanted to say hello'); assert.equal(g.all, 'I wanted to say hello');
});
test('the audience’s own words are not taken for the speaker’s', () => {
  const f = new ClauseFeed(() => assert.fail('echo reached the audience'), (p) => (isEcho(p, 'How confident are you in those numbers?') ? '' : p)); f.hear('confident are you in those numbers'); f.pause(); assert.equal(f.all, '');
  assert.equal(isEcho('we are confident because we tested it', 'How confident are you in those numbers?'), false);
});
test('people wait longer for an unfinished sentence', () => { assert.ok(patience('It was fast and') > patience('It was very fast indeed.') + 1); assert.ok(patience('It was fine for us.', 'tough') < patience('It was fine for us.', 'friendly')); });
test('a mistake tempts a sharp person to cut in more than small talk', () => assert.ok(urge('shake', 'false', 0.9) > 3 * urge('shake', 'plain', 0.9)));
test('quotes cover the whole sentence', () => assert.equal(sentenceAt('Hello all. Payments fell by forty percent, thankfully. Bye.', 11, 'Payments fell by forty'), 'Payments fell by forty percent, thankfully.'));
test('reactions are read while the model is still writing', () => {
  const got = [], read = reactionReader(['A', 'B'], (r) => got.push(r)); read('{"kind": "jo'); read('ke", "room": "amused", "A": "la'); assert.deepEqual(got, [{ kind: 'joke', room: 'amused' }]); read('ugh", "B": "dance", "Z": "nod"}'); assert.deepEqual(got.slice(1), [{ who: 'A', act: 'laugh' }]);
});
test('only spoken words survive', () => { assert.equal(tidy('Maya: "So, how much?" *leans in*'), 'So, how much?'); assert.equal(tidy('(sighs)'), ''); });
test('introductions work with and without a name', () => { for (const s of SCENARIOS) { const bare = introduce(s.host, ''); assert.ok(!/[{}]|\. [a-z]/.test(bare), bare); assert.ok(introduce(s.host, 'Ada').includes('Ada')); } });
test('figures are spoken as words', () => { assert.equal(spell(1250), 'one thousand two hundred and fifty'); assert.equal(wordsFor('$2.5M or 40%').replace(/\s+/g, ' ').trim(), 'two point five million dollars or forty percent'); assert.match(wordsFor('in 2023'), /twenty twenty three/); });
test('a word that arrives in two halves stays one word', () => { const f = new ClauseFeed(() => {}); f.hear('he ran bes'); f.pause(); f.hear('he ran beside me'); f.pause(); assert.equal(f.all.replace(/[.,]/g, ''), 'He ran beside Me'.replace('Me', f.all.includes('Me') ? 'Me' : 'me')); });
test('an echo is cut off the ends of a sentence, not out of the speaker’s own words', () => {
  assert.equal(stripEcho('The floor is yours. Our sales went up', 'Okay, I think that’s everyone. The floor is yours.'), 'Our sales went up');
  assert.equal(stripEcho('and that is our plan is that data actually private', 'You mentioned seeing it. Is that data actually private?'), 'and that is our plan');
  assert.equal(stripEcho('Right notice the cost', 'Right.'), 'notice the cost'); assert.equal(stripEcho('How much did it save', 'So, how much did it save?'), '');
  assert.equal(stripEcho('We moved the library to the new building', 'What will happen to the library?'), 'We moved the library to the new building');
});
test('the same question in other words is noticed, a new one is not', () => {
  const asked = ['Did someone else actually resist the change?', 'You promised four hours but hit nine. Where did those extra hours go?'];
  assert.ok(askedBefore('I hear the repetition. Did anyone else actually resist this change?', asked)); assert.ok(askedBefore('Nine hours instead of the four you promised. Why?', asked) );
  assert.equal(askedBefore('Who takes the evening shift from Monday?', asked), false); assert.equal(askedBefore('Really? Why?', asked), false);
});
test('only sentences with several figures are worth adding up', () => { assert.ok(hasSum('up by twenty percent, from one hundred to one hundred and five')); assert.equal(hasSum('We have two shops.'), false); });
test('nonsense costs points, however well it is delivered', () => {
  const summary = { talk: 60, flow: 60, duration: 60, wpm: 145, loudness: 0, variety: 3, goodPauses: 5, longPauses: 0, fillersPerMin: 0, hums: 0, projection: 0, exact: true }, make = (landed) => buildReport({ summary, transcript: 'word '.repeat(145), gaze: null, attention: [{ t: 1, v: 0.6 }], scenario: 'office', targetSeconds: 60, landed }).score;
  const good = make([{ kind: 'claim', room: 'interested' }, { kind: 'story', room: 'moved' }]), bad = make([{ kind: 'false', room: 'doubtful' }, { kind: 'false', room: 'doubtful' }]); assert.ok(good - bad > 15, `${good} ${bad}`);
});
test('nobody in the audience borrows your mother', () => { assert.ok(borrowed('My mother learned at forty-one. Why?', 'And my mother learned to read there.')); assert.equal(borrowed('My kids are five. Who helps them?', 'my mother learned to read there'), false); });
test('points on the notes card are ticked off when they are made, and not before', () => {
  const [a, b, c] = parsePoints('- Failed payments down 40%\n2. One more engineer until June\nThank the night shift'); assert.equal(a.text, 'Failed payments down 40%'); assert.equal(b.text, 'One more engineer until June');
  const talk = 'In March we moved to a new system, and failed payments fell by forty percent. So I am asking for one more engineer until June.';
  assert.ok(covered(a, talk)); assert.ok(covered(b, talk)); assert.equal(covered(c, talk), false); assert.equal(covered(a, 'We failed to agree on lunch.'), false);
  assert.equal(covered(c, 'thank you all. ' + 'word '.repeat(60) + ' at night. ' + 'word '.repeat(60) + 'shift'), false); assert.deepEqual(parsePoints(' \n---\n'), []);
});
test('long silences are cut short, and the start of the next word is kept', () => {
  const g = new Gate(), piece = (a) => Float32Array.from({ length: 1280 }, (_, i) => a * Math.sin(i)); let out = 0; const feed = (a, n) => { let k = 0; for (let i = 0; i < n; i++) for (const x of g.pass(piece(a))) k += x.length / 16000; out += k; return k; };
  feed(0.0005, 5); assert.ok(Math.abs(feed(0.1, 25) - 2) < 0.01); assert.ok(feed(0.0005, 250) < 2.2); const back = feed(0.1, 1); assert.ok(back > 0.5 && back < 0.75, String(back)); assert.ok(Math.abs(feed(0.004, 25) - 2) < 0.01, 'a soft voice gets through');
});
test('three people speak about three different sentences, those that moved them first', () => {
  const minds = ['Ann', 'Bo', 'Cy'].map((name) => ({ mind: { name } })), text = 'We lost a day of orders in March. The dog ate the contract that week. Nobody was blamed for any of it.', got = opinions([{ text: 'The dog ate the contract that week.', who: [{ name: 'Ann', act: 'nod' }, { name: 'Bo', act: 'laugh' }] }, { text: 'Said in answer to a question.', who: [{ name: 'Cy', act: 'shake' }] }], minds, text);
  assert.equal(got[0].p.mind.name, 'Bo'); assert.equal(got[0].act, 'laugh'); assert.equal(new Set(got.map((x) => x.l)).size, 3); assert.equal(new Set(got.map((x) => x.p)).size, 3);
});
test('a larger model only ever does the feedback, and only if it is there', () => {
  assert.deepEqual(choose(false, ['small', 'big'], 'small', 'big'), ['small']); assert.deepEqual(choose(true, ['small', 'big'], 'small', 'big'), ['big', 'small']);
  assert.deepEqual(choose(true, ['small'], 'small', 'big'), ['small']); assert.deepEqual(choose(true, ['small'], 'small', 'small'), ['small']);
});
test('every room has people, words and a plan', async () => {
  const { PEOPLE } = await import('../src/core/live/people.js'); assert.equal(SCENARIOS.length, 9);
  for (const s of SCENARIOS) { assert.ok(PEOPLE[s.id]?.length >= 3, s.id); assert.ok(s.questions.length >= 4, s.id); assert.ok(Math.abs(s.outline.reduce((a, p) => a + p[2], 0) - 1) < 1e-9, s.id + ' shares'); assert.ok(!introduce(s.host, '').match(/[.!?] [a-z]/), s.host); }
});
test('headings on the notes card are not points to be made', () => assert.deepEqual(parsePoints('# Opening (0:20)\nTell the bicycle story\n# End\nThank grandma').map((p) => p.text), ['Tell the bicycle story', 'Thank grandma']));
test('with one skill in focus, other small faults stay quiet', () => {
  const s = { silence: 0, phrase: 2, wpm: 178, fillersPerMin: 9, scores: { volume: 0.9, gaze: 0.2, variety: 0.1 }, issues: ['fillers', 'gaze', 'flat'], issue: 'fillers' };
  assert.equal(cueFor(s, ''), 'fillers'); assert.equal(cueFor(s, 'pace'), 'fast'); assert.equal(cueFor(s, 'pauses'), null); assert.equal(cueFor({ ...s, issues: ['quiet', 'fillers'] }, 'pace'), 'quiet');
});
test('drills: a filler ends the clean streak', () => {
  const d = new DrillScore('fillers'), s = { speaking: true, silence: 0, started: true, wpm: 140 }; for (let i = 0; i < 300; i++) d.tick(0.1, s, 0); for (let i = 0; i < 100; i++) d.tick(0.1, s, 1); assert.ok(d.best > 29 && d.best < 31); assert.ok(d.clean < 11);
  const r = d.result({ summary: () => ({ talk: 40, longPauses: 0 }), pauses: [] }, 60); assert.ok(r.score > 55 && r.score < 70); assert.equal(new DrillScore('pace').result({ summary: () => ({ talk: 1 }), pauses: [] }, 60).score, null);
});
test('drills: only real pauses count', () => { const p = [0.3, 1, 1.5, 2, 6].map((dur) => ({ dur })); assert.equal(new DrillScore('pauses').result({ summary: () => ({ talk: 30, longPauses: 1 }), pauses: p }, 60).score, 38); });
test('a streak counts days, not sessions', () => { const now = new Date(2026, 5, 10, 9).getTime(), d = 864e5; assert.equal(streak([now, now - 1000, now - d, now - 2 * d, now - 4 * d], now), 3); assert.equal(streak([now - d], now), 1); assert.equal(streak([now - 3 * d], now), 0); });
