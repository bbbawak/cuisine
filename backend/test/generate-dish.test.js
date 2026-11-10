import assert from 'node:assert/strict';
import { shouldWriteGeneratedDish } from '../../shared/generate-dish.js';

describe('generated dish search', () => {
  it('writes a recipe for a full dish the catalog does not have', () => {
    assert.equal(shouldWriteGeneratedDish('butternut squash soup', {}), true);
    assert.equal(shouldWriteGeneratedDish('Doro wat', {}), true);
    assert.equal(shouldWriteGeneratedDish('Injera', {}), true);
    assert.equal(shouldWriteGeneratedDish('sou', {}), false);
    assert.equal(shouldWriteGeneratedDish('Ethiopian', { place: true }), false);
    assert.equal(shouldWriteGeneratedDish('butternut squash soup', { published: true }), false);
    assert.equal(shouldWriteGeneratedDish('Chad', { country: true }), false);
    assert.equal(shouldWriteGeneratedDish('jollof', { excluded: true }), false);
    assert.equal(shouldWriteGeneratedDish('githeri', { excluded: true, dish: true }), true);
    assert.equal(shouldWriteGeneratedDish('Jollof rice', { filtered: true }), false);
    assert.equal(shouldWriteGeneratedDish('butternut squash soup', { filtered: true }), false);
  });
});
