// Starts the real app (its own local server and built files) and a browser to use it with.
import { spawn } from 'node:child_process';
import { basename } from 'node:path';
import { chromium } from 'playwright-core';
import { pretendMic, voiceFile } from './speaker.mjs';
export async function openApp({ port = 5230, width = 1440, height = 810, settings = {} } = {}) {
  const server = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, GREENROOM_PORT: port, QUIET: '1' }, stdio: ['ignore', 'inherit', 'inherit'] }), files = new Map(), errors = [];
  for (let i = 0; ; i++) { const s = await fetch(`http://127.0.0.1:${port}/local/status`).then((r) => r.json()).catch(() => null); if (s?.hear && s.speak) break; if (i > 60) { server.kill(); throw new Error('The local server didn’t start'); } await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.launch({ channel: process.env.BROWSER || 'msedge', headless: !process.env.HEADED, args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=d3d11', '--enable-gpu', '--mute-audio', '--enable-precise-memory-info', ...(process.env.BROWSER_LOG ? ['--enable-logging', '--log-file=' + process.env.BROWSER_LOG] : [])] });
  const page = await browser.newPage({ viewport: { width, height } }); page.on('pageerror', (e) => errors.push(e.stack || String(e))); page.on('crash', () => errors.push('PAGE CRASHED')); page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning' && /greenroom|audience model/i.test(m.text())) && !m.text().startsWith('INFO:') && errors.push(m.text()));
  await page.addInitScript(pretendMic); await page.addInitScript((s) => { if (!localStorage.getItem('greenroom.settings')) localStorage.setItem('greenroom.settings', JSON.stringify(s)); }, { headphones: true, welcomed: true, ...settings });
  await page.route('**/__voice/*', (r) => r.fulfill({ path: files.get(basename(new URL(r.request().url()).pathname)), contentType: 'audio/wav' }));
  const url = async (text, opt) => { const f = await voiceFile(text, opt); files.set(basename(f), f); return '/__voice/' + basename(f); };
  try { await page.goto(`http://localhost:${port}/#debug`); await page.waitForFunction(() => window.__greenroom?.stage?.at, null, { timeout: 60000 }); } catch (e) { await browser.close().catch(() => {}); server.kill(); throw e; }
  return { page, browser, errors, url, say: async (text, opt = {}) => page.evaluate(([u, g]) => window.__mic.say(u, g), [await url(text, opt), opt.gain ?? 0.5]), close: async () => { await browser.close(); server.kill(); } };
}
export const HELLO = 'Hello everyone, and thank you for having me. Give me a couple of minutes, and I will tell you why I am here.';
/** From the first screen to standing in the room. */
export async function walkIn(app, { room = 'office', voice, gain } = {}) {
  const { page } = app; if (await page.locator('app-home').count()) { await page.click(`[data-id=${room}]`); await page.waitForFunction((x) => window.__greenroom.stage.at === x, room, { timeout: 60000 }); await page.click('.submit button[type=submit]'); }
  await app.url(HELLO, { voice }); await page.waitForSelector('.line', { timeout: 20000 }); await app.say(HELLO, { voice, gain }); await page.waitForSelector('.walk:not([disabled])', { timeout: 15000 }); await page.click('.walk'); await page.waitForFunction(() => window.__greenroom.session, null, { timeout: 30000 });
}
