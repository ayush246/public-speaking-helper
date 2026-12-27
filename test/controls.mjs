// The controls around a performance: planning, PDF slides, one skill in focus, pausing, starting again, the saved report, and a drill.
// Usage: node test/controls.mjs [room] [screenshot folder]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { openApp, walkIn } from './lib/app.mjs';
const room = process.argv[2] || 'pitch', shots = process.argv[3] || '.angular/shots'; mkdirSync(shots, { recursive: true });
const TALK = ['Small shops throw away a third of their fresh food, and it costs each of them about nine thousand a year.', 'We built a small camera that watches the shelf and tells the owner what to sell today. Um, forty shops use it now, and their waste has halved.', 'We are asking for half a million to reach four hundred shops by next summer. Thank you.'];
/** A three-page PDF, written by hand. */
const pdf = () => { const o = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Count 3/Kids[3 0 R 4 0 R 5 0 R]>>', ...[0, 1, 2].map((i) => `<</Type/Page/Parent 2 0 R/MediaBox[0 0 640 360]/Contents ${6 + i} 0 R/Resources<</Font<</F 9 0 R>>>>>>`), ...[1, 2, 3].map((i) => { const s = `0.1 0.35 0.5 rg 0 0 640 360 re f 1 g BT /F 60 Tf 60 160 Td (Slide ${i}) Tj ET`; return `<</Length ${s.length}>>stream\n${s}\nendstream`; }), '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']; let t = '%PDF-1.4\n'; const at = o.map((x, i) => { const n = t.length; t += `${i + 1} 0 obj${x}endobj\n`; return n; }), x = t.length; return Buffer.from(`${t}xref\n0 ${o.length + 1}\n0000000000 65535 f \n${at.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size ${o.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`); };
const app = await openApp({ port: Number(process.env.PORT || 5233), settings: { venue: room, minutes: 1, focus: 'pauses', surprises: false, mood: 'friendly', qa: false } }), { page } = app, S = (f, ...a) => page.evaluate(f, ...a), until = (f, ms = 25000, a = null) => page.waitForFunction(f, a, { timeout: ms }), shot = (n) => page.screenshot({ path: join(shots, `${room}-${n}.png`) });
try {
  for (const t of TALK) await app.url(t);
  await page.setInputFiles('input[type=file]', { name: 'deck.pdf', mimeType: 'application/pdf', buffer: pdf() }); await until(() => window.__greenroom.slideCount() === 3, 15000);
  await page.click('.prepare button'); await page.waitForSelector('app-plan'); await page.locator('app-plan input').fill('A camera that stops food waste'); await page.locator('app-plan textarea').nth(0).fill('Shops waste a third of fresh food'); await page.locator('app-plan textarea').nth(3).fill('Half a million for four hundred shops'); await page.click('text=Save for later and use'); await page.waitForSelector('app-plan', { state: 'detached' });
  assert.equal(await S(() => window.__greenroom.talks().length), 1); assert.match(await S(() => window.__greenroom.cfg().notes), /^# .+ \(by 0:\d\d\)\nShops waste/);
  await walkIn(app, { room }); await until(() => window.__greenroom.session?.phase === 'talk'); assert.equal(await page.locator('.notes h2').count(), 2, 'headings on the notes card');
  await page.keyboard.press('ArrowRight'); await until(() => /2 \/ 3/.test(document.querySelector('.slides').innerText), 3000);
  // Pause in the middle: the clock, the words and the recording stand still
  await app.say(TALK[0]); await page.waitForTimeout(700); await shot('live'); await page.keyboard.press('p'); await page.waitForSelector('app-pause'); await page.waitForTimeout(400); await shot('paused'); const held = await S(() => [window.__greenroom.session.clock, window.__greenroom.sound.ctx.state, window.__greenroom.mic.rec.state]); await page.waitForTimeout(1500);
  assert.deepEqual(await S(() => [window.__greenroom.session.clock, window.__greenroom.sound.ctx.state, window.__greenroom.mic.rec.state]), held); assert.deepEqual(held.slice(1), ['suspended', 'paused']);
  await page.click('text=Carry on'); await until((c) => window.__greenroom.session.clock > c + 0.5, 5000, held[0]); assert.equal(await S(() => window.__greenroom.sound.ctx.state), 'running');
  // Start again: a new performance, without another sound check
  await page.keyboard.press('Escape'); await page.waitForSelector('app-pause'); await page.click('text=Start again'); await until(() => window.__greenroom.session?.phase === 'talk' && window.__greenroom.session.clock < 3, 30000); assert.equal(await S(() => window.__greenroom.session.feed.all), '', 'words from before the restart');
  await page.keyboard.press('h'); await page.waitForTimeout(300); assert.equal(await page.locator('.gauges').count(), 0); await page.keyboard.press('h');
  for (const t of TALK) { await app.say(t); await page.waitForTimeout(900); }
  await page.waitForSelector('.report', { timeout: 30000 }); await until(() => !document.querySelector('mat-progress-bar[mode=indeterminate]'), 40000); await page.waitForTimeout(600);
  assert.match(await page.locator('.aimed').innerText(), /pauses/i); assert.match(await page.locator('.transcript').textContent(), /half a million/i); for (const t of ['words', 'voice', 'sum']) { await page.click('#tab-' + t); await page.waitForTimeout(150); await page.screenshot({ path: join(shots, `${room}-tab-${t}.png`), fullPage: true }); }
  // The report is still there later, with its recording and feedback
  const review = await page.locator('.review dd').first().innerText(); await page.click('text=Your progress'); await page.click('text=Open report'); await page.waitForSelector('.report'); await page.waitForTimeout(300); assert.equal(await page.locator('.review dd').first().innerText(), review); assert.equal(await page.locator('audio').count(), 1); assert.ok(await S(() => window.__greenroom.outcome().audio.size > 20000));
  // A drill with the same voice
  await S(() => { window.__greenroom.drill('fillers'); }); await page.waitForSelector('app-drills'); await page.click('text=Start'); await page.waitForSelector('.meter', { timeout: 15000 }); await app.say(TALK[1]); await page.waitForTimeout(900); await shot('drill'); console.log('drill:', (await page.locator('.card').innerText()).replace(/\n+/g, ' | ')); assert.match(await page.locator('.card').innerText(), /1 filler/); await page.click('.card >> text=Stop'); await page.waitForSelector('text=Start');
  assert.equal(await S(() => !!window.__greenroom.mic.stream), false, 'the microphone stayed open'); assert.deepEqual(app.errors, []); console.log('ok');
} catch (e) { console.log(app.errors.join('\n')); await shot('fail').catch(() => {}); throw e; } finally { await app.close(); }
