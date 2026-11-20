import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { matchCountry } from '../../shared/world.js';
import { countryOf } from '../../shared/cuisine.js';

const SIXTY = new Set(['Italy', 'China', 'France', 'United Kingdom']);
const VOLUME = /cup|tbsp|tablespoon|tsp|teaspoon/i;
const METRIC = /^(g|kg|gram|grams|ml|l|liter|liters|litre|litres)$/i;

function place(recipe) {
  return matchCountry(recipe.country)?.name || matchCountry(countryOf(recipe.cuisine))?.name || matchCountry(recipe.cuisine)?.name || '';
}

describe('written recipe floors', () => {
  it('keeps 60 written recipes for Italy, China, France, and the United Kingdom, and 49 for every other country already in the catalog', () => {
    const counts = new Map();
    for (const recipe of recipes) {
      const name = place(recipe);
      if (!name) continue;
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    for (const [name, count] of counts) {
      const floor = SIXTY.has(name) ? 60 : 49;
      assert.ok(count >= floor, `${name} has ${count}, and the floor is ${floor}`);
    }
    for (const name of SIXTY) assert.ok(counts.get(name) >= 60, name);
  });

  it('gives every gram or millilitre recipe a cup, tablespoon, or teaspoon as well', () => {
    const metricOnly = recipes.filter((recipe) => {
      const units = (recipe.ingredients || []).map((item) => String(item.unit || ''));
      return units.some((unit) => METRIC.test(unit)) && !units.some((unit) => VOLUME.test(unit));
    });
    assert.deepEqual(metricOnly.map((recipe) => recipe.id), []);
  });
});
