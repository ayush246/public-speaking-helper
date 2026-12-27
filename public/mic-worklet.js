// Turns microphone samples into one small feature frame every ~21 ms:
// loudness (dBFS), pitch (Hz, 0 when unvoiced) and zero-crossing rate.
class MicFeatures extends AudioWorkletProcessor {
  constructor() {
    super();
    this.hop = Math.round(sampleRate * 0.0213);
    this.buf = new Float32Array(2048);
    this.fill = 0;
    this.dec = Math.max(1, Math.round(sampleRate / 12000));
    // The same audio as an unbroken 16 kHz stream for speech recognition, in 80 ms pieces.
    this.step = sampleRate / 16000; this.pos = 0; this.out = new Int16Array(1280); this.n = 0;
    const len = 33, fc = Math.min(0.45, 7200 / sampleRate); let sum = 0;
    this.fir = Float32Array.from({ length: len }, (_, i) => { const k = i - 16, v = (k ? Math.sin(2 * Math.PI * fc * k) / (Math.PI * k) : 2 * fc) * (0.54 + 0.46 * Math.cos((Math.PI * k) / 16)); sum += v; return v; }).map((v) => v / sum);
    this.past = new Float32Array(len + 129);
  }
  process(inputs) {
    const x = inputs[0][0];
    if (!x) return true;
    this.resample(x);
    this.buf.copyWithin(0, x.length);
    this.buf.set(x, this.buf.length - x.length);
    this.fill += x.length;
    if (this.fill >= this.hop) {
      this.fill -= this.hop;
      this.port.postMessage(this.features());
    }
    return true;
  }
  resample(x) {
    const { past, fir } = this, keep = fir.length + 1, h = new Float32Array(keep + x.length); h.set(past.subarray(0, keep)); h.set(x, keep);
    const low = (i) => { let v = 0; for (let k = 0; k < fir.length; k++) v += h[i + k] * fir[k]; return v; };
    for (; this.pos < x.length; this.pos += this.step) {
      const i = Math.floor(this.pos), f = this.pos - i, v = low(i) * (1 - f) + low(i + 1) * f;
      this.out[this.n++] = Math.max(-1, Math.min(1, v)) * 32767;
      if (this.n === this.out.length) { this.port.postMessage({ pcm: this.out.buffer }, [this.out.buffer]); this.out = new Int16Array(1280); this.n = 0; }
    }
    this.pos -= x.length; past.set(h.subarray(h.length - keep));
  }
  features() {
    const { buf, hop, dec } = this;
    let e = 0, z = 0;
    for (let i = buf.length - hop; i < buf.length; i++) {
      e += buf[i] * buf[i];
      if (buf[i] >= 0 !== buf[i - 1] >= 0) z++;
    }
    const db = 10 * Math.log10(e / hop + 1e-10);
    return { t: currentTime, db, zcr: z / hop, f0: db > -65 ? this.pitch(sampleRate / dec) : 0 };
  }
  pitch(rate) {
    const { buf, dec } = this;
    const n = Math.floor(buf.length / dec);
    const s = new Float32Array(n);
    let mean = 0;
    for (let i = 0; i < n; i++) {
      let v = 0;
      for (let k = 0; k < dec; k++) v += buf[i * dec + k];
      s[i] = v / dec;
      mean += s[i];
    }
    mean /= n;
    for (let i = 0; i < n; i++) s[i] -= mean;
    const lo = Math.floor(rate / 400), hi = Math.min(Math.floor(rate / 70), n >> 1);
    const w = n - hi;
    const corr = new Float32Array(hi + 1);
    let best = 0;
    for (let lag = lo; lag <= hi; lag++) {
      let c = 0, a = 0, b = 0;
      for (let i = 0; i < w; i++) { c += s[i] * s[i + lag]; a += s[i] * s[i]; b += s[i + lag] * s[i + lag]; }
      corr[lag] = c / Math.sqrt(a * b + 1e-12);
      if (corr[lag] > best) best = corr[lag];
    }
    if (best < 0.6) return 0;
    // The first strong peak, not the tallest, avoids reporting an octave too low.
    for (let lag = lo + 1; lag < hi; lag++) {
      if (corr[lag] > best * 0.9 && corr[lag] >= corr[lag - 1] && corr[lag] >= corr[lag + 1]) {
        const d = corr[lag - 1] - 2 * corr[lag] + corr[lag + 1];
        return rate / (lag + (d ? (0.5 * (corr[lag - 1] - corr[lag + 1])) / d : 0));
      }
    }
    return 0;
  }
}
registerProcessor('mic-features', MicFeatures);
