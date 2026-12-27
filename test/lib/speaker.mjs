// A stand-in speaker for tests: local voices read real speeches into a pretend microphone,
// stop when the audience speaks, and answer questions. The real microphone is never opened.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MODELS } from '../../server/models.mjs';
import { Pronouncer } from '../../server/speech.mjs';
const sherpa = createRequire(import.meta.url)('sherpa-onnx-node'), DIR = join(tmpdir(), 'greenroom-voices'); mkdirSync(DIR, { recursive: true });
let tts, say;
/** Text to a WAV file. "|" is a pause of 1.2 s, "||" of 4 s. Cached between runs. */
export async function voiceFile(text, { voice = 16, speed = 1 } = {}) {
  const file = join(DIR, createHash('sha1').update(JSON.stringify([text, voice, speed, 4])).digest('hex').slice(0, 16) + '.wav'); if (existsSync(file)) return file;
  const d = MODELS.speak.path; tts ??= await sherpa.OfflineTts.createAsync({ model: { kokoro: { model: join(d, 'model.onnx'), voices: join(d, 'voices.bin'), tokens: join(d, 'tokens.txt'), lexicon: join(d, 'lexicon-us-en.txt') }, numThreads: 4, provider: 'cpu', debug: 0 }, maxNumSentences: 1 });
  say ??= new Pronouncer(d, join(MODELS.words.path, MODELS.words.check)); const parts = []; for (const bit of text.split(/(\|+)/)) { if (/^\|+$/.test(bit)) parts.push(new Float32Array(24000 * (bit.length > 1 ? 4 : 1.2))); else for (const one of bit.match(/[^.!?]+[.!?]*/g) || []) { const sounds = say.codepoints(one); if (sounds.length) parts.push((await tts.generateAsync({ text: '', enableExternalBuffer: false, generationConfig: { sid: voice, speed, phonemeCodepoints: [sounds] } })).samples); } }
  const n = parts.reduce((a, p) => a + p.length, 0), b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  let o = 44; for (const p of parts) for (const x of p) { b.writeInt16LE(Math.max(-1, Math.min(1, x)) * 32767 | 0, o); o += 2; } writeFileSync(file, b); return file;
}
/** Runs in the page before anything else: replaces the microphone with one the test can speak into. */
export function pretendMic() {
  let ctx, out; const start = () => { if (ctx) return; ctx = new AudioContext(); out = ctx.createGain(); const n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() - 0.5) * 0.0012; const s = ctx.createBufferSource(); s.buffer = n; s.loop = true; s.connect(out); s.start(); };
  navigator.mediaDevices.getUserMedia = async () => { start(); await ctx.resume(); const dest = ctx.createMediaStreamDestination(); out.connect(dest); return dest.stream; };
  window.SpeechRecognition = window.webkitSpeechRecognition = undefined;
  // Loudspeakers in the room: part of what the app plays comes back into the microphone.
  const connect = AudioNode.prototype.connect; let level = 0; window.__leak = (k) => { level = k; };
  AudioNode.prototype.connect = function (to, ...rest) { const r = connect.call(this, to, ...rest); if (to instanceof AudioDestinationNode && this.context !== ctx) { const tap = this.context.createMediaStreamDestination(); connect.call(this, tap); start(); const back = ctx.createMediaStreamSource(tap.stream), g = ctx.createGain(); g.gain.value = 0; connect.call(back, g); connect.call(g, out); setInterval(() => { g.gain.value = level; }, 200); } return r; };
  let current = null; window.__mic = {
    async say(url, gain = 0.5) { start(); const b = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()), s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = gain; s.connect(g).connect(out); current = s; await new Promise((ok) => { s.onended = ok; s.start(); }); if (current === s) current = null; return b.duration; },
    hush() { try { current?.stop(); } catch { /* done */ } current = null; }, get busy() { return !!current; },
  };
}
