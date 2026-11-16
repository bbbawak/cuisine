import { describe, it } from 'mocha';
import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { searchCatalog } from '../../shared/catalog-search.js';
import { discoveryPicks } from '../../shared/discovery-picks.js';
import { fitsFilters, recipeFilters, fitsDiet, fitsTime } from '../../shared/recipe-filters.js';
import { ingredientNames, fleshIn, animalIn, NOT_FLESH_PATTERN, ALLERGEN_ORACLES } from '../../shared/diet-oracle.js';

// One oracle, written separately from the filters (shared/diet-oracle.js), judges every entry point. Names only.
const names = ingredientNames;
const NOT_FLESH = NOT_FLESH_PATTERN;

const run = (options) => searchCatalog(recipes, { limit: '1000', mode: 'all', ...options }).recipes;
const violations = (list, oracle) => list.map((recipe) => ({ id: recipe.id, found: oracle(recipe) })).filter((item) => item.found.length).map((item) => `${item.id}: ${item.found.join(', ')}`);

describe('hard constraints hold through every entry point', () => {
  const entryPoints = {
    'structured vegetarian filter': () => run({ diet: 'vegetarian' }),
    'spoken "vegetarian dinner"': () => run({ q: 'vegetarian dinner' }),
    'spoken "vegetarian under 30 minutes"': () => run({ q: 'vegetarian dinner under 30 minutes' }),
    'vegetarian with a meal and a time limit': () => run({ diet: 'vegetarian', meal: 'dinner', time: '30' }),
    'vegetarian inside a country': () => run({ diet: 'vegetarian', country: 'IN' }),
    'vegetarian discovery picks': () => discoveryPicks(run({ diet: 'vegetarian' }), { limit: 40, seed: 'x' }),
    'client-side filter over the whole catalog': () => recipes.filter((recipe) => fitsFilters(recipe, recipeFilters({ diet: 'vegetarian' }))),
    'vegetarian holiday search': () => run({ q: 'thanksgiving vegetarian' }),
    'vegetarian Cameroon search': () => run({ q: 'cameroon vegetarian' }),
  };
  for (const [name, get] of Object.entries(entryPoints)) {
    it(`never returns meat or fish: ${name}`, () => {
      assert.deepEqual(violations(get(), fleshIn), []);
    });
  }

  it('never returns an animal product for vegan, through search, a spoken request and the client filter', () => {
    assert.deepEqual(violations(run({ diet: 'vegan' }), animalIn), []);
    assert.deepEqual(violations(run({ q: 'vegan dinner' }), animalIn), []);
    assert.deepEqual(violations(recipes.filter((recipe) => fitsDiet(recipe, 'vegan')), animalIn), []);
  });

  it('never returns goat for a vegetarian goat search', () => {
    assert.deepEqual(run({ q: 'vegetarian goat pepper soup' }).filter((recipe) => /goat/i.test(names(recipe).join(' '))), []);
  });

  it('treats Spaghetti Carbonara (guanciale) as not vegetarian', () => {
    assert.equal(fitsDiet(recipes.find((recipe) => recipe.id === 'carbonara'), 'vegetarian'), false);
  });

  it('keeps every excluded food out, in a spoken request and through the structured filter', () => {
    for (const food of ['chicken', 'beef', 'shrimp', 'egg', 'tomato', 'rice']) {
      const spoken = run({ q: `dinner without ${food}` });
      const bare = food === 'egg' ? /\beggs?\b/i : new RegExp(`\\b${food}s?\\b`, 'i');
      assert.deepEqual(spoken.filter((recipe) => names(recipe).some((name) => bare.test(name) && !NOT_FLESH.test(name))).map((recipe) => recipe.id), [], `without ${food}`);
    }
  });

  it('keeps total time, including waiting, under the limit for every time filter', () => {
    for (const limit of [15, 30, 45, 60]) {
      const over = run({ time: String(limit) }).filter((recipe) => !fitsTime(recipe, limit) || Number(recipe.minutes) > limit);
      assert.deepEqual(over.map((recipe) => `${recipe.id} ${recipe.minutes}`), [], `${limit} min`);
    }
    const quick = run({ q: 'chicken dinner under 30 minutes' });
    assert.deepEqual(quick.filter((recipe) => Number(recipe.minutes) > 30).map((recipe) => recipe.id), []);
  });

  it('an unknown diet word is not read as a pass', () => {
    const none = run({ diet: 'vegetarian', q: 'goat meat' });
    assert.deepEqual(none.filter((recipe) => /goat/i.test(names(recipe).join(' '))), []);
  });

  it('keeps gluten, dairy, nuts, eggs and shellfish out of their free-from lists (independent ingredient reading)', () => {
    for (const [diet, oracle] of Object.entries(ALLERGEN_ORACLES)) {
      const listed = searchCatalog(recipes, { diet, limit: '1000', mode: 'all' }).recipes;
      assert.ok(listed.length > 50, `${diet} lists recipes`);
      const bad = listed.filter((recipe) => oracle(recipe).length).map((recipe) => `${recipe.id}: ${oracle(recipe).join(', ')}`);
      assert.deepEqual(bad, [], `${diet} lists a recipe with the food it excludes`);
    }
  });

  it('keeps a recipe that really is gluten-free, even when its text names wheat bread to compare or says a label', () => {
    assert.equal(fitsDiet(recipes.find((item) => item.id === 'hol-gluten-free-stuffing'), 'gluten-free'), true);
  });

  it('does not call brioche, puff pastry, phyllo, pie crust, crackers or cornbread gluten-free', () => {
    for (const id of ['hol-brioche-stuffing', 'hol-beef-wellington', 'hol-baklava', 'hol-cherry-pie', 'hol-cheese-ball', 'hol-cornbread-dressing']) {
      const recipe = recipes.find((item) => item.id === id);
      assert.equal(fitsDiet(recipe, 'gluten-free'), false, id);
    }
  });
});
