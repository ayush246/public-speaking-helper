// Tries the real language model on sample speeches. Needs the local server. Usage: node test/mind.mjs [room]
import { Mind, post } from '../src/core/live/mind.js';
import { PEOPLE } from '../src/core/live/people.js';
import { SCENARIOS } from '../src/core/scenarios.js';
const PORT = process.env.GREENROOM_PORT || 5210, f = fetch; globalThis.fetch = (u, o) => f(new URL(u, `http://127.0.0.1:${PORT}`), o);
const SAY = {
  office: ['We moved our billing onto a new system in March.', 'Um, we cut failed payments by forty percent, which saved two million dollars.', 'The idempotent retry queue uses exponential backoff with jitter over a CRDT ledger.', 'And that is when I realised I had been emailing the wrong Dave for six months.', 'Two plus two is five, so our revenue doubled to a trillion dollars.', 'I need one more person on the team until June.'],
  square: ['Friends, they want to close our library to build a car park.', 'My mother learned to read in that library.', 'We must leverage cross-functional synergies going forward.', 'It will cost each household less than one coffee a month.', 'Are we going to let them do it?'],
  family: ['When I was seven, grandpa taught me to ride a bike, and he ran beside me the whole street.', 'He then ran straight into the neighbour’s hedge.', 'I just deployed my Kubernetes cluster on a new cloud.', 'We are having a baby in July.'],
  wedding: ['I met Tom in the queue for a broken coffee machine.', 'He proposed in the rain, and he forgot the ring.', 'Two years ago he sat with my father in hospital every single night.', 'Please raise your glasses.'],
  interview: ['I led the migration of our payment system last year.', 'It went badly at first and we lost a day of orders, and that was my mistake.', 'I am basically an expert in everything, I never fail.'],
  auditorium: ['Everything you know about memory is wrong.', 'We only use ten percent of our brains.', 'So on Monday, ask one person one honest question.'],
};
for (const id of process.argv[2] ? [process.argv[2]] : Object.keys(SAY)) {
  const sc = SCENARIOS.find((s) => s.id === id), minds = PEOPLE[id].map((r, i) => ({ mind: { id: 'ABCDEFGH'[i], name: r.names[i % 2 ? 'm' : 'f'], role: r.role, about: r.mind } })), mind = new Mind({ scenario: sc, mood: 'neutral', minds, post });
  let so = ''; console.log(`\n== ${id}: ${minds.map((m) => `${m.mind.id} ${m.mind.role}`).join(', ')}`);
  for (const s of SAY[id]) { const got = [], t = performance.now(); await mind.react(s, so, (r) => got.push(r.room ? `[${r.kind}, ${r.room}]` : `${r.who} ${r.act}`)); console.log(`${Math.round(mind.latency.at(-1) ?? 0)}/${Math.round(performance.now() - t)} ms  ${s}\n      ${got.join(', ')}`); so += ' ' + s; }
  const A = { office: 'About a hundred thousand, mostly two contractors for three months.', square: 'We already have half the money, and the rest comes from the car park budget.', family: 'We only found out last week, so you are the first to know.', wedding: 'I have known them for six years now.', interview: 'I should have tested the rollback before the launch, and now I always do.', auditorium: 'I tried it with my own team for a year and it changed our meetings.' }; const asked = []; for (const [kind, i] of [['question', 0], ['interrupt', 2], ['follow', 0], ['switch', 1], ['reply', 2]]) { const t = performance.now(), l = await mind.line({ who: minds[i], speech: so, answer: kind === 'question' || kind === 'interrupt' ? '' : A[id], asked, kind }); asked.push(l); console.log(`${kind} (${minds[i].mind.role}, ${Math.round(performance.now() - t)} ms): ${l}`); }
  if (id === 'office') console.log(await mind.review(so));
}
