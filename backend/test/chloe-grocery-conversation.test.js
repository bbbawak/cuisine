import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { resolveCookDish } from '../../shared/world.js';
import { ingredientQuestion, namedIngredientRequest, retailerRequest, selectedDishName } from '../../shared/chloe-grocery-intent.js';
import { admitChloeAudio, groceryFollowUp } from '../../shared/chloe-voice-gate.js';
import { pantryReadiness } from '../../shared/pantry-match.js';
import { saveMeasuredGroceryList } from '../../shared/grocery-merge.js';

describe('Chloe grocery requests from conversation', () => {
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

  it('distinguishes store selection from a request to see delivery choices', () => {
    assert.equal(retailerRequest('Can you add them to my cart on Instacart?'), 'instacart');
    assert.equal(retailerRequest('Open DoorDash please'), 'doordash');
    assert.equal(retailerRequest('Can you find online delivery?'), 'choose');
    assert.equal(retailerRequest('I like Kroger tomatoes'), '');
  });
});
