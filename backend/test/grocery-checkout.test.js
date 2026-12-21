import assert from 'node:assert/strict';
import { createInstacartList, nearbyInstacartStores } from '../grocery-checkout.js';

describe('Instacart grocery list handoff', () => {
  it('sends only grocery details and preserves measured and unparsed amounts', async () => {
    let payload;
    const result = await createInstacartList([
      { name: 'Rice', amount: '500 g', owner: 'private' },
      { name: 'Olive oil', amount: '1 1/2 tbsp' },
      { name: 'Parsley', amount: 'a small bunch' },
    ], {
      apiKey: 'test-key', development: true, title: '  Jollof groceries  ',
      fetcher: async (endpoint, init) => {
        assert.equal(endpoint, 'https://connect.dev.instacart.tools/idp/v1/products/products_link');
        assert.equal(init.headers.Authorization, 'Bearer test-key');
        payload = JSON.parse(init.body);
        return Response.json({ products_link_url: 'https://www.instacart.com/store/shopping_lists/abc' });
      },
    });
    assert.equal(payload.title, 'Jollof groceries');
    assert.deepEqual(payload.line_items, [
      { name: 'Rice', display_text: 'Rice · 500 g', line_item_measurements: [{ quantity: 500, unit: 'g' }] },
      { name: 'Olive oil', display_text: 'Olive oil · 1 1/2 tbsp', line_item_measurements: [{ quantity: 1.5, unit: 'tablespoon' }] },
      { name: 'Parsley', display_text: 'Parsley · a small bunch' },
    ]);
    assert.equal(result.url, 'https://www.instacart.com/store/shopping_lists/abc');
  });

  it('rejects empty carts and fails clearly without provider credentials', async () => {
    await assert.rejects(createInstacartList([], { apiKey: 'test' }), { status: 400 });
    await assert.rejects(createInstacartList([{ name: 'Rice' }]), { status: 503 });
  });

  it('refuses a non-Instacart URL and does not proxy a failed provider response', async () => {
    for (const response of [
      Response.json({ products_link_url: 'https://instacart.com.example.org/' }),
      Response.json({ products_link_url: 'https://www.instacart.com/' }, { status: 401 }),
    ]) {
      await assert.rejects(createInstacartList([{ name: 'Rice' }], { apiKey: 'test', fetcher: async () => response }), { status: 502 });
    }
  });
});

describe('Instacart ZIP coverage', () => {
  it('offers named lists only for returned stores in that ZIP', async () => {
    const { groceryHandoffCatalog } = await import('../../shared/grocery-handoff.js');
    const nearby = await nearbyInstacartStores('01453', { apiKey: 'test', fetcher: async url => {
      assert.equal(new URL(url).searchParams.get('postal_code'), '01453');
      return Response.json({ retailers: [{ retailer_key: 'wegmans', name: 'Wegmans' }] });
    } });
    const stores = groceryHandoffCatalog({ instacart: true, nearby });
    assert.equal(stores.find(store => store.id === 'wegmans').mode, 'shopping-list');
    assert.equal(stores.find(store => store.id === 'publix').mode, 'copy-list');
  });

  it('makes no coverage claim for invalid ZIPs or inaccessible retailer data', async () => {
    assert.deepEqual(await nearbyInstacartStores('123', { apiKey: 'test', fetcher: assert.fail }), []);
    assert.deepEqual(await nearbyInstacartStores('30253', { apiKey: 'test', fetcher: async () => new Response(null, { status: 403 }) }), []);
  });
});
