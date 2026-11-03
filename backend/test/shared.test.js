import assert from 'assert';
import { countryCount, countryOf, hasSharedIngredient, sharedFood, spreadCuisines } from '../shared.js';

describe('shared foods', () => {
  it('treats egusi and agushie as the same seeds, cooked in more than one country', () => {
    assert.equal(sharedFood('egusi').name, 'Egusi');
    assert.equal(sharedFood('agushie stew').query, 'egusi');
    assert.equal(sharedFood('akatewa').places.includes('Ghana'), true);
    assert.equal(sharedFood('cinrnchaff'), null);
    assert.equal(sharedFood('jollof').places.includes('Ghana'), true);
    assert.equal(sharedFood('maafe').name, 'Groundnut soup');
    assert.equal(countryOf('Nigerian'), 'Nigeria');
    assert.equal(countryOf('Ghana'), 'Ghana');
    assert.equal(countryOf('Japanese'), 'Japan');
    assert.equal(countryOf('Italian'), 'Italy');
    assert.equal(countryOf('Greek'), 'Greece');
    assert.equal(countryOf('Mexican'), 'Mexico');
    assert.equal(countryOf("Côte d’Ivoire"), "Côte d'Ivoire");
    assert.equal(countryOf(null), '');
    assert.equal(countryOf('Unlisted kitchen'), 'Unlisted kitchen');
  });

  it('shows one recipe from each country before a second recipe from the same country', () => {
    const spread = spreadCuisines([
      { title: 'Egusi Soup', cuisine: 'Nigerian' },
      { title: 'Egusi with spinach', cuisine: 'Nigerian' },
      { title: 'Egusi pudding', cuisine: 'Cameroonian' },
      { title: 'Agushie stew', cuisine: 'Ghanaian' },
    ]);
    assert.deepEqual(spread.map((item) => item.title), ['Egusi Soup', 'Egusi pudding', 'Agushie stew', 'Egusi with spinach']);
    assert.equal(countryCount(spread), 3);
    assert.equal(hasSharedIngredient({ title: 'Agushie stew', ingredients: [{ name: 'Melon seeds' }] }, sharedFood('egusi')), true);
    assert.equal(hasSharedIngredient({ title: 'Agushie stew', ingredients: [{ name: 'Spinach' }] }, sharedFood('egusi')), false);
    assert.equal(hasSharedIngredient({ title: 'Efo Riro', ingredients: [{ name: 'Ground egusi seeds' }] }, sharedFood('egusi')), false);
  });
});