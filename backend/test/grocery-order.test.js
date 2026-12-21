import assert from 'node:assert/strict';
import { groceryOrderIntent, groceryOrderSpeech, grocerySideEffectSpeech, krogerMatchedItemSpeech, shouldOpenKrogerReview } from '../../shared/grocery-order.js';
import { groceryHandoffCatalog } from '../../shared/grocery-handoff.js';

describe('grocery order honesty', () => {
  it('recognizes place/pay and cart-prep asks without inventing success', () => {
    assert.equal(groceryOrderIntent('Can you place the order?')?.kind, 'place-or-pay');
    assert.equal(groceryOrderIntent('Will you pay for this?')?.kind, 'place-or-pay');
    assert.equal(groceryOrderIntent('Add them to my Kroger cart')?.kind, 'open-kroger-review');
    assert.equal(groceryOrderIntent('Add them to my Kroger cart')?.store, 'kroger');
    assert.equal(groceryOrderIntent('Add them to my cart')?.kind, 'prepare-cart');
    assert.deepEqual(groceryOrderIntent('Open Kroger checkout for pickup'), { kind: 'open-kroger-review', store: 'kroger', fulfillment: 'pickup' });
    assert.deepEqual(groceryOrderIntent('Take me to Kroger checkout for delivery'), { kind: 'open-kroger-review', store: 'kroger', fulfillment: 'delivery' });
    assert.equal(groceryOrderIntent('Order these groceries from Kroger')?.kind, 'open-kroger-review');
    assert.equal(groceryOrderIntent('Buy these items at Kroger for pickup')?.fulfillment, 'pickup');
    assert.equal(groceryOrderIntent('Place the order at Kroger')?.store, 'kroger');
    assert.equal(shouldOpenKrogerReview(groceryOrderIntent('Place the order'), { kroger: true }), true);
    assert.equal(shouldOpenKrogerReview(groceryOrderIntent('Add them to my cart'), { kroger: false }), false);
    assert.equal(groceryOrderIntent('Order these groceries at Publix')?.kind, 'store-handoff');
    assert.equal(groceryOrderIntent('Order these groceries at Publix')?.store, 'publix');
    assert.match(groceryOrderSpeech({ intent: { kind: 'store-handoff', store: 'publix' }, instacart: false, listReady: true }), /does not let Cuisine place an order/);
    assert.match(groceryOrderSpeech({ intent: { kind: 'store-handoff', store: 'walmart' }, nearby: ['walmart'], instacart: true, listReady: true }), /Instacart/);
    assert.doesNotMatch(groceryOrderSpeech({ intent: { kind: 'store-handoff', store: 'walmart' }, nearby: ['walmart'], instacart: true, listReady: true }), /order is placed|I paid/);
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

  it('speaks a live Kroger package without calling it a pickup price or an order', () => {
    const speech = krogerMatchedItemSpeech({
      store: 'Kroger - McDonough Crossing · 301 Jonesboro Rd · McDonough',
      product: 'Kroger Mozzarella Shredded Cheese',
      size: '8 oz',
      upc: '0001111050159',
      amount: 2,
    });
    assert.match(speech, /UPC 0001111050159/);
    assert.match(speech, /\$2\.00 regular/);
    assert.match(speech, /one package/);
    assert.match(speech, /does not place or pay/);
    assert.match(speech, /did not mark this as a separate pickup price/);
    assert.doesNotMatch(speech, /order placed|added to your cart/i);
    assert.equal(krogerMatchedItemSpeech({ product: 'Cheese' }), '');
  });

  it('only reports side-effect success when confirmed', () => {
    assert.match(grocerySideEffectSpeech('list-save', { ok: true }), /saved/);
    assert.match(grocerySideEffectSpeech('list-save', { ok: false }), /could not save/i);
    assert.match(grocerySideEffectSpeech('message', { ok: false }), /will not say it was sent/i);
    assert.match(grocerySideEffectSpeech('timer', { ok: false }), /could not start/i);
  });
});
