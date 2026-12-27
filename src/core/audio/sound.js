// The sound of the room: loops, positioned one-shots, reverb and voices.
const FILES = ['applause', 'laugh-crowd', 'laugh-group', 'murmur', 'cough1', 'cough2', 'cough3', 'cough5', 'cough6'];
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Sound {
  constructor() {
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    this.master = ctx.createGain(); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.out = ctx.createGain(); this.master.connect(comp).connect(this.out).connect(ctx.destination);
    this.reverb = ctx.createConvolver(); this.reverb.connect(this.master);
    this.buf = {}; this.loops = []; this.timers = [];
    this.makeOneShots();
    this.ready = Promise.all(FILES.map(async (f) => { this.buf[f] = await ctx.decodeAudioData(await (await fetch(`audio/${f}.ogg`)).arrayBuffer()); }));
  }
  /** How loud the room is for you, 0 to 100. */
  setLevel(x) { this.out.gain.setTargetAtTime((x / 100) ** 1.6, this.ctx.currentTime, 0.05); }
  buffer(secs, fn, ch = 1) {
    const r = this.ctx.sampleRate, b = this.ctx.createBuffer(ch, Math.ceil(secs * r), r);
    for (let c = 0; c < ch; c++) { const d = b.getChannelData(c); fn(d, r, c); }
    return b;
  }
  makeOneShots() {
    // Band-limited noise shaped by an envelope covers most small room noises.
    const noise = (secs, f, q, env, gain = 1) => this.buffer(secs, (d, r) => {
      let lo = 0, bp = 0; const g = 2 * Math.sin(Math.PI * Math.min(f / r, 0.16));
      for (let i = 0; i < d.length; i++) { const x = Math.random() * 2 - 1; lo += g * bp; bp += g * (x - lo - bp / q); d[i] = bp * env(i / r) * gain; }
    });
    const hit = (t, at, k) => (t < at ? 0 : Math.exp(-(t - at) * k));
    this.buf.claps = Array.from({ length: 8 }, () => noise(0.12, rand(900, 1900), 1.3, (t) => hit(t, 0, 70) + 0.35 * hit(t, 0.011, 90), 0.8));
    this.buf.keys = Array.from({ length: 5 }, () => noise(0.05, rand(2200, 3800), 1.5, (t) => hit(t, 0, 160) + 0.5 * hit(t, 0.02, 200), 0.35));
    this.buf.rustle = [noise(0.7, 4200, 0.8, (t) => Math.max(0, Math.sin(t * 4.5)) * (0.3 + 0.7 * Math.abs(Math.sin(t * 37) * Math.sin(t * 23))), 0.3)];
    this.buf.creak = [this.buffer(0.5, (d, r) => { let ph = 0; for (let i = 0; i < d.length; i++) { const t = i / r; ph += (95 + 60 * Math.sin(t * 7)) / r; d[i] = ((ph % 1) < 0.08 ? 1 : 0) * Math.sin(t * 6.28 * 740) * Math.sin(Math.PI * t / 0.5) * 0.28; } })];
    this.buf.whisper = Array.from({ length: 3 }, () => { const rate = rand(4, 5.5); return noise(1.8, rand(1900, 2700), 1.6, (t) => Math.max(0, Math.sin(t * rate * Math.PI)) ** 1.5 * Math.min(1, (1.8 - t) * 3) * (0.6 + 0.4 * Math.sin(t * 9)), 0.4); });
    this.buf.clink = Array.from({ length: 5 }, () => { const f = rand(2100, 3400); return this.buffer(0.7, (d, r) => { for (let i = 0; i < d.length; i++) { const t = i / r; d[i] = 0.16 * (Math.sin(6.283 * f * t) * Math.exp(-t * 9) + 0.6 * Math.sin(6.283 * f * 2.32 * t) * Math.exp(-t * 14) + 0.3 * Math.sin(6.283 * f * 3.9 * t) * Math.exp(-t * 25)); } }); });
    this.buf.buzz = [this.buffer(1.5, (d, r) => { for (let i = 0; i < d.length; i++) { const t = i / r, on = t % 0.75 < 0.45 ? 1 : 0; d[i] = on * 0.22 * Math.tanh(3 * Math.sin(6.283 * 165 * t)) * (0.7 + 0.3 * Math.sin(6.283 * 31 * t)); } })];
    // Things that go wrong in real rooms
    const chime = (secs, notes, k, gain) => this.buffer(secs, (d, r) => { for (const [at, f] of notes) for (let i = Math.floor(at * r); i < d.length; i++) { const t = i / r - at; if (t > 1) break; d[i] += gain * Math.exp(-t * k) * (Math.sin(6.283 * f * t) + 0.3 * Math.sin(6.283 * f * 3.01 * t) * Math.exp(-t * 12)); } });
    this.buf.ring = chime(1.7, [[0, 784], [0.16, 988], [0.32, 1175], [0.48, 988], [0.8, 784], [0.96, 988], [1.12, 1319]], 7, 0.22);
    this.buf.door = this.buffer(1.3, (d, r) => { let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / r; lp += 0.05 * (Math.random() * 2 - 1 - lp); d[i] = 0.5 * hit(t, 0, 90) * Math.sin(6.283 * 900 * t) * 0.3 + (3.2 * lp + 0.5 * Math.sin(6.283 * 82 * t)) * hit(t, 0.95, 16); } });
    this.buf.step = Array.from({ length: 3 }, () => noise(0.16, rand(160, 260), 1.2, (t) => hit(t, 0, 38), 0.9));
    this.buf.smash = this.buffer(1.4, (d, r) => { const bits = Array.from({ length: 26 }, () => [Math.random() ** 2 * 0.6, rand(2600, 7200), rand(12, 40), rand(0.02, 0.1)]); for (let i = 0; i < d.length; i++) { const t = i / r; let x = 0.5 * (Math.random() * 2 - 1) * hit(t, 0, 55); for (const [at, f, k, g] of bits) if (t > at) x += g * Math.sin(6.283 * f * (t - at)) * Math.exp(-(t - at) * k); d[i] = x * 0.6; } });
    this.buf.siren = this.buffer(8, (d, r) => { let ph = 0; for (let i = 0; i < d.length; i++) { const t = i / r, f = t % 1.1 < 0.55 ? 660 : 880; ph += (f * (t < 4 ? 1.03 : 0.97)) / r; d[i] = 0.16 * Math.tanh(2 * Math.sin(6.283 * ph)) * Math.exp(-(((t - 4) / 2.1) ** 2)); } });
    this.buf.bird = Array.from({ length: 6 }, () => { const f = rand(2800, 4600), n = 2 + Math.floor(rand(0, 4)), s = rand(300, 1100) * pick([-1, 1]); return this.buffer(n * 0.14 + 0.1, (d, r) => { let ph = 0; for (let i = 0; i < d.length; i++) { const t = i / r, u = (t % 0.14) / 0.1; if (u > 1 || t > n * 0.14) continue; ph += (f + s * u + 200 * Math.sin(u * 20)) / r; d[i] = 0.2 * Math.sin(6.283 * ph) * Math.sin(Math.PI * u) ** 2; } }); });
  }
  noiseLoop(type) {
    return (this.buf['_' + type] ||= this.buffer(6, (d, r) => {
      const over = Math.floor(r * 0.5), n = d.length, x = new Float32Array(n + over); let a = 0;
      for (let i = 0; i < x.length; i++) {
        const t = i / r, w = Math.random() * 2 - 1;
        if (type === 'crickets') { const p = t % 0.5; x[i] = p < 0.2 ? 0.12 * Math.sin(6.283 * 4350 * t) * Math.max(0, Math.sin(p * Math.PI * 2 * 15)) * Math.sin(Math.PI * p / 0.2) : 0; }
        else { a = 0.985 * a + 0.12 * w; x[i] = a * (type === 'wind' ? 0.55 + 0.45 * Math.sin(6.283 * t / 6 * 2) : 1) * 0.55; }
      }
      // Blend the overhang into the start so the loop has no seam.
      for (let i = 0; i < n; i++) d[i] = i < over ? x[i] * Math.sqrt(i / over) + x[n + i] * Math.sqrt(1 - i / over) : x[i];
    }, 2));
  }
  /** Start a venue's ambience. */
  async enter(sc, mood) {
    this.leave(); await Promise.all([this.ready, this.ctx.resume()]);
    const { ctx } = this, now = ctx.currentTime, a = sc.ambience; this.sc = sc;
    this.reverb.buffer = this.buffer(Math.max(0.12, sc.reverb), (d, r) => { let y = 0; for (let i = 0; i < d.length; i++) { const t = i / r; y += 0.45 * ((Math.random() * 2 - 1) - y); d[i] = t < 0.008 ? 0 : y * Math.exp((-6.2 * t) / sc.reverb); } }, 2);
    this.master.gain.cancelScheduledValues(now); this.master.gain.setValueAtTime(0, now); this.master.gain.linearRampToValueAtTime(1, now + 2.5);
    const loop = (buf, gain, { lp, hp, rate = 1, pan = 0 } = {}) => {
      const src = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); src.buffer = buf; src.loop = true; src.playbackRate.value = rate; g.gain.value = gain; p.pan.value = pan;
      let n = src; for (const [type, f] of [['lowpass', lp], ['highpass', hp]]) if (f) { const q = ctx.createBiquadFilter(); q.type = type; q.frequency.value = f; n.connect(q); n = q; }
      n.connect(g).connect(p).connect(this.master); src.start(0, Math.random() * buf.duration); this.loops.push(src); return g;
    };
    this.murmurGain = ctx.createGain(); this.murmurGain.gain.value = 0;
    if (a.murmur) for (const [pan, rate] of [[-0.6, 0.94], [0.6, 1.04]]) { const g = loop(this.buf.murmur, a.murmur * 0.75, { rate, pan, lp: sc.reverb > 0.9 ? 2600 : 4200, hp: 160 }); g.disconnect(); const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(this.murmurGain); }
    this.murmurGain.connect(this.master); this.murmur(1, 0.1);
    if (a.hvac) loop(this.noiseLoop('hvac'), a.hvac * 0.16, { lp: 420 });
    if (a.wind) loop(this.noiseLoop('wind'), a.wind * 0.3, { lp: 650 });
    if (a.traffic) loop(this.noiseLoop('hvac'), a.traffic * 0.22, { lp: 170, rate: 0.6 });
    if (a.crickets) for (const pan of [-0.8, 0.75]) loop(this.noiseLoop('crickets'), a.crickets * 0.16, { pan, rate: pan < 0 ? 1 : 1.07 });
    const every = (lo, hi, fn) => { let id; const go = () => { id = setTimeout(() => { fn(); go(); }, rand(lo, hi) * 1000); this.timers[slot] = id; }; const slot = this.timers.length; this.timers.push(0); go(); };
    if (a.birds) every(1.5, 6, () => this.at(pick(this.buf.bird), { x: rand(-15, 15), y: 6, z: rand(-18, -5) }, a.birds * 1.4));
    if (a.cutlery) every(0.6, 3.5, () => this.at(pick(this.buf.clink), { x: rand(-3, 3), y: 0.8, z: rand(-8, -2) }, a.cutlery * rand(0.15, 0.5)));
    if (a.keys) every(4, 12, () => { const pos = { x: pick([-1, 1]), y: 0.8, z: rand(-6, -2.5) }; for (let i = 0, t = 0; i < rand(5, 18); i++, t += rand(0.07, 0.2)) this.at(pick(this.buf.keys), pos, a.keys * 0.6, t); });
  }
  leave() {
    for (const s of this.loops) try { s.stop(); } catch { /* already stopped */ }
    this.loops = []; this.timers.forEach(clearTimeout); this.timers = []; this.murmurGain?.disconnect(); speechSynthesis?.cancel();
  }
  /** Crowd chatter level, 0..1. */
  murmur(level, secs = 1.5) { this.murmurGain?.gain.setTargetAtTime(level, this.ctx.currentTime, secs / 3); }
  at(buffer, pos, gain = 1, delay = 0, { near = 2.5, rate = 1, model = 'HRTF' } = {}) {
    const { ctx } = this, s = ctx.createBufferSource(), g = ctx.createGain(), p = new PannerNode(ctx, { panningModel: model, distanceModel: 'inverse', refDistance: near, rolloffFactor: 0.8, positionX: pos.x, positionY: pos.y, positionZ: pos.z }), wet = ctx.createGain();
    s.buffer = buffer; s.playbackRate.value = rate; g.gain.value = gain; wet.gain.value = Math.min(0.5, 0.3 * (this.sc?.reverb ?? 0.3));
    s.connect(g).connect(p).connect(this.master); p.connect(wet).connect(this.reverb); s.start(ctx.currentTime + delay);
    s.onended = () => { p.disconnect(); wet.disconnect(); };
  }
  listen(cam) {
    const L = this.ctx.listener, e = cam.matrixWorld.elements, set = (k, v) => { if (L[k]) L[k].value = v; };
    if (!L.forwardX) return L.setOrientation?.(-e[8], -e[9], -e[10], e[4], e[5], e[6]);
    set('positionX', e[12]); set('positionY', e[13]); set('positionZ', e[14]); set('forwardX', -e[8]); set('forwardY', -e[9]); set('forwardZ', -e[10]); set('upX', e[4]); set('upY', e[5]); set('upZ', e[6]);
  }
  /** A voice in the room, coming from where that person sits. Pieces are joined without gaps as they arrive. */
  voice(pos, { gain = 1, pa = 0 } = {}) {
    const { ctx } = this, g = ctx.createGain(), meter = ctx.createAnalyser(), wet = ctx.createGain(), p = new PannerNode(ctx, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 3, rolloffFactor: 0.7, positionX: pos.x, positionY: pos.y, positionZ: pos.z });
    g.gain.value = gain; meter.fftSize = 512; wet.gain.value = Math.min(0.6, 0.12 + 0.28 * (this.sc?.reverb ?? 0.3) + pa * 0.4); g.connect(meter); g.connect(p).connect(this.master); p.connect(wet).connect(this.reverb);
    if (pa) { const d = ctx.createGain(); d.gain.value = pa * 0.7; g.connect(d).connect(this.master); p.pa = d; }
    const wave = new Float32Array(512), srcs = new Set(); let next = 0, ended = false, finish; const done = new Promise((ok) => { finish = ok; });
    const over = () => { if (ended && !srcs.size) { finish(); setTimeout(() => { p.disconnect(); wet.disconnect(); p.pa?.disconnect(); }, 1500); } };
    return {
      done,
      push: (pcm, rate) => { const b = ctx.createBuffer(1, pcm.length, rate); b.copyToChannel(pcm, 0); const s = ctx.createBufferSource(); s.buffer = b; s.connect(g); next = Math.max(ctx.currentTime + 0.015, next); s.start(next); next += b.duration; srcs.add(s); s.onended = () => { srcs.delete(s); over(); }; },
      end: () => { ended = true; over(); },
      /** Trail off, as people do when they're talked over. */
      stop: (secs = 0.28) => { ended = true; g.gain.setTargetAtTime(0, ctx.currentTime, secs / 3); for (const s of srcs) s.stop(ctx.currentTime + secs); over(); },
      level: () => { meter.getFloatTimeDomainData(wave); let e = 0; for (const x of wave) e += x * x; return Math.min(1, Math.sqrt(e / 512) * 5.5 / (gain || 1)); },
      left: () => Math.max(0, next - ctx.currentTime),
    };
  }
  cough(pos) { this.at(this.buf[pick(['cough1', 'cough2', 'cough3', 'cough5', 'cough6'])], pos, 0.35, 0, { rate: rand(0.85, 1.12) }); }
  /** keenness 0..1 changes how loud and long people clap. */
  applause(people, keenness, secs) {
    if (this.sc.applause === 'crowd') for (const [x, z] of [[-6, -8], [6, -9]]) this.at(this.buf.applause, { x, y: 1, z }, (0.35 + keenness) * (secs < 4 ? 0.6 : 1), rand(0, 0.15), { near: 9, rate: rand(0.94, 1.06) });
    for (const p of people.slice(0, 14)) { const pos = p.headWorld().clone(), end = secs * rand(0.55, 1), rate = rand(3.2, 4.8), b = pick(this.buf.claps); for (let t = rand(0.05, 0.6); t < end; t += (1 / rate) * rand(0.92, 1.08)) this.at(b, pos, (0.25 + 0.45 * keenness) * rand(0.7, 1), t, { model: 'equalpower' }); }
  }
  /** share: how much of the room laughs, 0..1. pos: where it starts. */
  laugh(share, pos) {
    const at = pos || { x: rand(-2, 2), y: 1.2, z: -4 };
    if (this.sc.applause === 'crowd' && share > 0.3) this.at(this.buf['laugh-crowd'], { x: at.x * 0.7, y: 1, z: -9 }, 0.25 + 0.75 * share, 0, { near: 9, rate: rand(0.95, 1.05) });
    this.at(this.buf['laugh-group'], at, 0.12 + 0.6 * share, 0, { rate: rand(0.94, 1.06) });
  }
  /** Free system voices. Resolves when finished, and never hangs if no voice exists. */
  /** Fallback when the local voices aren't installed. */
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
