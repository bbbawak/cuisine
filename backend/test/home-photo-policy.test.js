import assert from 'node:assert/strict';
import { canDisplayRecipePhoto } from '../../shared/dish-photo-fit.js';

describe('Home photo eligibility', () => {
  it('withholds the known incorrect Masala Omelette image even when generated', () => {
    assert.equal(canDisplayRecipePhoto({ id: 'masalaomelette', image: '/photos/masala.jpg', imageSource: 'generated' }), false);
  });
  it('does not promote missing, rejected or unrelated imagery', () => {
    assert.equal(canDisplayRecipePhoto({ id: 'new', image: '' }), false);
    assert.equal(canDisplayRecipePhoto({ id: 'new', image: '/photos/editorial-jollof.jpg' }), false);
    assert.equal(canDisplayRecipePhoto({ id: 'new', image: 'https://example.com/dish.jpg', imageLevel: 3 }), false);
  });
  it('allows correctly sourced local and remote imagery under the existing renderer policy', () => {
    assert.equal(canDisplayRecipePhoto({ id: 'soup', image: '/photos/miso.jpg', imageLevel: 3 }), true);
    assert.equal(canDisplayRecipePhoto({ id: 'soup', image: 'https://example.com/miso.jpg', imageLevel: 2 }), true);
    assert.equal(canDisplayRecipePhoto({ id: 'soup', image: 'https://example.com/render.jpg', imageSource: 'generated' }), true);
  });
});
