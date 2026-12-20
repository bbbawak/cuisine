import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { validateIngredientSteps } from '../../shared/ingredient-step-validate.js';
import { amountLabel } from '../../shared/quantity-display.js';
import { recipeForServings } from '../../shared/pantry-match.js';
import { convertForDisplay } from '../../shared/units.js';

describe('ingredient-step validation', () => {
  it('flags undefined stock without provenance and accepts Eru negation', () => {
    const eru = recipes.find((recipe) => recipe.id === 'eru');
    assert.deepEqual(validateIngredientSteps(eru).map((item) => item.code), []);
    const bare = {
      id: 'x',
      ingredients: [{ name: 'Stock', amount: '1', unit: 'cup' }],
      steps: ['Stir the peanut butter into the hot stock until smooth.'],
    };
    assert.ok(validateIngredientSteps(bare).some((item) => item.code === 'undefined-stock'));
  });

  it('shows practical Eru amounts at 7 servings', () => {
    const eru = recipeForServings(recipes.find((recipe) => recipe.id === 'eru'), 7);
    const palm = eru.ingredients.find((i) => /palm/i.test(i.name));
    // MAGGI Cameroon specifies 500 ml for six. The display rounds the scaled amount.
    assert.equal(amountLabel(palm.amount, palm.unit, palm.name), '585 ml red palm oil');
    assert.equal(amountLabel(3.5, 'pcs', 'Pepper'), '3–4 peppers');
    assert.equal(amountLabel(5.25, 'tbsp', 'Crayfish'), '5 tbsp + ¾ tsp crayfish');
    const water = convertForDisplay('525', 'g', 'us');
    assert.equal(amountLabel(water.amount, water.unit, 'Waterleaf'), '1 lb 2½ oz waterleaf');
  });
});
