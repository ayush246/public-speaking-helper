// Who is in the room. Each has their own knowledge, wit and temper, which decides what they
// make of a sentence. quick: 0 (slow on the uptake) to 1 (there before you finish).
const P = (f, m, role, mind, quick, humour = 0.4) => ({ names: { f, m }, role, mind, quick, humour });
export const PEOPLE = {
  office: [
    P('Maya', 'Marcus', 'finance director', 'very sharp with numbers, sceptical, wants proof and catches sums that do not add up', 0.95, 0.2),
    P('Priya', 'Dev', 'senior engineer', 'expert in technology, precise, bothered by technical mistakes and vague claims', 0.9, 0.3),
    P('Tina', 'Tom', 'new intern', 'eager, knows little about the business, lost by jargon and acronyms, impressed easily', 0.35, 0.6),
    P('Gail', 'Greg', 'sales lead', 'jokey, impatient, cares about customers and money, bored by technical detail', 0.7, 0.95),
    P('Ruth', 'Paul', 'operations manager', 'practical, worries about who does the work and by when', 0.6, 0.3),
    P('Lena', 'Omar', 'designer', 'empathetic, cares about people and stories, bored by figures', 0.6, 0.6),
  ],
  auditorium: [
    P('Helen', 'Victor', 'professor in the field', 'deep expert, hard to impress, notices sloppy reasoning', 0.9, 0.2),
    P('Zoe', 'Leo', 'student', 'bright and curious, new to the field, takes notes', 0.6, 0.6),
    P('Carla', 'Frank', 'company founder', 'quick, wants the big idea and what to do with it, restless', 0.85, 0.5),
    P('Nina', 'Raj', 'journalist', 'sceptical, listens for a surprising claim or a contradiction', 0.85, 0.5),
    P('Joan', 'Bill', 'came along with a friend', 'knows nothing of the topic, enjoys stories and jokes, lost by jargon', 0.3, 0.9),
    P('Ines', 'Sam', 'practitioner', 'has tried this at work, nods when it rings true, shakes head when it is naive', 0.7, 0.4),
  ],
  square: [
    P('Rosa', 'Eddie', 'shop owner', 'worried about costs and business, plain speaking', 0.6, 0.4),
    P('Doreen', 'Walter', 'pensioner', 'has heard many promises, distrusts politicians, long memory', 0.45, 0.4),
    P('Jade', 'Kofi', 'student activist', 'passionate about fairness and climate, quick to cheer or object', 0.9, 0.5),
    P('Anna', 'Mark', 'parent of two', 'cares about schools, safety and family', 0.6, 0.6),
    P('Bev', 'Ron', 'heckler', 'loud, funny, hates big words and empty phrases', 0.85, 0.95),
    P('Dr Shah', 'Dr Shah', 'local doctor', 'educated, wants facts and a workable plan', 0.85, 0.2),
  ],
  family: [
    P('Aunt Meera', 'Uncle Raj', 'aunt or uncle', 'warm, sentimental, tears up at old memories, asks personal questions', 0.5, 0.7),
    P('Grandma', 'Grandpa', 'grandparent', 'loving, a bit slow to follow, lost by modern words and technology', 0.15, 0.6),
    P('Cousin Lily', 'Cousin Jay', 'cousin', 'teases everyone, quick with a joke', 0.95, 1),
    P('Mum', 'Dad', 'parent', 'proud, slightly anxious, remembers every story differently', 0.6, 0.6),
    P('Nora', 'Ben', 'in-law', 'polite, does not know the old family stories, clever', 0.7, 0.5),
  ],
  wedding: [
    P('Sophie', 'James', 'best friend of the couple', 'knows all the stories, laughs early, emotional', 0.95, 0.95),
    P('Margaret', 'Harold', 'parent of the couple', 'proud, traditional, uncomfortable with crude jokes, easily moved', 0.5, 0.4),
    P('Grace', 'Theo', 'colleague of the couple', 'does not know the family, enjoys a good joke, lost by in-jokes', 0.7, 0.8),
    P('Elsie', 'Arthur', 'great-aunt or great-uncle', 'hard of hearing, sentimental, slow to get jokes', 0.15, 0.6),
    P('Carmen', 'Luis', 'wedding guest', 'lively, a romantic, wants the toast to be short', 0.7, 0.8),
  ],
  interview: [
    P('Claire', 'Daniel', 'hiring manager', 'calm, experienced, wants concrete examples with your own part in them', 0.85, 0.3),
    P('Yuki', 'Aaron', 'technical lead', 'expert, digs into how things worked, spots bluffing', 0.95, 0.2),
    P('Beth', 'Simon', 'people partner', 'friendly, listens for teamwork, honesty and motivation', 0.7, 0.6),
  ],
  pitch: [
    P('Vera', 'Conrad', 'lead investor', 'calm, has heard a thousand pitches, wants to know why this will win', 0.9, 0.2),
    P('Alma', 'Nathan', 'numbers partner', 'sharp with figures, asks about costs and margins, catches sums that do not add up', 0.95, 0.15),
    P('Tess', 'Hugo', 'former founder', 'has built companies, looks for honesty and grit, bored by buzzwords', 0.85, 0.6),
    P('Ingrid', 'Malik', 'technical adviser', 'expert, wants to know how it really works, spots bluffing', 0.9, 0.2),
    P('Cora', 'Felix', 'junior analyst', 'keen, follows trends, takes many notes', 0.55, 0.5),
  ],
  video: [
    P('Dana', 'Oscar', 'project lead', 'organised, wants dates and owners', 0.8, 0.4),
    P('Mina', 'Jonas', 'client', 'polite, new to the project, lost by internal words and acronyms', 0.5, 0.4),
    P('Freya', 'Imran', 'engineer', 'precise, doing something else at the same time, wakes up at technical mistakes', 0.85, 0.3),
    P('Sonia', 'Pete', 'marketing', 'chatty, wants the story and what to tell people', 0.7, 0.85),
    P('Hana', 'Louis', 'team member abroad', 'tired, follows slowly when people speak fast, wants to know what changes for them', 0.35, 0.5),
  ],
  lesson: [
    P('Amy', 'Josh', 'keen learner', 'sits in front, writes everything down, quick to answer', 0.9, 0.5),
    P('Kira', 'Milo', 'bored learner', 'would rather be elsewhere, wakes up for stories and jokes', 0.5, 0.8),
    P('Leah', 'Adam', 'beginner', 'knows nothing of the subject, afraid to say so, lost by technical words', 0.3, 0.4),
    P('Nadia', 'Theo', 'doubter', 'wants to know why, likes to find the exception', 0.85, 0.4),
    P('Jess', 'Rob', 'class joker', 'quick, funny, comments on everything', 0.8, 1),
    P('Mrs Hall', 'Mr Hall', 'teacher at the back', 'experienced, notices whether people follow', 0.7, 0.4),
  ],
};
// Kokoro's English voices, minus the novelty ones. Slower thinkers also speak a little slower.
const VOICES = { f: [3, 2, 9, 21, 5, 1, 7, 22, 4, 20, 10, 23, 0], m: [16, 14, 26, 13, 11, 17, 24, 15, 12, 27, 18, 25] };

/** Give the people in the room their characters. The nearest adults get minds of their own; the rest follow one of them. */
export function castMinds(id, people) {
  const roles = PEOPLE[id], near = people.filter((p) => p.scale > 0.85).sort((a, b) => a.group.position.length() - b.group.position.length());
  const n = { f: 0, m: 0 }; for (const p of [...near, ...people.filter((q) => !near.includes(q))]) { const v = VOICES[p.g]; p.voice = v[n[p.g]++ % v.length]; }
  const minds = near.slice(0, roles.length).map((p, i) => { const r = roles[i]; Object.assign(p, { mind: { id: 'ABCDEFGH'[i], name: r.names[p.g], role: r.role, about: r.mind, quick: r.quick }, warmth: 0.25 + 0.7 * r.humour, interest: 0.6 }); return p; });
  // Followers copy whoever they are most like, a moment later: a room laughs in waves.
  for (const p of people) if (!minds.includes(p)) p.follows = minds[Math.floor(Math.random() * minds.length)];
  return minds;
}
