import assert from 'node:assert/strict';
import { cuisineNamesFor, cuisinePlace } from '../../shared/world.js';

describe('cuisine places', () => {
  it('connects a cuisine adjective to its country', () => {
    assert.equal(cuisinePlace('Cameroonian').code, 'CM');
    assert.equal(cuisinePlace('French').code, 'FR');
    assert.equal(cuisinePlace('Mexican').code, 'MX');
    assert.equal(cuisinePlace('Jewish'), null);
    assert.ok(cuisineNamesFor('FR').includes('french'));
    assert.ok(cuisineNamesFor('CM').includes('cameroonian'));
  });
});
