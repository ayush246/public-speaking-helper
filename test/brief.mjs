// Does the app understand people who describe their talk? Against the real language model. Usage: node test/brief.mjs
import { spawn } from 'node:child_process';
import { understand } from '../src/core/live/brief.js';
const port = 5253, server = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, GREENROOM_PORT: port, QUIET: '1' }, stdio: 'ignore' });
async function* post(body, signal) { const r = await fetch(`http://127.0.0.1:${port}/local/mind`, { method: 'POST', body: JSON.stringify(body), signal }), d = new TextDecoder(); for await (const c of r.body) yield d.decode(c, { stream: true }); }
const CASES = [
  ['Best man toast on Saturday, five minutes, I’m terrified', 'wedding', 5], ['Ten minutes for my boss on why the project is late', 'office', 10], ['Pitch my bakery app to tough investors in 3 minutes', 'pitch', 3], ['Teach a class how vaccines work, I say um a lot', 'lesson'],
  ['my grandparents have been married fifty years and I said I would say something at lunch', 'family'], ['there is a meeting on the market place against the new road and they want me to talk', 'square'], ['I apply for a nursing job on Monday', 'interview'], ['weekly update with the Berlin team, all of us at home on our laptops', 'video'],
  ['talk about coral reefs in front of 500 biologists, 15 min', 'auditorium', 15], ['two minutes, friendly people', undefined, 2],
];
try {
  for (let i = 0; i < 100; i++) { if ((await fetch(`http://127.0.0.1:${port}/local/status`).then((r) => r.json()).catch(() => null))?.mind) break; await new Promise((r) => setTimeout(r, 300)); }
  let right = 0; for (const [text, venue, minutes] of CASES) { const t0 = Date.now(), b = await understand(text, post), ok = b.venue === venue && b.minutes === minutes; right += ok; console.log(ok ? 'ok  ' : 'MISS', Date.now() - t0, 'ms', text, '->', JSON.stringify(b)); }
  console.log(`${right} of ${CASES.length} right`); process.exitCode = right >= 9 ? 0 : 1;
} finally { server.kill(); }
