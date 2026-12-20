import assert from 'node:assert/strict';
import { canSendChloePhoto, chloePhotoSubject, isHotOilPhoto } from '../../shared/chloe-photo-intent.js';
import { boundChloePhotoReply } from '../chef-photo.js';
import { resolveCookDish } from '../../shared/world.js';
import { preferHumanRecipeMatches } from '../../shared/catalog-search.js';
import { suppressUnmatchedRecipePhoto } from '../../shared/dish-photo-fit.js';
import { reviewScannedGroceries } from '../../src/lib/pantry.js';

describe('Restored Chloe startup contracts', () => {
  it('requires strict photo consent and does not treat a recipe picture search as permission', () => {
    assert.equal(canSendChloePhoto({ consent: true, adultConfirmed: true }), true);
    assert.equal(canSendChloePhoto({ consent: 'true', adultConfirmed: true }), false);
    assert.equal(canSendChloePhoto({ adultConfirmed: true }), false);
    assert.equal(chloePhotoSubject('Show me a picture of lasagna'), '');
    assert.equal(chloePhotoSubject('Can you look at the oil?'), 'the oil');
    assert.equal(isHotOilPhoto('frying oil'), true);
  });
  it('never gives oil heat or safety instructions from the model response', () => {
    const result = boundChloePhotoReply({ observation: 'Oil is ready', reply: 'Add food now.' }, true);
    assert.doesNotMatch(result.reply, /Add food now/);
    assert.match(result.reply, /cannot determine oil temperature/);
    assert.doesNotMatch(boundChloePhotoReply({ reply: 'The chicken is cooked through.' }).reply, /chicken is cooked through/);
  });
  it('resolves an explicit known dish, not an arbitrary unknown dish', () => {
    assert.equal(resolveCookDish('Ndolé')?.recipeId, 'ndole');
    assert.equal(resolveCookDish('not-a-real-dish-123'), null);
  });
  it('keeps human recipes above generated duplicates without deleting either', () => {
    const human = { title: 'Rice', source: 'creator' }, generated = { title: 'Rice', source: 'generated' };
    assert.deepEqual(preferHumanRecipeMatches([generated, human]), [human, generated]);
  });
  it('withholds a known rejected dish photograph', () => {
    assert.equal(suppressUnmatchedRecipePhoto({ id: 'egusi' }, { image: '/wrong.jpg' }).image, '');
    assert.equal(suppressUnmatchedRecipePhoto({ id: 'other' }, { image: '/correct.jpg' }).image, '/correct.jpg');
  });
  it('keeps receipt review honest about unknown counts and excludes non-food', () => {
    assert.deepEqual(reviewScannedGroceries([{ name: 'soap', quantity: '1' }, { name: 'Rice', quantity: '', price: '$3.99' }, { name: 'Milk', quantity: '2', unit: 'bottle', uncertain: false }], 'receipt'), [
      { name: 'Rice', quantity: '', unit: '', price: '$3.99', uncertain: true },
      { name: 'Milk', quantity: '2', unit: 'bottle', price: '', uncertain: false },
    ]);
  });
});
