// One continuous performance: from the introduction to the last applause, without stopping the clock,
// the microphone or the room. Knows nothing about the interface; it reports through on.*.
import { SpeechEngine, FOCUS, ISSUES, cueFor, gazeSpread } from '../analysis/engine.js';
import { findFillers, saysThanks, wordCount } from '../analysis/text.js';
import { buildReport } from '../analysis/report.js';
import { Transcriber } from '../audio/transcriber.js';
import { Director, SURPRISES } from '../scene/director.js';
import { MOODS, byId } from '../scenarios.js';
import { castMinds } from './people.js';
import { Mind, farewell, post } from './mind.js';
import { covered, parsePoints } from './points.js';
import { ClauseFeed, sentenceAt, isEcho, stripEcho, patience, urge, countWords, askedBefore, borrowed } from './flow.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)], shuffle = (a) => [...a].sort(() => Math.random() - 0.5);
const BYE = {
  office: ['Great, thank you. That was really useful.', 'Okay, let’s leave it there. Thanks for doing this.', 'Good. That gives us plenty to think about. Thank you.'],
  auditorium: ['Thank you so much. One more round of applause, please!', 'That’s all we have time for. Please thank our speaker once more!', 'What a way to end the morning. Thank you!'],
  square: ['Thank you all for coming, and thank you to our speaker!', 'That’s it for today, everybody. Get home safe!', 'Thank you! Stay and talk to each other, please.'],
  family: ['Oh, that was lovely. Come on, let’s eat!', 'Right, who wants more potatoes?', 'Come here, you. Give me a hug!'],
  wedding: ['Beautiful. Thank you. Now, let’s dance!', 'Oh, I need a tissue. Music, please!', 'Lovely. Now, who’s cutting the cake?'],
  pitch: ['Thank you. That was clear. Give us a few days and we’ll call you.', 'Good. We’ll talk it over and come back to you this week.', 'Thanks for coming in. You’ve given us something to discuss.'],
  video: ['Great, thanks everyone. I’ll send the notes round. Bye!', 'Perfect, that’s time. Thank you, talk soon!', 'Thanks for that. Have a good rest of your day, everyone.'],
  lesson: ['Thank you, that was really clear. Okay, everyone, take a break.', 'Good, thank you! Chairs under the desks, please.', 'Thanks for that. I think we all learned something.'],
  interview: ['Thank you, that’s everything from us. We’ll be in touch very soon.', 'Good, I think we have what we need. Thank you for your time.', 'Thanks, it was nice to meet you. You’ll hear from us this week.'],
};
// When you run well over your slot
const WRAP = { office: 'Sorry, we’re over time. Can you give us the last point?', auditorium: 'I’m afraid we’re out of time. One last sentence, please!', square: 'We have to finish soon, one last word!', family: 'Lovely, dear, but the food is getting cold!', wedding: 'Glasses are getting warm! Shall we drink to them?', pitch: 'We have another meeting in a minute. What’s the bottom line?', video: 'Sorry, I have to jump to another call. What’s the last point?', lesson: 'It’s nearly break! What should we remember?' };
export const THINKING = ['Right.', 'Okay.', 'I see.'];
const OPEN = {
  office: ['Thanks for that. Any questions?', 'Good, thank you. Who wants to start?', 'Okay, thanks. Let’s open it up.'],
  auditorium: ['Wonderful. We have time for a few questions.', 'Thank you! I can see some hands already.', 'Thank you. Who has a question?'],
  square: ['Let’s hear from some of you now. Yes, over there?', 'Who wants to say something? Go ahead!', 'Right, your turn, everybody. Yes, you?'],
  pitch: ['Thank you. Let’s get into it.', 'Okay. We have a few questions.', 'Good. Let me start us off.'],
  video: ['Thanks! Any questions? Please unmute yourselves.', 'Great, thank you. Who has a question?', 'Thanks for that. I can see a hand up.'],
  lesson: ['Thank you. Who has a question? Hands up, please.', 'Okay, questions. Don’t be shy.', 'Thanks. Let’s see some hands.'],
  family: ['Aww! So, tell us more!', 'Well! I think we all have questions.', 'Hang on, don’t sit down yet!'],
  wedding: ['Cheers! Before you sit down…', 'Cheers! Oh, one more thing!', 'To the happy couple! Wait, don’t go yet.'],
};

/** The host's line, with or without a name. */
export const introduce = (line, name, anyone = 'our speaker') => (name ? line.replace('{name}', name) : line.replace(/\{name\}, (\w)/, (_, c) => c.toUpperCase()).replace(/, \{name\}(?=\.)/, '').replace('{name}', anyone).replace(/([.!?] )([a-z])/g, (_, a, b) => a + b.toUpperCase()));

const STRONG = { shake: 6, moved: 6, laugh: 5, puzzled: 5, surprised: 4, bored: 3, clap: 4, write: 3, lean: 3, whisper: 2, smile: 2, nod: 1 };
/** Three people with something to say, each about a different sentence of the talk. */
export function opinions(landed, minds, text, n = 3) {
  const all = landed.filter((l) => text.toLowerCase().includes(l.text.toLowerCase().replace(/[.?!,]+$/, ''))).flatMap((l) => l.who.map((w) => ({ p: minds.find((m) => m.mind.name === w.name), l: l.text, act: w.act }))).filter((x) => x.p).sort((a, b) => (STRONG[b.act] || 0) - (STRONG[a.act] || 0)), out = [];
  for (const x of all) if (out.length < n && !out.some((o) => o.p === x.p || o.l === x.l)) out.push(x);
  const lines = (text.match(/[^.?!]+[.?!]*/g) || []).map((s) => s.trim()).filter((s) => wordCount(s) > 5); // too few reactions: quiet listeners speak about what is left
  for (const p of minds) { const l = lines.find((s) => !out.some((o) => o.l === s)); if (out.length < n && l && !out.some((o) => o.p === p)) out.push({ p, l, act: 'nod' }); } return out;
}

export class Session {
  /** @param on {view(patch), done(report), moment} */
  constructor({ stage, sound, mic, link, head, cfg, cal, on, ask = post }) {
    Object.assign(this, { stage, sound, mic, link, head, cfg, on }); this.sc = byId(cfg.venue); this.qa = cfg.qa; this.mood = MOODS[cfg.mood]; this.target = cfg.minutes * 60; this.ask = ask;
    this.phase = 'arrive'; this.dialogue = false; this.clock = 0; this.moments = []; this.landed = []; this.attention = []; this.looked = false; this.gaze = { left: 0, centre: 0, right: 0, away: 0 }; this.recent = { left: 0, centre: 0, right: 0, away: 0 };
    this.asked = []; this.turns = []; this.cuts = 0; this.lastCut = 0; this.nudges = 0; this.lastNudge = 0; this.answerFrom = null; this.prep = null; this.cutIn = null; this.view = {}; this.stats = { prep: [], gaps: [], cuts: 0, barge: 0 };
    this.points = parsePoints(cfg.notes); this.done = this.points.map(() => false); this.qna = []; this.events = []; this.surprises = cfg.surprises === false ? [] : shuffle(SURPRISES[this.sc.id] || []); this.surpriseAt = this.target * (0.25 + 0.3 * Math.random());
    this.cal = cal; this.engine = new SpeechEngine({ ...cal, projection: this.sc.projection }); this.engine.exact = !!link?.can.hear;
    this.feed = new ClauseFeed((part, before) => this.thought(part, before), (part) => this.unecho(part));
  }
  show(patch) { let changed = false; for (const k in patch) if (this.view[k] !== patch[k]) { this.view[k] = patch[k]; changed = true; } if (changed) this.on.view(patch); }
  moment(kind, text) { this.moments.push({ t: this.clock, kind, text }); }
  get talking() { return this.phase === 'talk' || this.phase === 'qa'; }
  /** Freeze the room, the clock and the recording. Not possible while people applaud or introduce you. */
  pause(on) {
    if (on === !!this.paused) return true; if (this.ended || on && (!this.talking || this.closing)) return false; this.paused = this.stage.paused = on; this.stage.walk = 0;
    void this.sound.ctx[on ? 'suspend' : 'resume'](); const { rec } = this.mic; if (rec && rec.state !== 'inactive') rec[on ? 'pause' : 'resume'](); if (!this.link?.can.hear) try { this.scribe?.[on ? 'stop' : 'start'](); } catch { /* restarts by itself */ } return true;
  }
  /** The gauge for the skill you chose to work on: how it's going, and one word for it. */
  aim(s) {
    const { focus } = this.cfg, c = s.scores, n = this.engine.fillerWords.length;
    if (focus === 'fillers') return { value: c.fillers, word: n ? `${n} so far` : 'none yet' };
    if (focus === 'pauses') return { value: s.speaking ? Math.max(0.04, 1 - s.phrase / 14) : 1, word: s.phrase > 10 ? 'breathe' : `${this.engine.pauses.filter((p) => p.dur >= 0.5 && p.dur <= 3).length} pauses` };
    if (focus === 'gaze') { const g = this.recent, sum = g.left + g.centre + g.right; if (!this.looked || sum < 3) return { value: 0, word: 'look around' }; const low = ['left', 'centre', 'right'].reduce((a, k) => (g[k] < g[a] ? k : a), 'left'); return { value: c.gaze ?? 0, word: g[low] / sum < 0.15 ? `look ${low}` : 'even' }; }
    if (focus === 'variety') return c.variety == null ? null : { value: c.variety, word: c.variety > 0.7 ? 'lively' : c.variety > 0.4 ? 'some' : 'flat' }; return null;
  }

  /** The side of the room you haven't looked at for a while, if there is one. */
  forgotten() { const g = this.recent, sum = g.left + g.centre + g.right; if (!this.looked || this.phase !== 'talk' || this.clock < 12 || sum < 6) return ''; const low = g.left < g.right ? 'left' : 'right'; return g[low] / sum < 0.08 ? low : ''; }

  async start() {
    const { stage, sound, sc, cfg, link, mic } = this, people = stage.venue.people, minds = castMinds(sc.id, people);
    this.minds = minds; this.mind = link?.can.mind ? new Mind({ scenario: sc, mood: cfg.mood, topic: cfg.brief, name: cfg.name, minds, post: this.ask }) : null;
    const d = (this.director = new Director({ stage, sound, link, scenario: sc, mood: this.mood, minds: this.mind ? minds : [], on: { caption: (text, name) => this.show({ caption: text, speaker: text ? name || '' : '' }), moment: (k, t) => this.moment(k, t) } })); if (!this.mind) d.minds = [];
    const host = (this.host = minds[0]); const intro = d.prepare(host, introduce(sc.host, cfg.name, sc.anyone));
    mic.onFrame = (f) => { if (!this.ended) this.engine.push(f); }; if (cfg.headphones) mic.monitor(sound, sc, this.cal?.baselineDb); mic.record(); this.recordFrom = performance.now(); this.engine.yield(true);
    if (link?.can.hear) { link.onRestart = () => this.feed.restart(); link.onHeard = (t) => this.heard(t); mic.onPcm = (pcm) => link.hear(pcm); link.listen(); }
    else if (cfg.transcript) { this.scribe = new Transcriber({ onFail: () => { this.scribeError = true; }, onText: (t) => { this.browserText = (this.browserText ? this.browserText + ' ' : '') + t; this.heard(this.browserText); } }); try { this.scribe.start(); } catch { this.scribeError = true; } }
    await sound.enter(sc, this.mood); if (this.ended) return sound.leave();
    stage.onFrame = (dt, t) => { try { this.tick(dt, t); } catch (e) { console.error(e); } }; this.show({ phase: 'arrive', canFinish: false });
    await wait(1.4); if (this.ended) return; d.hush(); const spoken = d.say(intro, { pa: sc.pa }); d.warm(THINKING);
    await spoken; if (this.ended) return;
    if (sc.applause === 'crowd') d.applaud(0.5, 3.6);
    this.phase = 'talk'; this.dialogue = sc.id === 'interview'; this.answerFrom = 0; this.openAt = stage.time + (sc.applause === 'crowd' ? 4 : 2.5); this.asked.push(intro.text); if (this.dialogue) this.qna.push({ t: 0, name: host.mind.name, role: host.mind.role, text: intro.text, answer: '' });
    this.show({ phase: 'talk', live: true, canFinish: true, action: this.dialogue ? 'End interview' : 'Finish', coach: cfg.cues ? (this.head ? 'You’re on. Turn your head to look around the room.' : 'You’re on. Move the mouse to look around the room.') + (stage.floor ? ' A and D to walk.' : '') + (FOCUS[cfg.focus] ? ` Today: ${FOCUS[cfg.focus].goal[0].toLowerCase()}${FOCUS[cfg.focus].goal.slice(1)}.` : '') : '' }); this.coachUntil = stage.time + 5;
  }

  /* ---------- Hearing ---------- */
  heard(text) { if (this.ended) return; this.heardAt = this.stage.time; this.feed.hear(text); const n = countWords(this.feed.all); if (n !== this.wordsSoFar) { this.wordsSoFar = n; if (!this.feed.fresh || !this.echo(this.feed.fresh)) this.wordsAt = this.stage.time; this.tickOff(); } }
  /** Points on the notes card light up as you make them. */
  tickOff() { if (!this.points.length || !this.talking) return; const all = this.feed.all; this.points.forEach((p, i) => { this.done[i] ||= covered(p, all); }); this.show({ points: this.done.map(Number).join('') }); }
  /** What you said to the last question, kept for the report. */
  endAnswer() { const q = this.qna.at(-1); if (q && this.answerFrom != null) q.answer = this.answer.replace(/^[\s.,?!]+/, ''); }
  /** Without headphones the microphone also picks up the audience; their own words must not count as yours. */
  echo(part) { return !this.unecho(part); }
  unecho(part) { if (this.cfg.headphones) return part; for (const l of this.director?.lines || []) if (part && this.stage.time - (l.end ?? Infinity) < 4) { part = stripEcho(part, l.text); if (isEcho(part, l.text)) part = ''; } return part; }
  thought(part, before) {
    this.engine.addWords(wordCount(part)); this.engine.addFillers(findFillers(part).length);
    if (this.phase === 'talk' && !this.dialogue && saysThanks(part) && wordCount(before) > 25) this.thanked = this.stage.time; else if (countWords(part) > 3) this.thanked = 0;
    if (!this.mind || !this.talking || this.closing) return; this.queue = { text: (this.queue ? this.queue.text + ' ' : '') + part, before: this.queue?.before ?? before, at: this.clock }; this.weigh();
  }
  /** Ask the audience what they make of it. One request at a time; words said meanwhile go into the next. */
  async weigh() {
    if (this.weighing || !this.queue || this.preparing) return; const q = this.queue; this.queue = null; const stop = (this.weighing = new AbortController()), who = {}; let feel = null, unsure = false;
    try {
      await this.mind.react(q.text, q.before, (r) => {
        if (this.ended) return; if (r.room) { feel = r; this.director.feel(r.room); return; }
        const shown = this.director.react(r.who, r.act, feel?.kind || 'plain'); if (shown) who[r.who] = shown; this.tempt(r, feel, q);
      }, stop.signal); this.mind.failed = 0;
      // The sharpest listener does the sum. It takes a second, as it would in real life.
      if (feel && this.mind.suspect(q.text, feel.kind)) {
        unsure = true; const c = await this.mind.check(q.text, q.before, stop.signal), sharp = [...this.minds].sort((a, b) => b.mind.quick - a.mind.quick)[0]; if (this.ended) return; unsure = false;
        if (c.wrong) { if (feel.kind !== 'false') { const act = Math.random() < 0.5 ? 'shake' : 'puzzled', shown = this.director.react(sharp.mind.id, act, 'false'); if (shown) who[sharp.mind.id] = shown; } feel = { kind: 'false', room: 'doubtful' }; this.doubt = { person: sharp, why: c.why }; } else if (feel.kind === 'false') feel = { kind: 'claim', room: 'interested' };
      }
    } catch (e) { if (e.name !== 'AbortError' && ++this.mind.failed > 3) { console.warn('The audience model stopped answering; carrying on without it.'); this.mind = null; } }
    if (feel && feel.kind !== 'plain' && Object.keys(who).length) this.landed.push({ unsure: unsure && q.before, from: q.before.length, t: q.at, text: q.text, kind: feel.kind, room: feel.room, who: Object.entries(who).map(([id, act]) => { const m = this.minds.find((p) => p.mind.id === id).mind; return { name: m.name, role: m.role, act }; }) });
    this.weighing = null; this.weigh();
  }
  /** Someone may want to cut in with a question. They get it ready while you talk and wait for you to breathe. */
  tempt({ who, act }, feel, q) {
    if (!this.sc.talkBack || this.dialogue || this.phase !== 'talk' || this.cutIn || this.closing || this.clock < 14 || this.clock - this.lastCut < 26 || this.cuts >= { friendly: 1, neutral: 2, tough: 4 }[this.cfg.mood] * Math.max(1, this.cfg.minutes / 3)) return;
    const p = this.minds.find((m) => m.mind.id === who); if (Math.random() > urge(act, feel?.kind, p.mind.quick) * 0.8) return;
    const mine = (this.cutIn = { person: p, until: this.stage.time + 13, line: null });
    this.mind.line({ who: p, speech: q.before + ' ' + q.text, asked: this.asked, kind: 'interrupt', doubt: this.doubt?.person === p ? this.doubt.why : '' }).then((text) => { if (this.cutIn !== mine) return; if (!text || askedBefore(text, this.asked) || borrowed(text, this.feed.all)) this.cutIn = null; else mine.line = this.director.prepare(p, text); }).catch(() => { if (this.cutIn === mine) this.cutIn = null; });
  }

  /* ---------- Speaking up ---------- */
  async speak(line, opt = {}) {
    const d = this.director; this.asked.push(line.text); this.floorAt = this.stage.time; return d.say(line, opt);
  }
  /** Work out the next line while the answer is still ringing, so nobody has to wait for it. */
  async prepare(kind) {
    this.dropPrep(); const stop = new AbortController(), answer = this.answer, mine = (this.prep = { stop, kind, words: countWords(answer), line: null, person: null }), last = this.turns.at(-1);
    this.weighing?.abort(); this.preparing = true; const began = performance.now();
    const n = (p) => this.turns.filter((t) => t.person === p).length, free = this.minds.filter((p) => p !== last?.person && (this.dialogue || p !== this.host || this.minds.length < 3)), least = Math.min(...free.map(n)), others = free.filter((p) => n(p) === least), streak = last && this.turns.at(-2)?.person === last.person, upset = [...this.landed].reverse().find((l) => ['false', 'jargon', 'claim'].includes(l.kind))?.who.find((w) => ['puzzled', 'shake', 'lean'].includes(w.act)); let who;
    if (kind === 'follow') who = last.person; else if (kind === 'reply') who = last && !streak && Math.random() < 0.4 ? last.person : pick(others); else who = (kind === 'question' && (this.doubt?.person || free.find((p) => p.mind.name === upset?.name))) || pick(others);
    mine.person = who; let text = '', take = null; const voice = () => (take ??= this.link?.can.speak ? this.link.line(who.voice, 0.96 + 0.12 * (who.mind?.quick ?? 0.5)) : null);
    const doubt = kind !== 'follow' && this.doubt?.person === who ? this.doubt.why : ''; if (doubt) this.doubt = null;
    try {
      for (let go = 0; this.mind && go < 2; go++) { // a question that was asked already gets one more try
        text = await this.mind.line({ who, speech: this.feed.all, answer: kind === 'question' ? '' : answer, asked: this.asked, kind: go ? 'switch' : kind, doubt: go ? '' : doubt, onPhrase: (t) => { if (this.prep === mine) voice()?.add(t); } }, stop.signal);
        if (this.prep !== mine || !askedBefore(text, this.asked) && !borrowed(text, this.feed.all)) break; text = ''; take?.cancel(); take = null; this.stats.again = (this.stats.again || 0) + 1;
      }
    } catch (e) { if (e.name === 'AbortError') { take?.cancel(); return; } text = ''; }
    if (this.prep !== mine || this.ended) { take?.cancel(); return; } this.preparing = false; this.spare ??= shuffle(this.sc.questions);
    if (text) { take?.close(); mine.line = { person: who, text, take }; } else { take?.cancel(); mine.line = this.director.prepare(who, this.spare.shift() || 'Is there anything you would do differently now?'); } const thought = performance.now() - began; mine.line.take?.first.then(() => this.stats.prep.push([Math.round(thought), Math.round(performance.now() - began)])); this.weigh();
  }
  dropPrep() { if (!this.prep) return; this.prep.stop.abort(); this.prep.line?.take?.cancel(); this.prep = null; this.preparing = false; }
  get answer() { return this.answerFrom == null ? '' : this.feed.all.slice(this.answerFrom).trim(); }

  /** Whose turn is it? Runs ten times a second, for the whole session. */
  turn(s) {
    const d = this.director, now = this.stage.time, floor = d.floor; if (!s.speaking) this.voiceFrom = 0; else this.voiceFrom ||= now;
    // A noisy room can sound like a voice. If no words have come out of it for a while, you are not talking.
    const wordless = s.speaking && this.engine.exact && this.wordsAt ? now - Math.max(this.wordsAt, this.voiceFrom) - 0.5 : 0, quiet = !s.speaking ? s.silence : wordless > 0.8 ? wordless : 0;
    // You talk over someone: they give way.
    if (floor && this.phase !== 'arrive') { if (s.speaking) { this.over ||= now; const real = this.engine.exact ? countWords(this.feed.fresh) >= 2 && !this.echo(this.feed.fresh) && this.heardAt > this.floorAt : this.cfg.headphones; if (now - this.over > 0.8 && real && !this.closing) { if (!floor.cut) this.stats.barge++; d.cut(); } } else this.over = 0; return; } this.over = 0;
    if (!this.talking || this.closing) return;
    if (this.phase === 'talk' && !this.dialogue) {
      if (this.thanked && quiet > 1.1) return this.close();
      if (this.clock > this.target + Math.max(20, this.target * 0.15) && !this.wrapped && quiet > 0.3 && WRAP[this.sc.id]) { this.wrapped = true; this.moment('voice', `${this.host.mind.name}: “${WRAP[this.sc.id]}”`); this.speak(this.director.prepare(this.host, WRAP[this.sc.id]), { pa: this.sc.pa }); return; }
      const c = this.cutIn; if (c && now > c.until) { c.line?.take?.cancel(); this.cutIn = null; } else if (c?.line && quiet > 0.55 && quiet < 2.5) { this.cutIn = null; this.cuts++; this.lastCut = this.clock; this.stats.cuts++; this.moment('voice', `${c.person.mind.name}: “${c.line.text}”`); this.speak(c.line); return; }
      const spoke = this.engine.started, wait = this.cfg.mood === 'tough' ? 4.5 : 6; if (quiet > wait && spoke && now - this.lastNudge > 22 && this.nudges < 4 && this.sc.interject.silence) this.nudge('silence');
      else { this.issueFor = s.issue && s.issue === this.issue && s.issue !== 'silence' ? this.issueFor + 0.1 : 0; this.issue = s.issue; if (this.sc.interject[s.issue] && this.issueFor > { quiet: 7, fast: 14 }[s.issue] && quiet > 0.25 && now - this.lastNudge > 30 && this.nudges < 4) this.nudge(s.issue); }
      return;
    }
    // Conversation: get the reply ready as soon as you slow down, say it once you're really done.
    if (this.answerFrom == null) return; const text = this.answer, n = countWords(text), p = this.prep;
    if (n < 2) { if (quiet > 8 && now - (this.lastFloorAt || now) > 8 && now - this.lastNudge > 14) { this.nudge('silence'); } return; }
    if (this.last()) { if (quiet > patience(text, this.cfg.mood)) this.finish(); return; }
    if (p && !quiet && n > p.words + 1) { this.dropPrep(); return; }
    if (!p && quiet > 0.28) { this.prepare(this.dialogue ? 'reply' : n > 6 && Math.random() < 0.5 && this.turns.at(-1)?.kind !== 'follow' ? 'follow' : 'switch'); return; }
    if (!p || quiet < patience(text, this.cfg.mood)) return;
    if (p.line && (!p.line.take || p.line.take.chunks.length || p.line.take.ended)) { if (now > (p.hold || 0)) this.takeTurn(p.gap ?? quiet, quiet); }
    else if (p.person && !p.gap) { p.gap = quiet; p.hold = now + 0.75; p.person.soon('nod', now, 1.4, 0); d.murmur(p.person, pick(THINKING), 0, 0.85); } // a word while they think
  }
  /** No more turns after this answer? */
  last() { return this.dialogue ? this.clock > this.target : this.turns.length >= (this.cfg.minutes <= 1 ? 2 : this.cfg.minutes >= 10 ? 4 : 3); }
  async takeTurn(gap = 0, full = gap) {
    const p = this.prep; this.endAnswer(); this.prep = null; this.answerFrom = null; this.qna.push({ t: this.clock, name: p.person.mind.name, role: p.person.mind.role, text: p.line.text, answer: '' }); if (full) this.stats.gaps.push([gap, full].map((x) => Math.round(x * 100) / 100)); this.turns.push({ person: p.person, kind: p.kind }); this.moment('voice', `${p.person.mind.name}: “${p.line.text}”`); this.show({ last: this.last() });
    const from = this.feed.all.length, whole = await this.speak(p.line); if (this.ended) return; this.answerFrom = whole && !this.cfg.headphones ? this.feed.done.length : from; this.lastFloorAt = this.stage.time; // with headphones, words said during the question can only be yours
  }
  nudge(kind) { const text = this.sc.interject[kind] || 'Take your time.', p = pick(this.minds); this.nudges++; this.lastNudge = this.stage.time; this.moment('voice', `${p.mind.name}: “${text}”`); this.speak(this.director.prepare(p, text)); }

  /** The speech is over: applause, the host and the first question run into each other. */
  async close() {
    if (this.closing) return; this.closing = true; const d = this.director, { sc } = this; this.feed.pause(); this.cutIn = null; const keen = d.level, qa = this.qa && wordCount(this.feed.all) + this.engine.speechTime > 12 && !this.dialogue, secs = keen > 0.6 ? 6 : 4.2;
    this.speech = this.feed.all; this.show({ canFinish: false, coach: '', live: false }); if (!qa) { this.closing = false; return this.finish(); }
    this.answerFrom = null; this.prepare('question'); const open = OPEN[sc.id] && d.prepare(this.host, pick(OPEN[sc.id]));
    if (sc.toast) { for (const p of d.people) p.soon('toast', this.stage.time, 2.6, Math.random() * 0.5); for (let i = 0; i < 9; i++) this.sound.at('glass', { x: Math.random() * 6 - 3, y: 1.2, z: -3 - Math.random() * 4 }, { spl: 62 + Math.random() * 7, delay: 0.4 + Math.random() * 1.3, rate: 0.95 + Math.random() * 0.1 }); await wait(1.8); if (this.ended) return; }
    d.applaud(keen, secs, sc.cheers && keen > 0.6); await wait(secs * (sc.applause === 'crowd' ? 0.62 : 0.45)); if (this.ended) return; await this.speak(open, { pa: sc.pa }); if (this.ended) return;
    const by = this.stage.time + 5; while (!(this.prep?.line && (!this.prep.line.take || this.prep.line.take.chunks.length || this.prep.line.take.ended)) && this.stage.time < by) await wait(0.05); if (this.ended) return;
    if (!this.prep?.line) { this.closing = false; return this.finish(); }
    d.raiseHands(2, this.prep.person); await wait(0.9); if (this.ended) return; this.phase = 'qa'; this.closing = false; this.show({ phase: 'qa', canFinish: true, action: 'End questions', live: true }); this.takeTurn();
  }
  /** Checks that were cut short by a question are finished before anything goes into the report. */
  async settle() {
    for (const l of this.landed.filter((x) => x.unsure !== false)) { const c = await this.mind?.check(l.text, l.unsure).catch(() => null); if (c?.wrong) Object.assign(l, { kind: 'false', room: 'doubtful' }); else if (l.kind === 'false') Object.assign(l, { kind: 'claim', room: 'interested' }); l.unsure = false; }
  }
  /** Now and then something happens that you have to talk through. */
  life(s) {
    const e = this.events.at(-1); if (e && e.quiet != null) { if (!s.speaking && !this.director.floor) e.quiet += 0.1; if (this.stage.time > e.until || this.phase !== 'talk' && !this.dialogue) { const q = e.quiet; e.moment.text += q < 1.5 ? '. You carried straight on.' : q < 4 ? `. You waited ${q.toFixed(0)} seconds and went on.` : `. It stopped you for ${q.toFixed(0)} seconds.`; e.took = q; e.quiet = null; } }
    if (this.phase !== 'talk' || this.closing || this.director.floor || !this.surprises.length || this.clock < Math.max(12, this.surpriseAt) || this.clock > this.target * 0.85 || !s.speaking) return;
    const text = this.director.surprise(this.surprises.shift()); this.moment('event', text); this.events.push({ moment: this.moments.at(-1), quiet: 0, until: this.stage.time + 8 }); this.surpriseAt = this.clock + 90 + 90 * Math.random();
  }
  /** Everything the listeners have to say afterwards, one request after another, for the report. */
  feedback() {
    const { mind, minds } = this, stop = new AbortController(), text = this.speech || this.feed.all, enough = mind && wordCount(text) > 30, safe = (p, d) => p.catch(() => d), off = () => stop.signal.aborted;
    const review = enough ? safe(mind.review(text, stop.signal), null) : null, before = Promise.resolve(review);
    const points = !this.points.length ? null : before.then(async () => { const left = this.points.filter((_, i) => !this.done[i]), found = enough && left.length ? await safe(mind.made(left.map((p) => p.text), text, stop.signal), []) : []; return this.points.map((p, i) => ({ text: p.text, done: this.done[i] || !!found[left.indexOf(p)] })); });
    const comments = !enough ? null : Promise.resolve(points || before).then(async () => {
      const own = opinions(this.landed, minds, text), wish = await safe(mind.wishes(own.map((x) => x.p), text, stop.signal), []);
      return own.map(({ p, l, act }, i) => ({ name: p.mind.name, role: p.mind.role, voice: p.voice, about: l, text: farewell(act, wish[i], i) }));
    });
    const answers = !this.qna.length ? null : Promise.resolve(comments || before).then(async () => { const out = []; for (const q of this.qna) { if (off()) break; const n = countWords(q.answer); out.push({ ...q, ...(n < 3 ? { verdict: 'none', advice: '' } : enough ? await safe(mind.answer(q.text, q.answer, text, stop.signal), {}) : {}) }); } return out; });
    return { review, points, comments, answers, cancel: () => stop.abort() };
  }
  /** The button. */
  advance() { if (this.phase === 'talk' && !this.dialogue) this.close(); else if (this.talking) this.finish(); }

  async finish() {
    if (this.phase === 'over') return; const d = this.director, { sc, link, stage } = this; this.dropPrep(); this.cutIn = null; this.phase = 'over'; stage.walk = 0; this.show({ phase: 'over', canFinish: false, live: false, coach: '' });
    const settled = this.settle(), flushed = link?.can.hear ? link.flush() : Promise.resolve(this.scribe?.stop()), bye = d.prepare(this.host, pick(BYE[sc.id])); if (this.turns.length || !this.qa) d.applaud(d.level, 4.5);
    const audio = this.mic.stopRecording(); await wait(this.turns.length && sc.applause !== 'none' ? 0.9 : 0.15); await d.say(bye, { pa: sc.pa }); await Promise.race([Promise.all([flushed, settled]), wait(2.5)]); if (this.ended) return; this.feed.pause(); this.endAnswer();
    for (const l of this.landed) if (l.unsure !== false && l.kind === 'false') Object.assign(l, { kind: 'claim', room: 'interested' }); // never call something wrong without having checked
    const report = buildReport({ summary: this.engine.summary(), transcript: this.feed.all, gaze: this.looked ? gazeSpread(this.gaze) : null, attention: this.attention, scenario: sc.id, targetSeconds: this.target, landed: this.landed });
    report.focus = FOCUS[this.cfg.focus] ? this.cfg.focus : ''; report.mood = this.cfg.mood; report.topic = this.cfg.brief; report.offset = this.clockFrom || 0; for (const l of this.landed) l.text = sentenceAt(this.feed.all, l.from, l.text); const { moments, landed } = this, feedback = this.feedback(); const clip = await audio; if (this.ended) return feedback.cancel(); this.stop(); this.on.done({ report, moments, landed, feedback, audio: clip, scribeError: this.scribeError });
  }

  tick(dt, t) {
    if (this.ended) return; const { stage, sound, engine, director: d, head } = this; sound.listen(stage.camera);
    if (head?.pose) { this.looked = true; const { yaw } = stage.venue.view; stage.aim.yaw = Math.max(-1.6, Math.min(1.6, head.pose.yaw * (1.2 + yaw * 1.4))); stage.aim.pitch = Math.max(-0.75, Math.min(0.45, stage.venue.view.start[1] + head.pose.pitch)); }
    engine.yield(!!d.floor || t < d.noisy || !!this.closing || this.phase === 'arrive' || (this.answerFrom == null && this.phase === 'qa'));
    if (!this.running && this.phase === 'talk' && (engine.speaking || t > this.openAt)) { this.running = true; this.clockFrom = (performance.now() - this.recordFrom) / 1000; }
    if (this.running && this.phase !== 'over') {
      this.clock += dt; const { yaw, pitch } = stage.look, range = stage.venue.view.yaw, zone = pitch < -0.5 || Math.abs(yaw) > range + 0.3 ? 'away' : yaw > range / 3 ? 'left' : yaw < -range / 3 ? 'right' : 'centre';
      if (engine.speaking) { this.gaze[zone] += dt; for (const k in this.recent) this.recent[k] *= Math.exp(-dt / 25); this.recent[zone] += dt; }
      if (t > (this.sampleAt || 0)) { this.sampleAt = t + 1; this.attention.push({ t: this.clock, v: d.level }); this.show(this.phase === 'talk' ? { left: Math.ceil(this.target - this.clock) } : {}); }
    }
    if (t > (this.signalAt || 0)) {
      this.signalAt = t + 0.1; const s = (this.signal = engine.live(this.looked && this.clock > 15 ? gazeSpread(this.recent) : null)); if (!engine.started && this.clock < 8) s.target = Math.max(s.target, 0.55);
      if (!s.speaking && s.silence > 0.55 && t - this.heardAt > 0.45 && this.feed.fresh) this.feed.pause(); this.life(s); this.turn(s);
      if (t > (this.gaugeAt || 0)) { this.gaugeAt = t + 0.5; this.show({ volume: s.scores.volume == null ? null : Math.round(s.scores.volume * 20) / 20, pace: s.wpm == null ? null : Math.round(s.wpm / 5) * 5, room: Math.round(d.level * 50) / 50, aim: JSON.stringify(this.aim(s)), side: this.cfg.cues ? this.forgotten() : '' }); }
      if (this.cfg.cues && this.phase === 'talk') { const cue = cueFor(s, this.cfg.focus); this.cueFor = cue && cue === this.cueId ? (this.cueFor || 0) + 0.1 : 0; this.cueId = cue; if (this.cueFor > 2.5 && t > (this.cueAt || 0) && !d.floor) { this.cueAt = t + 13; this.coachUntil = t + 5; this.show({ coach: ISSUES[cue] }); } }
      if (t > (this.coachUntil || 0)) this.show({ coach: '' });
    }
    d.update(dt, this.phase === 'arrive' ? null : this.signal);
  }
  /** Leave at once, or clean up after the end. */
  stop() { this.ended = true; this.stage.paused = false; if (this.paused) void this.sound.ctx.resume(); this.dropPrep(); this.weighing?.abort(); this.director?.stop(); this.stage.onFrame = () => {}; this.mic.onPcm = this.mic.onFrame = () => {}; if (this.link) { this.link.onHeard = () => {}; this.link.onRestart = null; this.link.flush(); } this.scribe?.stop(); this.sound.leave(); }
}
const wait = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
