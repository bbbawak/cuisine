import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { isSideOrSweet, mealsForRequest, searchCatalog } from '../../shared/catalog-search.js';
import { fitsTime } from '../../shared/recipe-filters.js';
import { apiOriginFallbacks, catalogFromWritten, preferredApiOrigin } from '../../shared/search-access.js';

describe('search keeps working', () => {
  it('uses the same loopback address as the page', () => {
    assert.equal(preferredApiOrigin('127.0.0.1', 'http://localhost:5556'), 'http://127.0.0.1:5556');
    assert.equal(preferredApiOrigin('localhost', 'http://127.0.0.1:5556'), 'http://localhost:5556');
    assert.equal(preferredApiOrigin('chefbuddy-gamma.vercel.app', 'https://chefbuddy-gamma.vercel.app'), 'https://chefbuddy-gamma.vercel.app');
  });

  it('tries the other loopback address when the first one is unreachable', () => {
    assert.deepEqual(apiOriginFallbacks('127.0.0.1', 'http://localhost:5556'), ['http://127.0.0.1:5556', 'http://localhost:5556']);
    assert.deepEqual(apiOriginFallbacks('localhost', 'http://localhost:5556/'), ['http://localhost:5556', 'http://127.0.0.1:5556']);
    assert.deepEqual(apiOriginFallbacks('chefbuddy-gamma.vercel.app', 'https://chefbuddy-gamma.vercel.app'), ['https://chefbuddy-gamma.vercel.app']);
  });

  it('returns Jollof Rice from the written catalog when the API is down', () => {
    const page = catalogFromWritten(recipes, { q: 'Jollof' }, 0, 12, searchCatalog);
    assert.equal(page.version, 2);
    assert.equal(page.writtenCatalog, true);
    assert.equal(page.recipes[0].id, 'jollof');
    assert.equal(page.recipes[0].title, 'Jollof Rice');
    assert.ok(page.recipes[0].ingredients.length >= 7);
    assert.ok(page.recipes[0].steps.length >= 5);
  });

  it('still applies a meal filter on the written catalog', () => {
    const page = catalogFromWritten(recipes, { q: 'Jollof', meal: 'breakfast' }, 0, 12, searchCatalog);
    assert.equal(page.recipes.some((recipe) => recipe.id === 'jollof'), false);
  });

  it('keeps Breakfast and the 15 minute total limit together in the built-in catalog', () => {
    const options = { meal: 'breakfast', time: 15 };
    const first = catalogFromWritten(recipes, options, 0, 3, searchCatalog);
    const second = catalogFromWritten(recipes, options, 1, 3, searchCatalog);
    const matches = [...first.recipes, ...second.recipes];
    const all = searchCatalog(recipes, options);
    assert.ok(first.total >= 6);
    assert.ok(all.recipes.some(recipe => recipe.title === 'Greek Yogurt Bowl'));
    assert.ok(matches.every(recipe => recipe.meals.includes('breakfast') && fitsTime(recipe, 15)));
    assert.ok(all.recipes.every(recipe => recipe.meals.includes('breakfast') && fitsTime(recipe, 15)));
    assert.equal(new Set(matches.map(recipe => recipe.id)).size, matches.length);
    assert.equal(first.hasMore, true);
  });

  it('answers a dinner request with meals, not desserts', () => {
    const page = mealsForRequest(recipes, 'Find me dinner');
    assert.equal(page.meal, 'dinner');
    assert.ok(page.recipes.length > 0);
    assert.equal(page.recipes.some((recipe) => isSideOrSweet(recipe.title)), false);
    assert.equal(page.recipes.some((recipe) => /apple pie|baklava/i.test(recipe.title)), false);
    assert.ok(page.recipes.every((recipe) => (recipe.meals || []).includes('dinner')));
  });

  it('does not invent a recipe that is not in the written catalog', () => {
    const page = catalogFromWritten(recipes, { q: 'imaginary crystal stew' }, 0, 12, searchCatalog);
    assert.equal(page.recipes.length, 0);
    assert.equal(page.writtenCatalog, true);
  });
});
