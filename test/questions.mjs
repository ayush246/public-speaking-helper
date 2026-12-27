// What would the audience ask? Prints questions for the test speeches and counts bad habits. Usage: node test/questions.mjs [rounds]
import { Mind, MANNERS } from '../src/core/live/mind.js';
import { askedBefore, borrowed } from '../src/core/live/flow.js';
import { byId } from '../src/core/scenarios.js';
import { PEOPLE } from '../src/core/live/people.js';
import { SPEECHES, ANSWERS } from './lib/speeches.mjs';
import { spawn } from 'node:child_process';
const port = Number(process.env.PORT || 5261), rounds = Number(process.argv[2] || 1), server = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, GREENROOM_PORT: port, QUIET: '1' }, stdio: 'ignore' });
for (let i = 0; i < 100; i++) { if (await fetch(`http://127.0.0.1:${port}/local/status`).catch(() => null)) break; await new Promise((r) => setTimeout(r, 300)); }
async function* post(body, signal) { const r = await fetch(`http://127.0.0.1:${port}/local/mind`, { method: 'POST', body: JSON.stringify(body), signal }), d = new TextDecoder(); for await (const c of r.body) yield d.decode(c, { stream: true }); }
const bad = { opening: 0, mine: 0, invented: 0, repeated: 0, long: 0, 'no question': 0 }; let n = 0;
try {
  for (let k = 0; k < rounds; k++) for (const room in SPEECHES) for (const s of SPEECHES[room]) {
    const speech = s.replaceAll('|', ' '), minds = PEOPLE[room].map((p, i) => ({ mind: { id: 'ABCDEFGH'[i], name: p.names.f, role: p.role, about: p.mind, quick: p.quick } })), m = new Mind({ scenario: byId(room), mood: 'neutral', minds, post }), asked = []; console.log(`\n${room}: ${speech.slice(0, 70)}…`);
    for (const kind of room === 'interview' ? ['reply', 'reply', 'reply'] : ['question', 'switch', 'follow']) { const manner = MANNERS[n % MANNERS.length], who = minds[(n * 7) % minds.length], t = await m.line({ who, speech, answer: kind === 'question' ? '' : room === 'interview' && !asked.length ? speech : ANSWERS[n % ANSWERS.length], asked, kind, manner }), flaws = []; n++;
      if (/^(you (said|mentioned|claimed)|i hear)\b/i.test(t)) flaws.push('opening'); if (borrowed(t, speech)) flaws.push('mine'); if (/\b(mother|mum|mom)\b/i.test(t) && !/mother|mum/i.test(speech)) flaws.push('invented'); if (askedBefore(t, asked)) flaws.push('repeated'); if (t.split(' ').length > 26) flaws.push('long'); if (!t.includes('?')) flaws.push('no question'); for (const f of flaws) bad[f]++; asked.push(t); console.log(`  ${kind.padEnd(8)} ${who.mind.role}: ${t}${flaws.length ? '   <-- ' + flaws.join(', ') : ''}`); }
  }
} finally { server.kill(); } console.log(JSON.stringify({ questions: n, ...bad }));
