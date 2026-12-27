import assert from 'node:assert/strict';
import { resolveChloeLocalReply, runAgent } from '../agent.js';
import { interpretChefChatTurn } from '../../shared/chef-turn.js';
import { voiceTurnRoute } from '../../shared/chloe-voice-stage1.js';

const scripted = () => {
  const sent = [];
  return { sent, chat: { completions: { create: async (request) => { sent.push(request); return { choices: [{ message: { content: 'Use a flax egg: 1 tbsp ground flax plus 3 tbsp water.' } }] }; } } } };
};

describe('Chloe answers food questions that name no dish', () => {
  const asks = ['What can I use instead of eggs?', 'How many cups are in a pint?', 'How long can cooked rice stay in the fridge?', 'How do I keep rice from getting mushy?', 'What can you help me with?'];

  it('routes them to conversation, never the "not a recipe request" line', () => {
    for (const said of asks) {
      const turn = interpretChefChatTurn(said);
      assert.equal(turn.kind, 'chat', said);
      assert.equal(turn.mode, 'food_question', said);
      assert.equal(turn.line, undefined, said);
      assert.equal(resolveChloeLocalReply(said), null, said);
      assert.notEqual(voiceTurnRoute(said).route, 'local', said);
    }
  });

  it('asks the model and returns its answer', async () => {
    const openai = scripted();
    const result = await runAgent({ openai, model: 'm', message: asks[0], context: {}, tools: { seen: new Map() } });
    assert.equal(openai.sent.length > 0, true);
    assert.match(result.reply, /flax/i);
  });

  it('keeps clearly unrelated questions local', () => {
    for (const said of ['Who won the game?', 'Tell me a joke', 'What is the capital of France?', 'Set a timer for 10 minutes']) {
      assert.equal(interpretChefChatTurn(said).mode, 'general', said);
    }
  });
});

describe('Chloe user-sweep fixes', () => {
  it('reads "show me Nigerian food" as cuisine ideas, not a dish named "nigerian food"', async () => {
    const { showDishAsk } = await import('../../shared/chloe-turn-repair.js');
    assert.equal(showDishAsk('Show me Nigerian food'), null);
    assert.equal(showDishAsk('Show me Mexican recipes'), null);
    assert.equal(showDishAsk('Show me jollof rice').dish, 'jollof rice');
  });

  it('sends "find grocery stores near 30303" to the store finder, not the basket', async () => {
    const { commerceVoiceIntent } = await import('../../shared/chloe-commerce-intent.js');
    assert.equal(commerceVoiceIntent('Find grocery stores near 30303', null), null);
    assert.equal(commerceVoiceIntent('Find the nearest Kroger store', null), null);
    assert.notEqual(commerceVoiceIntent('Add eggs to my basket near 30303', null), null);
  });

  it('with an allergy, "what should I make tonight?" picks a screened meal', async () => {
    const m = await import('../../shared/chloe-allergy-session.js');
    const session = m.captureAllergySession({ allergies: [] }, m.allergyDisclosure('I am allergic to peanuts'));
    const pick = m.allergyMealDecision('What should I make tonight?', session);
    assert.equal(pick.meal, 'dinner');
    assert.deepEqual(pick.allergenExclusions.includes('peanuts'), true);
    assert.equal(m.allergyMealDecision('What can I make with eggs?', session), null);
    assert.equal(m.allergyMealDecision('What is the price of milk?', session), null);
  });

  it('keeps USDA storage and doneness facts in Chloe’s prompt', async () => {
    const { CHLOE_SYSTEM } = await import('../../shared/chloe-system.js');
    assert.match(CHLOE_SYSTEM, /3–4 days/);
    assert.match(CHLOE_SYSTEM, /Poultry 165°F/);
  });
});
