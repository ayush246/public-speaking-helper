// Does the on-the-spot drill judge answers fairly? Four answers with a known shape, against the real language model. Usage: node test/shape.mjs
import { spawn } from 'node:child_process';
import { shape, outline } from '../src/core/live/mind.js';
import { byId } from '../src/core/scenarios.js';
const port = 5252, server = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, GREENROOM_PORT: port, QUIET: '1' }, stdio: 'ignore' }), Q = 'Should everyone learn to cook?';
async function* post(body, signal) { const r = await fetch(`http://127.0.0.1:${port}/local/mind`, { method: 'POST', body: JSON.stringify(body), signal }), d = new TextDecoder(); for await (const c of r.body) yield d.decode(c, { stream: true }); }
const CASES = [ // answer, then point reason example close
  ['yyyy', 'Yes, I think everyone should learn to cook. It saves money and brings people together. My neighbour taught me one soup, and now we eat together every Friday. So yes, everyone should learn at least one good meal.'],
  ['yynn', 'I think so, yes. Because eating out every day is expensive and not very healthy.'],
  ['nnyn', 'Well, my uncle had a restaurant once, on the coast. He burned the fish on the first night and had to order pizza for forty guests.'],
  ['yyyn', 'No, not everyone. Some people hate it and are good at other things. My sister fixes bikes for the whole street and the neighbours cook for her.'],
];
try {
  for (let i = 0; i < 100; i++) { if ((await fetch(`http://127.0.0.1:${port}/local/status`).then((r) => r.json()).catch(() => null))?.mind) break; await new Promise((r) => setTimeout(r, 300)); }
  let right = 0; for (const [want, a] of CASES) { const s = await shape(Q, a, post), got = [s.point, s.reason, s.example, s.close].map((x) => (x ? 'y' : 'n')).join(''); right += [...want].filter((c, i) => c === got[i]).length; console.log(want, got, s.advice); } console.log(`${right} of 16 right`);
  for (const [id, topic] of [['family', 'My grandmother, who taught me to garden'], ['lesson', 'How a bicycle stays upright']]) console.log(id, JSON.stringify(await outline({ scenario: byId(id), topic }, post)));
  process.exitCode = right >= 13 ? 0 : 1;
} finally { server.kill(); }
