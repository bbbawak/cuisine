import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { recipes } from '../data.js';
import { searchCatalog } from '../../shared/catalog-search.js';
import { verifiedCreators, verifiedCreator } from '../../shared/verified-creators.js';

describe('thanksgiving inspiration', () => {
  it('opens a smaller turkey, oven-free sides, and Cameroon dishes instead of an empty search', () => {
    const turkey = searchCatalog(recipes, { q: 'small turkey for four' });
    assert.ok(turkey.recipes.some((recipe) => recipe.id === 'hol-turkey-legs'));
    assert.equal(turkey.recipes.some((recipe) => recipe.id === 'hol-roast-turkey'), false);
    assert.match(turkey.notice, /4/);

    const sides = searchCatalog(recipes, { q: 'no oven sides' });
    assert.ok(sides.recipes.length > 0);
    assert.equal(sides.inspiration, 'thanksgiving');
    assert.equal(sides.recipes.some((recipe) => /oven|roast|bake/i.test(`${recipe.title} ${(recipe.steps || []).join(' ')} ${(recipe.equipment || []).join(' ')}`)), false);

    const cameroon = searchCatalog(recipes, { q: 'Cameroonian holiday dishes' });
    for (const id of ['koki', 'eru', 'ndole']) assert.ok(cameroon.recipes.some((recipe) => recipe.id === id), id);
    assert.equal(cameroon.recipes.some((recipe) => recipe.id === 'jollof'), false);
    assert.match(cameroon.notice, /Cameroon/);

    const missing = searchCatalog(recipes, { q: 'thanksgiving persimmon salad' });
    assert.equal(missing.recipes.length, 0);
    assert.equal(missing.plan.fallback.kind, 'generate');
    assert.equal(missing.plan.fallback.kitchenTested, false);
    assert.match(missing.notice, /No stored Thanksgiving recipe meets every constraint|not a thanksgiving menu/);
  });

  it('keeps the verified-creator list empty until a person is actually reviewed', () => {
    assert.deepEqual(verifiedCreators, []);
    assert.equal(verifiedCreator('anyone'), null);
  });
});
