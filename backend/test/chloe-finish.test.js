import assert from 'node:assert/strict';
import { applyDinnerAction } from '../../shared/dinner-plan.js';
import { clock, followingStep, listSpeech, pickDinners } from '../../shared/chloe-finish.js';
import { mealShoppingList } from '../../shared/meal-basket.js';
import { completeChloeTurn } from '../chloe-finish-turn.js';
import { priceRecipeBasket } from '../package-basket.js';

const taco = {
  id: 'black-bean-tacos',
  title: 'Black Bean Tacos',
  servings: 4,
  minutes: 25,
  ingredients: [
    { name: 'corn tortillas', amount: '8', unit: 'piece' },
    { name: 'black beans', amount: '2', unit: 'cup' },
    { name: 'bell pepper', amount: '1', unit: 'piece' },
    { name: 'salsa', amount: '1', unit: 'cup' },
  ],
  steps: ['Chop the onion and pepper.', 'Warm the tortillas in a dry pan.', 'Fill the tortillas and serve.'],
};

const tools = {
  search_recipes: async () => ({ recipes: [taco] }),
  get_recipe: async () => taco,
  find_pantry_recipes: async () => ({ recipes: [{ ...taco, usesFromPantry: ['Eggs', 'Spinach'], missing: [] }] }),
};

describe('Chloe finishes the request', () => {
  it('reads the next recipe step instead of asking what was chopped', async () => {
    assert.equal(followingStep(taco.steps, 'Chop the onion and pepper.').next, 'Warm the tortillas in a dry pan.');
    const result = await completeChloeTurn({
      message: 'I’m done chopping. What next?',
      context: { lastTurn: { recipeId: taco.id, stepText: 'Chop the onion and pepper.' } },
      tools,
      priceComparison: async () => ({}),
      locate: async () => [],
    });
    assert.match(result.reply, /Warm the tortillas/);
    assert.doesNotMatch(result.reply, /what were you chopping/i);
    assert.equal(result.chefTurn.stepText, 'Warm the tortillas in a dry pan.');
  });

  it('updates a saved egg count and reads the new amount back', async () => {
    const result = await completeChloeTurn({
      message: 'I used three eggs. What should I use up next?',
      pantry: [{ name: 'Eggs', amount: '6', unit: 'piece' }, { name: 'Spinach', amount: '1', unit: 'bag', expires: '2020-01-01' }],
      priceComparison: async () => ({}),
      locate: async () => [],
    });
    assert.match(result.reply, /was 6/);
    assert.match(result.reply, /now has 3/);
    assert.match(result.reply, /Spinach/);
    assert.equal(result.chefTurn.adjusted[0].to, '3');
    assert.equal(result.actions[0].type, 'pantry_proposal');
  });

  it('builds a taco list and leaves beans out', async () => {
    const list = mealShoppingList(taco, { servings: 4 });
    assert.match(listSpeech(list, ['beans']), /tortillas/);
    assert.match(listSpeech(list, ['beans']), /Left out or already on hand: black beans/);
    const result = await completeChloeTurn({
      message: 'Make a taco list for four and skip the beans.',
      tools,
      priceComparison: async () => ({}),
      locate: async () => [],
    });
    assert.match(result.reply, /Tacos for 4/);
    assert.match(result.reply, /To buy: (?!nothing else)/);
    assert.match(result.reply, /beans/i);
  });

  it('starts the pasta timer from the timer service and reads the onion timer', async () => {
    const onion = applyDinnerAction(null, 'start_dinner_timer', { label: 'Onion', seconds: 120 }, Date.now());
    const result = await completeChloeTurn({
      message: 'Set an eight-minute timer for pasta and show my onion timer.',
      context: { lastTurn: { dinnerPlan: onion.plan } },
      priceComparison: async () => ({}),
      locate: async () => [],
    });
    assert.match(result.reply, /Pasta/);
    assert.match(result.reply, /8:00/);
    assert.match(result.reply, /Onion timer has 2:00/);
    assert.equal(clock(480), '8:00');
    assert.equal(result.chefTurn.timers.length, 2);
  });

  it('names five dinners without claiming the budget', () => {
    const chosen = pickDinners([
      { id: 'a', title: 'Fast beans', minutes: 20 },
      { id: 'b', title: 'Stew', minutes: 50 },
      { id: 'c', title: 'Rice', minutes: 40 },
      { id: 'd', title: 'Soup', minutes: 35 },
      { id: 'e', title: 'Noodles', minutes: 25 },
    ], { count: 5, busyDay: 'tuesday' });
    assert.equal(chosen[0].day, 'tuesday');
    assert.equal(chosen[0].recipe.title, 'Fast beans');
    assert.equal(chosen.length, 5);
  });

  it('drafts a cook from the amount the user stated', async () => {
    const result = await completeChloeTurn({
      message: 'Save what I just cooked as my recipe. I used two onions.',
      context: { lastTurn: { dish: 'Tomato sauce' } },
      priceComparison: async () => ({}),
      locate: async () => [],
    });
    assert.match(result.reply, /two onions/);
    assert.match(result.reply, /Tomato sauce/);
    assert.match(result.reply, /before you confirm/);
    assert.equal(result.chefTurn.saved, false);
  });

  it('scales the chickpea card and reads the pasta list while driving', async () => {
    const scaled = await completeChloeTurn({
      message: 'Scale the chickpea bowls for five. No couscous. Use rice.',
      priceComparison: async () => ({}),
      locate: async () => [],
    });
    assert.match(scaled.reply, /for 5/);
    assert.match(scaled.reply, /chickpea/i);
    assert.match(scaled.reply, /does not list couscous/);
    const driving = await completeChloeTurn({
      message: "I'm driving. Make a grocery list for pasta tonight and leave off mushrooms.",
      priceComparison: async () => ({}),
      locate: async () => [],
    });
    assert.match(driving.reply, /To buy:/);
    assert.match(driving.reply, /when you’re parked/);
    assert.match(driving.reply, /mushroom-free/);
    assert.equal(driving.chefTurn.saved, false);
  });

  it('prices a matched package from the shelf page', async () => {
    const shelf = '<a href="/ip/All-Natural-93-Lean-Ground-Beef-1-lb/1"></a>';
    const product = '<title>Ground Beef 1 lb</title><span itemProp="price">$5.94</span>';
    const fetcher = async (url) => ({ ok: true, text: async () => (url.includes('/ip/') ? product : shelf) });
    const basket = await priceRecipeBasket({
      title: 'Tacos',
      servings: 4,
      ingredients: [{ name: 'Ground beef', amount: '450', unit: 'g' }],
    }, { fetcher });
    assert.equal(basket.lines[0].lineCents, 594);
    assert.equal(basket.unpriced.length, 0);
  });

  it('suggests an indoor menu without asking for a ZIP first', async () => {
    const result = await completeChloeTurn({
      message: 'It might rain. Move the backyard cookout indoors.',
      tools,
      priceComparison: async () => ({}),
      locate: async () => [],
    });
    assert.match(result.reply, /indoors/);
    assert.doesNotMatch(result.reply, /What ZIP/);
    assert.match(result.reply, /ZIP is only needed/);
  });
});
