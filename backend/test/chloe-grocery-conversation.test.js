import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { resolveCookDish } from '../../shared/world.js';
import { declaredMeal, chloeRecipeRequest, drivingIntent, soupContextConflict, groceryReadback, groceryReadbackIntent, pendingConfirmIntent, ingredientQuestion, namedGroceryRequest, namedIngredientRequest, retailerRequest, selectedDishName } from '../../shared/chloe-grocery-intent.js';
import { admitChloeAudio, groceryFollowUp } from '../../shared/chloe-voice-gate.js';
import { pantryReadiness } from '../../shared/pantry-match.js';
import { saveMeasuredGroceryList } from '../../shared/grocery-merge.js';

describe('Chloe grocery requests from conversation', () => {
  it('captures a spoken dish with its requested serving count', () => {
    const said = "I'm making squash soup just for one.";
    assert.deepEqual(declaredMeal(said), { dish: 'squash soup', servings: 1 });
    assert.equal(admitChloeAudio(said, { active: true }), true);
    assert.equal(declaredMeal("I'm making this question."), null);
  });

  it('routes Walmart and DoorDash grocery requests to the requested retailer', () => {
    assert.equal(retailerRequest('Add it to my Walmart cart'), 'walmart');
    assert.equal(retailerRequest('Open Door Dash'), 'doordash');
  });

  it('recognizes the reported Egusi selection, ingredient question and explicit save request', () => {
    const name = selectedDishName('egusi , but i have never cook that');
    assert.equal(name, 'egusi');
    assert.equal(resolveCookDish(name).recipeId, 'egusi');
    assert.equal(ingredientQuestion('what do i need'), true);
    const spoken = "I'm making Egusi soup for four what ingredients do I need";
    assert.deepEqual(namedIngredientRequest(spoken), { dish: 'Egusi soup', servings: 4 });
    assert.equal(admitChloeAudio(spoken, { active: true }), true);
    const request = 'can you save the list for me in my grocery list';
    assert.deepEqual(groceryFollowUp(request), { kind: 'save' });
    assert.equal(admitChloeAudio(request, { active: true }), true);
    assert.deepEqual(groceryFollowUp('Put these ingredients on my shopping list.'), { kind: 'save' });
    assert.equal(groceryFollowUp('save it'), null);
    assert.equal(groceryFollowUp('Please do not save the list'), null);
  });

  it('routes spoken Ndolé and create-list requests to measured groceries', async () => {
    const request = 'Can you make me a grocery list for Ndolé for four?';
    assert.deepEqual(namedGroceryRequest(request), { dish: 'Ndolé', servings: 4 });
    assert.equal(admitChloeAudio(request, { active: true }), true);
    assert.equal(chloeRecipeRequest('Can you help me make Ndolé?'), 'Ndolé');
    assert.equal(resolveCookDish(chloeRecipeRequest('Help me make Ndolé')).recipeId, 'ndole');
    for (const command of ['Make me a grocery list', 'Build a shopping list for me', 'Add what I need to my grocery list']) {
      assert.deepEqual(groceryFollowUp(command), { kind: 'save' });
      assert.equal(namedGroceryRequest(command), null);
    }
    const recipe = recipes.find(item => item.id === 'ndole');
    const review = pantryReadiness(recipe, [], { servings: 4, assumeStaples: false });
    const saved = new Map();
    const list = await saveMeasuredGroceryList({ recipe, review, id: 'guest-ndole', save: async value => saved.set(value.id, value) });
    assert.deepEqual(saved.get('guest-ndole'), list);
    assert.ok(list.items.some(item => /groundnuts/i.test(item.name)));
    assert.ok(list.items.every(item => !/cooking liquid|peanut butter/i.test(item.name)));
  });

  it('saves a reopenable, dated snapshot of measured shortages from the written Egusi card', async () => {
    const recipe = recipes.find(item => item.id === 'egusi');
    const ingredient = recipe.ingredients.find(item => /ground egusi/i.test(item.name));
    const pantry = [{ name: ingredient.name, amount: ingredient.amount, unit: ingredient.unit }];
    const review = pantryReadiness(recipe, pantry, { assumeStaples: false });
    const results = new Map();
    const date = new Date('2026-11-21T18:00:00Z');
    const list = await saveMeasuredGroceryList({ recipe, review, id: 'guest-egusi', now: date, save: async value => results.set(value.id, value) });
    assert.deepEqual(results.get('guest-egusi'), list);
    assert.equal(list.title, `Egusi Soup for ${recipe.servings}`);
    assert.equal(list.savedAt, date.toISOString());
    assert.ok(list.items.length > 0);
    assert.equal(list.items.some(item => item.name === ingredient.name), false);
    assert.deepEqual(list.items.map(item => item.name), review.missing.map(item => item.name));
  });

  it('reads the pending soup amounts and admits a spoken decision without a wake word', () => {
    const options = { active: true, spoken: 'Which store would you like to use? I can help you find one.', hasPendingConfirm: true, hasPendingGrocery: true };
    for (const request of ['Can you say the least?', 'Can you say the list?', 'Read the list', 'Okay, read the list', 'Can you read back the grocery list?', 'What’s on my list?']) {
      assert.equal(groceryReadbackIntent(request), 'all', request);
      assert.equal(admitChloeAudio(request, options), true, request);
      assert.equal(pendingConfirmIntent(request), '');
    }
    const preview = { title: 'Butternut squash soup', missing: ['900 g butternut squash', '750 ml vegetable broth', '0.125 tsp ground nutmeg'], pantryEmpty: true, unknown: 1 };
    const reading = groceryReadback(preview);
    for (const item of preview.missing) assert.ok(reading.includes(item), item);
    assert.match(reading, /Check 1 uncertain pantry item separately/);
    assert.match(reading, /Should I save this list\?$/);
    for (const answer of ['Yeah', 'Okay', 'Yes, save it', 'Please go ahead and add the missing ingredients', 'No thanks']) {
      assert.equal(admitChloeAudio(answer, options), true, answer);
      assert.equal(pendingConfirmIntent(answer), answer === 'No thanks' ? 'no' : 'yes', answer);
    }
    for (const answer of ['Okay, read the list', 'Yes, but no onions', 'No onions', 'Sure, how much?']) {
      assert.equal(pendingConfirmIntent(answer), '', answer);
    }
    assert.equal(admitChloeAudio('Yeah', { ...options, hasPendingConfirm: false }), false);
  });

  it('keeps the audit’s vegetable soup separate from a stale squash recipe and accepts hands-free turns', () => {
    assert.equal(ingredientQuestion('What do I need to make this soup?'), true);
    assert.equal(soupContextConflict('I recommend vegetable soup tomorrow.', 'Butternut squash soup'), true);
    assert.equal(soupContextConflict('I recommend vegetable soup tomorrow.', 'Garden Vegetable Soup'), false);
    assert.deepEqual(groceryFollowUp('Make a list and save it.'), { kind: 'save' });
    assert.deepEqual(groceryFollowUp('Can you make a list for me and save in my grocery list?'), { kind: 'save' });
    const read = "Can you read out the list to me? I’m driving.";
    assert.equal(drivingIntent(read), 'driving');
    assert.equal(groceryReadbackIntent(read), 'all');
    assert.equal(groceryReadbackIntent('Repeat the last three.'), 'last-three');
    assert.equal(admitChloeAudio('Repeat the last three.', { active: true, hasPendingGrocery: true }), true);
    assert.equal(drivingIntent('We’ll finish when I park.'), 'driving');
    assert.equal(drivingIntent('I’m parked.'), 'parked');
    const spoken = groceryReadback({ title: 'Vegetable soup', missing: ['2 carrots'], saved: true });
    assert.match(spoken, /2 carrots/);
    assert.doesNotMatch(spoken, /Should I save/);
  });

  it('distinguishes store selection from a request to see delivery choices', () => {
    assert.equal(retailerRequest('Can you add them to my cart on Instacart?'), 'instacart');
    assert.equal(retailerRequest('Open DoorDash please'), 'doordash');
    assert.equal(retailerRequest('Can you find online delivery?'), 'choose');
    assert.equal(retailerRequest('I like Kroger tomatoes'), '');
  });
});
