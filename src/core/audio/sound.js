// The sound of the room. Everything you hear is a recording, played at the level it has in real life and heard through the room it is in.
import { PLACES, energy, response } from './acoustics.js';
const rand = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)], amp = (dB) => 10 ** (dB / 20);
/** How loud things are one metre away, in dB(A). */
export const LOUD = { clap: 76, keys: 50, paper: 50, creak: 52, whisper: 48, glass: 66, cutlery: 58, smash: 88, ring: 68, buzz: 54, door: 72, step: 56, siren: 108, bird: 76, cough: 72, 'laugh-soft': 66, 'laugh-group': 74, voice: 62 };
const FULL = 88; // dB(A) at your ears that a full-scale signal stands for
/** Headphones in a quiet room can't show 35 to 90 dB comfortably, so the ends are drawn in a little. The order never changes. */
export const comfort = (dB) => (dB < 58 ? 58 - (58 - dB) * 0.7 : dB > 72 ? 72 + (dB - 72) * 0.55 : dB);
/** People talk up when you are further off. */
export const effort = (d) => 13 * Math.log10(Math.max(1, d));
/** What is left of a room's sound once people listen, in dB as played. */
export const hush = (a) => 10 * Math.log10([a.talk && a.talk[1] - 24, a.air, a.wind, a.crickets, a.traffic].filter(Boolean).reduce((s, v) => s + amp(comfort(v)) ** 2, 1));
const SPEECH = -26; // dBFS a voice is brought to before anything else

export class Sound {
  constructor(ctx = new AudioContext({ latencyHint: 'interactive' })) {
    this.ctx = ctx; this.live = !ctx.startRendering; this.master = ctx.createGain(); this.out = ctx.createGain();
    // A soft ceiling: untouched up to 70%, then the odd peak is rounded off. A limiter would hold applause down between the claps.
    const into = new GainNode(ctx, { gain: 1 / 6 }), curve = Float32Array.from({ length: 8193 }, (_, i) => { const x = ((i - 4096) / 4096) * 6, a = Math.abs(x); return a < 0.7 ? x : Math.sign(x) * (0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); }); this.master.connect(this.out).connect(into).connect(new WaveShaperNode(ctx, { curve })).connect(ctx.destination);
    this.reverb = new ConvolverNode(ctx, { disableNormalization: true }); this.reverb.connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: 90, Q: 0.6 })).connect(this.master); this.rooms = {};
    // Loudspeakers on either side of the stage, facing away from you, and the hall they fill.
    this.pa = ctx.createGain(); this.paRoom = ctx.createGain(); const low = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 3200, Q: 0.5 }), high = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 110 }); const spill = new GainNode(ctx, { gain: amp(-6) }); this.pa.connect(high).connect(low).connect(spill); high.connect(this.paRoom).connect(this.reverb); for (const [pan, late] of [[-0.75, 0.011], [0.75, 0.0135]]) { const d = new DelayNode(ctx, { delayTime: late }); spill.connect(d).connect(new StereoPannerNode(ctx, { pan })).connect(this.master); }
    // A video call: small speakers and a narrow line.
    this.line = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 220 }); this.line.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 6500 })).connect(new BiquadFilterNode(ctx, { type: 'peaking', frequency: 1800, gain: 3, Q: 0.8 })).connect(this.master);
    this.buf = {}; this.loops = []; this.timers = []; this.ready = this.load();
  }
  async load() {
    const { ctx } = this, list = await (await fetch('audio/sounds.json')).json(), open = async (f) => ctx.decodeAudioData(await (await fetch(`audio/${f}.ogg`)).arrayBuffer());
    await Promise.all([...Object.entries(list.hits).map(async ([name, { file, cuts }]) => { const all = await open(file), r = all.sampleRate, x = all.getChannelData(0); this.buf[name] = cuts.map(([at, secs, dB]) => { const b = ctx.createBuffer(1, Math.round(secs * r), r), a = Math.round(at * r); b.copyToChannel(x.subarray(a, a + b.length), 0); return Object.assign(b, { dB }); }); }), ...Object.entries(list.loops).map(async ([name, files]) => { this.buf[name] = await Promise.all(files.map(async ({ file, secs, dB }) => Object.assign(await open(file), { secs, dB }))); })]);
  }
  /** How loud the room is for you, 0 to 100. */
  setLevel(x) { this.out.gain.setTargetAtTime((x / 100) ** 1.6, this.ctx.currentTime, 0.05); }
  /** Digital gain that brings a sound measured at `dB` to `spl` at your ears. */
  gain(spl, dB) { return amp(comfort(spl) - FULL - dB); }
  /** For a sound `spl` loud at one metre and `d` metres away: how loud it is where you stand, echo included, and the gains for its direct sound and for the room. `aim` is the share that spreads into the room. */
  reach(spl, d, dB, { aim = 1, least = 0, more = 0 } = {}) { const call = this.sc?.call, sum = Math.sqrt(1 / d ** 2 + (call ? 0 : aim * (this.size || 0) ** 2)), k = this.gain(Math.max(least, spl + 20 * Math.log10(sum)) + more, dB) / sum; return [k / d, k * Math.sqrt(aim)]; }
  room(id) { return (this.rooms[id] ||= (() => { const rate = this.ctx.sampleRate, pair = response(PLACES[id], rate), b = this.ctx.createBuffer(2, pair[0].length, rate); pair.forEach((x, i) => b.copyToChannel(x, i)); return { ir: b, size: Math.sqrt(energy(pair, rate)) }; })()); }
  /** Start a venue's ambience. */
  async enter(sc) {
    this.leave(); await Promise.all([this.ready, this.live && this.ctx.resume()]); const { ctx } = this, now = ctx.currentTime, a = sc.ambience, room = this.room(sc.id); this.sc = sc;
    this.reverb.buffer = room.ir; this.size = room.size; // how strongly the room answers a sound that is 1 loud at one metre
    this.hum = hush(a); // what is left once people listen
    this.paRoom.gain.value = amp(comfort(66) - 62) / room.size;
    this.master.gain.cancelScheduledValues(now); this.master.gain.setValueAtTime(0, now); this.master.gain.linearRampToValueAtTime(1, now + 2.5);
    // Each layer plays twice, far apart in time and one to each side, so the sound surrounds you and never repeats exactly.
    const bed = (name, spl, { lp, to = this.master, wide = 0.8 } = {}) => { const all = this.buf[name], each = spl - 10 * Math.log10(all.length); all.forEach((buf, n) => [-1, 1].forEach((side) => {
      const src = new AudioBufferSourceNode(ctx, { buffer: buf, loop: true, loopEnd: buf.secs, playbackRate: 1 + side * (0.006 + n * 0.004) }), g = ctx.createGain(); g.gain.value = amp(comfort(spl) - spl) * amp(each - FULL - buf.dB); let last = src.connect(g); if (lp) last = last.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: lp, Q: 0.4 }));
      last.connect(new StereoPannerNode(ctx, { pan: side * (wide - n * 0.25) })).connect(to); src.start(now, (0.13 + n * 0.21 + (side > 0 ? 0.47 : 0) + Math.random() * 0.1) % 1 * buf.secs); this.loops.push(src); })); };
    this.talk = ctx.createGain(); this.talk.gain.value = 1; this.talk.connect(this.master); if (a.talk) bed(a.talk[0], a.talk[1], { to: this.talk });
    if (a.air) bed('air', a.air, { lp: 1800 }); if (a.wind) bed('wind', a.wind); if (a.crickets) bed('crickets', a.crickets, { wide: 1 });
    if (a.traffic) bed('traffic', a.traffic, { lp: a.indoors ? 420 : 2600 });
    const every = (lo, hi, fn) => { if (!this.live) return; const slot = this.timers.push(0) - 1, go = () => { this.timers[slot] = setTimeout(() => { if (ctx.state === 'running') fn(); go(); }, rand(lo, hi) * 1000); }; go(); };
    if (a.birds) { const home = [0, 1, 2].map(() => ({ x: pick([-1, 1]) * rand(6, 16), y: rand(4, 8), z: rand(-20, 4) })); every(2.5, 11, () => this.at('bird', pick(home), { spl: a.birds + rand(-5, 3), lp: a.indoors ? 2800 : 0 })); }
    if (a.cutlery) every(1.5, 7, () => this.at('cutlery', { x: rand(-3, 3), y: 0.8, z: rand(-8, -2) }, { spl: LOUD.cutlery + rand(-8, 0), rate: rand(0.94, 1.06) }));
    if (a.keys) every(7, 22, () => this.at('keys', { x: pick([-1, 1]) * rand(0.8, 1.3), y: 0.8, z: rand(-6, -2.5) }, { spl: LOUD.keys + rand(-4, 2) }));
  }
  leave() {
    for (const s of this.loops) try { s.stop(); } catch { /* already stopped */ }
    this.loops = []; this.timers.forEach(clearTimeout); this.timers = []; this.talk?.disconnect(); this.talk = null; globalThis.speechSynthesis?.cancel();
  }
  /** Crowd chatter against how loud it is before you start, 0..1. */
  murmur(level, secs = 1.5) { this.talk?.gain.setTargetAtTime(level, this.ctx.currentTime, secs / 3); }
  away(pos) { const L = this.ctx.listener; return Math.max(0.5, Math.hypot(pos.x - (L.positionX?.value ?? 0), pos.y - (L.positionY?.value ?? 1.6), pos.z - (L.positionZ?.value ?? 0))); }
  /** Direct sound from where it happens, falling 6 dB each time the distance doubles, and the room's answer, which is much the same everywhere. */
  place(from, pos, { model = 'HRTF' } = {}) {
    const { ctx } = this, dry = ctx.createGain(), wet = ctx.createGain(); if (this.sc?.call) { from.connect(dry).connect(this.line); return { dry, wet, end: () => dry.disconnect() }; }
    const p = new PannerNode(ctx, { panningModel: model, rolloffFactor: 0, positionX: pos.x, positionY: pos.y, positionZ: pos.z }); from.connect(dry).connect(p).connect(this.master); from.connect(wet).connect(this.reverb);
    return { dry, wet, end: () => { p.disconnect(); wet.disconnect(); } };
  }
  /** One sound, `spl` loud a metre from where it happens. */
  at(name, pos, { spl = LOUD[name], delay = 0, rate = 1, model, buf = pick(this.buf[name] || []), lp } = {}) {
    if (!buf) return; const { ctx } = this, s = new AudioBufferSourceNode(ctx, { buffer: buf, playbackRate: rate }), d = this.sc?.call ? 1.6 : this.away(pos), last = lp ? s.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: lp })) : s, n = this.place(last, pos, { model }), [dry, wet] = this.reach(spl, d, buf.dB);
    n.dry.gain.value = dry; n.wet.gain.value = wet; s.start(ctx.currentTime + delay); s.onended = n.end; return s;
  }
  /** Many people at once, `spl` loud where you stand: a recording to each side, with its own room in it already. */
  crowd(name, spl, { secs, delay = 0, lean = 0 } = {}) {
    const { ctx } = this, all = this.buf[name], long = secs ? all.filter((b) => b.duration > secs) : all, a = pick(long.length ? long : [all.at(-1)]), b = pick(all.filter((x) => x !== a && (!secs || x.duration > secs))) || a, now = ctx.currentTime + delay;
    for (const [buf, side] of [[a, -1], [b, 1]]) {
      const s = new AudioBufferSourceNode(ctx, { buffer: buf, playbackRate: rand(0.96, 1.04) }), g = ctx.createGain(), wet = ctx.createGain(), k = this.gain(spl + side * lean * 2, buf.dB), start = now + (side > 0 ? 0.09 : 0); wet.gain.value = 0.35 / (this.size || 1);
      s.connect(g).connect(new StereoPannerNode(ctx, { pan: side * 0.65 })).connect(this.master); g.connect(wet).connect(this.reverb); if (secs) { g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(k, start + 0.5); g.gain.setValueAtTime(k, start + Math.max(0.6, secs - 1.6)); g.gain.setTargetAtTime(0, start + Math.max(0.6, secs - 1.6), 0.55); } else g.gain.value = k;
      s.start(start, a === b && side > 0 && !secs ? 0.05 : 0); if (secs) s.stop(start + secs + 1.5); s.onended = () => { g.disconnect(); wet.disconnect(); };
    }
  }
  listen(cam) {
    const L = this.ctx.listener, e = cam.matrixWorld.elements, set = (k, v) => { if (L[k]) L[k].value = v; };
    if (!L.forwardX) return L.setOrientation?.(-e[8], -e[9], -e[10], e[4], e[5], e[6]);
    set('positionX', e[12]); set('positionY', e[13]); set('positionZ', e[14]); set('forwardX', -e[8]); set('forwardY', -e[9]); set('forwardZ', -e[10]); set('upX', e[4]); set('upY', e[5]); set('upZ', e[6]);
  }
  /** A voice in the room, coming from where that person sits. Pieces are joined without gaps as they arrive. */
  voice(pos, { gain = 1, pa = 0 } = {}) {
    const { ctx } = this, even = ctx.createGain(), g = ctx.createGain(), meter = ctx.createAnalyser(), d = this.sc?.call ? 1 : this.away(pos), n = this.place(g, pos), [dry, wet] = this.reach(LOUD.voice + effort(d), d, SPEECH, { aim: 0.5, least: (this.hum || 0) + 14, more: 20 * Math.log10(gain) }); // a mouth points at you, not at the walls, and nobody asks a question you couldn't hear over the crowd
    n.dry.gain.value = dry; n.wet.gain.value = wet; meter.fftSize = 512; even.connect(meter); even.connect(g); if (pa) { g.connect(this.pa); n.wet.gain.value *= 0.5; }
    const wave = new Float32Array(512), srcs = new Set(); let next = 0, ended = false, known = false, finish; const done = new Promise((ok) => { finish = ok; });
    const over = () => { if (ended && !srcs.size) { finish(); setTimeout(() => { n.end(); g.disconnect(); }, 1500); } };
    return {
      done,
      push: (pcm, rate) => {
        if (!known) { const lv = spoken(pcm, rate); if (lv > -60) { known = true; even.gain.value = amp(Math.max(-10, Math.min(12, SPEECH - lv))); } }
        const b = ctx.createBuffer(1, pcm.length, rate); b.copyToChannel(pcm, 0); const s = ctx.createBufferSource(); s.buffer = b; s.connect(even); next = Math.max(ctx.currentTime + 0.015, next); s.start(next); next += b.duration; srcs.add(s); s.onended = () => { srcs.delete(s); over(); };
      },
      end: () => { ended = true; over(); },
      /** Trail off, as people do when they're talked over. */
      stop: (secs = 0.28) => { ended = true; g.gain.setTargetAtTime(0, ctx.currentTime, secs / 3); for (const s of srcs) s.stop(ctx.currentTime + secs); over(); },
      level: () => { meter.getFloatTimeDomainData(wave); let e = 0; for (const x of wave) e += x * x; return Math.min(1, Math.sqrt(e / 512) * 5.5); },
      left: () => Math.max(0, next - ctx.currentTime),
    };
  }
  /** Your own voice in the room. `level` is what the microphone shows when you talk normally, in dBFS. */
  own(src, level = SPEECH, pa = 0) { const { ctx } = this, k = ctx.createGain(), room = ctx.createGain(); k.gain.value = amp(Math.max(-14, Math.min(24, SPEECH - level))); room.gain.value = 0.7; src.connect(k); k.connect(room).connect(this.reverb); if (pa) k.connect(this.pa); return [k, room]; }
  cough(pos) { this.at('cough', pos, { spl: LOUD.cough + rand(-7, 2), rate: rand(0.94, 1.06) }); }
  /** keenness 0..1 changes how loud and long people clap. */
  applause(people, keenness, secs, cheer = false) {
    const big = this.sc.applause === 'crowd', near = people.map((p) => p.headWorld().clone()).sort((a, b) => this.away(a) - this.away(b)).slice(0, 14);
    if (people.length > 3) { this.crowd(big ? 'clap-hall' : 'clap-room', (big ? 75 : 66) + 8 * keenness, { secs, delay: 0.15 }); if (cheer) this.crowd('cheer', 72, { secs: Math.min(secs, 7), delay: 0.4 }); }
    // The people closest to you are heard one by one, each with their own hands and their own beat.
    for (const pos of near) { const end = secs * rand(0.6, 1), beat = rand(3.1, 4.4), buf = pick(this.buf.clap), rate = rand(0.8, 1.2), spl = LOUD.clap - 14 + 7 * keenness + rand(-4, 3); let k = 0; for (let t = rand(0.05, 0.6); t < end; t += (1 / beat) * rand(0.94, 1.06), k++) this.at('clap', pos, { buf, rate: rate * rand(0.97, 1.03), spl: spl + rand(-2, 1) - Math.max(0, (t / end - 0.75) * 24), delay: t, model: 'equalpower' }); }
  }
  /** share: how much of the room laughs, 0..1. pos: where it starts. */
  laugh(share, pos) {
    const at = pos || { x: rand(-2, 2), y: 1.2, z: -4 }, name = share > 0.4 ? 'laugh-group' : 'laugh-soft';
    if (this.sc.applause === 'crowd' && share > 0.3) this.crowd('laugh-crowd', 61 + 12 * share, { delay: 0.12, lean: Math.sign(at.x) });
    this.at(name, at, { spl: LOUD[name] - 5 + 6 * share, rate: rand(0.97, 1.03) });
  }
  /** Fallback when the local voices aren't installed: free system voices. Resolves when finished, and never hangs if no voice exists. */
  speak(text, { pitch = 1, rate = 1, volume = 1, voice = 0 } = {}) {
    const fallback = 1200 + text.length * 68;
    return new Promise((done) => {
      const voices = window.speechSynthesis?.getVoices().filter((v) => v.lang.startsWith('en')) || [];
      let started = false; const end = () => { clearTimeout(a); clearTimeout(b); done(); };
      const a = setTimeout(() => { if (!started) end(); }, fallback), b = setTimeout(end, fallback * 2);
      if (!voices.length) return;
      const u = (this.utterance = new SpeechSynthesisUtterance(text)); const local = voices.filter((v) => v.localService); const pool = local.length ? local : voices;
      Object.assign(u, { voice: pool[voice % pool.length], lang: pool[voice % pool.length].lang, pitch, rate, volume }); u.onstart = () => { started = true; }; u.onend = end; u.onerror = end; speechSynthesis.speak(u);
    });
  }
}
/** How loud someone talks, leaving out the pauses, in dBFS. */
export function spoken(pcm, rate) { const k = Math.round(rate * 0.05), e = []; let top = 0, last = 0, y = 0; const a = Math.exp((-2 * Math.PI * 250) / rate); for (let i = 0; i + k <= pcm.length; i += k) { let s = 0; for (let j = i; j < i + k; j++) { y = a * (y + pcm[j] - last); last = pcm[j]; s += y * y; } e.push(s / k); if (s / k > top) top = s / k; } const on = e.filter((v) => v > top / 100); return on.length ? 10 * Math.log10(on.reduce((p, q) => p + q, 0) / on.length + 1e-12) : -99; }
