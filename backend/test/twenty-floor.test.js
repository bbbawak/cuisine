import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { matchCountry } from '../../shared/world.js';
import { countryOf } from '../../shared/cuisine.js';

function place(recipe) {
  return matchCountry(recipe.country)?.name || matchCountry(countryOf(recipe.cuisine))?.name || matchCountry(recipe.cuisine)?.name || '';
}

function counts(list, key) {
  const map = new Map();
  for (const recipe of list) {
    const name = key(recipe);
    if (!name) continue;
    map.set(name, (map.get(name) || 0) + 1);
  }
  return map;
}

describe('twenty recipe floor', () => {
  const added = recipes.filter((recipe) => String(recipe.id).startsWith('n20-'));
  const before = recipes.filter((recipe) => !String(recipe.id).startsWith('n20-'));

  it('gives every country at least 20 recipes, and 20 more when it already had more', () => {
    const earlier = counts(before, place);
    const later = counts(recipes, place);
    const short = [];
    for (const [name, had] of earlier) {
      const target = had < 20 ? 20 : had > 20 ? had + 20 : had;
      if ((later.get(name) || 0) < target) short.push(`${name} had ${had}, now ${later.get(name) || 0}`);
    }
    assert.deepEqual(short, []);
  });

  it('gives every cuisine group at least 20 recipes, and 20 more when it already had more', () => {
    const group = (recipe) => countryOf(recipe.cuisine);
    const earlier = counts(before, group);
    const later = counts(recipes, group);
    const short = [];
    for (const [name, had] of earlier) {
      const target = had < 20 ? 20 : had > 20 ? had + 20 : had;
      if ((later.get(name) || 0) < target) short.push(`${name} had ${had}, now ${later.get(name) || 0}`);
    }
    for (const [name, now] of later) {
      if (now < 20) short.push(`${name} now ${now}`);
    }
    assert.deepEqual(short, []);
    assert.ok(added.length >= 20);
  });

  it('keeps the new meals as home versions with a not-kitchen-tested note', () => {
    assert.ok(added.length > 0);
    for (const recipe of added) {
      assert.match(recipe.description, /Not kitchen-tested/);
      assert.ok(recipe.ingredients.length >= 2);
      assert.ok(recipe.steps.length >= 2);
    }
  });
});
