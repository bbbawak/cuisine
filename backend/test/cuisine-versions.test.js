import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { searchCatalog } from '../catalog-search.js';
import { clearCuisineVersionCache, proposeCuisineVersions } from '../cuisine-versions.js';
import { acceptCuisineVersions, cuisineListGap, withCuisineVersions } from '../../shared/cuisine-versions.js';

describe('cuisine versions', () => {
  it('keeps a dish cooked in several countries and drops a one-country guess', () => {
    const versions = acceptCuisineVersions([
      { cuisine: 'Cameroonian', name: 'Cameroon okro soup', summary: 'Okra cooked with fish and greens.' },
      { cuisine: 'Nigerian', name: 'Nigeria okro soup', summary: 'Okra cooked with seafood.' },
      { cuisine: 'Nigerian', name: 'Another Nigeria okro soup', summary: 'Duplicate country.' },
      { cuisine: 'Ghanaian', name: 'Ghana okro soup', summary: 'Okra cooked in a light broth.' },
      { cuisine: 'Atlantis', name: 'Atlantis okro soup', summary: 'Invented.' },
      { cuisine: 'Senegalese', name: 'Traditional okro soup', summary: 'A traditional national dish.' },
    ], 'okro soup');
    assert.deepEqual(versions.map((version) => version.place), ['Cameroon', 'Nigeria', 'Ghana']);
    assert.equal(acceptCuisineVersions([{ cuisine: 'Nigerian', name: 'Nigeria okro soup', summary: 'Only one.' }], 'okro soup').length, 0);
  });

  it('lists cuisines for okro soup and keeps tomato rice on published recipes', () => {
    assert.equal(cuisineListGap('miso ramen', []), false);
    assert.equal(cuisineListGap('okro soup', []), true);
    assert.equal(cuisineListGap('pizza fries', []), false);
    assert.equal(cuisineListGap('loaded pizza fries', []), false);
    assert.equal(cuisineListGap('henryhey', []), false);
    assert.equal(cuisineListGap('okro soup', [{ title: 'Okro Soup', cuisine: 'Nigerian', source: 'generated' }]), true);
    const tomato = searchCatalog(recipes, { q: 'tomato rice' });
    assert.ok(tomato.recipes.some((recipe) => recipe.id === 'jollof'));
    assert.equal(cuisineListGap('tomato rice', tomato.recipes), false);
    assert.equal(cuisineListGap('jollof', []), false);
    assert.equal(cuisineListGap('sushi', []), false);
    assert.equal(cuisineListGap('salmon nigiri', [{ title: 'Salmon Nigiri Sushi', cuisine: 'Japanese', source: 'generated' }]), false);
    const okra = searchCatalog([{ id: 'okra-soup', title: 'Okra soup', cuisine: 'Cameroon', ingredients: [{ name: 'Okra' }], steps: ['Simmer the okra.'] }], { q: 'okro soup' });
    assert.equal(okra.recipes[0].id, 'okra-soup');
  });

  it('shows one card per country and attaches only that country’s recipe', () => {
    const family = withCuisineVersions(null, 'okro soup', [
      { cuisine: 'Cameroonian', name: 'Cameroon okro soup', summary: 'Fish and greens.' },
      { cuisine: 'Nigerian', name: 'Nigeria okro soup', summary: 'Seafood and palm oil.' },
    ], [{ id: 'ng', title: 'Okro Soup', cuisine: 'Nigerian', source: 'generated' }]);
    assert.deepEqual(family.members.map((member) => member.place), ['Cameroon', 'Nigeria']);
    assert.equal(family.members.find((member) => member.place === 'Nigeria').recipeId, 'ng');
    assert.equal(family.members.find((member) => member.place === 'Cameroon').recipeCount, 0);
    assert.match(family.summary, /not verified national standards/);
  });

  it('asks again when the model names only one country, then reuses the list', async () => {
    clearCuisineVersionCache();
    let calls = 0;
    const openai = { chat: { completions: { create: async () => { calls += 1; const versions = calls === 1 ? [{ cuisine: 'Nigerian', name: 'Nigeria okro soup', summary: 'One country.' }] : [{ cuisine: 'Cameroonian', name: 'Cameroon okro soup', summary: 'Fish.' }, { cuisine: 'Ghanaian', name: 'Ghana okro soup', summary: 'Light broth.' }]; return { choices: [{ message: { content: JSON.stringify({ versions }) } }] }; } } } };
    const first = await proposeCuisineVersions(openai, 'okro soup');
    const second = await proposeCuisineVersions(openai, 'Okro soup');
    assert.deepEqual(first.map((version) => version.place), ['Cameroon', 'Ghana']);
    assert.equal(second.length, 2);
    assert.equal(calls, 2);
  });
});