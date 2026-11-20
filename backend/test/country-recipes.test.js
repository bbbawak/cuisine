import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { withCountryRecipes, recipeCountry } from '../../shared/country-recipes.js';
import { searchCatalog } from '../../shared/catalog-search.js';

const jollof = {
  name: 'Jollof',
  aliases: ['Jollof rice'],
  recipes: recipes.filter((recipe) => recipe.id === 'jollof'),
  regional: [
    { code: 'NG', name: 'Nigeria', recipeIds: ['jollof'] },
    { code: 'CM', name: 'Cameroon', recipeIds: [] },
    { code: 'GH', name: 'Ghana', recipeIds: [] },
  ],
};
const egusi = {
  name: 'Egusi soup',
  aliases: ['Egusi'],
  recipes: recipes.filter((recipe) => recipe.id === 'egusi'),
  regional: [
    { code: 'NG', name: 'Nigeria', recipeIds: ['egusi'] },
    { code: 'CM', name: 'Cameroon', recipeIds: [] },
  ],
};

describe('country recipes', () => {
  it('puts Cameroon jollof on Cameroon and leaves the Nigerian recipe on Nigeria', () => {
    const page = withCountryRecipes(jollof, recipes);
    const cameroon = page.regional.find((item) => item.name === 'Cameroon');
    const nigeria = page.regional.find((item) => item.name === 'Nigeria');
    assert.deepEqual(cameroon.recipeIds, ['jollof-cm']);
    assert.deepEqual(nigeria.recipeIds, ['jollof']);
    const written = page.recipes.find((recipe) => recipe.id === 'jollof-cm');
    assert.equal(recipeCountry(written), 'Cameroon');
    assert.equal(written.source, 'catalog');
    assert.equal(written.aiAssisted, false);
    for (const name of ['Rice', 'Tomato paste', 'Red pepper']) {
      assert.ok(written.ingredients.some((item) => item.name === name && item.amount));
    }
    // The liquid is a named broth, never a bare "Stock" that reads like stockfish or a cube.
    assert.ok(written.ingredients.some((item) => /broth/i.test(item.name) && item.amount));
    assert.match(written.steps.join(' '), /medium|low|heat/i);
    assert.equal(page.regional.find((item) => item.name === 'Ghana').recipeIds.length, 0);
  });

  it('does not use the Nigerian egusi soup as the Cameroon recipe', () => {
    const page = withCountryRecipes(egusi, recipes);
    assert.deepEqual(page.regional.find((item) => item.name === 'Cameroon').recipeIds, ['egusi-cm']);
    assert.deepEqual(page.regional.find((item) => item.name === 'Nigeria').recipeIds, ['egusi']);
    const written = page.recipes.find((recipe) => recipe.id === 'egusi-cm');
    assert.ok(written.ingredients.some((item) => /egusi/i.test(item.name) && item.amount));
    assert.ok(written.ingredients.some((item) => item.name === 'Palm oil'));
    assert.equal(written.ingredients.some((item) => item.name === 'Spinach'), false);
  });

  it('search still understands the Cameroon names and the old misspellings', () => {
    assert.equal(searchCatalog(recipes, { q: 'cameroon jollof' }).recipes[0].id, 'jollof-cm');
    assert.equal(searchCatalog(recipes, { q: 'cameroon egusi' }).recipes[0].id, 'egusi-cm');
    assert.equal(searchCatalog(recipes, { q: 'cornchaff' }).recipes.some((recipe) => recipe.id === 'cornchaff'), true);
    assert.equal(searchCatalog(recipes, { q: 'cinrnchaff' }).recipes.some((recipe) => recipe.id === 'cornchaff'), true);
    const breakfast = searchCatalog(recipes, { q: 'breakfast under 10muns' });
    assert.ok(breakfast.recipes.length >= 1);
    assert.ok(breakfast.recipes.every((recipe) => recipe.minutes <= 10 && (recipe.meals || []).includes('breakfast')));
  });
});
