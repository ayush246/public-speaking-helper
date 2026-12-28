import { Landed } from '../greenroom';

export const DID: Record<string, string> = { nod: 'nodded', smile: 'smiled', laugh: 'laughed', puzzled: 'looked puzzled', shake: 'shook their head', surprised: 'looked surprised', write: 'wrote it down', whisper: 'whispered to a neighbour', bored: 'lost interest', lean: 'leaned in', moved: 'was moved', clap: 'clapped' };
const LOST = ['confused', 'doubtful', 'bored'];
/** Whether a sentence brought people closer or lost them. */
export const landedWell = (l: Pick<Landed, 'kind' | 'room'>) => l.kind !== 'false' && !LOST.includes(l.room);
/** How to say it better, by what went wrong. */
export function advice(l: Pick<Landed, 'kind' | 'room'>) {
  if (l.kind === 'false') return 'Someone who knows the subject didn’t believe it. Check the figure or the fact, and say where it comes from.';
  if (l.kind === 'jargon' || l.room === 'confused') return 'Say it as you would to a friend from another line of work: no technical words, one idea.'; if (l.room === 'doubtful') return 'Give them one reason to believe it: a number, a name or a day.';
  if (l.room === 'bored') return 'Cut it in half, or start with what it means for them.'; return 'It worked. See if it still does with fewer words and a pause before the part that matters.';
}
