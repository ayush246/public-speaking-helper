// Fetches the free models once (about 800 MB, plus 3.4 GB for the language model if you don't have it).
// Usage: npm run setup [folder with already downloaded archives]
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { join } from 'node:path';
import { DIR, MODELS, MIND, REVIEW, OLLAMA, have } from '../server/models.mjs';
import { COMMAND, wakeOllama } from '../server/ollama.mjs';

mkdirSync(DIR, { recursive: true });
for (const m of Object.values(MODELS)) {
  if (have(m)) { console.log('ready    ', m.dir); continue; }
  const file = join(DIR, m.file || m.dir + '.tar.bz2'), local = process.argv[2] && join(process.argv[2], m.dir + '.tar.bz2');
  const from = local && existsSync(local) ? local : file;
  if (!existsSync(from)) {
    console.log('fetching ', m.dir, `(${m.mb} MB)`); const res = await fetch(m.url); if (!res.ok) throw new Error(`Download failed: ${res.status} ${m.url}`);
    let got = 0, said = 0; const count = new Transform({ transform(c, _, ok) { got += c.length; if (got - said > 5e7) { said = got; console.log(`  ${(got / 1e6) | 0} MB`); } ok(null, c); } });
    await pipeline(Readable.fromWeb(res.body), count, createWriteStream(file));
  }
  const hash = createHash('sha256'); await pipeline(createReadStream(from), hash);
  if (hash.digest('hex') !== m.sha) { if (from === file) rmSync(file); throw new Error(`${m.dir}: the download is damaged or has changed. Run setup again.`); }
  if (m.file) { mkdirSync(m.path, { recursive: true }); renameSync(from, join(m.path, m.file)); continue; }
  console.log('unpacking', m.dir); const tar = process.platform === 'win32' ? join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar'; execFileSync(tar, ['-xjf', from, '-C', DIR]); if (from === file) rmSync(file);
}
const up = await wakeOllama(), tags = up && await fetch(OLLAMA + '/api/tags').then((r) => r.json()).catch(() => null);
if (!tags) console.log('\nOllama isn’t running. Install it from https://ollama.com, then run setup again.\nThe app works without it, but the audience can’t follow what you say.');
else for (const model of new Set([MIND, REVIEW])) {
  if (tags.models.some((x) => x.name === model)) { console.log('ready    ', model); continue; }
  if (spawnSync(COMMAND, ['pull', model], { stdio: 'inherit', env: { ...process.env, OLLAMA_HOST: OLLAMA } }).status) { console.log(`Couldn’t fetch ${model}. Check the name and run setup again.`); process.exitCode = 1; }
}
process.exit(); // also stops Ollama if setup started it
