import assert from 'node:assert/strict';
import { basketSpeech, compareZipPrices, productLink, promoSpeech, resolveShoppingZip, zipCompareSpeech } from '../../shared/grocery-zip-compare.js';
import { groceryPriceIntent } from '../../shared/grocery-prices.js';
import { retailerById } from '../../shared/grocery-retailers.js';

const cocktail = {
  kroger: {
    retailer: 'Kroger', store: 'Kroger on Jonesboro Road', zip: '30253', fulfillment: 'pickup',
    product: 'Ocean Spray Cranberry Juice Cocktail', size: '64 fl oz', variant: 'cranberry-cocktail',
    regularCents: 379, priceCents: 379, evidence: 'local',
  },
  walmart: {
    retailer: 'Walmart', product: 'Ocean Spray Cranberry Juice Cocktail', size: '64 fl oz', variant: 'cranberry-cocktail',
    priceCents: 298, evidence: 'online',
  },
  publix: {
    retailer: 'Publix', product: 'Ocean Spray Juice Cocktail Cranberry', size: '64 fl oz', variant: 'cranberry-cocktail',
    priceCents: 419, evidence: 'online',
  },
  aldi: {
    retailer: 'ALDI', product: "Nature's Nectar 100% Cranberry Juice", size: '64 fl oz', variant: '100-cranberry',
    match: 'alternative', evidence: 'link',
  },
  target: {
    retailer: 'Target', product: 'Ocean Spray Cranberry Juice Cocktail', variant: 'cranberry-cocktail', evidence: 'link',
  },
};

describe('ZIP grocery comparison', () => {
  it('names the Kroger pickup price and keeps Walmart and Publix online', () => {
    assert.equal(resolveShoppingZip({ request: '30253', active: '30318', saved: '30000' }), '30253');
    assert.equal(retailerById('sams').finder, 'https://www.samsclub.com/club-finder');
    assert.equal(groceryPriceIntent("What's the price at Sam's Club near 30253").stores.includes("Sam's Club"), true);
    const ranked = compareZipPrices({
      zip: '30253', fulfillment: 'pickup', query: 'cranberry juice',
      quotes: [cocktail.kroger, cocktail.walmart, cocktail.publix, cocktail.aldi, cocktail.target, {
        retailer: 'Publix', zip: '27587', evidence: 'local', fulfillment: 'pickup', priceCents: 999, regularCents: 999,
        product: 'Ocean Spray Cranberry Juice Cocktail', variant: 'cranberry-cocktail',
      }],
    });
    assert.equal(ranked.local.length, 1);
    assert.equal(ranked.local[0].rankCents, 379);
    assert.equal(ranked.online.map((row) => row.priceCents).join(','), '298,419');
    assert.equal(ranked.alternatives[0].retailer, 'ALDI');
    assert.equal(ranked.links.some((row) => row.retailer === 'Target'), true);
    assert.equal(productLink('Kroger', 'cranberry-cocktail').includes('0003120020007'), true);
    const speech = zipCompareSpeech(ranked);
    assert.equal(speech, 'Kroger on Jonesboro Road lists the 64-ounce bottle at $3.79. Walmart shows $2.98 online and Publix shows $4.19 online. I couldn’t verify those two for pickup near you.');
    const cheapest = compareZipPrices({ zip: '30253', fulfillment: 'pickup', query: 'cranberry juice', quotes: [cocktail.kroger, cocktail.walmart] });
    assert.equal(cheapest.local[0].retailer, 'Kroger');
    assert.equal(cheapest.online[0].retailer, 'Walmart');
  });

  it('keeps an unverified coupon off the default price and switches ZIP and variant', () => {
    const deal = promoSpeech({ promoCents: 279, promoTerms: 'unverified', regularCents: 379 });
    assert.match(deal, /\$2\.79/);
    assert.match(deal, /unverified/);
    assert.match(deal, /\$3\.79/);
    const moved = compareZipPrices({
      zip: '30243', fulfillment: 'delivery', query: '100% cranberry juice',
      quotes: [
        { retailer: 'Publix', zip: '27587', evidence: 'local', fulfillment: 'delivery', priceCents: 419, regularCents: 419, product: 'Ocean Spray Cranberry Juice Cocktail', variant: 'cranberry-cocktail' },
        { retailer: 'ALDI', zip: '30243', evidence: 'local', fulfillment: 'delivery', priceCents: 349, regularCents: 349, product: "Nature's Nectar 100% Cranberry Juice", variant: '100-cranberry', size: '64 fl oz', store: 'ALDI McDonough' },
      ],
    });
    assert.equal(moved.local.length, 1);
    assert.equal(moved.local[0].retailer, 'ALDI');
    assert.equal(moved.alternatives.length, 0);
  });

  it('labels a partial basket and keeps a timed-out store from erasing the others', () => {
    const partial = basketSpeech({ store: 'Publix', complete: false, subtotalCents: 419, missing: ['sparkling water'], feeCents: null });
    assert.match(partial, /Partial subtotal/);
    assert.match(partial, /sparkling water/);
    assert.match(partial, /Fees were not verified/);
    const ranked = compareZipPrices({
      zip: '30253', fulfillment: 'pickup', query: 'cranberry juice',
      quotes: [cocktail.kroger, { retailer: 'Target', evidence: 'failed', product: 'Ocean Spray Cranberry Juice Cocktail' }],
    });
    assert.equal(ranked.local[0].rankCents, 379);
    assert.equal(ranked.failed[0].retailer, 'Target');
  });
});

describe('Everyday price phrasing', () => {
  it('prices “how much are” and “what do … cost” but not amounts or cooking time', async () => {
    const { groceryPriceIntent: intent } = await import('../../shared/grocery-prices.js');
    const assert = (await import('node:assert/strict')).default;
    assert.equal(intent('How much are eggs near 30253?').item, 'eggs');
    assert.equal(intent('What do eggs cost near 30253?').zip, '30253');
    assert.equal(intent('How much are eggs?').kind, 'need-zip');
    for (const phrase of ['How much do I need?', 'How much does it take?', 'How much is it?', 'How much rice do I need?']) assert.equal(intent(phrase), null, phrase);
  });
});
