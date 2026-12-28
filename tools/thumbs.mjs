// Takes the pictures on the first screen from the real rooms. Needs a build. Usage: node tools/thumbs.mjs [room...]
import sharp from 'sharp';
import { openApp } from '../test/lib/app.mjs';
const app = await openApp({ port: 5239, width: 1280, height: 720 }), { page } = app;
try {
  for (const id of await page.evaluate((only) => window.__greenroom.rooms.map((r) => r.id).filter((x) => !only.length || only.includes(x)), process.argv.slice(2))) {
    await page.evaluate((x) => window.__greenroom.choose(x), id); await page.waitForFunction((x) => window.__greenroom.stage.at === x, id, { timeout: 60000 }); await page.evaluate(() => { for (const e of document.querySelectorAll('main, app-bar')) e.style.display = 'none'; window.__greenroom.stage.offset = 0; }); await page.waitForTimeout(1800);
    await sharp(await page.screenshot()).resize(640, 360).webp({ quality: 78 }).toFile(`public/rooms/${id}.webp`); console.log(id, JSON.stringify(await page.evaluate(async () => { const { stage } = window.__greenroom; let n = 0; const t = performance.now(); await new Promise((r) => { const f = () => (++n === 40 ? r() : requestAnimationFrame(f)); f(); }); return { fps: Math.round(40000 / (performance.now() - t)), ao: stage.ao.enabled }; })));
  }
  console.log(app.errors.filter((e) => !/404/.test(e)));
} finally { await app.close(); }
