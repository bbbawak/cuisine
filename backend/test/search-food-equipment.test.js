import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { searchCatalog } from '../../shared/catalog-search.js';

describe('dish food terms versus equipment', () => {
  it('does not identify an egg tart from eggs and a tart pan', () => {
    const found = searchCatalog(recipes, { q: 'Egg tart recipe' });
    assert.equal(found.recipes.some(recipe => recipe.id === 'quiche'), false);
    assert.equal(found.total, 0);
  });
  it('uses the food name rather than its pan when matching multiword dishes', () => {
    const common = { minutes: 40, servings: 2, cuisine: 'Household', ingredients: [{ name: 'Eggs', amount: '2', unit: 'piece' }], steps: ['Bake until set for 20 minutes.'], equipment: ['Tart pan', 'Oven'] };
    const found = searchCatalog([{ ...common, id: 'quiche-test', title: 'Custard Quiche' }, { ...common, id: 'tart-test', title: 'Egg Tart' }], { q: 'egg tart' });
    assert.deepEqual(found.recipes.map(recipe => recipe.id), ['tart-test']);
  });
  it('preserves ingredient search and explicit equipment exclusion', () => {
    assert.ok(searchCatalog(recipes, { q: 'tomato rice recipe' }).recipes.some(recipe => recipe.id === 'jollof'));
    assert.ok(searchCatalog(recipes, { q: 'black bean recipes' }).recipes.some(recipe => recipe.id === 'tacos'));
    const found = searchCatalog(recipes, { q: 'chicken without an oven' });
    assert.ok(found.recipes.length);
    assert.ok(found.recipes.every(recipe => !/oven|bake|roast|broil/i.test([...(recipe.equipment || []), ...recipe.steps].join(' '))));
  });
});
