import assert from 'node:assert/strict';
import { submittedDishHit } from '../../shared/dish-suggestions.js';
import { featuredCategories, slideMatches } from '../../shared/home-slideshow.js';

describe('homepage search submission', () => {
  it('opens a corrected dish when the suggestion belongs to the current query', () => {
    const hit = { name: 'Githeri', recipeId: 'githeri' };
    assert.equal(submittedDishHit('githeru', { query: 'githeru', didYouMean: 'Githeri' }, [hit]), hit);
    assert.equal(submittedDishHit('githeru', { query: 'mofongo', didYouMean: 'Githeri' }, [hit]), null);
  });

  it('keeps dietary, ingredient and serving requests in filtered search', () => {
    const hit = { name: 'Githeri', recipeId: 'githeri' };
    for (const query of ['vegan Githeri', 'Githeri without peanuts', 'Githeri for 8', 'Githeri under 20 min']) {
      assert.equal(submittedDishHit(query, { query, didYouMean: 'Githeri' }, [hit]), null, query);
    }
  });

  it('adds regions and cuisines from actual featured recipes', () => {
    const recipe = { cuisine: 'Peruvian', regions: ['South America'] };
    assert.deepEqual(featuredCategories([recipe]), ['All dishes', 'South America', 'Peruvian']);
    assert.equal(slideMatches(recipe, 'South America'), true);
    assert.equal(slideMatches(recipe, 'American'), false);
  });
});
