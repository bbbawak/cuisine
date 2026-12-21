import assert from 'node:assert/strict';
import { atlasContinent } from '../../shared/food-atlas.js';
import { dishRecords } from '../../shared/world.js';
import { americasMealRecipes } from '../americas-meal-recipes.js';

const COUNTRIES = ['Colombia', 'Peru', 'Puerto Rico', 'United States', 'Argentina', 'Brazil', 'Cuba', 'Haiti', 'Mexico', 'Antigua and Barbuda', 'Bahamas', 'Barbados', 'Belize', 'Bolivia', 'Canada', 'Chile', 'Costa Rica', 'Dominica', 'Dominican Republic', 'Ecuador', 'El Salvador', 'Grenada', 'Guatemala', 'Guyana', 'Honduras', 'Jamaica', 'Nicaragua', 'Panama', 'Paraguay', 'Saint Kitts and Nevis', 'Saint Lucia', 'Saint Vincent and the Grenadines', 'Suriname', 'Trinidad and Tobago', 'Uruguay', 'Venezuela', 'Guadeloupe'];

describe('Americas meals', () => {
  it('indexes at least 15 dishes for each listed country', () => {
    const page = atlasContinent('Americas');
    const short = COUNTRIES.flatMap((name) => {
      const row = page.countries.find((country) => country.name === name);
      return !row || row.dishes < 15 ? [`${name} ${row?.dishes ?? 'missing'}`] : [];
    });
    assert.deepEqual(short, []);
  });

  it('gives every new Americas dish a recipe and keeps dish ids unique', () => {
    const ids = dishRecords().map((dish) => dish.id);
    const dup = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
    assert.deepEqual(dup, []);
    const recipes = new Set(americasMealRecipes.map((recipe) => recipe.id));
    assert.equal(recipes.size, americasMealRecipes.length);
    const page = atlasContinent('Americas');
    const missing = [];
    for (const name of COUNTRIES) {
      const country = page.countries.find((row) => row.name === name);
      for (const dish of dishRecords().filter((item) => item.countryCodes.includes(country.code))) {
        if (!dish.recipeId) missing.push(`${name}: ${dish.name}`);
        else if (dish.recipeId.startsWith('am15-')) assert.ok(recipes.has(dish.recipeId), dish.name);
      }
    }
    assert.deepEqual(missing, [
      'Colombia: Arroz con pollo',
      'Colombia: Arepas',
      'Peru: Arroz con pollo',
      'Puerto Rico: Arroz con pollo',
      'Cuba: Arroz con pollo',
      'Costa Rica: Gallo pinto',
      'Nicaragua: Gallo pinto',
      'Venezuela: Arepas',
    ]);
  });
});
