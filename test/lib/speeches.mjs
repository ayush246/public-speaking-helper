// What the stand-in speaker says. "|" is a pause of 1.2 s, "||" of 4 s.
export const SPEECHES = {
  office: [
    'Good morning everyone. Last quarter we set ourselves three targets. We hit two of them, and I want to be honest about the third. | We promised that every support ticket would be answered within four hours. The real number was nine. That is on me, because I moved two people to the launch team and did not replace them. | Here is the plan. From Monday, Sara and Imran take the evening shift, and we close the old inbox for good. I expect to be under four hours by the end of May. | I need one thing from this room. Please stop sending requests to me directly. Use the queue. Thank you.',
    'Thanks for coming. I want fifty thousand pounds, and I want to tell you why. | Every day, our warehouse staff walk eleven kilometres. Eleven. That is a half marathon every two days, just to fetch boxes. | If we move the fifty most popular items next to the packing desk, they walk four. I measured it for a week with a borrowed pedometer and a very patient man called Colin. | We would ship two hundred more orders a day, and the money comes back in seven months. Thank you.',
    'So, um, the migration. Basically the, uh, the ingestion layer is sharded, and we use, um, eventual consistency with idempotent consumers behind a service mesh. The, uh, p ninety nine latency regressed because of head of line blocking in the multiplexed streams. So, um, we need to rearchitect the control plane. Thank you.',
    'Our sales went up by twenty percent, from one hundred to one hundred and five. | That makes us the largest company in Europe. | Also, the earth is flat, so shipping is cheaper than we thought. Thank you.',
  ],
  auditorium: [
    'Ten years ago I was fired by a man eating a sandwich. | He did not stop eating. And do you know what I remember? Not the words. The tuna. | We think people remember our arguments. They do not. They remember how it felt to be in the room with us. | So here is my one idea for today. Before your next difficult conversation, decide how you want the other person to feel when they walk out. Write it down. Then choose your words. | I have done this for three hundred conversations since then. Two hundred and ninety went better than I feared. The other ten, well, I had a sandwich. Thank you.',
    'We are told that failure teaches us. I think that is mostly wrong. | Failure hurts, and hurting is not the same as learning. In my lab we studied four hundred teams. The ones that improved were not the ones that failed most. They were the ones that talked about it within two days. | Two days. After that, everybody has a story in which they are the hero. | So talk early, and talk plainly. Thank you.',
    'What if I told you that your phone knows you are sad before you do? | It hears how you type. It sees how late you are awake. In our study, the phone was right eight times out of ten. | I find that wonderful, and I find it frightening. My own daughter is fifteen. | I want her to be helped. I do not want her to be watched. And the difference between those two is a question of who holds the key. Thank you.',
  ],
  square: [
    'Friends and neighbours, thank you for standing here in the cold. | They want to close our library and build a car park. A car park! | My mother learned to read in that library, at the age of forty one, after her shift at the bakery. | Keeping it open costs each household ninety pence a week. Ninety pence. You have lost more than that down the back of your sofa. | So on Thursday, come to the town hall, bring your children, and bring a book. Will you be there? Thank you!',
    'Good people, going forward we must leverage our synergies to unlock stakeholder value across the ecosystem. | We will be agile. We will be holistic. We will circle back. | And we will have a robust framework for the roadmap. Thank you.',
    'I am not a politician. I drive the number nine bus. | Every morning at ten to six I pick up the nurses, the cleaners, and the bakers, and I know their names. | Next month the council wants to cut that bus. They say only thirty people use it. I say, thirty people keep this town alive. | Give me one hour of your time on Saturday, and we will save it together. Thank you.',
  ],
  family: [
    'Everybody, just a minute. I want to say something about grandma. | When I was nine I broke her blue vase, and I hid the pieces in the piano. She played that piano every Sunday for a year. It rattled. She never said a word. | On my wedding day she gave me a present. It was the vase. She had glued it back together. | Grandma, you taught me that things can be mended. Happy birthday. Thank you.',
    'So, um, hello. We have some news. | You know we have been, uh, a bit quiet lately. Well. We are moving to Portugal in September. | I know, I know. Mum, breathe. There is a room for you, and it has a view of the sea. Dad, there is a shed. | We wanted you all to hear it from us first. Thank you.',
    'I would like to thank uncle Peter for the barbecue. The fire brigade also say thank you. | And to my little brother, who told everyone I cannot cook. You ate four plates, David. | Seriously, though. This year was hard after grandpa died, and you all kept ringing me. Every one of you. I do not say it enough, but I love this family. Thank you.',
  ],
  wedding: [
    'Good evening. I am Alex, and I have known Tom since we were six, when he bit me. | He has grown up a lot since then. He mostly bites his nails now. | When Tom met Sarah he rang me at two in the morning and said, I have met someone who laughs at my jokes. I said, Tom, that is not possible. | But then I met her. And I saw him laugh, properly, for the first time since his father died. | So please raise your glasses. To Sarah and Tom.',
    'I am the father of the bride, so I will keep it short, unlike the bill. | Emma, when you were four you told me you would marry a pirate. | Daniel, you are an accountant. It is close enough. | Look after each other. Be kind when it is late and you are tired, because that is when it counts. Your mother taught me that, and I miss her very much today. To Emma and Daniel. Thank you.',
  ],
  interview: [
    'Good morning. I am a project manager, and I have spent the last six years in hospitals, mostly making sure that software does not get in the way of nurses.',
    'Thank you for having me. I started as a cook, then I taught myself to program at night, and now I lead a team of four at a small travel company.',
    'Hi. Um, I guess I am, uh, a people person. I am passionate, I am a perfectionist, and I give a hundred and ten percent.',
  ],
};
export const ANSWERS = ['That is a fair question. Honestly, I do not know yet, but I will find out this week and tell you.', 'It took us about three months, and the first month was wasted because we asked the wrong people.', 'Yes. And if I did it again, I would start by listening for longer.', 'I was the one who decided it, so I was the one who explained it to the team.', 'No, not at all.', 'We tried that last year. It worked for a while, and then everybody went back to the old way.'];
export const VOICES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 21, 22, 23, 24, 25, 26, 27];
/** Ways of delivering a speech. */
export const STYLES = {
  normal: {}, fast: { speed: 1.35 }, slow: { speed: 0.78 }, quiet: { gain: 0.1 }, loudroom: { headphones: false, leak: 0.035 }, umming: { um: true }, freezing: { freeze: true }, rambling: { twice: true },
  rude: { rude: true }, silent: { silent: true }, leaving: { leave: true }, dropped: { drop: true }, button: { button: true }, noqa: { qa: false }, nomind: { nomind: true },
};
