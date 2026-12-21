import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runAgent } from '../agent.js';
import { namedTimerRequest, packAsk, recipeFits } from '../../shared/chloe-voice-pack.js';
import { admitChloeAudio, mergeVoiceFragments, shouldBargeInOnSpeech, stripTtsEcho } from '../../shared/chloe-voice-gate.js';

const openai = { chat: { completions: { create: async () => { throw new Error('MODEL'); } } } };
const tools = { search_recipes: async () => ({ recipes: [] }), get_recipe: async () => null };

function left(turn, label) {
  return turn.timers.find((timer) => timer.label === label).secondsLeft;
}

describe('spoken kitchen voice', () => {
  it('starts timers from spoken minutes, then from the follow-up count', async () => {
    const hands = await runAgent({
      openai, model: 'm', tools,
      message: 'My hands are wet. Chloe, start a rice timer for twelve minutes and a sauce timer for twenty.',
    });
    assert.match(hands.reply, /timer service has the Rice and Sauce timers/);
    assert.ok(left(hands.chefTurn, 'Rice') >= 12 * 60 - 2);
    assert.ok(left(hands.chefTurn, 'Sauce') >= 20 * 60 - 2);

    const ask = await runAgent({ openai, model: 'm', tools, message: 'Start a beans timer and a pasta timer.' });
    assert.match(ask.reply, /Beans and Pasta/);
    assert.match(ask.reply, /won’t start either/);
    assert.equal(ask.chefTurn.pendingTimers.start.length, 2);
    const counted = await runAgent({
      openai, model: 'm', tools,
      message: 'Fifteen and eight.',
      context: { lastTurn: ask.chefTurn },
    });
    assert.match(counted.reply, /Beans and Pasta/);
    assert.ok(left(counted.chefTurn, 'Beans') >= 15 * 60 - 2);
    assert.ok(left(counted.chefTurn, 'Pasta') >= 8 * 60 - 2);
    assert.equal(packAsk('Fifteen and eight.', { kind: 'week-plan' }), null);
  });

  it('keeps a running timer when a new sentence repeats it, and refuses a timer that is not running', async () => {
    const started = await runAgent({
      openai, model: 'm', tools,
      message: 'Start a rice timer for forty five minutes and a sauce timer for ten minutes.',
    });
    assert.ok(left(started.chefTurn, 'Rice') >= 45 * 60 - 2);
    const again = await runAgent({
      openai, model: 'm', tools,
      message: 'Start a rice timer for 10 minutes and a beans timer for five minutes.',
      context: { lastTurn: started.chefTurn },
    });
    assert.match(again.reply, /Rice timer is already running/);
    assert.match(again.reply, /didn’t reset it/);
    assert.equal(again.chefTurn.timers.some((timer) => timer.label === 'Beans'), false);
    assert.ok(left(again.chefTurn, 'Rice') >= 45 * 60 - 2);

    const missing = await runAgent({
      openai, model: 'm', tools,
      message: 'Actually, cancel the pasta timer.',
      context: { lastTurn: started.chefTurn },
    });
    assert.match(missing.reply, /No running timer is named Pasta/);
    assert.match(missing.reply, /Still running: Rice and Sauce/);
    const sauce = await runAgent({
      openai, model: 'm', tools,
      message: 'Cancel the sauce timer, please.',
      context: { lastTurn: started.chefTurn },
    });
    assert.match(sauce.reply, /Sauce timer is canceled/);
    assert.match(sauce.reply, /rice timer is still running/i);
  });

  it('does not start timers from a question, a zero, or a fifth name', async () => {
    assert.equal(namedTimerRequest('Should I start a rice timer and a sauce timer?'), null);
    assert.equal(admitChloeAudio('Should I start a rice timer and a sauce timer?', { active: true }), true);
    const zero = await runAgent({
      openai, model: 'm', tools,
      message: 'Start a rice timer for 0 minutes and a sauce timer for 8 minutes.',
    });
    assert.match(zero.reply, /won’t start either/);
    assert.equal(zero.used.includes('dinner_timer'), false);
    const crowd = await runAgent({
      openai, model: 'm', tools,
      message: 'Start a rice timer for 10 minutes, a sauce timer for 8, a beans timer for 15, a pasta timer for 12, and a soup timer for 6.',
    });
    assert.match(crowd.reply, /Rice and Sauce and Beans and Pasta/);
    assert.match(crowd.reply, /Say the rest next/);
    assert.equal(crowd.chefTurn.timers.some((timer) => timer.label === 'Soup'), false);
    assert.equal(crowd.chefTurn.timers.length, 4);
  });

  it('hears a price echo as herself and a correction as the cook', () => {
    const spoken = 'The Walmart online reference is 10 dollars and 41 cents before tax. That is not a pickup total.';
    assert.equal(shouldBargeInOnSpeech(spoken, spoken, { active: true }), false);
    assert.equal(stripTtsEcho(spoken, spoken), '');
    assert.equal(admitChloeAudio(spoken, { active: true, playbackRecent: true, spoken }), false);
    const cut = 'Wait, not Walmart.';
    assert.equal(shouldBargeInOnSpeech(cut, spoken, { active: true }), true);
    assert.equal(admitChloeAudio(cut, { active: true, playbackRecent: true, spoken }), true);
    const glued = mergeVoiceFragments(spoken, 'Wait, not Walmart.');
    assert.match(stripTtsEcho(glued, spoken), /not walmart/i);
  });

  it('keeps a stovetop dutch oven and coconut milk, and hears a spoken twenty-dollar dinner', () => {
    const pot = { title: 'Bean skillet', ingredients: [{ name: 'coconut milk' }, { name: 'beans' }], steps: ['Simmer in a Dutch oven. Use an oven mitt to lift the lid.'] };
    assert.equal(recipeFits(pot, { diet: 'dairy-free', gearMissing: 'oven' }), true);
    assert.equal(recipeFits({ title: 'Biscuits', ingredients: [{ name: 'buttermilk' }], steps: ['Bake.'] }, { diet: 'dairy-free', gearMissing: 'oven' }), false);
    assert.equal(recipeFits({ title: 'Roast chicken', ingredients: [{ name: 'chicken' }], steps: ['Heat the oven.'] }, { diet: 'vegetarian', gearMissing: 'oven' }), false);
    const heard = mergeVoiceFragments('Um, dinner for', 'four under twenty dollars, dairy-free.');
    assert.equal(packAsk(heard).id, '06-budget');
    assert.equal(packAsk('Hey Chloe, I used half the spinach.').id, '05-half');
  });
});
