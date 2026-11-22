import assert from 'node:assert/strict';
import { createInstacartList } from '../grocery-checkout.js';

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
