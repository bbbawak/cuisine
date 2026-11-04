import assert from 'node:assert/strict';
import { displayQuantity } from '../../shared/quantity-display.js';
describe('measurement display', () => {
  it('keeps partial produce instead of rounding to another whole item', () => {
    assert.equal(displayQuantity(2 * 7 / 6, 'pcs'), '2½');
    assert.equal(displayQuantity(2 * 7 / 6), '2⅓');
    assert.equal(displayQuantity('4.6666667', 'pcs'), '4½');
    assert.equal(displayQuantity(3.5, 'cups'), '3½');
    assert.equal(displayQuantity(583.33, 'g'), '585');
  });
  it('preserves written measures and leaves exact values untouched', () => {
    assert.equal(displayQuantity('a splash'), 'a splash');
    assert.equal(displayQuantity('½'), '½');
    assert.equal(displayQuantity(''), '');
    assert.equal(displayQuantity(0.125, 'tsp'), '⅛');
    assert.equal(displayQuantity(2), '2');
    assert.equal(displayQuantity(0.001), '0.001');
  });
});
