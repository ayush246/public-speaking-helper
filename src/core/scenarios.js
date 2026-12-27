// Everything that makes one speaking situation different from another.
// ambience: loop levels 0..1. projection: dB of extra voice the room expects.
export const SCENARIOS = [
  {
    id: 'office', name: 'Office presentation', place: 'Boardroom, 4th floor. Nine colleagues, laptops open.',
    talkBack: true,
    projection: 0, reverb: 0.45, pa: 0.1, applause: 'polite', humour: 0.15,
    ambience: { murmur: 0.22, hvac: 0.5, keys: 0.5 },
    host: 'Okay, I think that’s everyone. {name}, the floor is yours.',
    briefs: ['Present last quarter’s results, including one target you missed', 'Pitch a project that needs budget from this group', 'Explain a delay and the plan to recover'],
    interject: { quiet: 'Sorry, could you speak up a little?', fast: 'Hang on, can we go back one step?', silence: 'Take your time.' },
    questions: ['What’s the biggest risk here, and what are you doing about it?', 'How confident are you in those numbers?', 'What do you need from us to make this happen?', 'What would you cut if the budget was halved?', 'How does this compare to what we tried last year?'],
  },
  {
    id: 'auditorium', name: 'Conference keynote', place: 'Main stage. House lights down, about 320 people.',
    projection: 1, reverb: 1.7, pa: 0.4, applause: 'crowd', humour: 0.2,
    ambience: { murmur: 0.6, hvac: 0.22 },
    host: 'Ladies and gentlemen, please welcome to the stage, {name}!',
    briefs: ['Tell the story of one idea that changed how you work', 'Argue for something your industry gets wrong', 'Teach the room one thing in plain words'],
    interject: { quiet: 'Can’t hear you at the back!' },
    questions: ['What would you say to someone who tried this and failed?', 'Where do you see this going in five years?', 'What’s the one thing we should do differently on Monday?', 'What surprised you the most?'],
  },
  {
    id: 'square', name: 'Public speech', place: 'Town square, open air. A few hundred people standing.',
    talkBack: true,
    projection: 4, reverb: 0.7, pa: 0.35, applause: 'crowd', humour: 0.1, cheers: true,
    ambience: { murmur: 0.75, wind: 0.5, birds: 0.4, traffic: 0.4 },
    host: 'Thank you all for coming out today. Please give a warm welcome to {name}!',
    briefs: ['Ask your town to support a local cause', 'Speak against a decision that affects this community', 'Open a public celebration'],
    interject: { quiet: 'Louder! We can’t hear you!', silence: 'Come on, you’ve got this!' },
    questions: ['How are you going to pay for all this?', 'Why should we trust you to get it done?', 'What does this mean for families around here?', 'When will we actually see a change?'],
  },
  {
    id: 'family', name: 'Family gathering', place: 'Garden dinner after dark. Aunts, uncles, cousins, two kids.',
    talkBack: true,
    projection: -1, reverb: 0.15, pa: 0, applause: 'warm', humour: 0.5,
    ambience: { murmur: 0.22, crickets: 0.5, wind: 0.2, cutlery: 0.6 },
    anyone: 'Someone', host: 'Everyone, shh, shh! {name} wants to say something.',
    briefs: ['Thank the family and share one old memory', 'Announce some big news', 'Say a few words for a grandparent’s birthday'],
    interject: { quiet: 'Speak up, dear, your grandfather can’t hear you!', silence: 'Go on, we’re listening!' },
    questions: ['Tell the one about the holiday, you know the one!', 'So what’s next for you?', 'And who taught you that, hm?', 'When are you coming to visit again?'],
  },
  {
    id: 'wedding', name: 'Wedding toast', place: 'Reception hall. Round tables, glasses filled, everyone turned to you.',
    projection: 1, reverb: 1.0, pa: 0.25, applause: 'crowd', humour: 0.45, toast: true,
    ambience: { murmur: 0.45, hvac: 0.12, cutlery: 0.5 },
    host: 'If I could have everyone’s attention. A few words now from {name}!',
    briefs: ['Toast the couple as their closest friend', 'Toast the couple as a parent', 'Tell the story of how they met'],
    interject: { quiet: 'Louder! Use the mic!', silence: 'Aww, take your time!' },
    questions: ['How did you first hear about the two of them?', 'What’s your advice for the happy couple?', 'What were they like when they first met?', 'Who cried first, you or them?'],
  },
  {
    id: 'interview', name: 'Interview panel', place: 'Small meeting room. Three interviewers across the desk.',
    talkBack: true,
    projection: -2, reverb: 0.3, pa: 0, applause: 'none', humour: 0.1,
    ambience: { hvac: 0.4, keys: 0.12, traffic: 0.1 },
    host: 'Thanks for coming in, {name}. Let’s start simple. Tell us about yourself.',
    briefs: ['Tell us about yourself', 'Walk us through a project you’re proud of', 'Explain why you want this role'],
    interject: { quiet: 'Sorry, I didn’t quite catch that.', silence: 'Take a moment if you need one.' },
    questions: ['Tell us about a time something went wrong. What did you do?', 'Why are you leaving your current role?', 'What would your last manager say you should work on?', 'How do you handle a disagreement in the team?', 'Why should we choose you?'],
  },
];
export const byId = (id) => SCENARIOS.find((s) => s.id === id) || SCENARIOS[0];

export const MOODS = {
  friendly: { name: 'Friendly', note: 'On your side. Forgives slips.', bias: 0.14, drift: 0.75, noise: 0.5 },
  neutral: { name: 'Neutral', note: 'Attention has to be earned.', bias: 0, drift: 1, noise: 1 },
  tough: { name: 'Tough', note: 'Distracted, quick to interrupt.', bias: -0.16, drift: 1.35, noise: 1.8 },
};
