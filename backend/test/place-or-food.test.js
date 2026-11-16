import { describe, it } from 'mocha';
import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { searchCatalog } from '../../shared/catalog-search.js';
import { interpretPlaceQuery } from '../../shared/food-discovery.js';

const find = (q) => searchCatalog(recipes, { q, limit: '12', mode: 'all' });
const ids = (found) => found.recipes.map((recipe) => recipe.id);

describe('a word that is both a place and a food', () => {
  it('reads "turkey" and "roast turkey" as the bird, not as the country', () => {
    assert.equal(interpretPlaceQuery('turkey'), null);
    for (const q of ['turkey', 'Turkey', 'turkey recipes', 'turkey food', 'turkey dishes', 'roast turkey']) {
      const found = find(q);
      assert.equal(found.country, null, `${q} is not a country browse`);
      assert.ok(ids(found).length, q);
      assert.ok(!ids(found).slice(0, 20).includes('hol-baklava'), `${q} does not lead with Turkish baklava`);
      assert.ok(found.recipes.slice(0, 5).every((recipe) => /turkey/i.test(recipe.title) || /gravy/i.test(recipe.title)), `${q} leads with turkey dishes`);
    }
    assert.equal(ids(find('roast turkey'))[0], 'hol-roast-turkey');
  });

  it('still reaches the country when the cook asks for the country', () => {
    for (const q of ['Turkish food', 'Turkey cuisine', 'dishes from Turkey', 'food in Turkey', 'recipes from Turkey', 'turkish']) {
      const found = find(q);
      assert.equal(found.country?.code, 'TR', q);
    }
  });

  it('keeps the bird when "roast" is misspelled around it', () => {
    assert.equal(ids(find('roast turey'))[0], 'hol-roast-turkey');
  });

  it('does not turn a place word with no food meaning into a food', () => {
    assert.equal(interpretPlaceQuery('Gambia')?.code, 'GM');
    assert.equal(find('Cameroon').country?.code, 'CM');
  });
});
