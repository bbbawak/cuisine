import assert from 'node:assert/strict';
import { admitChloeAudio } from '../../shared/chloe-voice-gate.js';
import { foodSafetyReply, interruptionReplaces, isProductionCookTurn, resumeAfterDisconnect, returnFromAside, SESSION_GAP_MS, spokenGreetingContext, steakSaltMeasure, toolFailureReply, topicAside } from '../../shared/chloe-production.js';
import { naturalGreeting } from '../../shared/chef-voice.js';
import { steakSeasoningHelp } from '../../shared/steak-coaching.js';

describe('Chloe production session rules', () => {
  const pantry = { goal: 'pantry', allergies: ['peanuts'], returnTo: null };

  it('answers weather during pantry and comes back without using the weather', () => {
    const aside = topicAside('What’s the weather while I check the pantry?', pantry);
    assert.equal(aside.returnTo, 'pantry');
    assert.match(aside.say, /US ZIP/);
    const back = returnFromAside('What can I make?', { ...pantry, returnTo: aside.returnTo });
    assert.match(back.say, /Back to the pantry/);
    assert.equal(topicAside('How hot should my oven be?', pantry), null);
    assert.equal(topicAside('How hot is it outside?', {activeRecipeId:'soup'}).returnTo, 'meal');
    assert.deepEqual(pantry.allergies, ['peanuts']);
  });

  it('keeps a hello as a greeting while a dinner and a cook are already saved', () => {
    const session = { activeRecipeId: 'c49-ng-abacha', goal: 'dinner for two', activeStep: 1 };
    const context = spokenGreetingContext({ session, elapsedMs: 60_000 });
    assert.equal(context, '');
    const said = naturalGreeting("Hey, what's up?", { spoken: true, contextual: context });
    assert.doesNotMatch(said, /same task|same restrictions|I’m back/);
    assert.match(said, /thanks for asking|doing great|talk food|just saying hi/i);
    const dropped = spokenGreetingContext({ disconnected: true, session, elapsedMs: 60_000 });
    assert.match(dropped, /same task/);
  });

  it('keeps the task across an eight-minute disconnect and after a longer gap', () => {
    const session = { mealTask: { delegated: true, meal: 'lunch' }, allergies: ['peanuts'] };
    const inside = resumeAfterDisconnect(session, SESSION_GAP_MS);
    assert.equal(inside.resume, true);
    assert.match(inside.say, /same task/);
    const after = resumeAfterDisconnect(session, SESSION_GAP_MS + 1);
    assert.equal(after.resume, true);
    assert.match(after.say, /longer than eight minutes/);
    assert.match(after.say, /restrictions/);
    assert.deepEqual(session.allergies, ['peanuts']);
  });

  it('measures salt from the steak size and refuses a safety call from appearance', () => {
    const salt = steakSaltMeasure('How much salt for a 12-ounce steak about an inch thick?');
    assert.equal(salt.teaspoons, 0.5);
    assert.match(salt.say, /1\/2 teaspoon of fine salt/);
    assert.match(salt.say, /does not tell you the steak is safe/);
    const reply = steakSeasoningHelp('How much salt for a 12-ounce steak about an inch thick?', 'Season the steak.');
    assert.match(reply, /1\/2 teaspoon/);
    assert.match(foodSafetyReply('Does this steak look done in the photo?'), /can’t call it safe/);
    assert.match(foodSafetyReply('Does this steak look done in the photo?'), /145°F/);
    assert.equal(foodSafetyReply('How much salt for the steak?'), '');
  });

  it('keeps the basket when a tool fails and lets a real interruption replace the reply', () => {
    assert.match(toolFailureReply('Kroger cart', 'The basket is still here.'), /didn’t confirm/);
    assert.match(toolFailureReply('Kroger cart', 'The basket is still here.'), /basket is still here/);
    assert.doesNotMatch(toolFailureReply('Kroger cart'), /order placed|added to your cart/i);
    assert.equal(interruptionReplaces('wait, what’s the weather', { echo: false }), true);
    assert.equal(interruptionReplaces('wait, what’s the weather', { echo: true }), false);
  });

  it('hears a cook weather, safety, or sized-steak turn and ignores a news forecast', () => {
    assert.equal(isProductionCookTurn('What’s the weather while I check the pantry?'), true);
    assert.equal(admitChloeAudio('What’s the weather while I check the pantry?', { active: true, spoken: 'You have onions.' }), true);
    assert.equal(admitChloeAudio('Does this steak look done in the photo?', { active: true }), true);
    assert.equal(admitChloeAudio('How much salt for a 12-ounce steak about an inch thick?', { active: true }), true);
    assert.equal(admitChloeAudio('Back to the pantry', { active: true }), true);
    assert.equal(admitChloeAudio('The weather forecast says rain all week on the news', { active: true }), false);
  });
});
