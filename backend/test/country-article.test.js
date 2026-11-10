import assert from 'node:assert/strict';
import { matchCountry } from '../../shared/world.js';

describe('countries written with an article', () => {
  for (const [written, expected] of [['the Gambia', 'Gambia'], ['The Netherlands', 'Netherlands'], ['the Bahamas', 'Bahamas'], ['the Philippines', 'Philippines'], ['Gambia', 'Gambia']]) {
    it(`reads "${written}" as ${expected}`, () => assert.equal(matchCountry(written)?.name, expected));
  }
  it('does not turn other phrases into a country', () => {
    assert.equal(matchCountry('the moon'), null);
    assert.equal(matchCountry('the'), null);
  });
});
