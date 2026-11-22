import assert from 'node:assert/strict';
import { groceryOrderIntent, groceryOrderSpeech, grocerySideEffectSpeech } from '../../shared/grocery-order.js';
import { groceryHandoffCatalog } from '../../shared/grocery-handoff.js';

describe('grocery order honesty', () => {
  it('recognizes place/pay and cart-prep asks without inventing success', () => {
    assert.equal(groceryOrderIntent('Can you place the order?')?.kind, 'place-or-pay');
    assert.equal(groceryOrderIntent('Will you pay for this?')?.kind, 'place-or-pay');
    assert.equal(groceryOrderIntent('Add them to my Kroger cart')?.kind, 'prepare-cart');
    assert.equal(groceryOrderIntent('Add them to my Kroger cart')?.store, 'kroger');
    assert.equal(groceryOrderIntent('What is for dinner?'), null);
  });

  it('offers Review cart when Kroger is connected and never claims an order was placed', () => {
    const speech = groceryOrderSpeech({ intent: { kind: 'place-or-pay' }, kroger: true, listReady: true });
    assert.match(speech, /Review cart/i);
    assert.match(speech, /never places or pays|does not place/i);
    assert.doesNotMatch(speech, /order (?:is |was )?placed|I paid|payment went through/i);

    const added = groceryOrderSpeech({ cartAdded: true });
    assert.match(added, /added to your cart/i);
    assert.match(added, /does not place or pay/i);

    const failed = groceryOrderSpeech({ cartAdded: false });
    assert.match(failed, /did not confirm/i);
    assert.doesNotMatch(failed, /order (?:is |was )?placed/i);
  });

  it('keeps Copy list only for unconnected stores and discloses missing keys', () => {
    const catalog = groceryHandoffCatalog({ kroger: false, instacart: false });
    assert.ok(catalog.every((store) => store.mode === 'copy-list'));
    const speech = groceryOrderSpeech({ intent: { kind: 'place-or-pay' }, kroger: false, instacart: false, listReady: true });
    assert.match(speech, /not connected/i);
    assert.match(speech, /copy/i);
    assert.doesNotMatch(speech, /I placed|order is placed/i);

    const kroger = groceryHandoffCatalog({ kroger: true });
    assert.equal(kroger.find((store) => store.id === 'kroger').mode, 'review-cart');
    assert.equal(kroger.find((store) => store.id === 'walmart').mode, 'copy-list');
  });

  it('only reports side-effect success when confirmed', () => {
    assert.match(grocerySideEffectSpeech('list-save', { ok: true }), /saved/);
    assert.match(grocerySideEffectSpeech('list-save', { ok: false }), /could not save/i);
    assert.match(grocerySideEffectSpeech('message', { ok: false }), /will not say it was sent/i);
    assert.match(grocerySideEffectSpeech('timer', { ok: false }), /could not start/i);
  });
});
