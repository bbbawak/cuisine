import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { fitsDiet, verifiedDietLabels } from '../../shared/recipe-filters.js';
import { searchCatalog } from '../catalog-search.js';

const make = (names, extra = {}) => ({ id: 'x', title: 'Test dish', diet: [], steps: ['Cook the food over medium heat for 10 minutes until done.'], ingredients: names.map((name) => ({ name, amount: '1', unit: 'cup' })), ...extra });

describe('allergen and exclusion diets follow the written ingredients', () => {
  it('does not trust a diet label over a named allergen', () => {
    assert.equal(fitsDiet(make(['rice', 'peanut butter'], { diet: ['Nut-Free'] }), 'nut-free'), false);
    assert.equal(fitsDiet(make(['rice', 'ground peanuts'], { diet: ['Peanut-Free'] }), 'peanut-free'), false);
    assert.equal(fitsDiet(make(['pasta', 'Pecorino Romano', 'egg yolk'], { diet: ['Dairy-Free'] }), 'dairy-free'), false);
    assert.equal(fitsDiet(make(['pasta', 'egg yolk'], { diet: ['Egg-Free'] }), 'egg-free'), false);
    assert.equal(fitsDiet(make(['rice', 'shrimp paste'], { diet: ['Shellfish-Free'] }), 'shellfish-free'), false);
    assert.equal(fitsDiet(make(['noodles', 'soy sauce'], { diet: ['Soy-Free'] }), 'soy-free'), false);
    assert.equal(fitsDiet(make(['bread', 'tahini'], { diet: ['Sesame-Free'] }), 'sesame-free'), false);
    assert.equal(fitsDiet(make(['rice', 'chicken'], { diet: ['Pescatarian'] }), 'pescatarian'), false);
  });
  it('keeps a recipe that has none of the allergen, including plant versions and look-alike words', () => {
    assert.equal(fitsDiet(make(['rice', 'coconut milk', 'nutmeg']), 'dairy-free'), true);
    assert.equal(fitsDiet(make(['rice', 'nutmeg', 'butternut squash', 'coconut milk']), 'nut-free'), true);
    assert.equal(fitsDiet(make(['rice', 'eggplant', 'tofu']), 'egg-free'), true);
    assert.equal(fitsDiet(make(['rice', 'vegan mozzarella cheese']), 'dairy-free'), true);
    assert.equal(fitsDiet(make(['rice', 'salmon', 'lemon']), 'pescatarian'), true);
  });
  it('reads allergens in the method as well as the ingredient list', () => {
    assert.equal(fitsDiet(make(['rice'], { steps: ['Top with crushed peanuts before serving.'] }), 'peanut-free'), false);
  });
  it('never returns Pad Thai for a nut-free search and says why another dish is shown', () => {
    for (const q of ['nut free pad thai', 'peanut-free pad thai']) {
      const found = searchCatalog(recipes, { q });
      assert.equal(found.recipes.some((recipe) => /^pad thai/i.test(recipe.title)), false, q);
      assert.ok(found.notice, `${q} needs a notice when the asked dish is left out`);
      for (const recipe of found.recipes) assert.equal(fitsDiet(recipe, 'peanut-free'), true, `${q}: ${recipe.title}`);
    }
  });
  it('does not return a stored recipe with dairy or egg for dairy-free and egg-free searches', () => {
    for (const recipe of searchCatalog(recipes, { q: 'dairy free carbonara' }).recipes) assert.equal(fitsDiet(recipe, 'dairy-free'), true, recipe.title);
    for (const recipe of searchCatalog(recipes, { q: 'egg free fried rice' }).recipes) assert.equal(fitsDiet(recipe, 'egg-free'), true, recipe.title);
  });
  it('shows a diet label only when the written recipe agrees with it', () => {
    const padThai = make(['rice noodles', 'peanut butter', 'tamarind'], { diet: ['Nut-Free', 'Vegan'] });
    assert.deepEqual(verifiedDietLabels(padThai), ['Vegan']);
    const risotto = make(['rice', 'chicken broth', 'Parmesan cheese'], { diet: ['Vegetarian', 'Gluten-Free'] });
    assert.deepEqual(verifiedDietLabels(risotto), ['Gluten-Free']);
    assert.deepEqual(verifiedDietLabels(make(['rice', 'beans'], { diet: ['Vegan', 'Halal'] })), ['Vegan', 'Halal']);
    assert.deepEqual(verifiedDietLabels(make(['rice'])), []);
  });
});
