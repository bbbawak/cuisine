import assert from 'node:assert/strict';
import { budgetDinnerIntent, budgetDinnerSpeech, budgetGroceryItems, mergeDinnerNeeds, withoutInventedPrices } from '../../shared/budget-dinners.js';
import { planBudgetDinners } from '../budget-dinners.js';
import { krogerProductQuote, preparedMismatch } from '../kroger-checkout.js';

const product = (description, size, regular, extra = {}) => ({ productId: '1', upc: '0001111041700', description, items: [{ size, price: { regular }, ...extra }] });
const json = (body, ok = true) => ({ ok, json: async () => body });
const shelf = {
  'chicken breast': [product('Oscar Mayer Chicken Breast Lunchmeat', '9 oz', 3.99), product('Fresh Chicken Breast', '16 oz', 5)],
  rice: [product('Long Grain White Rice', '32 oz', 2.5)],
  beans: [product('Black Beans', '15 oz', 1)],
};
const kroger = (stock = shelf, seen = []) => async (url, init = {}) => {
  seen.push([init.method || 'GET', String(url)]);
  if (/oauth2\/token/.test(url)) return json({ access_token: 'test' });
  if (/\/locations/.test(url)) return json({ data: [{ locationId: '01100001', name: 'Kroger', address: { addressLine1: '1 Main St', city: 'Atlanta' } }] });
  return json({ data: stock[new URL(url).searchParams.get('filter.term')] || [] });
};
const dish = (id, title, ingredients, cuisine = 'American') => ({ id, title, cuisine, servings: 4, steps: ['Cook.'], ingredients });
const chickenRice = dish('a', 'Chicken and Rice', [{ name: 'chicken breast', amount: 2, unit: 'lb' }, { name: 'rice', amount: 1, unit: 'lb' }, { name: 'salt', amount: 1, unit: 'tsp' }]);
const beansRice = dish('b', 'Beans and Rice', [{ name: 'beans', amount: 15, unit: 'oz' }, { name: 'rice', amount: 1, unit: 'lb' }], 'Cuban');
const base = { zip: '30303', servings: 4, clientId: 'test', clientSecret: 'test' };

describe('budget dinners', () => {
  it('reads the amount, dinners and people, and leaves other money talk alone', () => {
    assert.deepEqual(budgetDinnerIntent('I have $65. Can you get me groceries for three dinners?'), { budget: 65, count: 3, servings: 4, assumedServings: true, zip: '' });
    assert.equal(budgetDinnerIntent('Feed eight people for under $150.').servings, 8);
    assert.equal(budgetDinnerIntent('Six adults and two kids. I want a nice dinner under $180. Handle everything.').servings, 8);
    assert.equal(budgetDinnerIntent('Make dinner for four under $40 near 30303').zip, '30303');
    for (const other of ['How can I save $100 this month on dinners?', 'How much are eggs under $5', 'Find a restaurant for dinner under $100', 'Add chicken to my list', 'Dinner for four']) assert.equal(budgetDinnerIntent(other), null, other);
  });

  it('prices one shared list with whole packages, and never writes to a cart', async () => {
    const seen = [];
    const plan = await planBudgetDinners({ ...base, count: 2, budget: 65, recipes: [chickenRice, beansRice], fetcher: kroger(shelf, seen) });
    // Two 1 lb packs of chicken, one 2 lb bag of rice shared by both dinners, one can of beans.
    assert.equal(plan.subtotal, 13.5);
    assert.equal(plan.lines.find((line) => line.need === 'rice').packages, 1);
    assert.equal(plan.lines.find((line) => line.need === 'chicken breast').product, 'Fresh Chicken Breast');
    assert.match(plan.speech, /\$13\.50 at Kroger.*inside your \$65\.00/);
    assert.match(plan.speech, /Nothing is ordered/);
    assert.deepEqual(budgetGroceryItems(plan).map((item) => item.name).sort(), ['beans', 'chicken breast', 'rice']);
    assert.ok(seen.every(([method, url]) => method === 'GET' || /oauth2\/token/.test(url)));
    assert.ok(seen.every(([, url]) => !/cart/.test(url)));
  });

  it('says so when the closest dinner is over budget', async () => {
    const plan = await planBudgetDinners({ ...base, count: 1, budget: 5, recipes: [chickenRice], fetcher: kroger() });
    assert.match(plan.speech, /over your \$5\.00/);
    assert.doesNotMatch(plan.speech, /inside your/);
  });

  it('names what it could not price instead of promising the total', async () => {
    const plan = await planBudgetDinners({ ...base, count: 1, budget: 65, recipes: [chickenRice], fetcher: kroger({ rice: shelf.rice }) });
    assert.deepEqual(plan.unpriced, ['chicken breast']);
    assert.match(plan.speech, /couldn’t price chicken breast.*can’t promise/);
  });

  it('gives no total when no price came back, and refuses without a connection or store', async () => {
    const empty = await planBudgetDinners({ ...base, count: 1, budget: 65, recipes: [chickenRice], fetcher: kroger({}) });
    assert.doesNotMatch(empty.speech, /\$/);
    assert.doesNotMatch(budgetDinnerSpeech(null), /\$/);
    await assert.rejects(planBudgetDinners({ ...base, clientId: '', count: 1, budget: 65, recipes: [chickenRice], fetcher: kroger() }), { status: 503 });
    await assert.rejects(planBudgetDinners({ ...base, zip: '3030', count: 1, budget: 65, recipes: [chickenRice], fetcher: kroger() }), { status: 400 });
    await assert.rejects(planBudgetDinners({ ...base, count: 2, budget: 65, recipes: [chickenRice], fetcher: kroger() }), { status: 422 });
  });

  it('scales the list to the people eating', () => {
    assert.equal(mergeDinnerNeeds([chickenRice], 8).find((need) => need.name === 'chicken breast').needed, `${Math.floor(4 * 453.59237)} g`);
  });
});

describe('Kroger product matching', () => {
  it('does not price raw chicken as lunchmeat, but finds a prepared food asked for by name', async () => {
    assert.equal((await krogerProductQuote('chicken breast', '01100001', 'test', kroger())).product, 'Fresh Chicken Breast');
    assert.equal(preparedMismatch('Oscar Mayer Chicken Breast Lunchmeat', 'chicken breast'), true);
    assert.equal(preparedMismatch('Campbell’s Tomato Soup', 'tomato soup'), false);
    assert.equal(preparedMismatch('Kroger Soy Sauce', 'soy sauce'), false);
  });
});

describe('prices the model writes', () => {
  it('removes guessed amounts and the claims built on them', () => {
    const reply = withoutInventedPrices('Menu\n1. Roast Chicken\n\nBudgeting\n• Roast Chicken: ~$40\n• Total Estimate: ~$100\n\nThis leaves plenty of room in your budget. Any allergies?', 'no more than $180');
    assert.match(reply, /Roast Chicken/);
    assert.match(reply, /Any allergies\?/);
    assert.doesNotMatch(reply, /\$40|\$100|plenty of room|Budgeting/);
    assert.match(reply, /don’t have store prices/);
  });
  it('keeps the cook’s own amount and replies without money', () => {
    assert.equal(withoutInventedPrices('With $65 you could make tacos.', 'I have $65'), 'With $65 you could make tacos.');
    assert.equal(withoutInventedPrices('Simmer it for 10 minutes.', ''), 'Simmer it for 10 minutes.');
  });
});
