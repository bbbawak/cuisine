import assert from 'node:assert/strict';
import { buildGroceryComparison } from '../grocery-deals.js';
import { groceryPriceIntent } from '../../shared/grocery-prices.js';

describe('Public grocery website evidence', () => {
  it('uses the same measured product from both retailer pages without ranking online offers as store prices', async () => {
    const item = 'cranberry juice 64 ounces';
    const seen = [];
    const result = await buildGroceryComparison({
      zip: '30253', items: [item], constraints: { retailers: ['Kroger', 'Walmart'], channel: 'in-store' },
      fetcher: async url => {
        seen.push(url);
        if (url.includes('wishabi.com')) return { ok: true, json: async () => ({ items: [] }) };
        const walmart = url.includes('walmart.com');
        const offer = { '@type': 'Offer', price: walmart ? 3.67 : 3.79, priceCurrency: 'USD',
          availability: 'https://schema.org/InStock', seller: { name: walmart ? 'Walmart' : 'Kroger' } };
        return { ok: true, text: async () => '<script type="application/ld+json">' + JSON.stringify({
          '@type': 'Product', name: 'Ocean Spray Cranberry Juice Cocktail, 64 fl oz Bottle', offers: offer,
        }) + '</script>' };
      },
    });
    assert.equal(seen.length, 3);
    assert.deepEqual(result.comparison.publicSources.map(row => row.priceCents), [379, 367]);
    assert.match(result.speech, /Kroger shows \$3\.79 online and Walmart shows \$3\.67 online/);
    assert.match(result.speech, /couldn’t verify those two for in-store/);
    assert.doesNotMatch(result.speech, /lowest verified/);
  });

  it('continues the flour coupon lookup when the user gives the ZIP', () => {
    const request = groceryPriceIntent('30253', { awaitingZip: true, rememberedStores: ['Kroger'], rememberedItem: 'flour' });
    assert.deepEqual([request.zip, request.stores, request.item], ['30253', ['Kroger'], 'flour']);
  });
});
