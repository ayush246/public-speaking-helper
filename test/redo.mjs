// The new way round: describe the talk, give it, watch it back in the room, say one line again. Usage: node test/redo.mjs [screenshot folder]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { PEOPLE } from '../src/core/live/people.js';
import { openApp, walkIn } from './lib/app.mjs';
const shots = process.argv[2] || '.angular/shots'; mkdirSync(shots, { recursive: true });
const ASK = 'I have two minutes with my boss about the late website.', TALK = ['Our website is three weeks late, and I want to tell you why. My dog ate the server, and then the dog got promoted.', 'The idempotent queue uses exponential backoff with jitter over a sharded distributed ledger.', 'We lost our best designer in May, and I should have told you that day. Thank you.'], AGAIN = 'When a payment fails, we simply try again a little later, so no customer pays twice.';
const app = await openApp({ port: Number(process.env.PORT || 5234), settings: { venue: 'square', minutes: 1, surprises: false, qa: false, mood: 'friendly' } }), { page } = app, S = (f, ...a) => page.evaluate(f, ...a), until = (f, ms = 25000, a = null) => page.waitForFunction(f, a, { timeout: ms }), shot = (n, o) => page.screenshot({ path: join(shots, n + '.png'), ...o });
page.setDefaultTimeout(12000); try {
  for (const t of [ASK, ...TALK, AGAIN]) await app.url(t); await page.waitForTimeout(1200); await shot('home');
  // Typed
  await page.fill('.tell input', 'Best man toast on Saturday, five minutes, I’m terrified'); await page.keyboard.press('Enter'); await until(() => window.__greenroom.cfg().venue === 'wedding' && window.__greenroom.stage.at === 'wedding'); assert.deepEqual(await S(() => { const c = window.__greenroom.cfg(); return [c.minutes, c.mood]; }), [5, 'friendly']); await page.waitForTimeout(1500); await shot('told'); console.log(await page.locator('.sentence').innerText());
  // Spoken: it stops by itself when you do, and closes the microphone
  await page.click('.mic'); await until(() => window.__greenroom.mic?.rec?.state === 'recording'); await app.say(ASK); await until(() => window.__greenroom.cfg().venue === 'office' && window.__greenroom.stage.at === 'office', 30000); assert.equal(await S(() => window.__greenroom.cfg().minutes), 2); assert.equal(await S(() => !!window.__greenroom.mic.stream), false, 'the microphone stayed open'); console.log('spoken ->', await S(() => window.__greenroom.cfg().brief));
  await page.click('[aria-label^="Time"]'); await page.click('[role=menuitem]:has-text("1 minute") >> nth=0'); assert.equal(await S(() => window.__greenroom.cfg().minutes), 1);
  await walkIn(app); await until(() => window.__greenroom.session?.phase === 'talk');
  for (const t of TALK) { await app.say(t); await page.waitForTimeout(900); }
  await page.waitForSelector('.report', { timeout: 30000 }); await until(() => !document.querySelector('.report mat-progress-bar[mode=indeterminate]'), 40000); await page.waitForTimeout(400); await shot('report', { fullPage: true });
  const landed = await S(() => window.__greenroom.outcome().landed); console.log(landed.map((l) => `${l.t.toFixed(1)} ${l.kind}/${l.room} ${l.who.map((w) => w.act)}`).join(' | ')); assert.ok(landed.length);
  // Watch it back: the same people do the same things, in time with the recording
  await page.click('.watch'); await page.waitForSelector('app-replay'); await until(() => document.querySelector('app-replay audio')?.currentTime > 1, 20000); await page.click('app-replay >> text=Next reaction'); await page.waitForSelector('.tag', { timeout: 12000 }); await page.waitForTimeout(900); await shot('watch'); console.log('tags:', await page.locator('.tag').allInnerTexts());
  const r = await S(() => { const f = []; let last = performance.now(); return new Promise((ok) => { const go = (n) => { f.push(n - last); last = n; f.length < 240 ? requestAnimationFrame(go) : ok(f.slice(5).sort((a, b) => a - b)); }; requestAnimationFrame(go); }); }); console.log('frames: p95', r[Math.floor(r.length * 0.95)].toFixed(1), 'max', r.at(-1).toFixed(1));
  await page.keyboard.press('Space'); assert.equal(await S(() => document.querySelector('app-replay audio').paused), true); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(500); await shot('watch-phone'); await page.setViewportSize({ width: 1440, height: 810 }); await page.keyboard.press('Escape'); await page.waitForSelector('app-replay', { state: 'detached' }); assert.equal(await page.locator('.report').isVisible(), true); assert.equal(await S(() => window.__greenroom.stage.idle), true);
  // An older talk from another room, with a crowd: that room is fetched, and yours comes back afterwards
  await S((roles) => { const o = window.__greenroom.outcome(); o.report.scenario = 'auditorium'; o.landed.forEach((l) => l.who.forEach((w, i) => { w.was = w.role; w.role = roles[i % roles.length]; })); }, PEOPLE.auditorium.map((p) => p.role)); await page.click('.watch'); await until(() => window.__greenroom.stage.at === 'auditorium' && document.querySelector('app-replay audio')?.currentTime > 1); await page.click('app-replay >> text=Next reaction'); await page.waitForSelector('.tag', { timeout: 12000 }); await page.waitForTimeout(900); await shot('watch-crowd');
  await page.click('app-replay header button'); await until(() => window.__greenroom.stage.at === 'office'); await S(() => { const o = window.__greenroom.outcome(); o.report.scenario = 'office'; o.landed.forEach((l) => l.who.forEach((w) => { w.role = w.was; })); });
  // Say the weak line again
  await page.click('.redo button'); await page.waitForSelector('app-retake'); await page.waitForTimeout(400); await shot('retake'); await page.click('app-retake .say'); await until(() => window.__greenroom.mic?.rec?.state === 'recording'); await app.say(AGAIN); await page.waitForSelector('app-retake .verdict', { timeout: 30000 }); await page.waitForTimeout(300); await shot('retaken'); console.log((await page.locator('app-retake').innerText()).replace(/\n+/g, ' | ')); assert.equal(await page.locator('app-retake .felt').count(), 2); assert.equal(await S(() => !!window.__greenroom.mic.stream), false, 'the microphone stayed open'); await page.click('text=Done');
  // Going again needs no second sound check
  await page.click('footer >> text=Go again'); await until(() => window.__greenroom.session, 15000); assert.equal(await page.locator('app-check').count(), 0);
  // A side you never look at starts to glow
  await until(() => window.__greenroom.session?.phase === 'talk'); await page.mouse.move(1300, 400); await app.say(TALK[0]); await app.say(TALK[2].replace(' Thank you.', '')); await page.waitForSelector('.side.left', { timeout: 15000 }); await page.waitForTimeout(900); await shot('side');
  assert.deepEqual(app.errors, []); console.log('ok');
} catch (e) { console.log(app.errors.join('\n')); await shot('fail').catch(() => {}); throw e; } finally { await app.close(); }
