import assert from 'node:assert/strict';
import { atlasContinent, atlasContinents, regionOf } from '../../shared/food-atlas.js';

describe('food atlas', () => {
  it('lists every continent from the country table, including countries with no written recipe', () => {
    const continents = atlasContinents();
    assert.deepEqual(continents.map((item) => item.name), ['Africa', 'Asia', 'Europe', 'Americas', 'Oceania']);
    for (const continent of continents) {
      assert.ok(continent.countries >= 10, continent.name);
    }
    const africa = atlasContinent('Africa');
    assert.equal(africa.countries.length, 54);
    const gambia = africa.countries.find((country) => country.code === 'GM');
    assert.equal(gambia.name, 'Gambia');
    assert.equal(regionOf('GM'), 'West Africa');
    assert.ok(gambia.examples.includes('Domoda'));
    assert.equal(regionOf('CM'), 'Central Africa');
    assert.ok(africa.regions.find((region) => region.name === 'Central Africa').countries.some((country) => country.code === 'CM'));
    assert.ok(africa.countries.length > 20, 'a continent page is the whole country list, not a short carousel');
    assert.equal(atlasContinent('Narnia'), null);
  });
});
