/** The single live connection to the local server: your voice goes up, words and audience voices come down. */
export class Link {
  constructor() { this.can = { hear: false, speak: false, mind: false }; this.onHeard = () => {}; this.jobs = new Map(); this.id = 0; }
  async status() { try { const r = await fetch('/local/status', { signal: AbortSignal.timeout(20000) }); this.can = r.ok ? await r.json() : { hear: false, speak: false, mind: false }; } catch { this.can = { hear: false, speak: false, mind: false }; } return this.can; }
  async open() {
    if (this.ws?.readyState === 1) return true; if (!this.can.hear && !this.can.speak) return false;
    const ws = (this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/local/stream`)); ws.binaryType = 'arraybuffer';
    ws.onmessage = ({ data }) => {
      if (typeof data !== 'string') { const v = new DataView(data), job = this.jobs.get(v.getUint32(0, true)); job?.chunk(new Int16Array(data.slice(8)), v.getUint32(4, true)); return; }
      const m = JSON.parse(data); if (m.type === 'heard') this.onHeard(m.text); else if (m.type === 'said') { this.jobs.get(m.id)?.end(); } else if (m.type === 'flushed') this.flushed?.();
    };
    ws.onclose = () => { for (const j of [...this.jobs.values()]) j.lost(); this.flushed?.(); if (this.listening) { this.listening = false; setTimeout(async () => { if (this.closed) return; if (await this.open().catch(() => false)) this.listen(); }, 800); } };
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('The local server isn’t running')); }); this.closed = false; return true;
  }
  send(o) { if (this.ws?.readyState === 1) this.ws.send(o instanceof ArrayBuffer ? o : JSON.stringify(o)); }
  listen() { this.listening = true; this.onRestart?.(); this.send({ type: 'listen' }); }
  hear(pcm) { if (this.listening && this.ws.bufferedAmount < 1e6) this.send(pcm); }
  /** Last words out, then stop listening. */
  async flush() { if (!this.listening) return; this.listening = false; if (this.ws?.readyState !== 1) return; await Promise.race([new Promise((ok) => { this.flushed = ok; this.send({ type: 'flush' }); }), new Promise((ok) => setTimeout(ok, 2500))]); this.flushed = null; }
  /** A line being spoken. Text can be added while it is still being thought up; sound arrives in order. */
  line(voice, speed = 1) {
    const id = ++this.id, take = { chunks: [], rate: 24000, ended: false, onChunk: null, waiting: 0, closed: false }; let end; take.done = new Promise((ok) => { end = ok; }); take.first = new Promise((ok) => { take.gotFirst = ok; });
    const over = () => { if (take.ended) return; take.ended = true; this.jobs.delete(id); take.gotFirst(false); take.onEnd?.(); end(); };
    this.jobs.set(id, { chunk: (pcm, rate) => { const x = trim(pcm, rate); take.rate = rate; take.chunks.push(x); take.gotFirst(true); take.onChunk?.(x); }, end: () => { if (--take.waiting <= 0 && take.closed) over(); }, lost: over });
    take.add = (text) => { if (this.ws?.readyState !== 1) return over(); take.waiting++; this.send({ type: 'say', id, text, voice, speed }); }; take.close = () => { take.closed = true; if (take.waiting <= 0) over(); }; take.cancel = () => { if (!take.ended) this.send({ type: 'cancel', id }); take.closed = true; }; return take;
  }
  synth(text, voice, speed) { const t = this.line(voice, speed); t.add(text); t.close(); return t; }
  close() { this.closed = true; this.listening = false; this.ws?.close(); this.ws = null; }
}
/** Synthetic voices start and end with dead air. Keep just enough to sound natural. */
function trim(pcm, rate) {
  const loud = 330; let a = 0, b = pcm.length; while (a < b && Math.abs(pcm[a]) < loud) a++; while (b > a && Math.abs(pcm[b - 1]) < loud) b--;
  a = Math.max(0, a - rate * 0.03); b = Math.min(pcm.length, b + rate * 0.16); const out = new Float32Array(Math.max(1, b - a)); for (let i = 0; i < out.length; i++) out[i] = pcm[a + i] / 32768; return out;
}
