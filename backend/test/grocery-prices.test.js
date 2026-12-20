import assert from 'node:assert/strict';
import {
  groceryPriceIntent,
  groceryPriceFoods,
  groceryPriceIngredient,
  groceryPriceItems,
  groceryPriceSpeech,
  zipRememberAsk,
  zipRememberIntent,
} from '../../shared/grocery-prices.js';
import { buildPriceCoverage } from '../grocery-prices.js';

const SAMPLE_TOTALS = ['42.80', '38.45', '46.20', '51.10'];

describe('grocery price talk', () => {
  it('prices the current preview or unchecked items from the exact saved grocery list', () => {
    const list = { items: [{ name: ' Rice ', done: false }, { name: 'Oil', done: true }, { name: 'Rice', done: false }] };
    assert.deepEqual(groceryPriceItems(undefined, list), ['Rice']);
    assert.deepEqual(groceryPriceItems({ missing: ['Onion'] }, list), ['Onion']);
    assert.deepEqual(groceryPriceItems({ missing: [] }, list), []);
  });

  it('names orange juice and the stores, then repeats that search', () => {
    assert.equal(groceryPriceIngredient('search price for orange juice in kroger, publix and walmart'), 'orange juice');
    assert.equal(groceryPriceIngredient('Can you find prices for orange juice in Publix, Walmart, and Kroger?'), 'orange juice');
    const ask = groceryPriceIntent('search price for orange juice in kroger, publix and walmart');
    assert.equal(ask.kind, 'need-zip');
    assert.equal(ask.item, 'orange juice');
    assert.deepEqual(ask.stores, ['Walmart', 'Kroger', 'Publix']);
    const again = groceryPriceIntent('No, Tommy just told me, when I say find the prices, just find the prices.', {
      sessionZip: '30253',
      rememberedItem: 'orange juice',
      rememberedStores: ['Walmart', 'Kroger', 'Publix'],
      dealActive: true,
    });
    assert.equal(again.kind, 'compare');
    assert.equal(again.item, 'orange juice');
    assert.equal(again.zip, '30253');
    assert.deepEqual(again.stores, ['Walmart', 'Kroger', 'Publix']);
    assert.equal(groceryPriceIngredient('find deals and coupons for orange juice at Publix and Kroger'), 'orange juice');
    assert.deepEqual(groceryPriceFoods('find prices for milk and eggs at Publix and Kroger'), ['milk', 'eggs']);
    const againPrices = groceryPriceIntent('I already asked for the prices, so why don\'t you just pretend me the prices?', { sessionZip: '30253', dealActive: true });
    assert.equal(againPrices.kind, 'compare');
    assert.equal(againPrices.zip, '30253');
    assert.deepEqual(againPrices.stores, ['Kroger', 'Publix', 'Walmart', 'Target']);
    const site = groceryPriceIntent('No, you can just check the website.', { sessionZip: '30253' });
    assert.equal(site.kind, 'compare');
    assert.equal(groceryPriceIntent('Yes.', { dealActive: true, sessionZip: '30253' }).kind, 'compare');
  });

  it('asks for a ZIP before comparing stores', () => {
    assert.equal(groceryPriceIntent('Find the cheapest groceries near me').kind, 'need-zip');
    assert.equal(groceryPriceIntent('I have $65 for groceries this week').kind, 'need-zip');
    assert.equal(groceryPriceIntent('Compare Walmart, Publix, and Kroger').kind, 'need-zip');
    assert.deepEqual(groceryPriceIntent('Find cheaper chicken without changing the recipe').stores, []);
    const active = {dealActive: true, sessionZip: '30253'};
    assert.equal(groceryPriceIntent('No, you can just check the website.', active)?.zip, '30253');
    assert.equal(groceryPriceIntent('Why don’t you just present me the prices?', active)?.kind, 'compare');
    assert.deepEqual(groceryPriceIntent('Check the Kroger website.', active)?.stores, ['Kroger']);
    assert.equal(groceryPriceIntent('Check the website.', {sessionZip: '30253'}), null);
    assert.equal(groceryPriceIntent('30253'), null);
    assert.equal(groceryPriceIntent('Which store did I use last time?'), null);
    assert.equal(groceryPriceIntent('Which store has everything I need?').kind, 'need-zip');
    assert.deepEqual(groceryPriceIntent('30253', { awaitingZip: true }), {
      kind: 'zip', zip: '30253', stores: [], zipSource: 'spoken', channel: 'pickup', coupons: 'separate', stops: 1, clearZip: false,
    });
    assert.equal(groceryPriceIntent('Check what I’m missing for dinner near 30253. I only want one stop, and I don’t use digital coupons.')?.kind, 'compare');
    assert.equal(groceryPriceIntent('Make Friday cheaper and keep everything else.'), null);
    const named = groceryPriceIntent('Compare Walmart and ALDI prices in 30253');
    assert.equal(named.kind, 'compare');
    assert.equal(named.zip, '30253');
    assert.equal(named.zipSource, 'spoken');
    assert.deepEqual(named.stores, ['Walmart', 'ALDI']);
  });

  it('reuses a permission-saved ZIP and asks before remembering a new one', () => {
    const reused = groceryPriceIntent('Find the cheapest groceries near me', { preferredZip: '30253' });
    assert.equal(reused.kind, 'compare');
    assert.equal(reused.zip, '30253');
    assert.equal(reused.zipSource, 'saved');
    const session = groceryPriceIntent('Compare Kroger prices', { sessionZip: '30318' });
    assert.equal(session.zip, '30318');
    assert.equal(session.zipSource, 'session');
    assert.match(zipRememberAsk('30253'), /remember ZIP 30253/);
    assert.equal(zipRememberIntent('yes', { awaitingRemember: true }).kind, 'remember-yes');
    assert.equal(zipRememberIntent('no thanks', { awaitingRemember: true }).kind, 'remember-no');
    assert.equal(zipRememberIntent('forget my zip').kind, 'forget');
    assert.equal(zipRememberIntent('yes'), null);
    const spoken = groceryPriceSpeech({
      zip: '30253',
      coverage: {
        places: [], quotes: [], unavailable: [], notConnected: ['Kroger'],
        unsupported: ['Walmart', 'Publix', 'ALDI', 'Target', 'Costco'],
        checkedAt: '2026-11-22T19:00:00.000Z',
      },
      zipSource: 'spoken',
      offerRemember: true,
    });
    assert.match(spoken, /remember ZIP 30253/);
    assert.match(spoken, /not connected/);
    assert.match(spoken, /2026-11-22T19:00:00Z/);
    assert.equal(spoken.includes('$'), false);
    const savedSpeech = groceryPriceSpeech({
      zip: '30253',
      coverage: { places: [], quotes: [], unavailable: ['Kroger'], checkedAt: '2026-11-22T19:00:00.000Z' },
      zipSource: 'saved',
      offerRemember: true,
    });
    assert.match(savedSpeech, /saved ZIP 30253/);
    assert.match(savedSpeech, /did not return a usable live price/);
    assert.equal(/Want me to remember ZIP/.test(savedSpeech), false);
  });

  it('does not speak a price the store did not send', () => {
    const ask = groceryPriceSpeech({});
    assert.match(ask, /ZIP code/);
    assert.match(ask, /only report a price when a store sends it/);
    const empty = groceryPriceSpeech({
      zip: '30253',
      coverage: {
        places: [], quotes: [], unavailable: [], notConnected: ['Kroger'],
        unsupported: ['Walmart', 'Publix', 'ALDI', 'Target', 'Costco'],
        checkedAt: '2026-11-22T19:05:00.000Z',
      },
    });
    assert.match(empty, /ZIP 30253/);
    assert.match(empty, /not connected/);
    assert.match(empty, /Walmart/);
    assert.match(empty, /Costco/);
    assert.equal(/did not return a usable live price/.test(empty), false);
    assert.equal(empty.includes('$'), false);
    for (const sample of SAMPLE_TOTALS) assert.equal(empty.includes(sample), false);
    const partial = groceryPriceSpeech({
      zip: '30253',
      coverage: {
        places: [{ label: 'Kroger · 100 Main St · McDonough' }],
        quotes: [{ store: 'Kroger · 100 Main St · McDonough', item: 'mozzarella', amount: 3.49, size: '16 oz', kind: 'regular', checkedAt: '2026-11-22T19:05:00.000Z' }],
        unavailable: [],
        unsupported: ['Walmart', 'Publix', 'ALDI', 'Target', 'Costco'],
        checkedAt: '2026-11-22T19:05:00.000Z',
      },
    });
    assert.match(partial, /\$3\.49/);
    assert.match(partial, /Price check time/);
    assert.match(partial, /not a full basket/);
    assert.equal(partial.includes('42.80'), false);
  });

  it('reports only a location and a price the retailer response contained', async () => {
    let calls = 0;
    const disconnected = await buildPriceCoverage({ zip: '30253', items: ['mozzarella'] });
    assert.equal(disconnected.priced, false);
    assert.equal(disconnected.quotes.length, 0);
    assert.equal(disconnected.connected.kroger, false);
    assert.ok(disconnected.notConnected.includes('Kroger'));
    const half = await buildPriceCoverage({ zip: '30253', items: ['mozzarella'], clientId: 'saved-id' });
    assert.deepEqual(half.incomplete, ['Kroger']);
    assert.equal(half.notConnected.includes('Kroger'), false);
    assert.equal(half.priced, false);
    const halfSpeech = groceryPriceSpeech({ zip: '30253', coverage: half });
    assert.match(halfSpeech, /client secret is missing/);
    assert.equal(halfSpeech.includes('$'), false);
    assert.equal(disconnected.unavailable.includes('Kroger'), false);
    assert.ok(disconnected.unsupported.includes('Walmart'));

    const fetcher = async (url) => {
      calls += 1;
      const address = String(url);
      if (address.includes('/token')) return { ok: true, json: async () => ({ access_token: 'token' }) };
      if (address.includes('/locations')) {
        return { ok: true, json: async () => ({ data: [{ locationId: '01400943', name: 'Kroger', address: { addressLine1: '100 Main St', city: 'McDonough' } }] }) };
      }
      return { ok: true, json: async () => ({ data: [{ description: 'Shredded mozzarella', items: [{ size: '8 oz' }] }] }) };
    };
    const located = await buildPriceCoverage({ zip: '30253', items: ['mozzarella'], clientId: 'id', clientSecret: 'secret', fetcher });
    assert.equal(located.places.length, 1);
    assert.equal(located.quotes.length, 0);
    assert.ok(located.unavailable.includes('Kroger'));
    assert.equal(located.notConnected.includes('Kroger'), false);
    assert.ok(located.unsupported.includes('Walmart'));
    const speech = groceryPriceSpeech({ zip: '30253', coverage: located });
    assert.match(speech, /100 Main St/);
    assert.match(speech, /did not return item prices|did not return a usable live price/);
    assert.equal(speech.includes('$'), false);

    const priced = async (url) => {
      const address = String(url);
      if (address.includes('/products')) {
        return { ok: true, json: async () => ({ data: [{ description: 'Shredded mozzarella', items: [{ size: '8 oz', price: { regular: 3.49, promo: 0 } }] }] }) };
      }
      return fetcher(url);
    };
    const quoted = await buildPriceCoverage({ zip: '30253', items: ['mozzarella'], clientId: 'id', clientSecret: 'secret', fetcher: priced });
    assert.equal(quoted.quotes[0].amount, 3.49);
    assert.equal(quoted.quotes[0].product, 'Shredded mozzarella');
    assert.equal(quoted.unavailable.includes('Kroger'), false);
    assert.ok(calls >= 2);
  });
});

it('keeps a nearby store lookup moving through a spoken ZIP and a short coupon follow-up', () => {
  assert.equal(groceryPriceIntent('What’s the closest Kroger store?').kind, 'need-zip');
  assert.equal(groceryPriceIntent('ZIP code 30243', { awaitingZip: true }).zip, '30243');
  assert.equal(groceryPriceIngredient('Check flour and if there are any coupons'), 'flour');
  assert.equal(groceryPriceIntent('Check flour and if there are any coupons', {
    sessionZip: '30243', preferredZip: '30253',
  }).zip, '30243');
});

it('distinguishes an ambiguous 2-for ad from an explicit minimum purchase', async () => {
  const { buyTwoReply } = await import('../../shared/grocery-prices.js');
  const offer = { retailer: 'Kroger', product: 'Flour', dealNote: '2 for $5' };
  assert.match(buyTwoReply({ offer }), /doesn’t say whether one qualifies/);
  assert.match(buyTwoReply({ offer: { ...offer, dealNote: '2 for $5, must buy 2' } }), /discount won’t apply to one/);
});
