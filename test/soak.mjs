// Rehearses in the real app for hours with a stand-in speaker and writes down everything that goes wrong.
// Usage: node test/soak.mjs <minutes> <output folder> [seed]
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { openApp, HELLO } from './lib/app.mjs';
import { ANSWERS, SPEECHES, STYLES, VOICES } from './lib/speeches.mjs';
const only = process.env.STYLES?.split(','); const minutes = Number(process.argv[2] || 10), out = process.argv[3] || '.angular/soak', until = Date.now() + minutes * 60000; mkdirSync(out, { recursive: true });
let seed = Number(process.argv[4] || 1); const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647), pick = (a) => a[Math.floor(rnd() * a.length)];
// Only when asked with KEEP_AWAKE=1: keeps the computer from going to sleep while this runs. Nothing in the settings is changed.
const awake = process.env.KEEP_AWAKE && process.platform === 'win32' ? spawn('powershell', ['-NoProfile', '-Command', `Add-Type -Name P -Namespace W -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'; while (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) { [void][W.P]::SetThreadExecutionState([uint32]'0x80000001'); Start-Sleep 30 }`], { stdio: 'ignore' }) : null;
const rooms = Object.keys(SPEECHES), styles = Object.keys(STYLES), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), vram = () => { try { return Number(execFileSync('nvidia-smi', ['--query-gpu=memory.used', '--format=csv,noheader,nounits']).toString()); } catch { return null; } };
const norm = (t) => t.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean);
/** Word error rate of what the app heard against the script. */
function wer(a, b) { const x = norm(a), y = norm(b); if (!x.length) return null; let p = Array.from({ length: y.length + 1 }, (_, i) => i); for (let i = 1; i <= x.length; i++) { const q = [i]; for (let j = 1; j <= y.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (x[i - 1] !== y[j - 1])); p = q; } return p[y.length] / x.length; }
/** In the page: samples ten times a second who is making a sound, and counts late frames. */
function watch() {
  const w = (window.__watch = { frames: [], dead: [], clash: 0, says: [], acts: {}, on: true, quietFrom: null, started: performance.now() }); let last = 0, hadFloor = null; const raf = (n) => { if (!w.on) return; if (last) w.frames.push(n - last); last = n; requestAnimationFrame(raf); }; requestAnimationFrame(raf);
  const seen = new Map(); const id = setInterval(() => {
    const s = window.__greenroom.session; if (!w.on || !s) { clearInterval(id); w.on = false; return; } const d = s.director, now = performance.now(), floor = d?.floor;
    if (floor !== hadFloor) { if (floor) { w.says.push({ t: +s.clock.toFixed(1), who: floor.person.mind?.role, text: floor.text, phase: s.phase, over: window.__mic.busy && s.engine.speaking }); } hadFloor = floor; }
    const sound = window.__mic.busy || floor || s.stage.time < (d?.noisy || 0); if (!sound && s.phase !== 'arrive') { w.quietFrom ??= now; } else { if (w.quietFrom != null && now - w.quietFrom > 2600) w.dead.push([+(s.clock).toFixed(1), Math.round(now - w.quietFrom), s.phase + (s.answerFrom == null ? '' : '/answer') + (s.closing ? '/closing' : ''), floor ? 'audience' : 'speaker']); w.quietFrom = null; }
    if (d) for (const p of d.people) if (p.act !== seen.get(p)) { seen.set(p, p.act); if (p.act) w.acts[p.act] = (w.acts[p.act] || 0) + 1; }
  }, 100);
}
let app, n = 0, age = 0, last = null; const tally = { sessions: 0, failed: 0 };
async function perform() {
  const room = rooms[n % rooms.length], style = only ? only[n % only.length] : n % 3 ? styles[Math.floor(rnd() * styles.length)] : 'normal', S = STYLES[style], voice = pick(VOICES), mood = pick(['friendly', 'neutral', 'tough']), mins = pick([1, 1, 2]), opt = { voice, speed: S.speed, gain: S.gain ?? 0.5 }; let text = pick(SPEECHES[room]); n++; age++;
  if (S.um) text = text.replace(/([,.]) (?=[A-Z])/g, (m) => (rnd() < 0.6 ? m + 'Um, ' : m)); if (S.freeze) text = text.replace('|', '||||'); if (S.twice) text = text.replace(/ (Thank you[.!]|To Sarah and Tom\.)$/, '') + ' | ' + text; const rec = { n, room, style, mood, mins, voice, at: new Date().toISOString() }, said = [], { page } = app; app.errors.length = 0; last = rec;
  let ready = null; const hear = async (t, o = opt) => { said.push(t.replaceAll('|', ' ')); return app.say(t, o); }, st = () => page.evaluate(() => { const s = window.__greenroom.session; return s ? { phase: s.phase, floor: s.director?.floor?.text ?? null, answering: s.answerFrom != null && !s.director?.floor, turns: s.turns.length, closing: !!s.closing, live: s.view.canFinish } : null; }), until1 = async (fn, ms) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(60)) { const s = await st(); if (!s) return null; if (s.floor && s.turns && ready?.turns !== s.turns && !S.nomind) ready = { turns: s.turns, answer: think(s.floor) }; if (fn(s)) return s; } throw new Error(`stuck: ${JSON.stringify(await st())}`); };
  await page.evaluate((c) => { const g = window.__greenroom; g.set(c); g.show('home'); }, { venue: room, mood, minutes: mins, headphones: S.headphones ?? true, qa: S.qa ?? true, brief: '' }); const t0 = Date.now(); await page.evaluate(() => window.__greenroom.loadRoom()); await page.waitForFunction((x) => window.__greenroom.stage.at === x, room, { timeout: 60000 }); rec.load = Date.now() - t0;
  await app.url(HELLO, { voice }); await app.url(text, opt); await page.click('.submit button[type=submit]'); await page.waitForSelector('.line', { timeout: 20000 }); await app.say(HELLO, { voice, gain: 0.5 }); await page.waitForSelector('.walk:not([disabled])', { timeout: 15000 }); await page.click('.walk'); await page.waitForFunction(() => window.__greenroom.session?.director, null, { timeout: 30000 }); if (S.nomind) await page.evaluate(() => { const s = window.__greenroom.session; s.mind = null; }); await page.evaluate(watch);
  const think = async (q) => { try { const r = await fetch(`http://127.0.0.1:${app.port}/local/mind`, { method: 'POST', signal: AbortSignal.timeout(8000), body: JSON.stringify({ system: 'You are giving a talk and someone asks you a question. Answer in the first person in one to three short spoken sentences. No lists, no quotes.', prompt: `Your talk: ${text.replaceAll('|', ' ')}\nQuestion: ${q}\nAnswer:`, max: 60, temperature: 0.9 }) }); const a = (await r.text()).replace(/[^\w\s.,!?'’%$£-]/g, '').trim().slice(0, 300); if (a) { await app.url(a, opt); return a; } } catch { /* use a stock answer */ } return pick(ANSWERS); };
  await page.evaluate((k) => window.__leak(k), S.leak || 0);
  await until1((s) => s.phase === 'talk', 25000); await sleep(400 + rnd() * 1500); let left = null; const look = setInterval(() => page.mouse.move(200 + Math.random() * 1000, 250 + Math.random() * 250, { steps: 10 }).catch(() => {}), 2500);
  try {
    if (S.silent) await sleep(9000); else { const talk = hear(text); if (S.drop) { await sleep(9000); await page.evaluate(() => window.__greenroom.link.ws.close()); } if (S.leave) { await sleep(8000); await page.evaluate(() => { window.__mic.hush(); window.__greenroom.leave(); }); rec.left = true; return rec; } await talk; }
    if (S.button || S.silent || S.nomind) { await sleep(700); if ((await st())?.live) await page.click('.finish'); }
    else if (room !== 'interview') { await sleep(2600); let s = await st(); if (s?.phase === 'talk' && !s.closing) { await until1((x) => !x.floor, 15000); await hear('Thank you.'); await sleep(2500); s = await st(); if (s?.phase === 'talk' && !s.closing && !s.floor) { rec.noThanks = true; await page.click('.finish'); } } }
    if (room === 'interview' || (S.qa ?? true) && !S.silent) for (let k = 0; k < 9; k++) {
      const s = await until1((x) => x.phase === 'over' || (x.phase === 'qa' || room === 'interview') && (x.answering && !(k && x.turns === left) || S.rude && x.floor && x.phase !== 'talk' && k % 2), 30000); if (!s || s.phase === 'over') break; left = s.turns; if (S.rude && s.floor) { await sleep(1200); } else await sleep(300 + rnd() * 1200);
      const a = ready && ready.turns === s.turns ? await ready.answer : pick(ANSWERS); ready = null;
      if (k > 6) { await page.click('.finish').catch(() => {}); break; } await hear(a); const was = left; await until1((x) => x.phase === 'over' || x.turns > was || x.closing, 25000);
    }
    await page.evaluate(() => { window.__s = window.__greenroom.session; }); const end = await page.waitForSelector('.report', { timeout: 30000 }).catch(() => null); if (!end) throw new Error('no report: ' + JSON.stringify(await st()));
    await page.waitForFunction(() => !document.querySelector('mat-progress-bar[mode=indeterminate]'), null, { timeout: 25000 });
  } finally { clearInterval(look); Object.assign(rec, await page.evaluate(() => { const w = window.__watch, o = window.__greenroom.outcome(), s = window.__s || window.__greenroom.session; w.on = false; const f = w.frames.slice(3).sort((a, b) => a - b), q = (p) => +(f[Math.floor(f.length * p)] || 0).toFixed(1); return { frames: { n: f.length, p50: q(0.5), p99: q(0.99), max: +(f.at(-1) || 0).toFixed(1), over34: f.filter((x) => x > 34).length, over60: f.filter((x) => x > 60).length }, dead: w.dead, says: w.says, acts: w.acts, heap: Math.round(performance.memory.usedJSHeapSize / 1e6), stats: s?.stats, latency: s?.mind?.latency.map(Math.round), heard: o?.report.transcript || s?.feed.all, score: o?.report.score, wpm: o?.report.readings[1].value, landed: o?.landed.map((l) => [l.kind, l.room, l.text, l.who.map((x) => x.role + ':' + x.act).join(' ')]) }; }).catch((e) => ({ readError: String(e).slice(0, 200) }))); rec.said = said.join(' '); rec.wer = rec.heard && !S.leave ? +wer(rec.said, rec.heard).toFixed(3) : null; await page.evaluate(() => { window.__s = null; window.__mic.hush(); }).catch(() => {}); }
  const fine = await page.evaluate(() => document.querySelector('.report') && /^\d+$|–/.test(document.querySelector('.score b').textContent)); if (!fine) throw new Error('bad report'); return rec;
}
const PORT = Number(process.env.PORT || 5240); const boot = async () => { app = await openApp({ port: PORT }); app.port = PORT; age = 0; };
try {
  await boot();
  while (Date.now() < until) {
    let rec, bad = null; const start = Date.now(); try { rec = await perform(); } catch (e) { bad = String(e.message || e).slice(0, 400); } rec ??= last ?? { n }; if (bad) rec.bad = bad; rec.secs = Math.round((Date.now() - start) / 1000); rec.errors = [...new Set(app.errors)].slice(0, 5); rec.vram = vram(); tally.sessions++; if (bad || rec.errors.length) { tally.failed++; await app.page.screenshot({ path: join(out, `fail-${n}.png`) }).catch(() => {}); }
    appendFileSync(join(out, 'log.jsonl'), JSON.stringify(rec) + '\n'); writeFileSync(join(out, 'tally.json'), JSON.stringify({ ...tally, minutesLeft: Math.round((until - Date.now()) / 60000) }));
    if (bad || age >= 24) { await app.close().catch(() => {}); for (let k = 0; ; k++) { await sleep(1500); try { await boot(); break; } catch (e) { tally.boots = (tally.boots || 0) + 1; console.log('could not start:', String(e.message || e).slice(0, 200)); if (k > 3) throw e; } } }
  }
} finally { await app?.close().catch(() => {}); awake?.kill(); } if (tally.failed || tally.boots) process.exitCode = 1; console.log(JSON.stringify(tally));
