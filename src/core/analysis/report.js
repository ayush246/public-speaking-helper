import { scoreSignals, weighted, PACE } from './engine.js';
import { findFillers, wordCount, keyTerms } from './text.js';

const round = Math.round;
const WORTH = { interested: 0.9, amused: 1, moved: 1, excited: 1, neutral: 0.6, bored: 0.25, confused: 0.2, doubtful: 0.3, false: 0 };

/** Turn a finished session into scores, plain-language readings and next steps. */
export function buildReport({ summary, transcript, gaze, attention, scenario, targetSeconds, landed = [] }) {
  const words = wordCount(transcript);
  // Only trust the transcript for pace if it plausibly covers the whole talk.
  const spokenWpm = summary.talk > 10 ? (words / summary.flow) * 60 : null;
  const est = summary.wpm;
  const fromWords = spokenWpm != null && spokenWpm > 60 && (est == null || spokenWpm > est * 0.6);
  const wpm = fromWords ? spokenWpm : est;
  const s = { ...summary, wpm, gaze };
  const scores = scoreSignals(s, summary.projection);
  const perMin = summary.duration / 60;
  scores.pauses = summary.talk < 10 ? null
    : Math.max(0, Math.min(1, summary.goodPauses / Math.max(perMin, 0.3) / 5) - 0.2 * summary.longPauses);
  const delivery = weighted(scores) * 0.88 + (scores.pauses ?? weighted(scores)) * 0.12;
  const room = attention.length ? attention.reduce((a, p) => a + p.v, 0) / attention.length : delivery;
  // What the words did: a listener who believes and follows you is worth as much as a steady voice.
  const content = landed.length >= 2 ? landed.reduce((a, l) => a + (WORTH[l.kind === 'false' ? 'false' : l.room] ?? 0.6), 0) / landed.length : null;
  const enough = summary.talk >= 10;

  const fillers = findFillers(transcript);
  const counts = {};
  for (const f of fillers) counts[f.word] = (counts[f.word] || 0) + 1;

  const readings = [
    { id: 'volume', name: 'Volume', score: scores.volume, value: summary.loudness == null ? 'No speech' : signed(summary.loudness) + ' dB', note: 'against your sound check' + (summary.projection ? `; this room wants ${signed(summary.projection)} dB` : '') },
    { id: 'pace', name: 'Pace', score: scores.pace, value: wpm == null ? 'Too short to tell' : `${round(wpm)} words/min`, note: `${fromWords ? '' : 'estimated from syllables; '}${PACE.low}–${PACE.high} is easy to follow` },
    { id: 'variety', name: 'Pitch variety', score: scores.variety, value: summary.variety == null ? 'Too short to tell' : `±${summary.variety.toFixed(1)} semitones`, note: 'above 2.8 sounds lively, below 1.3 sounds flat' },
    { id: 'pauses', name: 'Pauses', score: scores.pauses, value: `${summary.goodPauses} good, ${summary.longPauses} too long`, note: 'half a second to three seconds is good; over four feels lost' },
    { id: 'fillers', name: 'Fillers', score: enough ? scores.fillers : null, value: `${summary.fillersPerMin.toFixed(1)} a minute`, note: summary.exact ? `${fillers.length} altogether, such as “um” and “basically”` : `${fillers.length} in the transcript, about ${summary.hums} drawn-out “um” sounds` },
    { id: 'gaze', name: 'Eye contact', score: gaze, value: gaze == null ? 'Not measured' : gaze > 0.75 ? 'Whole room' : gaze > 0.4 ? 'Part of the room' : 'One spot', note: 'how evenly you looked left, centre and right' },
    ...(content == null ? [] : [{ id: 'content', name: 'What you said', score: content, value: `${landed.filter((l) => l.kind !== 'false' && !['confused', 'doubtful', 'bored'].includes(l.room)).length} of ${landed.length} points landed`, note: 'points that people followed, believed or enjoyed' }]),
  ];

  const tips = readings.filter((r) => r.score != null && r.score < 0.75).sort((a, b) => a.score - b.score).slice(0, 3)
    .map((r) => ({ id: r.id, ...TIPS[r.id](s, summary) }));

  return {
    scenario, enough, words, transcript, attention, readings, tips, counts,
    terms: keyTerms(transcript),
    duration: summary.duration, targetSeconds,
    content, score: enough ? round(100 * (content == null ? 0.7 * delivery + 0.3 * room : 0.55 * delivery + 0.2 * room + 0.25 * content)) : null,
  };
}

const signed = (x) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(0);

const TIPS = {
  volume: () => ({ title: 'Send your voice to the back wall', drill: 'Pick the furthest person before each sentence and speak to them. Practise your first line three times, each time to someone further away.' }),
  pace: (s) => s.wpm > PACE.high
    ? { title: 'Slow down', drill: 'Read your opening aloud and stop for one full breath at every full stop. It will feel too slow. It won’t sound that way.' }
    : { title: 'Pick up the pace', drill: 'Say your opening in one breath per sentence, then again a little faster. Know the next line before you finish this one.' },
  variety: () => ({ title: 'Lift the words that matter', drill: 'Choose one word per sentence and say it higher and longer than the rest. Overdo it once, then come back halfway.' }),
  pauses: (s, sum) => sum.longPauses
    ? { title: 'Have a way out of a blank', drill: 'When you lose the thread, repeat your last point in new words. Write one rescue line on your notes card.' }
    : { title: 'Pause on purpose', drill: 'After each main point, close your mouth and count “one, two” before going on.' },
  fillers: () => ({ title: 'Trade “um” for silence', drill: 'Talk for one minute and restart the clock each time you say a filler. Close your lips when you feel one coming.' }),
  content: () => ({ title: 'Say it so the back row nods', drill: 'Take the point that lost people, listed under “How your words landed”. Say it again without technical words, with one example and with figures you have checked.' }),
  gaze: () => ({ title: 'Share your eyes with the room', drill: 'Give one whole sentence to someone on the left, the next to the centre, the next to the right.' }),
};
