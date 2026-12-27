// One-minute exercises for one skill at a time. No room, no audience. The judging here is plain arithmetic, so it can be tested.
import { PACE, scoreSignals } from './analysis/engine.js';
const PROMPTS = {
  easy: ['Describe your last holiday to someone who has never been there.', 'Explain how to make your favourite meal.', 'Talk about a teacher you still remember.', 'Describe the street you grew up in.', 'Explain what you do all day to a ten-year-old.', 'Talk about something you changed your mind about.', 'Describe a perfect Sunday.', 'Explain the rules of a game you like.'],
  spot: ['Should everyone learn to cook?', 'Is it better to work from home or with others?', 'What is one rule you would abolish?', 'What makes a good neighbour?', 'Should children have phones?', 'What is worth paying more for?', 'Is it ever right to be late?', 'What should schools teach that they don’t?', 'Is competition good for people?', 'What would you do with one extra hour a day?'],
};
// Words in capitals are the ones to lift.
const LINES = ['I didn’t say it was EASY. I said it was WORTH it.', 'We had ONE week, NO money, and a VERY patient dog.', 'This is not the END. This is where it gets INTERESTING.', 'NOBODY believed it would work. NOBODY. And then it DID.', 'You can wait for the PERFECT moment, or you can start TODAY.', 'She looked at me, she looked at the CAKE, and she said: “REALLY?”'];

export const DRILLS = [
  { id: 'breathe', skill: 'Nerves', name: 'Settle your nerves', secs: 60, mic: false, why: 'A long breath out slows your heart. Do this just before you go on.', how: 'Breathe in as the circle grows, out as it shrinks. Drop your shoulders on the way out.' },
  { id: 'pauses', skill: 'Pauses', name: 'Land the pause', secs: 60, mic: true, prompts: PROMPTS.easy, why: 'A pause gives people time to understand, and makes you look sure of yourself.', how: 'After every sentence, close your mouth and count “one, two”. Collect eight pauses of one to three seconds.' },
  { id: 'fillers', skill: 'Fillers', name: 'Silence, not “um”', secs: 60, mic: true, hear: true, prompts: PROMPTS.easy, why: 'You only stop saying “um” once you notice it. This makes you notice.', how: 'Keep talking. Every filler sends your clean streak back to zero. When you feel one coming, close your lips.' },
  { id: 'pace', skill: 'Pace', name: 'Hold a steady pace', secs: 60, mic: true, prompts: PROMPTS.easy, why: 'Nerves speed everyone up. Learn what the right speed feels like from the inside.', how: `Keep the needle in the green, between ${PACE.low} and ${PACE.high} words a minute.` },
  { id: 'variety', skill: 'Pitch variety', name: 'Lift the words that matter', secs: 45, mic: true, lines: LINES, why: 'A flat voice makes good ideas sound dull.', how: 'Read each line aloud, twice. Say the words in capitals higher and longer. Overdo it.' },
  { id: 'spot', skill: 'Thinking on your feet', name: 'Answer on the spot', secs: 60, think: 20, mic: true, hear: true, prompts: PROMPTS.spot, why: 'Most hard questions can be answered with the same four steps.', how: 'You get 20 seconds to think, then a minute to answer: your point, the reason, an example, and your point again.' },
];
export const drillFor = { pauses: 'pauses', pace: 'pace', fillers: 'fillers', variety: 'variety', content: 'spot', volume: null, gaze: null };

/** Adds up a drill while it runs. Feed it live signals ten times a second. */
export class DrillScore {
  constructor(id) { this.id = id; this.inBand = this.talk = 0; this.clean = this.best = 0; this.fillers = 0; }
  /** @param s from SpeechEngine.live() @param fillers how many so far */
  tick(dt, s, fillers = 0) {
    if (s.speaking) this.talk += dt; if (s.wpm != null && (s.speaking || s.silence < 1.5)) { this.paced = (this.paced || 0) + dt; if (s.wpm >= PACE.low && s.wpm <= PACE.high) this.inBand += dt; }
    if (fillers > this.fillers) { this.fillers = fillers; this.clean = 0; } else if (s.started && s.silence < 4) this.clean += dt; this.best = Math.max(this.best, this.clean);
  }
  /** @param engine the SpeechEngine that listened @returns {{score:number|null, line:string}} */
  result(engine, secs) {
    const sum = engine.summary(), pct = (x) => Math.round(100 * Math.min(1, Math.max(0, x))); if (sum.talk < Math.min(8, secs * 0.2)) return { score: null, line: 'There wasn’t enough speech to judge. Give it another go, a little louder.' };
    if (this.id === 'pauses') { const n = engine.pauses.filter((p) => p.dur >= 0.8 && p.dur <= 3.2).length, long = sum.longPauses; return { score: pct(n / 8), line: `${n} of 8 pauses.${long ? ` ${long} went on too long.` : ''} ${n >= 8 ? 'That is what sure of yourself sounds like.' : 'Finish the sentence, close your mouth, then count.'}` }; }
    if (this.id === 'fillers') return { score: pct(this.best / (secs * 0.8)), line: `Longest clean stretch: ${Math.round(this.best)} seconds, ${this.fillers} ${this.fillers === 1 ? 'filler' : 'fillers'} in all. ${this.fillers ? 'You heard them. That is the hard part.' : 'Not a single one.'}` };
    if (this.id === 'pace') { const share = this.paced ? this.inBand / this.paced : 0; return { score: pct(share), line: `In the green ${pct(share)}% of the time${sum.wpm ? `, about ${Math.round(sum.wpm)} words a minute on average` : ''}.` }; }
    if (this.id === 'variety') { const v = scoreSignals({ variety: sum.variety, fillersPerMin: 0 }).variety; return v == null ? { score: null, line: 'There wasn’t enough voice to measure. Read a few more lines.' } : { score: pct(v), line: `Your pitch moved ±${sum.variety.toFixed(1)} semitones. ${v > 0.75 ? 'Lively, and easy to follow.' : v > 0.4 ? 'Good. Now overdo it: it sounds smaller to others than to you.' : 'Still flat. Try it as if you were reading to a small child.'}` }; }
    return { score: null, line: '' };
  }
}
/** Days in a row with practice, counting today or yesterday as the last. */
export function streak(times, now = Date.now()) {
  const day = (t) => { const d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); }, days = new Set(times.map(day)); let d = day(now), n = 0; if (!days.has(d)) d--; while (days.has(d)) { n++; d--; } return n;
}
