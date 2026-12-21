import assert from 'node:assert/strict';
import { choosePublishedDish } from '../published-recipes.js';

describe('Chloe published dish photo scenario', () => {
  const exact = { title: 'Crème Ramen', image: '' };
  const pictured = { title: 'Quick Ramen', image: 'https://example.test/ramen.webp' };
  const unrelated = { title: 'Salad', ingredients: ['Crème Ramen'], image: 'https://example.test/salad.webp' };
  const unpictured = { title: 'Easy Ramen', image: ' ' };

  it('keeps an exact unpictured dish ahead of another dish’s image', () => {
    assert.equal(choosePublishedDish([unrelated, pictured, exact], 'Creme ramen'), exact);
  });
  it('prefers a pictured, title-relevant dish for a broad request', () => {
    assert.equal(choosePublishedDish([unrelated, unpictured, pictured], 'ramen'), pictured);
  });
  it('does not borrow a picture when a related dish has none', () => {
    assert.equal(choosePublishedDish([unrelated, unpictured], 'ramen'), unpictured);
  });
  it('does not turn empty queries or no results into a recommendation', () => {
    assert.equal(choosePublishedDish([pictured], '  '), null);
    assert.equal(choosePublishedDish([], 'ramen'), null);
  });
});
