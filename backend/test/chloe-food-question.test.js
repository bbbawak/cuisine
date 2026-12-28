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

describe('Chloe real-room fixes (owner transcript, Dec 27)', () => {
  it('stays quiet for room talk and still hears food requests', async () => {
    const { foodTalk } = await import('../../shared/cooking-intent.js');
    for (const said of ['Is it no? Mm.', 'What is the Saturday.', "Oh, what about work switch here? Because it's not gonna work in this second.", "One second, so I'm good with Thursday, breaking Friday or Friday breaking Saturday.", 'Wait, wait, wait, how many bottles do you get him?']) {
      assert.equal(foodTalk(said), false, said);
    }
    for (const said of ['What should I cook?', 'Make a grocery list', 'Add apples', 'Find a store near 30303', 'Is the sauce thick enough?', 'Chloe, what time is it?']) {
      assert.equal(foodTalk(said), true, said);
    }
  });

  it('keeps food-free cooking follow-ups during a cook, and only as whole sentences', async () => {
    const { cookFollowUp } = await import('../../shared/cooking-intent.js');
    const { voiceTurnRoute } = await import('../../shared/chloe-voice-stage1.js');
    const previous = { kind: 'cook', mode: 'guide', dish: 'Jollof Rice', recipeId: 'jollof-rice' };
    for (const said of ['How do I know when it is ready?', 'Do I cover it?', 'Can you repeat that?', 'I burned it', 'Oh no, I’ve burned it.', 'What about for six people?', 'How much water?', 'Now what?', 'Is that enough?', 'Should I stir it?', 'It’s sticking.', 'How long?']) {
      assert.equal(cookFollowUp(said), true, said);
      assert.notEqual(voiceTurnRoute(said, { previous }).kind, 'general', said);
    }
    for (const said of ['Is it no? Mm.', 'What is the Saturday.', 'what about work switch here?', 'How long is the drive?', 'I lost it', 'Can you repeat the question for him?', 'Is that enough money for the bus?', 'I dropped it off at school', 'Wait, wait, wait, how many bottles do you get him?']) {
      assert.equal(cookFollowUp(said), false, said);
    }
  });

  it('puts the open recipe back into a voice reply, scaled to the servings on screen', async () => {
    const { cookFactsPrompt } = await import('../../shared/chloe-cook-facts.js');
    const recipe = { title: 'Jollof Rice', servings: 6, ingredients: [{ name: 'broth', amount: '2', unit: 'cups' }], steps: ['Blend.', 'Cover and cook.'] };
    const prompt = cookFactsPrompt(recipe, { title: 'Jollof Rice', step: 1, instruction: 'Cover and cook.' }, 3);
    assert.match(prompt, /"dish":"Jollof Rice"/);
    assert.match(prompt, /"currentStep":2/);
    assert.match(prompt, /1 cups broth/);
    assert.match(cookFactsPrompt(null, { title: 'Eru', step: 0, instruction: 'Wash the leaves.' }), /Wash the leaves/);
    assert.equal(cookFactsPrompt(null, null), '');
  });

  it('treats a bare "what should I cook?" as ideas for today, not a pantry check', async () => {
    const { mealPlanningIntent } = await import('../../shared/chloe-meal-task.js');
    assert.equal(mealPlanningIntent('What should I cook?'), 'today');
    assert.equal(mealPlanningIntent('What should I cook tonight?'), 'tonight');
    assert.equal(mealPlanningIntent('What can I cook with what I have?'), '');
  });

  it('tells the voice model to answer only in English', async () => {
    const source = (await import('node:fs')).readFileSync(new URL('../voice-realtime.js', import.meta.url), 'utf8');
    assert.match(source, /Speak only American English/);
  });

  it('lists nearby Kroger stores when Instacart is not configured', async () => {
    const { nearbyKrogerRetailers } = await import('../shopping-discovery.js');
    const result = await nearbyKrogerRetailers({
      postalCode: '30303', clientId: 'id', clientSecret: 'secret',
      token: async () => 'token',
      locations: async (zip) => [{ id: '01100459', name: 'Kroger', label: 'Kroger - Ponce · 725 Ponce de Leon Ave NE · Atlanta' }],
    });
    assert.equal(result.provider, 'kroger');
    assert.match(result.retailers[0].name, /Ponce/);
    await assert.rejects(nearbyKrogerRetailers({ postalCode: '30303', token: async () => 't', locations: async () => [] }), /not connected/);
  });
});
