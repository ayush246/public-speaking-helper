// What the audience makes of the words. Prompts go to a small language model on this computer.
import { countWords, hasSum } from './flow.js';
export const ACTS = ['nod', 'smile', 'laugh', 'puzzled', 'shake', 'surprised', 'write', 'whisper', 'bored', 'lean', 'moved', 'clap'];
export const KINDS = ['plain', 'joke', 'story', 'personal', 'news', 'claim', 'false', 'jargon', 'appeal', 'question'];
export const FEELINGS = ['interested', 'amused', 'moved', 'confused', 'bored', 'doubtful', 'excited', 'neutral'];
const PLACE = {
  office: 'colleagues at a presentation in a boardroom', auditorium: 'people in the front rows of a conference talk', square: 'townspeople at an open-air public speech',
  family: 'relatives at a family dinner while one of them says a few words', wedding: 'guests listening to a wedding toast', interview: 'a job interview panel listening to the candidate',
  pitch: 'investors listening to a pitch', video: 'people on a video call listening to one of them present', lesson: 'learners in a classroom listening to a lesson',
};
const MOOD = { friendly: 'They like the speaker and forgive slips.', neutral: 'They are fair: interest has to be earned.', tough: 'They are hard to please and quick to doubt.' };

/** Ways to put a question. People don't all start with "You said". */
export const MANNERS = [
  'Go straight to the question, without any introduction.',
  'Start with an honest reaction of two to four words, in your own character, then ask.',
  'Ask about what would concern someone with your job or place in life.',
  'Name the part you mean in two or three words, then ask.',
  'Say in a few words what you did not follow or doubt, then ask.',
];
// While you wait for an answer, those that open with a few quick words are heard sooner.
const QUICK = [MANNERS[1], MANNERS[3], MANNERS[4]], any = (a) => a[Math.floor(Math.random() * a.length)];
/** Reads the model's JSON as it is being written, so the first person can react before the last is decided. */
export function reactionReader(ids, onReaction) {
  let text = '', at = 0, kind = null;
  return (chunk) => {
    text += chunk; const re = /"([a-zA-Z]+)"\s*:\s*"([a-z]+)"/g; re.lastIndex = at;
    for (let m; (m = re.exec(text)); at = re.lastIndex) {
      const [, k, v] = m; if (k === 'kind') kind = KINDS.includes(v) ? v : 'plain'; else if (k === 'room') onReaction({ kind: kind || 'plain', room: FEELINGS.includes(v) ? v : 'neutral' });
      else if (ids.includes(k) && ACTS.includes(v)) onReaction({ who: k, act: v });
    }
  };
}
/** Only the words a person would say: no names, quotes, stage directions or markdown. */
export function tidy(text, max = 45) {
  let t = String(text).replace(/\([^)]*\)|\*[^*]*\*|\[[^\]]*\]/g, ' ').replace(/[*_#`"“”]/g, '').replace(/^\s*[\-–—:;,.]+\s*/, '').replace(/\s+/g, ' ').trim();
  t = t.replace(/^(?:[A-H]|[A-Z][a-z]+(?: [A-Z][a-z]+)?)\s*:\s*/, '');
  const words = t.split(' '); if (words.length > max) { const cut = words.slice(0, max).join(' '), stop = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('?'), cut.lastIndexOf('!')); t = stop > 20 ? cut.slice(0, stop + 1) : cut + '.'; }
  return /[a-z]/i.test(t) ? t : '';
}

export class Mind {
  /** @param minds people with a `.mind` @param post (body, signal) => async iterable of text */
  constructor({ scenario, mood, topic, name, minds, post }) {
    this.post = post; this.sc = scenario; this.minds = minds; this.ids = minds.map((p) => p.mind.id); this.failed = 0; this.latency = [];
    const cast = minds.map(({ mind: m }) => `${m.id} = ${m.name}, ${m.role}: ${m.about}.`).join('\n');
    this.cast = `You play ${PLACE[scenario.id]}. ${MOOD[mood]}${topic ? ` The announced subject: "${topic}".` : ''}${name ? ` The speaker is called ${name}.` : ''}\n${cast}`;
    const acts = ACTS.filter((a) => a !== 'clap' || scenario.applause === 'crowd');
    this.system = `${this.cast}

You get the speech so far, then the NEW words. Decide what kind of words they are, how the room feels, and what each person visibly does.
Kinds and examples:
plain: "Good morning everyone." "Let me show you the plan." "We started in May." -> plain neutral
claim: "Complaints fell by a third." -> claim interested
story: "So I knocked on the door, and nobody was there." -> story interested
joke: "The dog ate the contract, and the dog got promoted." -> joke amused
personal: "My father never saw me graduate." -> personal moved
news: "We are opening a second shop!" -> news excited
false: something that cannot be true, such as "Half of ten is seven." or "Paris is in Spain." -> false doubtful. Bad news, wasted time, a missed target, not knowing, an opinion or something surprising is NOT false: "We only reached half of our goal." -> claim interested; "That one is my fault." -> personal moved; "I have no answer to that today." -> plain neutral; "I told her it could never work, and it did." -> story interested
jargon: "We leverage a multi-tenant abstraction layer." -> jargon confused
appeal: asking the listeners to do something: "Will you stand with me?" "Join us on Friday and bring a friend." -> appeal excited
question: "What would you have done?" -> question interested
Each person reacts by what THEY know and feel, so reactions differ. Nobody reacts to everything: usually half of them are still.
Reactions: still, ${acts.join(', ')}.
still = no visible reaction. For plain words nearly everyone is still. A false statement makes those who know better shake or look puzzled, while those who know little nod. Jargon leaves beginners puzzled and restless people bored, and the expert nods or writes. A joke makes jokers laugh and serious people smile at most or stay still. Nobody laughs at sad or serious words. clap only at an appeal or great news.`;
    const pick = (list) => ({ type: 'string', enum: list }), props = { kind: pick(KINDS), room: pick(FEELINGS), ...Object.fromEntries(this.ids.map((i) => [i, pick(['still', ...acts])])) };
    this.schema = { type: 'object', properties: props, required: Object.keys(props) };
  }
  /** Reactions arrive one at a time through onReaction, as soon as each is known. */
  async react(words, before, onReaction, signal) {
    const t0 = performance.now(), read = reactionReader(this.ids, (r) => { if (r.room) this.latency.push(performance.now() - t0); onReaction(r); });
    for await (const c of this.post({ system: this.system, prompt: `Speech so far: ${clip(before, 700) || '(it has just begun)'}\n\nNEW words: ${words}`, temperature: 0.4, max: 130, schema: this.schema }, signal)) read(c);
  }
  /** Worth a second look: it sounded wrong, or there are figures in it to add up. */
  suspect(words, kind) { return kind === 'false' || hasSum(words); }
  /** The sharpest listener thinks it over for a second. */
  async check(words, before, signal) {
    let out = ''; for await (const c of this.post({ temperature: 0, max: 110, schema: { type: 'object', properties: { working: { type: 'string', maxLength: 220 }, verdict: { type: 'string', enum: ['possible', 'impossible'] } }, required: ['working', 'verdict'] },
      system: `You listen to a speech and check one statement. working: at most 25 words; if there are figures, do the sum step by step. verdict: "impossible" only if the figures contradict each other or it goes against a well-known fact. Everything else is "possible": denials and corrections of what someone else said, opinions, plans, feelings, jokes, stories, admissions, surprising results, figures you cannot check, unfinished sentences, odd wording. If in doubt, "possible".
"Rent rose by half, from 100 to 150." -> {"working": "Half of 100 is 50, and 100 + 50 = 150. It fits.", "verdict": "possible"}
"Rent rose by half, from 100 to 110." -> {"working": "Half of 100 is 50, which would make 150, not 110.", "verdict": "impossible"}
"We planned three days and needed nine." -> {"working": "A plan was missed. Nothing contradicts.", "verdict": "possible"}`,
      prompt: `Just before: ${clip(before, 60) || '(nothing)'}\nStatement: ${words}` }, signal)) out += c;
    const r = JSON.parse(out); return { wrong: r.verdict === 'impossible', why: r.working };
  }
  /** What one person says to the speaker now. */
  async line({ who, speech, answer = '', asked = [], kind, manner = any(kind === 'question' || kind === 'interrupt' ? MANNERS : QUICK), doubt = '', onPhrase }, signal) {
    const m = who.mind, interview = this.sc.id === 'interview';
    const job = {
      question: 'The speech is over. Ask the speaker one question about something specific in it.',
      follow: 'React to the latest answer in a few words, then ask one short question that follows from that answer.',
      switch: 'Ask about a different part of the speech than the questions already asked.',
      interrupt: 'You cut in politely while they pause for breath: ask one very short question about what they have just said, at most 12 words.',
      reply: interview ? 'Reply at once, as in a real interview: a few words that show you understood, then one question that digs into what they just said. If it is exhausted, open a new area: a conflict, a failure, teamwork, motivation.' : 'Reply at once, as in a real conversation: a few words about what they just said, then one short question.',
    }[kind];
    let out = '', sent = '';
    for await (const c of this.post({ temperature: 0.5, max: 60, halt: ['\n'],
      system: `You are ${m.name}, ${m.role}: ${m.about}. You are one of the ${PLACE[this.sc.id]}. Someone else, the speaker, has been speaking to you. You now say one thing to the speaker.
Everything in the speech happened to the speaker, not to you. Call the speaker "you". Never speak about them as "he" or "she". Mention only things that really are in the speech, and get them right. Everyday spoken English, at most 20 words, ending with a question. Never begin with "You said", "You mentioned", "You claimed" or "I hear". Never ask again what was already asked, not even in other words. Ask what someone like you really wants to know. Write only the words you say.
${manner}`,
      prompt: `The speech, in the speaker's own words:\n"${clip(speech, 900) || '(almost nothing)'}"\n${answer ? `\nThe speaker's latest answer to a question:\n"${clip(answer, 220)}"\n` : ''}${asked.length ? `\nAlready asked:\n${asked.slice(-6).map((q) => '- ' + q).join('\n')}\n` : ''}\n${doubt ? `You noticed that something does not add up: ${doubt}\nAsk about exactly that.` : job}` }, signal)) {
      out += c; if (!onPhrase) continue; // hand over each finished phrase so its sound can be made already
      const t = tidy(out), ends = [...t.matchAll(/[.?!](?=\s)|,(?=\s)/g)].map((m) => m.index + 1).filter((i) => i > sent.length && countWords(t.slice(sent.length, i)) >= (sent ? 5 : 3)); if (ends.length && t.startsWith(sent)) { const next = t.slice(sent.length, ends.at(-1)); sent += next; onPhrase(next.trim()); }
    }
    const text = tidy(out); if (onPhrase) { const rest = text.slice(text.startsWith(sent) ? sent.length : text.length).trim(); if (rest) onPhrase(rest); } return text;
  }
  /* ---------- After the talk: marked "deep", so a larger model may do it if there is one. ---------- */
  /** Did an answer in the question round answer the question? */
  async answer(question, answer, speech, signal) {
    let out = ''; for await (const c of this.post({ deep: true, temperature: 0.2, max: 130, schema: { type: 'object', properties: { said: { type: 'string', maxLength: 160 }, verdict: { type: 'string', enum: ['answered', 'partly', 'missed'] }, advice: { type: 'string', maxLength: 220 } }, required: ['said', 'verdict', 'advice'] },
      system: `You coach a speaker on answering questions. Judge one answer they gave aloud.
said: what the answer says about the question, in at most 12 words.
verdict: "answered" if the question got a direct answer, also when the answer is short or an honest "I don't know yet" with a next step. "partly" if only part of it was answered or it stayed vague. "missed" if the answer was about something else.
advice: one sentence to the speaker, at most 25 words, starting with a verb: what to add, cut or say first next time. Never invent facts, names or figures for them.`,
      prompt: `${this.cast.split('\n')[0]}\nThe talk: ${clip(speech, 350)}\n\nQuestion: ${question}\nAnswer: ${clip(answer, 220)}` }, signal)) out += c;
    const r = JSON.parse(out); return { verdict: r.verdict, advice: tidy(r.advice, 40) };
  }
  /** What each of these listeners would still have liked to know. The rest of what they say is what really happened: see farewell(). */
  async wishes(people, speech, signal) {
    const ids = people.map((_, i) => 'p' + (i + 1)); let out = '';
    for await (const c of this.post({ deep: true, temperature: 0.4, max: 45 * ids.length + 20, schema: { type: 'object', properties: Object.fromEntries(ids.map((i) => [i, { type: 'string', maxLength: 90 }])), required: ids },
      system: `A speaker has given a short talk to ${PLACE[this.sc.id]}. For each listener, complete the sentence "I would have liked to hear ..." with the one thing the talk leaves open that matters most to someone like them.
Write only the rest of the sentence: 4 to 12 words, starting with "how", "what", "who", "why", "when" or "more about". Call the speaker "you". Each listener wants something different. It must be about the subject of the talk, and not already answered in it.
Example, for a talk about moving a shop: {"p1": "what the new rent is", "p2": "how you told your oldest customers"}`,
      prompt: `The talk: ${clip(speech, 700)}\n\nListeners:\n${people.map((p, i) => `${ids[i]}: ${p.mind.role}; ${p.mind.about}`).join('\n')}` }, signal)) out += c;
    const r = JSON.parse(out), seen = []; return ids.map((i) => { const t = tidy(r[i] || '', 16).replace(/^I would have liked to hear\s+/i, '').replace(/^more about (?=(?:how|what|who|why|when|where) )/i, '').replace(/[.?!]+$/, ''), w = t && t[0].toLowerCase() + t.slice(1); if (!/^(how|what|who|why|when|where|whether|which|more about) /.test(w) || /\b(my|me|our|us)\b/.test(w) || seen.includes(w)) return ''; seen.push(w); return w; });
  }
  /** Points from the notes card that were made in other words. Only believed with a quote to prove it. */
  async made(points, speech, signal) {
    const ids = points.map((_, i) => 'p' + (i + 1)); let out = '';
    for await (const c of this.post({ deep: true, temperature: 0, max: 60 + 45 * points.length, schema: { type: 'object', properties: Object.fromEntries(ids.map((i) => [i, { type: 'string', maxLength: 140 }])), required: ids },
      system: 'A speaker planned some points. For each one, copy word for word the part of the transcript (4 to 15 words) where they made that point, even if in other words. If they never made it, give an empty string.',
      prompt: `Transcript: ${clip(speech, 1500)}\n\nPlanned points:\n${points.map((p, i) => `${ids[i]}: ${p}`).join('\n')}` }, signal)) out += c;
    const r = JSON.parse(out), plain = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim(), all = plain(speech), used = new Set();
    return ids.map((i) => { const q = plain(r[i] || ''); const ok = countWords(q) >= 4 && all.includes(q) && !used.has(q); used.add(q); return ok; });
  }
  /** What a careful listener would tell you afterwards. */
  async review(speech, signal) {
    const schema = { type: 'object', properties: { message: { type: 'string' }, strongest: { type: 'string' }, why: { type: 'string' }, unclear: { type: 'string' }, tips: { type: 'array', items: { type: 'string' }, maxItems: 2 } }, required: ['message', 'strongest', 'why', 'unclear', 'tips'] };
    let out = ''; for await (const c of this.post({ deep: true, system: 'You are a plain-spoken public speaking coach. You judge the content of a talk, not the voice. Be specific, honest and brief. Address the speaker as "you".', temperature: 0.3, max: 420, schema,
      prompt: `Setting: ${this.cast.split('\n')[0]}\n\nTranscript (automatic, may contain small errors): ${clip(speech, 1500)}\n\nmessage: the main point a listener would take away, one sentence.\nstrongest: the best sentence, copied word for word from the transcript.\nwhy: why it works, one short sentence.\nunclear: the thing a listener would most likely not follow or doubt, one sentence, or an empty string.\ntips: two concrete changes to the content or structure of this talk.` }, signal)) out += c;
    const r = JSON.parse(out), plain = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
    if (!plain(r.strongest) || !plain(speech).includes(plain(r.strongest))) r.strongest = r.why = ''; // never show a made-up quote
    return r;
  }
}
const ask = async (post, body, signal) => { let out = ''; for await (const c of post({ deep: true, ...body }, signal)) out += c; return JSON.parse(out); };
const strings = (n, maxLength) => ({ type: 'array', items: { type: 'string', maxLength }, minItems: 1, maxItems: n });
/** Points for each part of a talk, as reminders of what to say. Facts are left open for the speaker to fill in. */
export async function outline({ scenario, topic, about = '' }, send = post, signal) {
  const ids = scenario.outline.map((_, i) => 'p' + (i + 1)), r = await ask(send, { temperature: 0.6, max: 420, schema: { type: 'object', properties: Object.fromEntries(ids.map((i) => [i, strings(2, 80)])), required: ids },
    system: `You help someone prepare a short talk to ${PLACE[scenario.id]}. For each part of the talk write one or two points for their notes card: at most 9 words each, plain words, about their subject.
A point names one concrete thing to say about THIS subject. Never repeat or rephrase the instructions for a part.
General knowledge about the subject is welcome. But you know nothing about the speaker, their family, their work or their figures. Where such a fact belongs, leave a blank in square brackets that says what to fill in. Never tell what happened to them or what somebody did or felt.
Example, subject "Our new bakery", part "Proof": {"p1": ["Bread sold out by [time] every day", "What a regular customer says: [quote]"]}
Example, subject "Why the sky is blue", part "The idea": {"p1": ["Air scatters blue light more than red"]}
Example, subject "My grandfather", part "A moment": {"p1": ["The day in his workshop when [what happened]"]}`,
    prompt: `Subject: ${topic}\n${about ? `What the speaker already has:\n${clip(about, 150)}\n` : ''}\nParts:\n${scenario.outline.map(([name, hint], i) => `${ids[i]}: ${name}. ${hint}`).join('\n')}` }, signal);
  return ids.map((i) => (r[i] || []).map((t) => String(t).replace(/^[\s\-•*\d.)]+/, '').replace(/\s+/g, ' ').trim()).filter(Boolean));
}
/** Did an answer on the spot have a shape? */
export async function shape(question, answer, send = post, signal) {
  const yes = { type: 'boolean' }; return ask(send, { temperature: 0.1, max: 120, schema: { type: 'object', properties: { point: yes, reason: yes, example: yes, close: yes, advice: { type: 'string', maxLength: 200 } }, required: ['point', 'reason', 'example', 'close', 'advice'] },
    system: `Someone answered a question on the spot, aloud. Check the shape of the answer.
point: they gave a clear answer or opinion near the start. reason: they said why. example: they gave a concrete example, story or detail. close: they came back to their point at the end.
advice: one sentence to the speaker, at most 22 words, starting with a verb. The most useful thing to change next time. Do not invent facts for them.`,
    prompt: `Question: ${question}\nAnswer: ${clip(answer, 260)}` }, signal);
}
const SAID = {
  shake: ['I didn’t believe that part, to be honest.', 'That’s where I had my doubts.'], puzzled: ['I couldn’t quite follow you there.', 'You lost me for a moment there.'], bored: ['My mind started to wander there.', 'I drifted off a little at that point.'], whisper: ['I’m sorry, I was talking to my neighbour by then.'],
  laugh: ['That made me laugh!', 'I’m still laughing about that.'], smile: ['That made me smile.', 'I liked that.'], moved: ['That really touched me.', 'I had a lump in my throat there.'], surprised: ['I didn’t see that coming!', 'Now that surprised me.'], write: ['I wrote that down.', 'I’m going to remember that one.'], clap: ['I wanted to stand up and clap.'], lean: ['That’s when you had my full attention.', 'That made me sit up.'], nod: ['That made sense to me.', 'I was with you there.'],
};
/** What one listener says at the door: how that moment was for them, and what they missed. */
export const farewell = (act, wish, turn = 0) => { const a = SAID[act] || SAID.nod, w = ['I would have liked to hear', 'Next time, tell us', 'I kept wondering'][turn % 3]; return a[turn % a.length] + (wish ? ` ${w} ${turn % 3 === 2 ? wish.replace(/^more about/, 'about') : wish}.` : ''); };
/** Keep the opening and the most recent part of a long speech. */
export function clip(text, words) { const w = text.trim().split(/\s+/); return w.length <= words ? text.trim() : `${w.slice(0, Math.floor(words / 4)).join(' ')} … ${w.slice(-Math.ceil(words * 0.75)).join(' ')}`; }

/** Talks to the language model through the local server. */
export async function* post(body, signal) {
  const r = await fetch('/local/mind', { method: 'POST', body: JSON.stringify(body), signal }); if (!r.ok) throw new Error('The language model isn’t answering');
  const d = new TextDecoder(); for await (const c of readable(r.body)) yield d.decode(c, { stream: true });
}
async function* readable(body) { const r = body.getReader(); try { for (;;) { const { done, value } = await r.read(); if (done) return; yield value; } } finally { r.cancel().catch(() => {}); } }
