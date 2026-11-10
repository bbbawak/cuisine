import assert from 'node:assert/strict';
import { interpretCookingRequest, recipeHasFood } from '../../shared/cooking-intent.js';
import { searchCatalog } from '../../shared/catalog-search.js';
import { recipes } from '../data.js';

const byTitle = (title) => recipes.find((recipe) => recipe.title === title);
const make = (title, names) => ({ title, ingredients: names.map((name) => ({ name, amount: '1', unit: 'cup' })), steps: ['Cook over medium heat for 10 minutes, until done.'] });

describe('"without dairy" and "no shellfish" name groups of foods', () => {
  it('reads a food group through the same ingredient check the allergy filters use', () => {
    assert.equal(recipeHasFood(make('Quiche', ['Eggs', 'Cream', 'Gruyère']), 'dairy', true), true);
    assert.equal(recipeHasFood(make('Salad', ['Tomato', 'Olive oil', 'Coconut milk']), 'dairy', true), false);
    assert.equal(recipeHasFood(make('Chowder', ['Clams', 'Potato']), 'shellfish', true), true);
    assert.equal(recipeHasFood(make('Stew', ['Beef', 'Potato']), 'shellfish', true), false);
    assert.equal(recipeHasFood(make('Satay', ['Chicken', 'Peanut sauce']), 'peanuts', true), true);
    assert.equal(recipeHasFood(make('Bread', ['Wheat flour', 'Water']), 'gluten', true), true);
  });

  it('keeps a named ingredient working as before', () => {
    assert.equal(recipeHasFood(make('Rice', ['Rice', 'Onion']), 'onion', true), true);
    assert.equal(recipeHasFood(make('Rice', ['Rice', 'Onion']), 'garlic', true), false);
  });

  it('leaves the dishes that contain the group out of a place search', () => {
    const asked = interpretCookingRequest('French dishes without dairy');
    assert.deepEqual(asked.excluded, ['dairy']);
    const found = searchCatalog(recipes, { q: 'French dishes without dairy', limit: 30 });
    assert.ok(found.recipes.length > 0);
    for (const recipe of found.recipes) assert.equal(recipeHasFood(recipe, 'dairy', true), false, `${recipe.title} holds dairy`);
    assert.ok(!found.recipes.some((recipe) => /quiche|cr[eê]pe/i.test(recipe.title)));
  });

  it('leaves no built-in clam chowder for "no shellfish"', () => {
    const chowder = byTitle('New England Clam Chowder');
    assert.ok(chowder, 'the catalog holds New England Clam Chowder');
    assert.equal(recipeHasFood(chowder, 'shellfish', true), true);
  });
});
