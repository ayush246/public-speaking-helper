// How well does the audience understand? Labelled sentences go through the real prompts. Usage: node test/judge.mjs [tune|held|all] [repeats]
// "held" sentences are never looked at while changing the prompts, so they show whether a change really helps.
import { Mind, KINDS } from '../src/core/live/mind.js';
import { byId } from '../src/core/scenarios.js';
import { PEOPLE } from '../src/core/live/people.js';
import { spawn } from 'node:child_process';
const T = (room, before, words, kinds) => ({ room, before, words, kinds: kinds.split('|') });
const tune = [
  T('office', 'Good morning everyone.', 'Our sales went up by twenty percent from one hundred to one hundred and five.', 'false'),
  T('office', 'Our sales went up.', 'Also the Earth is flat, so shipping is cheaper than we thought.', 'false'),
  T('office', 'You asked how long it took.', 'It took us about three months and the first month was wasted because we asked the wrong people.', 'claim|story|personal'),
  T('office', 'I want fifty thousand pounds.', 'That is a fair question honestly I do not know yet', 'plain|personal|claim'),
  T('wedding', 'When Tom met Sarah he rang me at two in the morning.', 'I said Tom that is not possible, but then I met her and I saw him laugh properly for the first time since his father died.', 'story|personal'),
  T('square', 'Friends and neighbours.', 'They want to close our library and build a car park.', 'news|claim|appeal'),
  T('office', 'We set three targets.', 'We promised four hours. The real number was nine.', 'claim|personal'),
  T('office', '', 'If we move the fifty most popular items next to the packing desk, they walk four.', 'claim'),
  T('wedding', 'I have known Tom since we were six.', 'He mostly bites his nails now.', 'joke'),
  T('family', 'I want to say something about grandma.', 'It was the vase. She had glued it back together.', 'story|personal'),
  T('family', 'We have been a bit quiet lately.', 'We are moving to Portugal in September.', 'news'),
  T('square', '', 'So on Thursday come to the town hall and bring your children.', 'appeal'),
  T('auditorium', '', 'We are told that failure teaches us. I think that is mostly wrong.', 'claim'),
  T('office', '', 'We use eventual consistency with idempotent consumers behind a service mesh.', 'jargon'),
  T('office', '', 'Thanks for coming. Let me start with the agenda.', 'plain'),
  T('interview', 'I lead a team of four.', 'No that is not the case at all, everyone kept their regular shifts.', 'plain|claim'),
  T('square', 'A library is', 'which everyone in this town stands', 'plain|claim'),
  T('family', 'There is a shed.', 'it is and use it for gardening.', 'plain|claim|appeal'),
  T('auditorium', 'I was fired by a man eating a sandwich.', 'The reality of that day was far less poetic than the hopefulness of my future.', 'personal|story|claim|plain'),
  T('wedding', 'He rang me at two in the morning.', 'Actually Tom just phoned me late in the evening to tell me he had met someone special.', 'story|personal|news|plain'),
  T('interview', 'I lead a team.', 'I am actually leading this team on my own journey, so there is no one else for it to come back to.', 'personal|claim|plain'),
];
const held = [
  T('office', 'We hired in spring.', 'We had ten people and hired five more, so now we are a team of thirty.', 'false'),
  T('auditorium', 'Let us talk about space.', 'The sun goes around the Earth once a year.', 'false'),
  T('square', 'I grew up here.', 'Two thirds of you, that is ninety percent, already agree with me.', 'false'),
  T('office', '', 'We cut the price in half, from eighty pounds to seventy.', 'false'),
  T('interview', '', 'I was born in nineteen ninety and I have thirty years of work experience with Python since nineteen eighty.', 'false'),
  T('family', '', 'London is the capital of France, as you all know.', 'false'),
  T('office', '', 'Our costs went up by ten percent, from two hundred to two hundred and twenty.', 'claim'),
  T('office', 'About the outage.', 'I got it wrong. I told the client Friday and we were not ready until Tuesday.', 'personal|claim|story'),
  T('square', '', 'We lost the vote last year, by eleven votes.', 'claim|story|news'),
  T('office', '', 'I am not sure, let me check and come back to you.', 'plain|personal|claim'),
  T('auditorium', 'She looked at me.', 'And she said, there is no way you walked here from Leeds. But I had.', 'story|joke|personal'),
  T('wedding', '', 'Ben proposed on a ferry, in the rain, and dropped the ring in his soup.', 'story|joke'),
  T('wedding', '', 'Marriage is a partnership. One of you is always right, and the other one is Ben.', 'joke'),
  T('family', '', 'I told my boss I needed a raise, and he gave me a taller chair.', 'joke'),
  T('family', 'We wanted you all here tonight.', 'We are having a baby!', 'news'),
  T('office', '', 'I am happy to say we won the hospital contract this morning.', 'news'),
  T('interview', '', 'I looked after my mother for two years, and it taught me patience.', 'personal|story'),
  T('auditorium', '', 'My brother never came home from that trip.', 'personal|story'),
  T('square', '', 'We will operationalise a holistic paradigm to action our deliverables.', 'jargon'),
  T('office', '', 'The orchestrator does a two phase commit across the sharded replicas.', 'jargon'),
  T('square', '', 'Sign the petition tonight, and bring one neighbour with you.', 'appeal'),
  T('auditorium', '', 'So tomorrow morning, before you open your email, call one person you have been avoiding.', 'appeal'),
  T('auditorium', '', 'When was the last time you changed your mind about something important?', 'question|appeal'),
  T('interview', '', 'I moved the daily meeting to the afternoon and late tickets dropped by half.', 'claim|story'),
  T('office', '', 'Next slide please. This is the timeline.', 'plain'),
  T('auditorium', '', 'Hello, it is lovely to be here today.', 'plain'),
  T('auditorium', '', 'Most of what we call multitasking is just doing two things badly.', 'claim|joke'),
  T('office', 'About the budget.', 'and then the second one, which nobody', 'plain|claim|story'),
  T('family', '', 'I was so tired that I said good night to the fridge.', 'joke|story|personal'),
  T('interview', '', 'I answer for the whole warehouse, from the front door to the last shelf.', 'claim|personal|plain'),
  T('office', '', 'We sold three hundred bikes and one hundred were returned, so half of them came back.', 'false'),
  T('auditorium', '', 'Humans only use their lungs twice a day.', 'false'),
  T('square', '', 'The bridge is safe, but it needs new paint before winter.', 'claim|plain'),
];
const which = process.argv[2] || 'all', times = Number(process.argv[3] || 2), port = Number(process.env.PORT || 5260), set = which === 'tune' ? tune : which === 'held' ? held : [...tune, ...held];
const server = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, GREENROOM_PORT: port, QUIET: '1' }, stdio: 'ignore' });
for (let i = 0; i < 100; i++) { if (await fetch(`http://127.0.0.1:${port}/local/status`).catch(() => null)) break; await new Promise((r) => setTimeout(r, 300)); }
async function* post(body, signal) { const r = await fetch(`http://127.0.0.1:${port}/local/mind`, { method: 'POST', body: JSON.stringify(body), signal }), d = new TextDecoder(); for await (const c of r.body) yield d.decode(c, { stream: true }); }
const minds = {}; for (const id of Object.keys(PEOPLE)) minds[id] = new Mind({ scenario: byId(id), mood: 'neutral', minds: PEOPLE[id].map((p, i) => ({ mind: { id: 'ABCDEFGH'[i], name: p.names.f, role: p.role, about: p.mind, quick: p.quick } })), post });
await minds.office.react('Hello there.', '', () => {}).catch(() => {});
let right = 0, all = 0, falseHit = 0, falseAll = 0, alarm = 0, trueAll = 0; const first = [], late = [];
try {
  for (const s of set) for (let k = 0; k < times; k++) {
    let kind = null; const acts = {}, t0 = performance.now(), m = minds[s.room]; await m.react(s.words, s.before, (r) => { if (r.room) { kind = r.kind; first.push(performance.now() - t0); } else if (r.act !== 'still') acts[r.who] = r.act; });
    let doubt = null; if (m.check && m.suspect?.(s.words, kind)) { const t1 = performance.now(); doubt = await m.check(s.words, s.before); late.push(performance.now() - t1); if (doubt?.wrong) kind = 'false'; else if (kind === 'false') kind = doubt?.kind || 'claim'; }
    all++; const ok = s.kinds.includes(kind); if (ok) right++; if (s.kinds[0] === 'false') { falseAll++; if (kind === 'false') falseHit++; } else { trueAll++; if (kind === 'false') alarm++; }
    if (!ok) console.log('✗', kind.padEnd(8), 'wanted', s.kinds.join('|').padEnd(20), s.words.slice(0, 90), doubt ? JSON.stringify(doubt).slice(0, 160) : '', JSON.stringify(acts));
  }
} finally { server.kill(); }
const med = (a) => Math.round([...a].sort((x, y) => x - y)[a.length >> 1] || 0); console.log(JSON.stringify({ which, right: `${right}/${all}`, 'mistakes caught': `${falseHit}/${falseAll}`, 'false alarms': `${alarm}/${trueAll}`, firstMs: med(first), checkMs: med(late), checks: late.length }));
