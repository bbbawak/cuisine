import assert from 'node:assert/strict';
import { familyRecipeCapture } from '../../shared/family-recipe-capture.js';

it('preserves dictated family recipe notes for private review', () => {
  assert.deepEqual(familyRecipeCapture('Save my family recipe: Grandma’s greens colon Stir in a handful and cook until it looks right.'), {
    title: 'Grandma’s greens',
    description: 'Stir in a handful and cook until it looks right.',
  });
  assert.deepEqual(familyRecipeCapture('Save my family recipe'), {});
  assert.equal(familyRecipeCapture('Save my grocery list'), null);
});
