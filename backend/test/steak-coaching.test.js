import assert from 'node:assert/strict';
import { steakSeasoningHelp } from '../../shared/steak-coaching.js';
import { admitChloeAudio } from '../../shared/chloe-voice-gate.js';

describe('Chloe steak seasoning coaching', () => {
  const spoken = 'First, season your steak with salt and pepper.';
  for (const message of [
    'Okay, after I did that, I’m ready to cook.',
    'You didn’t even tell me how to season.',
    'How do you know half a teaspoon is gonna be enough?',
    'in the process to put the right seasoning.',
  ]) {
    it(`gives concrete preparation without guessing a quantity for “${message}”`, () => {
      assert.equal(admitChloeAudio(message, { active: true, spoken, playbackRecent: false }), true);
      const reply = steakSeasoningHelp(message, spoken);
      assert.match(reply, /pat the steak dry/i);
      assert.match(reply, /both sides/);
      assert.match(reply, /light, even dusting/);
      assert.doesNotMatch(reply, /weigh|teaspoon|tablespoon/);
      if (message.includes('teaspoon')) assert.match(reply, /finger thick/);
      else assert.doesNotMatch(reply, /\?/);
    });
  }
  it('skips extra salt and moves to the pan only when the cook explicitly asks', () => {
    assert.match(steakSeasoningHelp('It’s already salted.', spoken), /Skip the extra salt/);
    assert.doesNotMatch(steakSeasoningHelp('How do I season it?', spoken), /Heat a heavy skillet/);
    const next = 'I’ve seasoned it. What’s next?';
    assert.equal(admitChloeAudio(next, { active: true, spoken, playbackRecent: false }), true);
    assert.match(steakSeasoningHelp(next, spoken), /Heat a heavy skillet/);
  });
  it('keeps the steak instruction out of an unrelated dish', () => {
    assert.equal(steakSeasoningHelp('You didn’t even tell me how to season.', 'Stir the lentil soup.'), '');
  });
});
