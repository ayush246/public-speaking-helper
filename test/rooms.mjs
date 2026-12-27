// Loads rooms over and over, in fresh pages and in used ones, to catch a page that dies while loading. Usage: node test/rooms.mjs <seconds> [profile folder]
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { SCENARIOS } from '../src/core/scenarios.js';
const secs = Number(process.argv[2] || 60), port = Number(process.env.PORT || 5250), dir = process.argv[3] || '', rooms = SCENARIOS.map((s) => s.id);
const server = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, GREENROOM_PORT: port, QUIET: '1' }, stdio: 'ignore' }), until = Date.now() + secs * 1000; let loads = 0, crashes = 0, slow = 0;
for (let i = 0; i < 100; i++) { if (await fetch(`http://127.0.0.1:${port}/`).catch(() => null)) break; await new Promise((r) => setTimeout(r, 300)); }
const args = ['--autoplay-policy=no-user-gesture-required', '--use-angle=d3d11', '--enable-gpu', '--mute-audio', ...(process.env.ARGS ? process.env.ARGS.split(' ') : [])];
const ctx = await chromium.launchPersistentContext(dir, { channel: process.env.BROWSER || 'msedge', headless: true, args, ignoreDefaultArgs: ['--disable-breakpad', '--disable-crash-reporter'], viewport: { width: 1440, height: 810 } });
const cdp = await ctx.browser()?.newBrowserCDPSession().catch(() => null) ?? await ctx.newCDPSession(ctx.pages()[0]); await cdp.send('Target.setDiscoverTargets', { discover: true }); cdp.on('Target.targetCrashed', (e) => console.log('crash', JSON.stringify(e)));
while (Date.now() < until) {
  const page = await ctx.newPage(); let step = 'open'; const log = []; page.on('console', (m) => log.push(m.text())); page.on('pageerror', (e) => log.push('ERR ' + e));
  try { await page.goto(`http://localhost:${port}/#debug`); await page.waitForFunction(() => window.__greenroom?.stage?.at, null, { timeout: 60000 }); loads++;
    for (let k = 0; k < Number(process.env.EACH || 4); k++) { const room = rooms[Math.floor(Math.random() * rooms.length)], t = Date.now(); step = room + ' #' + k; await page.evaluate((v) => { const g = window.__greenroom; g.set({ venue: v, headphones: true }); return g.loadRoom(); }, room); await page.waitForFunction((x) => window.__greenroom.stage.at === x, room, { timeout: 60000 }); loads++; slow = Math.max(slow, Date.now() - t); }
  } catch (e) { crashes++; console.log('FAILED at', step, 'after', loads, 'loads:', String(e.message).split('\n')[0], log.slice(-4).join(' | ').slice(0, 400)); }
  await page.close().catch(() => {});
}
console.log(JSON.stringify({ loads, crashes, slow })); await ctx.close(); server.kill(); process.exitCode = crashes ? 1 : 0;
