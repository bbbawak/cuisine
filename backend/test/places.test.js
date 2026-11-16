import assert from 'assert';
import { cleanTitle, knownCuisine } from '../places.js';

describe('where a dish is cooked', () => {
  it('keeps Cameroonian dishes in Cameroon when a title says Nigerian', () => {
    assert.equal(knownCuisine('Kati Kati', 'Nigerian'), 'Cameroon');
    assert.equal(knownCuisine('Nigerian Eru Soup', 'Nigeria'), 'Cameroon');
    assert.equal(knownCuisine('African Koki Beans', 'African'), 'Cameroon');
    assert.equal(knownCuisine('Ndole', 'Nigeria'), 'Cameroon');
    assert.equal(cleanTitle('Nigerian Eru Soup', 'Cameroon'), 'Eru Soup');
  });

  it('does not collapse a shared food into one country', () => {
    assert.equal(knownCuisine('Jollof Rice', 'Nigeria'), '');
    assert.equal(knownCuisine('Ghanaian Jollof', 'Ghana'), '');
    assert.equal(knownCuisine('Egusi Soup', 'Nigeria'), '');
    assert.equal(knownCuisine('Fufu', 'Ghana'), '');
  });

  it('fills a soft dish only when no other country is named', () => {
    assert.equal(knownCuisine('Chicken Tagine', 'African'), 'Morocco');
    assert.equal(knownCuisine('Algerian Chicken Tagine', 'Algeria'), '');
    assert.equal(knownCuisine('Korean Ramen', 'Korean'), '');
    assert.equal(knownCuisine('Suya', ''), 'Nigeria');
    assert.equal(knownCuisine('Waakye', 'Nigerian'), 'Ghana');
    assert.equal(knownCuisine('Domoda', ''), 'Gambia');
    assert.equal(knownCuisine('Groundnut Soup', 'Ghana'), '');
  });
});
