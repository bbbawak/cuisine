import assert from 'node:assert/strict';
import { orderStatusAsk, peopleAnswer, repeatReplyAsk, zipAnswer } from '../../shared/chloe-asks.js';
import { diningIntent } from '../../shared/dining-intent.js';
import { chooseDinnerDraft, dinnerDraftIntent } from '../../shared/chloe-dinner-draft.js';
import { interpretChefChatTurn } from '../../shared/chef-turn.js';
import { allergyDinnerCheck } from '../../shared/chloe-allergy-session.js';
import { groceryOrderIntent } from '../../shared/grocery-order.js';
import { shopUtterance } from '../../shared/chloe-shop-list.js';
import { householdAsk } from '../../shared/chloe-household.js';

const all = (check, lines, expected) => lines.forEach((line) => assert.equal(Boolean(check(line)), expected, line));

describe('requests other routes used to lose', () => {
  it('knows a question about an order from a purchase, a list or a timer', () => {
    all(orderStatusAsk, ['Why didn’t my order go through?', 'Where is my dinner?', "Where's my order?", "Cancel tonight's dinner order.", 'Track my delivery', 'Did my order go through?'], true);
    all(orderStatusAsk, ['Order everything for tonight’s dinner.', 'Cancel my timer', 'Where is my grocery list?', 'What is my dinner plan?', 'Order pizza', 'Cancel Tuesday dinner', 'Is my chicken done?'], false);
  });
  it('repeats Chloe’s reply, not the recipe step', () => {
    all(repeatReplyAsk, ['Can you repeat that?', 'Say that again please', 'What did you say?', 'Repeat what you said'], true);
    all(repeatReplyAsk, ['Repeat the step', 'Repeat that slower', 'What’s the current step?', 'Repeat that recipe for Friday'], false);
  });
  it('reads short answers to her own questions', () => {
    assert.deepEqual(['four', 'For 4 people', 'there are six of us', 'just me', 'a family of five', '12'].map(peopleAnswer), [4, 4, 6, 1, 5, 12]);
    all(peopleAnswer, ['never mind', 'four eggs', 'what can I cook', '30303', 'zero'], false);
    assert.deepEqual(['30303', "It's 30303.", 'my ZIP code is 30303', '$30,303.', '3-0-3-0-3', 'three zero three oh three', 'add 30303 eggs', '3030'].map(zipAnswer), ['30303', '30303', '30303', '30303', '30303', '30303', '', '']);
  });
  it('sends eating out to the restaurant page and keeps cooking at home', () => {
    assert.deepEqual(diningIntent('I don’t feel like cooking. Find me somewhere nice for dinner.'), { query: '', area: '', mode: 'find' });
    assert.deepEqual(diningIntent('Book an anniversary dinner for two next Friday.'), { query: '', area: '', mode: 'reserve' });
    assert.equal(diningIntent('Find us a good place for lunch in Decatur').area, 'Decatur');
    all(diningIntent, ['I don’t feel like cooking.', 'Find me a recipe for a nice dinner', 'Make an anniversary dinner for two', 'Plan my meals for the whole week', 'Find me something for dinner'], false);
  });
  it('plans the open days of a whole week once it knows how many people eat', () => {
    for (const line of ['Plan my meals for the whole week. I don’t want to think about food every day.', 'Plan my week', 'Can you make me a meal plan for the week?']) assert.equal(dinnerDraftIntent(line)?.openDays, true, line);
    all(dinnerDraftIntent, ['Help me plan my week. Ask me what I want.', 'Plan my week with tacos on Tuesday', 'What is my plan this week?'], false);
    const week = { start: '2026-12-21', today: '2026-12-25', meals: [{ meal: 'dinner', date: '2026-12-26' }] };
    const recipes = ['a', 'b', 'c'].map((id) => ({ id, title: id }));
    const draft = chooseDinnerDraft({ ...dinnerDraftIntent('Plan my week'), servings: 4 }, week, recipes);
    assert.deepEqual(draft.recipes.map((row) => row.weekday), ['friday', 'sunday']);
  });
  it('reads a swapped food as a reply, not a dish title', () => {
    for (const line of ['Not chicken, fish.', 'Not chicken', 'Fish instead']) assert.equal(interpretChefChatTurn(line).mode, 'food_question', line);
    for (const line of ['Chicken alfredo', 'Not today', 'Show me jollof rice']) assert.notEqual(interpretChefChatTurn(line).mode, 'food_question', line);
  });
  it('adds each food in a comma list, and keeps mac and cheese whole', () => {
    assert.deepEqual(shopUtterance('Add eggs, milk and bread to my grocery list').parts, ['eggs', 'milk', 'bread']);
    assert.deepEqual(shopUtterance('Add eggs, milk, and bread').parts, ['eggs', 'milk', 'bread']);
    assert.deepEqual(shopUtterance('add mac and cheese and half and half to my list').parts, ['mac and cheese', 'half and half']);
  });
  it('does not read a coupon question as something bought', () => {
    assert.equal(shopUtterance('Got any coupons for eggs?'), null);
    assert.equal(shopUtterance('Got the eggs').kind, 'bought');
  });
  it('reads a grocery list instead of looking for stores', () => {
    for (const line of ['What’s on my grocery list?', 'Read my grocery list', 'Show my shopping list']) assert.equal(groceryOrderIntent(line), null, line);
    assert.equal(groceryOrderIntent('Find grocery stores near 30303').kind, 'nearby-retailers');
  });
  it('screens priced dinners for an allergy reported in the chat', () => {
    const recipe = (name) => ({ id: 'x', title: 'Noodles', meals: ['dinner'], ingredients: [{ name }], steps: ['Cook.'] });
    const check = allergyDinnerCheck({ allergies: ['peanuts'], mealTask: null });
    assert.equal(check(recipe('peanut butter')), false);
    assert.equal(check(recipe('rice')), true);
    assert.equal(allergyDinnerCheck({ allergies: ['something unlisted'] }), null);
  });
  it('gives the rescue for burned garlic', () => {
    assert.equal(householdAsk('I burned my garlic. Save this recipe!')?.skill, 'burned-garlic');
  });
});
