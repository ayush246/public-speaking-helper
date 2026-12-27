// Which local models the app uses, and where they live.
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
try { process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url))); } catch { /* no settings file: use the defaults */ }
export const DIR = fileURLToPath(new URL('../models/', import.meta.url));
const base = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/';
export const MODELS = {
  hear: { dir: 'sherpa-onnx-nemotron-speech-streaming-en-0.6b-160ms-int8-2026-04-25', tag: 'asr-models', mb: 464, sha: '0ae73a41cd51599dc7cac9ac083d9d35de53d762ca45923505fde47a3751814b', check: 'encoder.int8.onnx' },
  speak: { dir: 'kokoro-multi-lang-v1_0', tag: 'tts-models', mb: 350, sha: '554078e536e7f426be00f3bda601307dbc26b3baa3607af962abe61fe167c25c', check: 'model.onnx' },
  words: { dir: 'cmudict', file: 'cmudict.dict', mb: 4, sha: '81917843c7f44ce2b094ac63873c2c7a4cf802040792c455ba3ca406891c3d22', check: 'cmudict.dict', url: 'https://raw.githubusercontent.com/cmusphinx/cmudict/74790861f652b15e4ac49015a90074ad62a27690/cmudict.dict' },
};
for (const m of Object.values(MODELS)) { m.url ||= `${base}${m.tag}/${m.dir}.tar.bz2`; m.path = join(DIR, m.dir); }
export const have = (m) => existsSync(join(m.path, m.check));
const full = (name) => (/:[^/]*$/.test(name) ? name : name + ':latest'); // as Ollama lists them
/** Plays the audience while you speak, so it has to be quick. */
export const MIND = full(process.env.GREENROOM_MODEL || 'qwen3.5:4b');
/** Writes the feedback afterwards, where a larger model may take its time. */
export const REVIEW = full(process.env.GREENROOM_REVIEW_MODEL || MIND);
/** The models to try for a request, best first. */
export const choose = (deep, installed, live = MIND, review = REVIEW) => (deep && review !== live && installed.includes(review) ? [review, live] : [live]);
export const OLLAMA = process.env.OLLAMA_HOST_URL || 'http://127.0.0.1:11434';
