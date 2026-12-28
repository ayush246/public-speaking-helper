import test from 'node:test';
import assert from 'node:assert/strict';
import { guess, understand } from '../src/core/live/brief.js';
import { SCENARIOS } from '../src/core/scenarios.js';

test('a description sets the room, the time and the crowd', () => {
  assert.deepEqual(guess('Best man toast on Saturday, five minutes, I’m terrified'), { venue: 'wedding', minutes: 5, nervous: true, mood: 'friendly' });
  assert.deepEqual(guess('Pitch my bakery app to tough investors in 3 minutes'), { venue: 'pitch', minutes: 3, nervous: false, mood: 'tough' });
  assert.deepEqual(guess('10-15 min for my boss, I say um a lot'), { venue: 'office', minutes: 15, nervous: false, focus: 'fillers' });
  assert.equal(guess('half an hour at a conference').minutes, 20); assert.equal(guess('I have a few minutes').minutes, undefined); assert.equal(guess('not nervous at all, not scared').nervous, false); assert.equal(guess('blah').venue, undefined);
});
test('the model may not overrule what was said, or invent a room', async () => {
  const say = (o) => async function* () { yield JSON.stringify(o); };
  assert.deepEqual(await understand('five minutes for my sister', say({ where: 'my sister', room: 'wedding', subject: '"my sister."' })), { minutes: 5, nervous: false, venue: 'wedding', topic: 'My sister' });
  assert.deepEqual(await understand('two minutes', say({ where: 'a square', room: 'square', subject: 'Friendly speech' })), { minutes: 2, nervous: false });
});
test('every room fits into the sentence', () => { for (const s of SCENARIOS) assert.equal(s.say?.length, 2, s.id); });
