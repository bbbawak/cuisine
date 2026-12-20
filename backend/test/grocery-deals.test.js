import { buildGroceryComparison } from '../grocery-deals.js';
import assert from 'node:assert/strict';
import { compareDeals, composeGrocerySpeech, groceryDealSpeech, offerMatchesNeed, purchaseCost } from '../../shared/grocery-compare.js';
import { groceryPriceIntent } from '../../shared/grocery-prices.js';
import { matchRetailerName } from '../../shared/grocery-retailers.js';
import { normalizeFlippItem } from '../flipp-flyers.js';

const now = new Date('2026-11-22T12:00:00Z');

function verified(overrides) {
  return {
    retailer: 'Kroger',
    store: 'Kroger McDonough',
    product: 'Yellow onions',
    checkoutPrice: 3,
    packageAmount: 1,
    packageUnit: 'lb',
    channel: 'pickup',
    stockVerified: true,
    label: 'Store price',
    ...overrides,
  };
}

describe('grocery deal comparison', () => {
  it('buys enough packages and keeps an unconfirmed coupon off the total', () => {
    const cost = purchaseCost({ name: 'yellow onions', amount: 2, unit: 'lb' }, verified({}));
    assert.equal(cost.packages, 2);
    assert.equal(cost.unitPrice, 3);
    assert.equal(cost.total, 6);
    const compared = compareDeals({
      items: ['2 lb yellow onions'],
      offers: [verified({ checkoutPrice: 4, potentialCoupon: 1 })],
      now,
    });
    assert.equal(compared.winner.total, 8);
    assert.equal(compared.winner.potentialCoupon, 1);
    assert.deepEqual(compared.writes, []);
  });

  it('does not let an advertised or partial basket beat a verified complete list', () => {
    const compared = compareDeals({
      items: ['2 lb yellow onions', '1 lb tomatoes'],
      offers: [
        verified({ product: 'Yellow onions', checkoutPrice: 4 }),
        verified({ product: 'Tomatoes', checkoutPrice: 3 }),
        verified({ store: 'Publix McDonough', retailer: 'Publix', product: 'Yellow onions', checkoutPrice: 1 }),
        {
          retailer: 'ALDI', store: 'ALDI McDonough', product: 'Yellow onions',
          checkoutPrice: 0.5, packageAmount: 1, packageUnit: 'lb',
          channel: 'advertised', stockVerified: false, label: 'Advertised deal · stock unverified',
        },
      ],
      now,
    });
    assert.equal(compared.winner.store, 'Kroger McDonough');
    assert.equal(compared.winner.total, 11);
    assert.equal(compared.partials[0].store, 'Publix McDonough');
    assert.deepEqual(compared.partials[0].missing, ['tomatoes']);
    assert.equal(compared.advertised[0].label, 'Advertised deal · stock unverified');
    assert.notEqual(compared.winner.store, 'ALDI McDonough');
  });

  it('keeps ingredient forms intact and filters future flyers', () => {
    assert.equal(offerMatchesNeed('onions', 'French’s Fried Onions'), false);
    assert.equal(offerMatchesNeed('mozzarella', 'Mozzarella Cheese Sticks'), false);
    assert.equal(offerMatchesNeed('yellow onions', 'Yellow Onions'), true);
    assert.equal(offerMatchesNeed('mozzarella sticks', 'Mozzarella Cheese Sticks'), true);
    const result = compareDeals({
      items: ['2 lb yellow onions'],
      offers: [verified({ validFrom: '2026-11-24T00:00:00Z' })],
      now,
    });
    assert.equal(result.winner, null);
  });

  it('prices a second stop only as an option', () => {
    const offers = [
      verified({ product: 'Yellow onions', checkoutPrice: 4 }),
      verified({ product: 'Tomatoes', checkoutPrice: 5 }),
      verified({ store: 'ALDI McDonough', retailer: 'ALDI', product: 'Tomatoes', checkoutPrice: 2 }),
    ];
    const one = compareDeals({ items: ['2 lb yellow onions', '1 lb tomatoes'], offers, constraints: { stops: 1 }, now });
    const two = compareDeals({ items: ['2 lb yellow onions', '1 lb tomatoes'], offers, constraints: { stops: 2 }, now });
    assert.equal(one.split.savings, 3);
    assert.equal(two.split.savings, 3);
    assert.match(one.winner.store, /Kroger/);
  });

  it('drops expired offers and refuses a form change', () => {
    assert.equal(offerMatchesNeed('whole peanuts', 'creamy peanut butter'), false);
    assert.equal(offerMatchesNeed('eggs', "Nellie's Free Range Eggs"), true);
    assert.equal(offerMatchesNeed('eggs', "L'eggs pantyhose"), false);
    const compared = compareDeals({
      items: ['eggs'],
      offers: [verified({
        product: 'Eggs',
        validTo: '2026-11-01T00:00:00Z',
        packageAmount: null,
        packageUnit: '',
        checkoutPrice: 1,
      })],
      now,
    });
    assert.equal(compared.winner, null);
    assert.equal(compared.advertised.length, 0);
  });

  it('keeps Giant Food distinct and flags warehouse membership', () => {
    assert.equal(matchRetailerName('Giant Food').id, 'giant-food');
    assert.equal(matchRetailerName('Giant Food Stores').id, 'giant-company');
    assert.equal(matchRetailerName('Little Giant'), null);
    assert.equal(matchRetailerName('Costco').membership, true);
  });

  it('uses only the chosen branch in-store price', () => {
    const shelf = (store, price, channel = 'in-store') => verified({
      store, product: 'Large eggs', checkoutPrice: price, channel, packageUnit: 'ct',
    });
    const walk = groceryPriceIntent('What does it cost if I walk in near 30253?');
    assert.equal(walk.channel, 'in-store');
    assert.equal(groceryPriceIntent("I'm going there", { dealActive: true }).channel, 'in-store');
    assert.equal(groceryPriceIntent('At the register').channel, 'in-store');

    const ambiguous = compareDeals({
      items: ['1 ct large eggs'],
      offers: [shelf('Kroger Jonesboro Rd', 2.1), shelf('Kroger Highway 81', 3.4)],
      constraints: { channel: 'in-store' },
      now,
    });
    assert.equal(ambiguous.winner, null);
    assert.equal(ambiguous.ambiguous.length, 2);
    assert.doesNotMatch(groceryDealSpeech(ambiguous), /\$/);

    const chosen = compareDeals({
      items: ['1 ct large eggs'],
      offers: [
        shelf('Kroger Jonesboro Rd', 2.1),
        shelf('Kroger Jonesboro Rd', 9.99, 'pickup'),
        shelf('Kroger Jonesboro Rd', 8.5, 'delivery'),
        shelf('Kroger Highway 81', 3.4),
      ],
      constraints: { channel: 'in-store', branch: 'jonesboro' },
      now,
    });
    assert.equal(chosen.winner.store, 'Kroger Jonesboro Rd');
    assert.equal(chosen.winner.total, 2.1);
    const spoken = groceryDealSpeech(chosen);
    assert.match(spoken, /in store/);
    assert.match(spoken, /\$2\.10/);
    assert.doesNotMatch(spoken, /9\.99|8\.50/);

    const onlineOnly = compareDeals({
      items: ['1 ct large eggs'],
      offers: [shelf('Kroger Jonesboro Rd', 9.99, 'pickup')],
      constraints: { channel: 'in-store', branch: 'jonesboro' },
      now,
    });
    const unknown = composeGrocerySpeech({
      zip: '30253',
      comparison: onlineOnly,
      coverage: { quotes: [{ store: 'Kroger Jonesboro Rd', item: 'eggs', amount: 9.99 }], places: [], unavailable: [], notConnected: [], incomplete: [], unsupported: [] },
    });
    assert.match(unknown, /couldn't verify the in-store price/);
    assert.doesNotMatch(unknown, /9\.99/);

    const quoted = composeGrocerySpeech({
      zip: '30253',
      comparison: { channel: 'pickup', stops: 1, winner: null, partials: [], advertised: [], missing: ['shredded mozzarella'], writes: [] },
      coverage: { quotes: [{ store: 'Kroger - McDonough Crossing', item: 'shredded mozzarella', amount: 2, size: '8 oz' }], places: [], unavailable: [], notConnected: [], incomplete: [], unsupported: [] },
    });
    assert.match(quoted, /\$2\.00/);
    assert.doesNotMatch(quoted, /No usable offer for shredded mozzarella/);

    const expired = compareDeals({
      items: ['1 ct large eggs'],
      offers: [shelf('Kroger Jonesboro Rd', 2.1), { ...shelf('Kroger Jonesboro Rd', 1), validTo: '2026-11-22T04:59:00Z', stale: true }],
      constraints: { channel: 'in-store', branch: 'jonesboro' },
      now,
    });
    assert.equal(expired.winner.total, 2.1);
    const justExpired = compareDeals({
      items: ['1 ct large eggs'],
      offers: [{ ...shelf('Kroger Jonesboro Rd', 1), validTo: '2026-11-22T16:59:00Z' }],
      constraints: { channel: 'in-store', branch: 'jonesboro' },
      now: new Date('2026-11-22T17:00:00Z'),
    });
    assert.equal(justExpired.winner, null);
    assert.doesNotMatch(groceryDealSpeech(justExpired, { zip: '30253' }), /\$1\.00/);
  });

  it('reads a flyer price as advertised and unverified', () => {
    const offer = normalizeFlippItem({
      item_type: 'flyer',
      name: "Nellie's Free Range Eggs",
      merchant_name: 'Publix',
      current_price: 3.99,
      post_price_text: null,
      sale_story: 'SAVE UP TO $2.00',
      valid_from: '2026-11-18T05:00:00Z',
      valid_to: '2026-11-25T04:59:59Z',
      flyer_item_id: 1053610354,
    }, 'eggs', now);
    assert.equal(offer.stockVerified, false);
    const pictured = normalizeFlippItem({
      item_type: 'flyer',
      name: 'Kroger Brown or Powdered Sugar',
      merchant_name: 'Kroger',
      current_price: 2,
      post_price_text: 'With Card',
      clean_image_url: 'https://f.wishabi.net/page_items/441399706/1795419811/extra_large.jpg',
      flyer_item_id: 1055858041,
    }, 'sugar', now);
    assert.equal(pictured.link, pictured.image);
    assert.match(pictured.link, /page_items\/441399706/);
    assert.equal(offer.channel, 'advertised');
    assert.equal(offer.checkoutPrice, 3.99);
    assert.equal(offer.label, 'Advertised deal · stock unverified');
    const card = normalizeFlippItem({
      item_type: 'flyer',
      name: 'Kroger 80% Lean Ground Beef',
      merchant_name: 'Kroger',
      current_price: 4.99,
      post_price_text: 'lb with card',
      valid_to: '2026-11-27T04:59:59Z',
      flyer_item_id: 1,
    }, 'ground beef', now);
    assert.equal(card.conditional, true);
    assert.equal(card.checkoutPrice, null);
    assert.equal(card.priceUnit, 'lb');
    assert.equal(normalizeFlippItem({ item_type: 'ecom', name: 'Eggs', merchant_name: 'Publix', current_price: 1 }, 'eggs', now), null);
    const online = normalizeFlippItem({
      item_type: 'ecom', name: 'Orange Juice 59 oz', merchant_name: 'Walmart', current_price: 3.48, id: 9,
    }, 'orange juice', now, { online: true });
    assert.equal(online.channel, 'online');
    assert.equal(online.checkoutPrice, 3.48);
    assert.match(online.label, /not an in-store shelf price/);
    const juice = normalizeFlippItem({
      item_type: 'flyer', name: 'Tropicana Orange Juice', merchant_name: 'Kroger', current_price: 6, post_price_text: 'With Card',
    }, 'orange juice', now);
    assert.equal(juice.conditional, true);
    assert.match(juice.dealNote, /With Card/);
    const sale = normalizeFlippItem({
      item_type: 'flyer', name: "Uncle Matt's Organic Orange Juice", merchant_name: 'Publix', current_price: 6.99, sale_story: 'SAVE UP TO $2.00',
    }, 'orange juice', now);
    assert.match(sale.dealNote, /SAVE UP TO \$2\.00/);
    assert.equal(sale.checkoutPrice, 6.99);
  });

  it('speaks a price a named store sent and does not guess the ones that sent nothing', () => {
    const speech = composeGrocerySpeech({
      zip: '30253',
      comparison: {
        channel: 'pickup', stops: 1, winner: null, partials: [], missing: [], writes: [],
        requested: ['Walmart', 'Publix', 'Kroger'],
        item: 'orange juice',
        advertised: [{
          retailer: 'Walmart', store: 'Walmart', product: 'Orange Juice 59 oz',
          checkoutPrice: 3.48, advertisedPrice: 3.48, conditional: false,
          label: 'Online advertised price · not an in-store shelf price', channel: 'online', stockVerified: false,
        }],
      },
      coverage: { places: [], quotes: [], unavailable: [], notConnected: [], incomplete: [], unsupported: ['Walmart', 'Publix', 'ALDI', 'Target', 'Costco'] },
    });
    assert.match(speech, /\$3\.48/);
    assert.match(speech, /Walmart/);
    assert.match(speech, /Publix, Kroger did not return a price for orange juice/);
    assert.doesNotMatch(speech, /live price connection|ALDI|Target|Costco/);
  });
});


it('asks for a five-digit ZIP before looking up nearby offers', async () => {
  const requests = [];
  const result = await buildGroceryComparison({
    zip: 'Atlanta',
    items: ['rice'],
    fetcher: async (...args) => { requests.push(args); throw new Error('Unexpected lookup'); },
  });
  assert.deepEqual(requests, []);
  assert.match(result.speech, /What ZIP code/);
});
