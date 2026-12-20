import assert from 'node:assert/strict';
import { compareRecipeSources } from '../../shared/recipe-source-comparison.js';

const source = (sourceGroup, ingredients, extra = {}) => ({
  dishId: 'eru', variantId: 'fresh-fish', reviewed: true, sourceGroup, servings: 4, ingredients, ...extra,
});
const oil = (amount, unit, extra = {}) => ({ ingredient: 'Red palm oil', form: 'red palm oil', amount, unit, ...extra });

describe('reviewed source ingredient comparison', () => {
  it('scales yields, converts compatible units and counts a syndication once', () => {
    const result = compareRecipeSources([
      source('one', [oil(200, 'ml')]),
      source('one', [oil(800, 'ml')]),
      source('two', [oil(0.6, 'l')], { servings: 6 }),
      source('unknown', [oil(900, 'ml')], { servings: null }),
      source('other-dish', [oil(1000, 'ml')], { dishId: 'afang' }),
      source('variation', [oil(1000, 'ml')], { variantId: 'dried-meat' }),
      source('lead', [oil(1000, 'ml')], { reviewed: false }),
    ], { dishId: 'eru', variantId: 'fresh-fish' });
    assert.equal(result.compared, 3);
    assert.equal(result.measurements[0].median, 75);
    assert.deepEqual(result.measurements[0].range, [50, 100]);
  });

  it('keeps forms, optional ingredients and incompatible measurement families apart', () => {
    const fresh = { ingredient: 'eru', form: 'fresh leaves', amount: 200, unit: 'g' };
    const { measurements } = compareRecipeSources([
      source('one', [fresh, oil(200, 'ml')]),
      source('two', [{ ...fresh, form: 'dried leaves' }, oil(200, 'g')]),
      source('three', [oil(200, 'ml', { optional: true }), { ...fresh, amount: 'to taste' }]),
    ], { dishId: 'eru', variantId: 'fresh-fish' });
    assert.equal(measurements.length, 5);
    assert.ok(measurements.every(row => row.median === null && row.samples.length === 1));
  });
});
