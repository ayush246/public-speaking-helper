// "Best man toast on Saturday, five minutes, I'm terrified" -> the room, the subject, the time and the crowd.
import { SCENARIOS } from '../scenarios.js';
import { FOCUS } from '../analysis/engine.js';
import { post } from './mind.js';

const HINTS = [ // the first that fits wins, so the more particular ones come first
  ['wedding', /\b(wedding|best man|maid of honou?r|bride|groom|toast|newlyweds?)\b/], ['interview', /\b(interview(er|ers|ed)?|apply(ing)? for an? .*job)\b/], ['pitch', /\b(pitch(ing)?|investors?|funding|vcs?|start-?up|seed round)\b/],
  ['video', /\b(zoom|teams call|google meet|video call|video conference|webinar|remote(ly)?|online)\b/], ['auditorium', /\b(conference|keynote|ted ?x?|symposium|auditorium|summit)\b/],
  ['lesson', /\b(class|classroom|lesson|teach(ing)?|workshop|students?|pupils|lecture|training|tutorial|school)\b/], ['family', /\b(family|birthday|anniversary|reunion|grandma|grandpa|parents|christmas|dinner)\b/],
  ['square', /\b(rally|protest|town square|campaign|council|election|crowd outside|public speech|community)\b/], ['office', /\b(office|meeting|boss|manager|colleagues|team|board|quarterly|status|stand-?up|clients?|work|project)\b/],
];
const NUMBERS = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30 };
export const SLOTS = [1, 2, 3, 5, 10, 15, 20];
const SKILLS = [['fillers', /\b(ums?|uhs?|filler)\b/], ['pace', /\b(too fast|too quick(ly)?|rush(ing)?|speed)\b/], ['volume', /\b(too quiet(ly)?|louder|mumble|project my voice|hear me)\b/], ['variety', /\b(monotone|boring voice|flat voice)\b/], ['gaze', /\beye contact\b/], ['pauses', /\bpaus(e|es|ing)\b/]];

/** What can be read straight from the words, without any model. */
export function guess(text) {
  const t = text.toLowerCase().replace(/’/g, "'"), out = {}, slot = (n) => Math.max(1, Math.min(20, Math.round(n)));
  const venue = HINTS.find(([, re]) => re.test(t)); if (venue) out.venue = venue[0];
  const m = t.match(/\b(\d+|[a-z]+)(?:\s*(?:-|–|to|or)\s*(\d+))?[\s-]*min(?:ute)?s?\b/), n = m && (Number(m[2] || m[1]) || NUMBERS[m[1]]);
  if (/\bhalf an hour\b/.test(t)) out.minutes = 20; else if (/\bquarter of an hour\b/.test(t)) out.minutes = 15; else if (n) out.minutes = slot(n); else if (/\b(an|one) hour\b/.test(t)) out.minutes = 20;
  out.nervous = /\b(nervous|terrified|scared|afraid|anxious|anxiety|panic(king)?|first time|dread(ing)?|stage fright|worried|shy)\b/.test(t) && !/\bnot (at all )?(nervous|scared|afraid|worried)\b/.test(t);
  if (/\b(tough|hostile|sceptical|skeptical|hard to please|difficult|critical|grill)\b/.test(t)) out.mood = 'tough'; else if (out.nervous || /\b(friendly|supportive|easy crowd)\b/.test(t)) out.mood = 'friendly';
  const skill = SKILLS.find(([, re]) => re.test(t)); if (skill && FOCUS[skill[0]]) out.focus = skill[0]; return out;
}

/** The same, with the language model reading between the lines. Plain facts such as the minutes are still taken from the words themselves. */
export async function understand(text, send = post, signal) {
  const sure = guess(text), ids = SCENARIOS.map((s) => s.id); let out = '';
  for await (const c of send({ temperature: 0, max: 90, schema: { type: 'object', properties: { where: { type: 'string', maxLength: 80 }, room: { type: 'string', enum: [...ids, 'unknown'] }, subject: { type: 'string', maxLength: 90 } }, required: ['where', 'room', 'subject'] },
    system: `Someone describes a talk they have to give. Work out where it takes place and what it is about.
where: the words that tell the place, the occasion or who will listen, copied exactly. An empty string if there are none: being friendly, tough or nervous says nothing about the place.
room: the closest of these, or "unknown" if where is empty. A wedding is a couple getting married now; birthdays, anniversaries and other parties with relatives are "family".
${SCENARIOS.map((s) => `${s.id} = ${s.name}. ${s.place}`).join('\n')}
subject: what the talk is about, 2 to 9 words, as a title for the talk, using their own words. Leave out the place, the length, the day and how they feel. An empty string if they don't say what it is about. Never invent anything.
"I have to tell my boss why the website is late, 5 minutes" -> {"where": "my boss", "room": "office", "subject": "Why the website is late"}
"my sister gets married on Saturday and I'm terrified" -> {"where": "my sister gets married", "room": "wedding", "subject": "My sister’s wedding"}
"job interview at a bank tomorrow" -> {"where": "job interview", "room": "interview", "subject": "A job at a bank"}
"grandad turns eighty and I have to say something" -> {"where": "grandad turns eighty", "room": "family", "subject": "Grandad turns eighty"}
"five minutes, tough crowd" -> {"where": "", "room": "unknown", "subject": ""}`,
    prompt: text.slice(0, 400) }, signal)) out += c;
  const plain = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim(), r = JSON.parse(out), said = plain(text), placed = !!plain(r.where) && said.includes(plain(r.where));
  const own = plain(r.subject).split(/\s+/).some((x) => x.length > 3 && !/^(friendly|tough|nervous|speech|talk|crowd|people|minutes?)$/.test(x) && said.includes(x.slice(0, 5))), topic = String((own && r.subject) || '').replace(/^["“”'\s]+|["“”'\s.]+$/g, '').slice(0, 120); return { ...sure, ...(placed && ids.includes(r.room) ? { venue: r.room } : {}), ...(topic ? { topic: topic[0].toUpperCase() + topic.slice(1) } : {}) };
}
