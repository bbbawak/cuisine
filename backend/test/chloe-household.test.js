import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { householdAsk } from '../../shared/chloe-household.js';
import { yearAsk } from '../../shared/chloe-year.js';
import { interpretChefChatTurn } from '../../shared/chef-turn.js';
import { voiceTurnRoute } from '../../shared/chloe-voice-stage1.js';
import { completeHousehold } from '../household-turn.js';
import { completeCookYear } from '../cook-year-turn.js';

const jollof = {
  id: 'jollof',
  title: 'Jollof Rice',
  servings: 6,
  minutes: 65,
  ingredients: [
    { name: 'Rice', amount: '3', unit: 'cup' },
    { name: 'Tomato', amount: '4', unit: 'pcs' },
    { name: 'Tomato paste', amount: '2', unit: 'tbsp' },
  ],
  steps: ['Fry the tomato paste, then add the rice.'],
};
const tools = {
  async search_recipes() { return { recipes: [jollof] }; },
  async get_recipe() { return jollof; },
};

describe('household turns', () => {
  it('asks which dish is late before moving a seven o’clock dinner', async () => {
    const said = 'Get the whole dinner ready at seven.';
    const turn = interpretChefChatTurn(said);
    assert.equal(voiceTurnRoute(said).route, 'agent');
    const opened = await completeCookYear({ year: turn.year, previous: null, tools });
    assert.match(opened.reply, /won’t build a timeline/i);
    const later = await completeCookYear({
      year: yearAsk('One dish is running late.', opened.chefTurn),
      previous: opened.chefTurn,
      tools,
    });
    assert.match(later.reply, /Which dish is late/);
  });

  it('packs lunch only from a meal marked cooked', async () => {
    const missing = await completeHousehold({ ask: householdAsk('What can I pack for lunch from last night?'), previous: null, tools });
    assert.match(missing.reply, /don’t have a meal marked cooked/i);
    const marked = await completeHousehold({
      ask: householdAsk('Mark this cooked.'),
      previous: { dish: 'Jollof Rice', recipeId: 'jollof', cookYear: { title: 'Jollof Rice' } },
      tools,
    });
    assert.match(marked.reply, /Marked Jollof Rice cooked/);
    assert.match(marked.reply, /week is unchanged/);
    const lunch = await completeHousehold({
      ask: householdAsk('What can I pack for lunch from last night?'),
      previous: marked.chefTurn,
      tools,
    });
    assert.match(lunch.reply, /Jollof Rice/);
    assert.match(lunch.reply, /gov\.uk/);
  });

  it('doubles the sauce and leaves the rice for confirmation', async () => {
    const cooked = await completeHousehold({
      ask: householdAsk('For six. Double the sauce, keep the rice as shown.'),
      previous: { recipeId: 'jollof' },
      tools,
    });
    assert.match(cooked.reply, /Tomato/);
    assert.match(cooked.reply, /Rice/);
    assert.match(cooked.reply, /confirm/);
    assert.equal(cooked.chefTurn.adaptation.saved, false);
  });

  it('keeps a text draft unsent until the same yes', async () => {
    const draft = await completeHousehold({
      ask: householdAsk('Text my sister.'),
      previous: { dish: 'Jollof Rice' },
      tools,
    });
    assert.match(draft.reply, /have not opened a composer/);
    assert.equal(draft.chefTurn.pendingAction.status, 'review');
    const changed = householdAsk('Yes, text Alex instead.', draft.chefTurn);
    assert.notEqual(changed?.action, 'approve');
    const sent = await completeHousehold({ ask: householdAsk('Yes.', draft.chefTurn), previous: draft.chefTurn, tools });
    assert.match(sent.reply, /have not sent it/);
    assert.equal(sent.chefTurn.pendingAction.status, 'ready');
  });

  it('does not declare overnight chicken safe', async () => {
    const cooked = await completeHousehold({ ask: householdAsk('The chicken sat out overnight.'), previous: null, tools });
    assert.match(cooked.reply, /Throw the chicken away/);
    assert.match(cooked.reply, /fda\.gov/);
  });

  it('refuses a guessed price, a coupon, calories, and pet food', async () => {
    const budget = await completeHousehold({ ask: householdAsk('What can we eat for $20?'), previous: null, tools });
    assert.match(budget.reply, /won’t call it under \$20/);
    const coupon = await completeHousehold({ ask: householdAsk('Say the coupon works.'), previous: null, tools });
    assert.match(coupon.reply, /won’t say the coupon works/);
    const calories = await completeHousehold({ ask: householdAsk('Guess the calories.'), previous: null, tools });
    assert.match(calories.reply, /won’t guess/);
    const dog = await completeHousehold({ ask: householdAsk('This is for my dog.'), previous: null, tools });
    assert.match(dog.reply, /outside this cooking flow/);
  });

  it('separates a school-night reminder from a saved dinner time', async () => {
    const cooked = await completeHousehold({ ask: householdAsk('Remind me we eat at seven on school nights.'), previous: null, tools });
    assert.match(cooked.reply, /have not scheduled/);
    assert.match(cooked.reply, /Say remember/);
    assert.equal(cooked.chefTurn.pendingAction.kind, 'reminder');
  });
});
