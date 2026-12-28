import * as THREE from 'three';
import { rand, pick } from './person.js';

const DIR = new THREE.Vector3(), V = new THREE.Vector3();
// How long each reaction shows, how it moves that person's interest, and the small sound that may come with it.
const REACT = {
  nod: [1, 2.2, 0.05, ['Mm-hm.', 'Right.', 'Yeah.']], smile: [2.5, 5, 0.07], laugh: [1.4, 2.8, 0.12], puzzled: [2.5, 4.5, -0.06, ['Hm?', 'Huh?']], shake: [1.2, 2.2, -0.05, ['Hmm, no.', 'No.']], surprised: [1.4, 2.6, 0.12, ['Oh, wow.', 'Really?', 'Oh!']],
  write: [2.5, 5, 0.1], whisper: [2, 3.5, -0.03], bored: [4, 8, -0.16], lean: [4, 7, 0.12], moved: [4, 7, 0.14, ['Aww.', 'Oh.']], clap: [1.8, 3.2, 0.14], still: [0, 0, -0.012],
};
// How likely a sentence of each kind is to show on someone's face.
const SHOW = { plain: 0.3, claim: 0.6, question: 0.6, story: 0.7, jargon: 0.75, personal: 0.8, appeal: 0.9, joke: 0.95, news: 0.95, false: 0.95 };
const CLOSE = ['office', 'family', 'interview', 'pitch', 'video'];
// What can happen while you speak, and where.
export const SURPRISES = { office: ['phone', 'late', 'screen'], auditorium: ['phone', 'late'], square: ['phone', 'siren'], family: ['phone', 'glass'], wedding: ['phone', 'glass', 'late'], interview: ['phone'], pitch: ['phone', 'screen'], video: ['freeze', 'phone'], lesson: ['phone', 'late', 'screen'] };

/** Moves the audience: small habits, reactions to words and delivery, and people speaking up. */
export class Director {
  constructor({ stage, sound, link, scenario, mood, minds = [], on }) {
    Object.assign(this, { stage, sound, link, sc: scenario, mood, minds, on }); this.people = stage.venue.people; this.crowds = stage.venue.crowds;
    this.phase = 'waiting'; this.next = 0; this.noiseAt = 0; this.level = 0.5; this.lastLaugh = -20; this.lastAside = -20; this.pausedFor = 0; this.phraseLen = 0; this.responded = true; this.floor = null; this.noisy = 0; this.sounds = new Map(); this.lines = []; this.max = this.people.length;
    for (const p of this.people) { p.attention = rand(0.45, 0.65); p.interest = 0.6; p.seen = 0; p.act = null; p.plan = null; p.lookAway = null; p.mouth = null; p.do('listen', this.now, 0.5); }
  }
  get now() { return this.stage.time; }
  neighbour(p) { if (p.alone) return null; let best = null, d = 2.4; for (const q of this.people) if (q !== p) { const k = q.group.position.distanceTo(p.group.position); if (k < d) { d = k; best = q; } } return best; }
  chat(p, secs) { const q = this.neighbour(p); if (!q || q.busy(this.now)) return; p.do('whisper', this.now, secs); q.soon('listen', this.now, secs, rand(0.1, 0.4), p.headWorld()); p.lookAway = q.headWorld(); }
  /** Chatter dies down person by person, not all at once. */
  hush() { this.phase = 'live'; for (const p of this.people) if (p.act !== 'speak') p.soon('listen', this.now, 0.5, rand(0, 1.6)); this.sound.murmur(0.06, 2.2); this.next = this.now + 2; this.noiseAt = this.now + rand(6, 14); }

  applaud(keen, secs, cheer = false) {
    const c = this.people.filter((p) => p.act !== 'speak'); this.noisy = this.now + (this.sc.applause === 'none' ? 0.5 : secs * 0.8);
    if (this.sc.applause === 'none') { for (const p of c) p.soon(keen > 0.5 ? 'smile' : 'nod', this.now, 2.5, rand(0, 0.7)); return; }
    for (const p of c) p.soon(cheer && p.warmth > 0.6 ? 'cheer' : 'clap', this.now, secs * rand(0.55, 1), rand(0, 0.6)); for (const k of this.crowds) k.do('cheer', this.now, secs * 0.85); this.sound.applause(c, keen, secs, cheer);
  }

  /** One person's reaction to what was just said, at their own speed. Others who think like them follow. */
  react(who, act, kind) {
    const p = this.minds.find((m) => m.mind.id === who), R = REACT[act]; if (!p || !R) return; const { now } = this;
    p.interest = Math.min(1, Math.max(0.1, p.interest + R[2] * (R[2] < 0 ? { false: 2.4, jargon: 1.6, plain: 0.5 }[kind] || 1 : 1))); if (act === 'still' || p.act === 'speak') return false;
    // Nobody shows everything they think, and the same face twice in a row says less.
    const same = p.shown?.filter((a) => a === act).length || 0; if (Math.random() > (SHOW[kind] ?? 0.7) * 0.6 ** same) { p.shown = p.shown?.slice(1); return false; } p.shown = [...(p.shown || []), act].slice(-3);
    if (act === 'laugh' && !['joke', 'story', 'false', 'jargon', 'news'].includes(kind)) act = 'smile';
    if (act === 'laugh') { this.chuckle(p); return act; }
    const delay = (1 - p.mind.quick) * rand(0.5, 1.4) + rand(0, 0.25), secs = rand(R[0], R[1]); if (act === 'write' && !(p.rest === 'table' && p.seated)) act = 'nod';
    p.soon(act, now, secs, delay, act === 'whisper' ? this.neighbour(p)?.headWorld() : null);
    for (const q of this.people) if (q.follows === p && !q.busy(now)) { q.interest += (p.interest - q.interest) * 0.35; if (Math.random() < (act === 'clap' ? 0.8 : 0.4)) q.soon(act === 'write' ? 'nod' : act, now, secs * rand(0.6, 1), delay + rand(0.25, 1.1)); }
    if (act === 'clap') { if (now > this.noisy) { this.noisy = now + 1.5; this.sound.applause([p, ...this.people.filter((q) => q.follows === p)], 0.6, 2.6); for (const k of this.crowds) k.do('cheer', now, 2.4, 0.7); } }
    else if (R[3] && CLOSE.includes(this.sc.id) && now - this.lastAside > 9 && !this.floor && p.mind.quick > 0.3 && Math.random() < 0.45) { this.lastAside = now; this.murmur(p, pick(R[3]), delay); }
    return act;
  }
  /** Laughter spreads: quick people first, slower ones because the others are laughing. */
  chuckle(p) {
    const { now } = this; this.wits = [...(this.wits || []).filter((w) => now - w.at < 2.5), { p, at: now }]; const share = Math.min(1, this.wits.length / Math.max(2, this.minds.length * 0.7)), late = (1 - p.mind.quick) * 0.9;
    p.soon('laugh', now, rand(1.4, 2 + share), late); for (const q of this.people) if (q !== p && !q.busy(now) && Math.random() < (q.follows === p ? 0.55 : share * 0.6)) q.soon(q.warmth > 0.45 ? 'laugh' : 'smile', now, rand(1.2, 2.4), late + rand(0.25, 1));
    if (now - this.lastLaugh > 3 || share > 0.6 && now - this.lastLaugh > 1) { const first = now - this.lastLaugh > 8; this.lastLaugh = now; this.noisy = now + 0.5 + share; for (const k of this.crowds) k.do('laugh', now + late, 2.4, 0.25 + 0.7 * share); this.sound.laugh(share, p.headWorld().clone()); if (first) this.on.moment('laugh', 'Laughter'); }
  }
  /** How the words land on the room as a whole. */
  feel(room) {
    const d = { interested: 0.05, amused: 0.07, moved: 0.08, excited: 0.1, confused: -0.05, bored: -0.12, doubtful: -0.05, neutral: 0 }[room] || 0; for (const p of this.people) if (p.follows) p.interest = Math.min(1, Math.max(0.1, p.interest + d));
    if (d < 0) for (const k of this.crowds) k.do('murmur', this.now, 3, -d * 2.5); if (room === 'confused' || room === 'doubtful') this.sound.murmur(0.3, 1.2);
  }
  /** Tiny sounds made while you keep talking. Kept ready so they land on time. */
  murmur(p, text, delay = 0, gain = 0.42) {
    if (!this.link?.can.speak) return; const key = p.voice + text; let take = this.sounds.get(key); if (!take) this.sounds.set(key, (take = this.link.synth(text, p.voice, 1)));
    take.done.then(() => { if (take.chunks.length) setTimeout(() => { if (this.over || this.floor) return; const v = this.sound.voice(p.headWorld(), { gain }); for (const c of take.chunks) v.push(c, take.rate); v.end(); this.lines = [...this.lines, { text, end: this.now + v.left() }].slice(-4); }, delay * 1000); });
  }
  warm(words = []) { if (this.link?.can.speak) for (const p of this.minds) for (const t of [...words, ...(CLOSE.includes(this.sc.id) ? ['Mm-hm.', 'Oh, wow.', 'Hm?'] : [])]) { const key = p.voice + t; if (!this.sounds.has(key)) this.sounds.set(key, this.link.synth(t, p.voice)); } }

  /** Get a line ready without saying it yet. */
  prepare(person, text) { return { person, text, take: this.link?.can.speak ? this.link.synth(text, person.voice, 0.96 + 0.12 * (person.mind?.quick ?? 0.5)) : null }; }
  /** Say a line aloud from that person's seat. Resolves when they stop; true if they got to finish. */
  async say(line, { pa = 0, gain = 1 } = {}) {
    const { person, text, take } = line; this.cut(); const floor = (this.floor = { person, text, cut: false, at: this.now }), log = { text }; this.lines = [...this.lines, log].slice(-4); person.plan = null; person.lookAway = null; person.do('speak', this.now, 90); this.on.caption(text, person.mind?.name);
    const face = person.headWorld().clone(); for (const p of this.people) if (p !== person && Math.random() < 0.7) p.soon('listen', this.now, rand(1.5, 4), rand(0.15, 0.7), face);
    if (take && (take.chunks.length || !take.ended)) {
      const v = (floor.voice = this.sound.voice(face, { gain, pa })); for (const c of take.chunks) v.push(c, take.rate); take.onChunk = (c) => v.push(c, take.rate); take.onEnd = () => v.end(); if (take.ended) v.end(); await v.done; take.onChunk = null;
    } else await Promise.race([this.sound.speak(text, { voice: person.voice }), new Promise((ok) => { floor.stop = () => { speechSynthesis?.cancel(); ok(); }; })]);
    log.end = this.now; person.mouth = null; if (person.act === 'speak') { person.act = null; person.do('listen', this.now, 0.6); } if (this.floor === floor) { this.floor = null; this.lastFloor = this.now; this.on.caption(''); } return !floor.cut;
  }
  /** The person talking gives way. */
  cut() { const f = this.floor; if (!f || f.cut) return; f.cut = true; f.voice?.stop(); f.stop?.(); }
  /** Do something later, on the room's own clock. */
  after(secs, fn) { (this.later ||= []).push({ at: this.now + secs, fn }); }
  /** Something nobody planned. Returns what it was. */
  surprise(kind) {
    const { now, sound, stage } = this, free = this.people.filter((p) => p.act !== 'speak' && p.act !== 'hand' && p.scale > 0.85), turn = (at, share, near = 99, from = 0.25) => { for (const p of this.people) if (p.act !== 'speak' && p.headWorld(V).distanceTo(at) < near && p.headWorld(V).distanceTo(at) > 0.1 && Math.random() < share) p.soon(Math.random() < 0.2 ? 'surprised' : 'listen', now, rand(1.4, 3), from + rand(0, 0.7), at.clone()); };
    if (kind === 'phone') {
      const p = pick(free.filter((q) => q !== this.minds[0])) || free[0], at = p.headWorld().clone().setY(p.group.position.y + 0.7); const tone = Math.random() < 0.6 ? 'ring' : 'buzz'; for (let i = 0; i < 2; i++) sound.at(tone, at, { delay: i * 2, rate: 1 });
      p.soon('surprised', now, 1.1, 0.3); this.after(1.5, () => { p.do('phone', this.now, 3.2); p.lookAway = null; }); turn(p.headWorld().clone(), 0.75, 5, 0.5); return 'A phone rang';
    }
    if (kind === 'late') {
      const side = pick([-1, 1]), far = Math.min(...this.people.map((p) => p.group.position.z)), at = new THREE.Vector3(side * 5, 1.4, far - 2); sound.at('door', at); for (let i = 0; i < 7; i++) sound.at('step', { x: at.x - side * i * 0.45, y: 0, z: at.z + i * 0.2 }, { delay: 2.4 + i * 0.52 + rand(-0.03, 0.03), rate: rand(0.95, 1.05) }); turn(at, 0.55, 99, 0.3); this.after(6.4, () => sound.at('creak', { x: at.x - side * 3, y: 0.5, z: at.z + 1.4 })); return 'Someone came in late';
    }
    if (kind === 'screen') { stage.blackout(true); this.after(9, () => stage.blackout(false)); this.after(0.8, () => { for (const p of [...free].sort(() => Math.random() - 0.5).slice(0, 2)) this.chat(p, 2.5); sound.murmur(0.35, 1.2); }); return 'Your screen went black'; }
    if (kind === 'freeze') { const p = pick(free.filter((q) => q !== this.minds[0])) || free[0]; p.frozen = true; this.after(6, () => { p.frozen = false; }); return `${p.mind?.name || 'Someone'}’s picture froze`; }
    if (kind === 'siren') { sound.at('siren', { x: pick([-22, 22]), y: 2, z: -24 }); turn(new THREE.Vector3(pick([-14, 14]), 1.6, -20), 0.3, 99, 1.8); return 'A siren went past'; }
    const p = pick(free), at = p.headWorld().clone(); sound.at('smash', { x: at.x, y: 0.2, z: at.z }); p.soon('surprised', now, 2, 0.1); turn(at.setY(at.y - 0.7), 0.85, 7, 0.15); return 'Someone dropped a glass';
  }
  raiseHands(n, except) { for (const p of [...this.minds].filter((p) => p !== except && !p.busy(this.now)).sort(() => Math.random() - 0.5).slice(0, n)) p.soon('hand', this.now, rand(1.6, 3), rand(0, 0.8)); if (except) except.soon('hand', this.now, 20, 0.1); }

  /** @param s live signal from the speech engine, or null outside the talk */
  update(dt, s) {
    const { now, mood } = this, cam = this.stage.camera; if (this.floor?.voice) this.floor.person.mouth = this.floor.voice.level();
    if (this.phase === 'waiting') { if (now > this.next) { this.next = now + rand(0.2, 0.7); const p = pick(this.people); if (!p.busy(now)) Math.random() < 0.7 ? this.chat(p, rand(2.5, 6)) : p.do('phone', now, rand(2, 5)); } return; }
    if (!s) return;
    if (this.later?.length) { const due = this.later.filter((x) => now >= x.at); if (due.length) { this.later = this.later.filter((x) => now < x.at); for (const x of due) x.fn(); } }

    // Attention follows both how it is said and what is said. Eye contact wins people back.
    cam.getWorldDirection(DIR); let sum = 0;
    for (const p of this.people) {
      const looked = V.copy(p.group.position).setY(p.group.position.y + 1.2).sub(cam.position).normalize().dot(DIR) > 0.975; p.seen = Math.min(0.3, Math.max(0, (p.seen || 0) + (looked && s.speaking ? 0.14 : -0.025) * dt)); p.interest += (0.55 - p.interest) * 0.012 * dt;
      const said = this.minds.length ? 0.62 * s.target + 0.42 * p.interest : s.target * 0.9, goal = Math.min(1, Math.max(0, said * 0.92 + mood.bias + p.patience + p.seen * 0.7 + 0.09 * Math.sin(now * 0.11 + p.phase))), rate = goal < p.attention ? 0.1 * mood.drift : 0.16;
      p.attention += (goal - p.attention) * (1 - Math.exp(-rate * dt)); if (looked && p.act === 'phone' && p.seen > 0.12) p.do('listen', now, 1); sum += p.attention;
    }
    this.level = sum / this.max; for (const k of this.crowds) k.level = this.level; if (now > (this.murmurAt || 0)) { this.murmurAt = now + 0.5; this.sound.murmur(0.04 + 0.7 * Math.max(0, 0.5 - this.level), 3); }

    if (now > this.next) { this.next = now + rand(0.7, 1.8) * Math.min(1, 9 / this.max); const p = pick(this.people); if (!p.busy(now) && !p.plan) this.habit(p, now); }
    if (now > this.noiseAt && !this.floor) { this.noiseAt = now + rand(10, 28) / mood.noise; const p = pick(this.people), at = p.headWorld().clone(); if (p.busy(now)) return; if (Math.random() < 0.55) { p.do('cough', now, 1.1); p.onCover = () => this.sound.cough(p.headWorld().clone()); } else if (Math.random() < 0.5 && p.seated) this.sound.at('creak', at.setY(at.y - 0.7), { spl: 52 + rand(-8, 2) }); else this.sound.at('paper', at.setY(at.y - 0.4), { spl: 50 + rand(-6, 2) }); }

    // The end of a phrase: people who are with you show it straight away, before they've weighed the words.
    if (s.speaking) { this.phraseLen = s.phrase; this.pausedFor = 0; this.responded = false; } else this.pausedFor = s.silence;
    if (!this.responded && this.phraseLen > 2 && this.pausedFor > 0.3) { this.responded = true; for (const p of this.people) if (!p.busy(now) && !p.plan && p.attention > 0.58 && Math.random() < 0.16) p.soon('nod', now, rand(0.8, 1.5), rand(0, 0.5)); }
  }
  /** What people do when nothing in particular happens. */
  habit(p, now) {
    const a = p.attention, r = Math.random();
    if (a > 0.6) { if (r < 0.15) p.do('nod', now, rand(0.8, 1.6)); else if (r < 0.3 && !this.minds.length) p.do('smile', now, rand(2, 4)); }
    else if (a > 0.38) { if (r < 0.3) p.soon('listen', now, rand(1, 2.5), 0, new THREE.Vector3(rand(-9, 9), rand(0.3, 3), rand(-9, 0))); else if (r < 0.4) p.do('chin', now, rand(2, 4)); }
    else if (r < 0.4) p.do('phone', now, rand(6, 16)); else if (r < 0.6) { this.chat(p, rand(2, 4)); this.sound.at('whisper', p.headWorld().clone()); } else if (r < 0.75) p.do('yawn', now, 2.2); else if (a < 0.16 && p.seated) p.do('doze', now, rand(5, 12)); else if (r < 0.85) p.do('bored', now, rand(3, 6));
  }
  stop() { this.over = true; for (const p of this.people) p.frozen = false; this.later = []; this.stage.blackout(false); this.cut(); for (const t of this.sounds.values()) t.cancel(); this.sounds.clear(); }
}
