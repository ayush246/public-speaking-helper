// Pure speech analysis: feature frames in, live signals out. No browser APIs,
// so it is covered by plain unit tests.

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ramp = (x, zeroAt, oneAt) => clamp((x - zeroAt) / (oneAt - zeroAt));
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const semis = (hz) => 12 * Math.log2(hz / 100);

// Detector settings, tuned against synthetic voices at several speeds.
export const TUNE = { smooth: 0.55, dip: 2.2, humSt: 1.4, humDb: 7, humZcr: 0.012, humLen: 0.26 };
// Fast talkers blur syllables together, so the count is corrected upwards with speed.
const wordsPerMin = (syllables, talk, flow) => { const r = (syllables / talk) * 60; return Math.max(r / 1.9, 0.95 * r - 25) * (talk / flow); };
export const PACE = { slow: 85, low: 110, high: 165, fast: 205 };

export const ISSUES = {
  silence: 'The room is waiting. Say your next sentence.',
  quiet: 'Speak up. The back can’t hear you.',
  fast: 'Slow down. Let that land.',
  slow: 'Pick up the pace a little.',
  flat: 'Your pitch is flat. Lean on the word that matters.',
  fillers: 'Swap the “um” for a silent pause.',
  nopause: 'Take a breath at the end of this sentence.',
  gaze: 'Look at another part of the room.',
};

export class SpeechEngine {
  /** @param {{baselineDb:number, noiseDb:number, projection?:number}} cal from the sound check */
  constructor({ baselineDb = -30, noiseDb = -60, projection = 0 } = {}) {
    this.baseline = baselineDb;
    this.projection = projection;
    this.threshold = Math.max(noiseDb + 7, baselineDb - 16);
    this.t = 0;              // seconds of analysed time (held time is excluded)
    this.lastFrame = null;
    this.others = false;
    this.othersTime = 0;     // seconds you were rightly silent
    this.words = [];         // times of recognised words; exact, so preferred over syllables
    this.exact = false;      // true when a recogniser that writes down every word is listening
    this.speaking = false;
    this.lastLoud = -1;
    this.silentSince = 0;
    this.started = false;
    this.frames = [];        // last 30 s
    this.syllables = [];     // times
    this.pauses = [];        // {t, dur} between speech, >= 0.35 s
    this.hums = [];          // times of drawn-out sounds
    this.fillerWords = [];   // times, fed from the transcript
    this.speechTime = 0;
    this.flowTime = 0;       // speech plus natural pauses, the basis for pace
    this.phraseStart = 0;
    this.peak = { max: -99, min: 99, armed: false };
    this.run = null;
    this.smooth = null;
    this.totals = { loud: [], pitch: [] };
  }

  /** Someone else has the floor (a question, laughter, applause). Listening goes on, but your silence isn't counted. */
  yield(on) { if (on === this.others) return; this.others = on; if (!on && !this.speaking) this.silentSince = this.t; }

  push(f) {
    const dt = this.lastFrame == null ? 0.021 : clamp(f.t - this.lastFrame, 0, 0.1);
    this.lastFrame = f.t;
    const t = (this.t += dt);
    const loud = f.db > this.threshold;

    if (loud) {
      if (!this.speaking) {
        const gap = t - this.silentSince;
        if (this.started && gap >= 0.35) { this.pauses.push({ t: this.silentSince, dur: gap }); this.phraseStart = t; }
        if (!this.started) this.phraseStart = t;
        this.speaking = true; this.started = true;
      }
      this.lastLoud = t;
    } else if (this.speaking && t - this.lastLoud > 0.2) {
      this.speaking = false;
      this.silentSince = this.lastLoud;
    }
    if (this.others && !this.speaking) { this.silentSince = t; this.phraseStart = t; this.othersTime += dt; }
    if (this.speaking) this.speechTime += dt;
    const flowing = this.speaking || (this.started && !this.others && t - this.silentSince < 1);
    if (flowing) this.flowTime += dt;

    this.trackSyllable(t, f, loud);
    this.trackHum(t, f, loud);

    const rec = { t, db: f.db, loud, st: loud && f.f0 ? semis(f.f0) : null, speaking: this.speaking, flowing, dt };
    this.frames.push(rec);
    while (this.frames[0].t < t - 30) this.frames.shift();
    if (loud) this.totals.loud.push(f.db);
    if (rec.st != null) this.totals.pitch.push(rec.st);
  }

  // A syllable is a loudness peak that follows a dip.
  trackSyllable(t, f, loud) {
    this.smooth = this.smooth == null ? f.db : this.smooth + TUNE.smooth * (f.db - this.smooth);
    const v = this.smooth, p = this.peak;
    if (p.armed) {
      if (v > p.max) { p.max = v; p.voiced ||= f.f0 > 0; }
      else if (v < p.max - TUNE.dip) {
        if (p.max > this.threshold && p.voiced) this.syllables.push(t);
        p.armed = false; p.min = v;
      } else p.voiced ||= f.f0 > 0;
    } else {
      if (v < p.min) p.min = v;
      else if (v > p.min + TUNE.dip) { p.armed = true; p.max = v; p.voiced = f.f0 > 0; }
    }
  }

  // "Ummm" is a long stretch where pitch, loudness and timbre all barely move.
  trackHum(t, f, loud) {
    const st = f.f0 ? semis(f.f0) : null;
    const r = this.run;
    if (loud && st != null && r && Math.abs(st - r.st) < TUNE.humSt && Math.abs(f.db - r.db) < TUNE.humDb && Math.abs(f.zcr - r.zcr) < TUNE.humZcr) {
      r.st += 0.1 * (st - r.st); r.db += 0.1 * (f.db - r.db); r.zcr += 0.1 * (f.zcr - r.zcr);
      if (!r.counted && t - r.t0 > TUNE.humLen) { r.counted = true; this.hums.push(r.t0); }
    } else this.run = loud && st != null ? { t0: t, st, db: f.db, zcr: f.zcr } : null;
  }

  addFillers(n) { for (let i = 0; i < n; i++) this.fillerWords.push(this.t); }

  addWords(n) { for (let i = 0; i < n; i++) this.words.push(this.t); }

  /** Typical speaking level from sound-check frames: ignores breaths and trailing-off. */
  static level(dbs) { const s = [...dbs].sort((a, b) => a - b), top = s[Math.floor(s.length * 0.9)]; return mean(s.filter((x) => x > top - 16)); }

  /** Current delivery, from the last few seconds. gazeSpread is 0..1 or null. */
  live(gazeSpread = null) {
    const { t } = this;
    const win = this.frames.filter((f) => f.t > t - 12);
    const loud = win.filter((f) => f.loud);
    const talk = win.reduce((s, f) => s + (f.speaking ? f.dt : 0), 0);
    const flow = win.reduce((s, f) => s + (f.flowing ? f.dt : 0), 0);
    const st = this.frames.filter((f) => f.t > t - 18 && f.st != null).map((f) => f.st);
    const silence = this.speaking ? 0 : t - this.silentSince;
    const span = Math.max(8, Math.min(t, 40));
    const s = {
      t, silence, talk,
      started: this.started,
      speaking: this.speaking,
      phrase: this.speaking ? t - this.phraseStart : 0,
      loudness: loud.length ? mean(loud.map((f) => f.db)) - this.baseline : null,
      wpm: talk > 4 ? this.exact && this.words.length > 5 ? (this.words.filter((x) => x > t - 12).length / flow) * 60 : wordsPerMin(this.syllables.filter((x) => x > t - 12).length, talk, flow) : null,
      variety: st.length > 120 ? spread(st) : null,
      fillersPerMin: ([...(this.exact ? [] : this.hums), ...this.fillerWords].filter((x) => x > t - span).length / span) * 60,
      gaze: gazeSpread,
    };
    s.scores = scoreSignals(s, this.projection);
    s.target = engagementTarget(s);
    s.issues = issues(s); s.issue = s.issues[0] ?? null;
    return s;
  }

  summary() {
    const talk = this.speechTime;
    const mine = this.t - this.othersTime, minutes = Math.max(mine / 60, 1 / 60);
    return {
      duration: mine, exact: this.exact, talk, flow: this.flowTime,
      loudness: this.totals.loud.length ? mean(this.totals.loud) - this.baseline : null,
      wpm: talk > 5 ? wordsPerMin(this.syllables.length, talk, this.flowTime) : null,
      variety: this.totals.pitch.length > 120 ? spread(this.totals.pitch) : null,
      pauses: this.pauses,
      goodPauses: this.pauses.filter((p) => p.dur >= 0.5 && p.dur <= 3).length,
      longPauses: this.pauses.filter((p) => p.dur > 4).length,
      hums: this.exact ? 0 : this.hums.length,
      fillersPerMin: ((this.exact ? 0 : this.hums.length) + this.fillerWords.length) / minutes,
      projection: this.projection,
    };
  }
}

// Robust spread of pitch in semitones; ignores octave slips from the tracker.
export function spread(st) {
  const m = median(st);
  const near = st.filter((x) => Math.abs(x - m) < 9);
  const mu = mean(near);
  return Math.sqrt(mean(near.map((x) => (x - mu) ** 2)));
}

export function scoreSignals(s, projection = 0) {
  return {
    volume: s.loudness == null ? null : ramp(s.loudness - projection, -12, -3),
    pace: s.wpm == null ? null : s.wpm < PACE.low ? ramp(s.wpm, PACE.slow - 35, PACE.low) : 1 - ramp(s.wpm, PACE.high, PACE.fast + 25),
    variety: s.variety == null ? null : ramp(s.variety, 0.8, 3.2),
    fillers: 1 - ramp(s.fillersPerMin, 2, 12),
    gaze: s.gaze == null ? null : s.gaze,
  };
}

const WEIGHTS = { volume: 0.3, pace: 0.2, variety: 0.22, fillers: 0.13, gaze: 0.15 };

export function weighted(scores) {
  let sum = 0, w = 0;
  for (const k in WEIGHTS) if (scores[k] != null) { sum += scores[k] * WEIGHTS[k]; w += WEIGHTS[k]; }
  return w ? sum / w : 0.5;
}

export function engagementTarget(s) {
  let x = weighted(s.scores);
  if (s.scores.volume != null) x *= 0.35 + 0.65 * s.scores.volume; // unheard speech can't engage anyone
  x *= 1 - 0.85 * ramp(s.silence, 3.5, 11);
  return clamp(x);
}

/** Everything that is off right now, most urgent first. */
function issues(s) {
  if (s.silence > 4.5) return ['silence']; if (!s.started) return []; const { scores: c } = s;
  return [['quiet', c.volume != null && c.volume < 0.4], ['fast', s.wpm > PACE.fast - 15], ['fillers', s.fillersPerMin > 8], ['nopause', s.phrase > 16], ['gaze', c.gaze != null && c.gaze < 0.3], ['flat', c.variety != null && c.variety < 0.25], ['slow', s.wpm != null && s.wpm < PACE.slow]].filter(([, on]) => on).map(([id]) => id);
}

/** The one skill you chose to work on: which cues belong to it, and stricter limits for it. */
export const FOCUS = {
  pauses: { name: 'Pauses', goal: 'Close your mouth after each point', cues: ['nopause'], off: (s) => s.phrase > 10 && 'nopause' },
  pace: { name: 'Pace', goal: `Stay between ${PACE.low} and ${PACE.high} words a minute`, cues: ['fast', 'slow'], off: (s) => (s.wpm > PACE.high + 8 ? 'fast' : s.wpm != null && s.wpm < PACE.low - 8 && 'slow') },
  fillers: { name: 'Fillers', goal: 'Swap every “um” for a silent pause', cues: ['fillers'], off: (s) => s.fillersPerMin > 4 && 'fillers' },
  gaze: { name: 'Eye contact', goal: 'Give each part of the room a whole sentence', cues: ['gaze'], off: (s) => s.scores.gaze != null && s.scores.gaze < 0.55 && 'gaze' },
  variety: { name: 'Pitch variety', goal: 'Lift one word in every sentence', cues: ['flat'], off: (s) => s.scores.variety != null && s.scores.variety < 0.5 && 'flat' },
  volume: { name: 'Volume', goal: 'Speak to the back wall', cues: ['quiet'], off: (s) => s.scores.volume != null && s.scores.volume < 0.6 && 'quiet' },
};
/** What to tell the speaker now. With a focus, only that skill and what can't wait: one thing at a time is easier to learn. */
export function cueFor(s, focus) { const f = FOCUS[focus]; if (!f) return s.issue; const urgent = s.issues.find((i) => i === 'silence' || i === 'quiet'); return urgent || f.off(s) || null; }

/** How evenly attention went to left/centre/right: 0 = one spot, 1 = whole room. */
export function gazeSpread({ left, centre, right, away }) {
  const total = left + centre + right + away;
  if (total < 3) return null;
  const inRoom = left + centre + right;
  if (!inRoom) return 0;
  const h = [left, centre, right].reduce((s, x) => { const p = x / inRoom; return p ? s - p * Math.log(p) : s; }, 0) / Math.log(3);
  return clamp((h / 0.8) * Math.min(1, inRoom / total / 0.8));
}
