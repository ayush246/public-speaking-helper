// The extras in one real performance: notes that tick off, a surprise, walking, running over time, help when you freeze, and the feedback afterwards.
// Usage: node test/extras.mjs [room] [screenshot folder] [surprise]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { openApp, walkIn } from './lib/app.mjs';
const room = process.argv[2] || 'auditorium', shots = process.argv[3] || '.angular/shots', kind = process.argv[4] || 'phone'; mkdirSync(shots, { recursive: true });
const TALK = ['Friends, they want to close our library to build a car park. My mother learned to read in that library, when she was forty one.', 'It will cost each household less than one coffee a month to keep it. The roof was mended last year, so the building is sound.', 'And one more thing, because I could talk about this all night. The reading group has forty members now.', 'Thank you.'], ANSWER = 'The council pays most of it. We only need two thousand a month, and the market traders have promised half.';
const app = await openApp({ port: Number(process.env.PORT || 5232), settings: { venue: room, minutes: 1, notes: 'Mother learned to read there\nCosts one coffee a month\nJoin us at the town hall on Friday' } }), { page } = app, S = (f, ...a) => page.evaluate(f, ...a), until = (f, ms = 25000, a = null) => page.waitForFunction(f, a, { timeout: ms }), shot = (n) => page.screenshot({ path: join(shots, `${room}-${n}.png`) });
try {
  await S(() => localStorage.setItem('greenroom.sessions', JSON.stringify([]))); await page.screenshot({ path: join(shots, 'home.png') });
  for (const t of [...TALK, ANSWER]) await app.url(t);
  await S((v) => { const g = window.__greenroom; const at = Date.now(); g.sessions.set([52, 61, 58].map((score, i) => ({ venue: v, when: at - (4 - i) * 864e5, score, scores: { volume: 0.5, pace: 0.5, variety: 0.4 } }))); }, room);
  await walkIn(app, { room }); await until(() => window.__greenroom.session?.phase === 'talk'); await S((k) => { const s = window.__greenroom.session; s.surprises = [k]; s.surpriseAt = 0; }, kind);
  await page.keyboard.down('d'); await page.waitForTimeout(1500); await page.keyboard.up('d'); const x = await S(() => window.__greenroom.stage.camera.position.x), floor = await S(() => window.__greenroom.stage.floor); assert.ok(floor ? x > 0.3 : Math.abs(x) < 0.05, 'walked ' + x);
  await app.say(TALK[0]); await page.waitForTimeout(600); const lit = await page.locator('.notes .done').count(); assert.ok(lit >= 1, 'no note was ticked off');
  const event = app.say(TALK[1]); await until(() => window.__greenroom.session.events.length, 15000).catch(() => {}); await page.waitForTimeout(1900); await shot('surprise'); await event; assert.equal(await S(() => window.__greenroom.session.events.length), 1, 'nothing happened');
  await S(() => { const s = window.__greenroom.session; s.target = Math.max(5, s.clock - 30); }); await app.say(TALK[2]); await until(() => window.__greenroom.session.wrapped, 8000); await until(() => !window.__greenroom.session.director.floor); await page.waitForTimeout(500); await app.say(TALK[3]);
  await until(() => { const s = window.__greenroom.session; return s?.phase === 'qa' && s.answerFrom != null && !s.director.floor; }); const nudged = await S(() => window.__greenroom.session.nudges); await until((n) => window.__greenroom.session.nudges > n, 20000, nudged); console.log('froze on a question and got help'); await until(() => !window.__greenroom.session.director.floor);
  await app.say(ANSWER); await until(() => window.__greenroom.session.qna.length > 1); await until(() => !window.__greenroom.session.director.floor); await page.waitForTimeout(300); await page.click('.finish');
  await page.waitForSelector('.report', { timeout: 20000 }); const t = Date.now(); await until(() => !document.querySelector('mat-progress-bar[mode=indeterminate]'), 40000); console.log('feedback ready after', Date.now() - t, 'ms'); await page.waitForTimeout(300);
  console.log(await S(() => window.__greenroom.outcome().moments.map((m) => m.text).join('\n'))); for (const c of ['.voices', '.answers', 'ul.points']) console.log((await page.locator(c).innerText()).replace(/\n+/g, ' | '));
  assert.equal(await page.locator('.voices li').count(), 3); assert.match(await page.locator('.answers .said').first().innerText(), /council/i, 'the start of the answer was lost'); assert.equal(await page.locator('app-progress .dot').count(), 4); assert.ok(await page.locator('ul.points .missed').count() === 1);
  await page.screenshot({ path: join(shots, `${room}-report.png`), fullPage: true }); await page.locator('.voices button').first().click(); await page.waitForTimeout(1200); assert.equal(await page.locator('.voices button[aria-label^=Stop]').count(), 1); await until(() => !document.querySelector('.voices button[aria-label^=Stop]'), 20000);
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300); assert.ok(await S(() => document.documentElement.scrollWidth <= innerWidth), 'report scrolls sideways on a phone');
  assert.deepEqual(app.errors, []); console.log('ok');
} catch (e) { console.log(app.errors.join('\n')); await shot('fail').catch(() => {}); throw e; } finally { await app.close(); }
