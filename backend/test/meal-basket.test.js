import assert from 'node:assert/strict';
import { mealDealIntent, mealShoppingList, mealBasketSpeech, reduceMealSearch, scoreMealBaskets } from '../../shared/meal-basket.js';
import { runMealSearch } from '../meal-search.js';

const recipe = {
  id: 'chicken-tacos',
  title: 'Chicken Tacos',
  servings: 2,
  ingredients: [
    { name: 'chicken breast', amount: '1', unit: 'lb' },
    { name: 'tortillas', amount: '8', unit: 'pcs' },
    { name: 'onion', amount: '1', unit: 'pcs' },
    { name: 'salsa', amount: '1', unit: 'cup' },
  ],
};

function lines(prices) {
  return ['chicken breast', 'tortillas', 'onion', 'salsa'].map((need, index) => ({
    need, product: need, packages: 1, packLabel: '1 ct', price: prices[index], regular: prices[index], url: `https://www.example.com/${need}`, opened: true,
  }));
}

function draft(retailer, prices, extra = {}) {
  return { retailer, evidence: 'online', lines: lines(prices), coupons: [], sources: [], ...extra };
}

describe('meal basket comparison', () => {
  it('scales the recipe, names the default, and excludes only confirmed food', () => {
    const ask = mealDealIntent('Find deals to make chicken tacos for four. Compare Walmart and Kroger near 30253.');
    assert.equal(ask.dish, 'chicken tacos');
    assert.equal(ask.servings, 4);
    assert.equal(ask.zip, '30253');
    assert.deepEqual(ask.stores, ['Walmart', 'Kroger']);
    assert.equal(ask.fulfillment, 'pickup');
    assert.equal(mealDealIntent('Any coupons for flour at Kroger?'), null);
    const scaled = mealShoppingList(recipe, { servings: 4 });
    assert.equal(scaled.buy.find((item) => item.name === 'chicken breast').amount, 2);
    assert.equal(scaled.usedDefault, false);
    const quiet = mealShoppingList(recipe, {});
    assert.equal(quiet.usedDefault, true);
    assert.equal(quiet.servings, 2);
    const held = mealShoppingList(recipe, {
      servings: 4,
      have: ['tortillas'],
      inventory: [{ name: 'onion', amount: '5', unit: 'pcs', uncertain: false }],
      useInventory: false,
    });
    assert.deepEqual(held.excluded.map((item) => item.name), ['tortillas']);
    assert.equal(held.buy.some((item) => item.name === 'onion'), true);
    const kitchen = mealShoppingList(recipe, {
      servings: 4,
      inventory: [{ name: 'onion', amount: '5', unit: 'pcs', uncertain: false }],
      useInventory: true,
    });
    assert.equal(kitchen.excluded.some((item) => item.name === 'onion' && /My Kitchen/.test(item.because)), true);
  });

  it('prices full packages and keeps an online estimate from winning local pickup', () => {
    const card = scoreMealBaskets({
      title: 'Chicken Tacos', servings: 4, zip: '30253', fulfillment: 'pickup',
      needs: recipe.ingredients,
      drafts: [
        draft('Walmart', [3, 3, 4, 4.52], {
          lines: [
            { need: 'chicken breast', product: 'chicken breast', packages: 2, packLabel: '1 lb', price: 4, regular: 4.5, url: 'https://www.walmart.com/ip/1', opened: true, estimate: true, minWeight: '2 lb' },
            ...lines([3, 4, 4.52]).slice(1),
          ],
        }),
        draft('Kroger', [5, 5, 5, 5], { evidence: 'local', zip: '30253', fulfillment: 'pickup', store: 'Kroger on Jonesboro Road' }),
        draft('Publix', [1, 1, 1, 1], { evidence: 'local', zip: '27587', fulfillment: 'pickup' }),
      ],
    });
    assert.equal(card.headlineKind, 'local');
    assert.equal(card.winner.retailer, 'Kroger');
    assert.equal(card.rows.find((row) => row.retailer === 'Publix').subtotal, null);
    const chicken = card.rows.find((row) => row.retailer === 'Walmart').items[0];
    assert.equal(chicken.packages, 2);
    assert.equal(chicken.minWeight, '2 lb');
    assert.match(mealBasketSpeech(card), /Kroger came in lower for pickup at \$20\.00/);
    assert.doesNotMatch(mealBasketSpeech(card), /lower online/);
  });

  it('speaks the fixture online estimates and a coupon that changes the winner', () => {
    const online = scoreMealBaskets({
      title: 'Chicken Tacos', servings: 4, zip: '30253', fulfillment: 'pickup',
      needs: recipe.ingredients,
      drafts: [draft('Walmart', [3, 3, 4, 4.52]), draft('Kroger', [4, 4, 4, 4.58])],
    });
    assert.equal(online.headlineKind, 'online');
    assert.equal(online.winner.subtotal, 14.52);
    assert.equal(mealBasketSpeech(online), 'Walmart came in lower online at $14.52, versus $16.58 at Kroger. I couldn’t verify local pickup prices.');
    const flipped = scoreMealBaskets({
      title: 'Chicken Tacos', servings: 4, zip: '30253', fulfillment: 'pickup',
      needs: recipe.ingredients,
      drafts: [
        draft('Walmart', [3, 3, 4, 4.52], { evidence: 'local', zip: '30253', fulfillment: 'pickup' }),
        draft('Kroger', [4, 4, 4, 4.58], {
          evidence: 'local', zip: '30253', fulfillment: 'pickup',
          coupons: [{ need: 'tortillas', amount: 3, clip: true, verified: true, link: 'https://www.kroger.com/savings/cl/coupons/' }],
        }),
      ],
    });
    assert.match(flipped.bothOutcomes, /Walmart is cheaper without a coupon/);
    assert.match(flipped.bothOutcomes, /Kroger is cheaper if you clip the eligible offer/);
    const skipped = scoreMealBaskets({
      title: 'Chicken Tacos', servings: 4, zip: '30253', fulfillment: 'pickup', skipCoupon: true,
      needs: recipe.ingredients,
      drafts: flipped.rows.map((row) => ({ ...row, lines: row.items, coupons: row.offers.length ? [{ need: 'tortillas', amount: 3, clip: true, verified: true }] : [] })),
    });
    assert.equal(skipped.winner.retailer, 'Walmart');
    assert.equal(skipped.bothOutcomes, '');
  });

  it('keeps expired, wrong-size, unmet, and uncertain offers out of the total', () => {
    const card = scoreMealBaskets({
      title: 'Chicken Tacos', servings: 4, zip: '30253', fulfillment: 'pickup',
      needs: recipe.ingredients,
      now: new Date('2026-11-26T12:00:00Z'),
      drafts: [draft('Kroger', [4, 4, 4, 4.58], {
        evidence: 'local', zip: '30253', fulfillment: 'pickup',
        coupons: [
          { need: 'salsa', amount: 2, clip: true, verified: true, expires: '2026-11-01T00:00:00Z' },
          { need: 'onion', amount: 2, clip: true, verified: true, packLabel: '3 lb' },
          { need: '*', amount: 5, clip: true, verified: true, minSpend: 50 },
          { need: 'tortillas', amount: 3, clip: true, verified: false },
        ],
      })],
    });
    const row = card.rows[0];
    assert.equal(row.subtotal, 16.58);
    assert.equal(row.withCoupon, null);
    assert.ok(row.offers.some((offer) => offer.reason === 'expired'));
    assert.ok(row.offers.some((offer) => offer.reason === 'wrong package size'));
    assert.ok(row.offers.some((offer) => offer.reason === 'minimum spend not met'));
    assert.ok(row.offers.some((offer) => offer.reason === 'eligibility unverified'));
  });

  it('lets one store finish while another is still checking, and drops a cancelled search', async () => {
    const seen = [];
    const controller = new AbortController();
    const first = runMealSearch({
      recipe, servings: 4, zip: '30253', retailers: ['Walmart', 'Kroger'], fulfillment: 'pickup', requestId: 'a',
      lookup: async (retailer, emit) => {
        if (retailer === 'Walmart') {
          emit({ status: 'Complete', evidence: 'online' });
          return draft('Walmart', [3, 3, 4, 4.52]);
        }
        emit({ status: 'Checking deals' });
        await new Promise((resolve) => setTimeout(resolve, 30));
        seen.push('kroger-deals-done');
        return draft('Kroger', [4, 4, 4, 4.58]);
      },
      onEvent(event) {
        if (event.retailer === 'Walmart' && event.status === 'Complete') seen.push('walmart-complete');
      },
    });
    const card = await first;
    assert.ok(seen.indexOf('walmart-complete') < seen.indexOf('kroger-deals-done'));
    assert.equal(card.card.winner.evidence, 'online');
    const stopped = await runMealSearch({
      recipe, servings: 4, zip: '30253', retailers: ['Kroger'], requestId: 'b', signal: controller.signal,
      lookup: async (retailer, emit) => {
        emit({ status: 'Checking prices' });
        controller.abort();
        emit({ status: 'Complete' });
        return draft('Kroger', [4, 4, 4, 4.58]);
      },
    });
    assert.equal(stopped.stopped, true);
    assert.equal(stopped.card, undefined);
    const panel = reduceMealSearch({ requestId: 'b', running: true, rows: [] }, { requestId: 'a', type: 'card', card: { rows: [] } });
    assert.equal(panel.running, true);
    const follow = mealDealIntent('I already have tortillas', { mealDeal: { dish: 'chicken tacos', zip: '30253', stores: ['Walmart', 'Kroger'], fulfillment: 'pickup', have: [] } });
    assert.deepEqual(follow.have, ['tortillas']);
    assert.equal(mealDealIntent('Try 30243', { mealDeal: follow }).zip, '30243');
    assert.equal(mealDealIntent('Compare delivery instead', { mealDeal: follow }).fulfillment, 'delivery');
    assert.equal(mealDealIntent('Show me the website', { mealDeal: follow }).kind, 'sources');
  });
});
