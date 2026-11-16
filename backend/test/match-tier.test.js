import { describe, it } from 'mocha';
import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { searchCatalog } from '../../shared/catalog-search.js';
import { askedWords, matchTier, groupByTier } from '../../shared/match-tier.js';

const find = (q) => searchCatalog(recipes, { q, limit: '40', mode: 'all' }).recipes;

describe('exact, related and broader tiers', () => {
  it('reads only the food words of an unfinished sentence', () => {
    assert.deepEqual(askedWords('pepper with goat meat and').sort(), ['goat', 'meat', 'pepper']);
  });

  it('keeps three goat preparations distinct and says how close each one is', () => {
    const tiers = Object.fromEntries(find('pepper with goat meat and').map((recipe) => [recipe.id, matchTier(recipe, 'pepper with goat meat and')]));
    assert.equal(tiers['peppered-goat-meat'], 'exact');
    assert.equal(tiers['goat-pepper-soup'], 'exact');
    assert.equal(tiers['curry-goat'], 'related');
    const groups = groupByTier(find('pepper with goat meat and'), 'pepper with goat meat and');
    assert.deepEqual(groups.map((group) => group.tier), ['exact', 'related']);
    assert.ok(groups[0].title && groups[1].note);
  });

  it('never shows headings when everything is in one tier, and never loses or repeats a recipe', () => {
    for (const q of ['jollof', 'goat', 'okra', 'tomato rice', 'chicken', 'ndole', 'pasta', 'beans plantain', 'egg']) {
      const list = find(q);
      const groups = groupByTier(list, q);
      assert.equal(groups.flatMap((group) => group.recipes).length, list.length, q);
      assert.equal(new Set(groups.flatMap((group) => group.recipes.map((recipe) => recipe.id))).size, list.length, q);
      if (groups.length === 1) assert.equal(groups[0].tier, '', q);
      const order = ['exact', 'related', 'broader'];
      const seen = groups.map((group) => order.indexOf(group.tier)).filter((index) => index >= 0);
      assert.deepEqual(seen, [...seen].sort(), `${q} tiers are in a fixed order`);
    }
  });

  it('keeps the incoming order inside a tier, so ranking is not rewritten', () => {
    const list = find('okra');
    for (const group of groupByTier(list, 'okra')) {
      const positions = group.recipes.map((recipe) => list.indexOf(recipe));
      assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
    }
  });
});
