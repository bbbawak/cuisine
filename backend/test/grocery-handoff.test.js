import assert from 'node:assert/strict';
import { groceryHandoffCatalog, groceryStoreId, resolveGroceryHandoff } from '../../shared/grocery-handoff.js';

const ids = (rows) => rows.map((store) => store.id);
const modes = (rows) => Object.fromEntries(rows.map((store) => [store.id, store.mode]));

describe('grocery handoff', () => {
  it('offers a copy for every store when no retailer is connected', () => {
    const stores = groceryHandoffCatalog();
    assert.deepEqual(ids(stores), ['kroger', 'instacart', 'publix', 'walmart', 'aldi', 'target', 'costco', 'doordash', 'ubereats']);
    assert.ok(stores.every((store) => store.mode === 'copy-list' && store.label === 'Copy list'));
    assert.equal(JSON.stringify(stores).includes('Northfork'), false);
    assert.equal(JSON.stringify(stores).includes('Destini'), false);
    assert.equal(JSON.stringify(stores).includes('SideChef'), false);
    assert.equal(JSON.stringify(stores).includes('$'), false);
  });

  it('turns on Review cart and a shopping list only for the connections that exist', () => {
    const kroger = modes(groceryHandoffCatalog({ kroger: true }));
    assert.equal(kroger.kroger, 'review-cart');
    assert.equal(kroger.publix, 'copy-list');
    assert.equal(kroger.walmart, 'copy-list');
    const lists = modes(groceryHandoffCatalog({ instacart: true }));
    assert.equal(lists.instacart, 'shopping-list');
    assert.equal(lists.publix, 'shopping-list');
    assert.equal(lists.walmart, 'copy-list');
    assert.equal(lists.kroger, 'copy-list');
    const both = groceryHandoffCatalog({ kroger: true, instacart: true });
    assert.equal(both.find((store) => store.id === 'kroger').label, 'Review cart');
    assert.match(both.find((store) => store.id === 'kroger').detail, /never claims an order is placed/i);
    assert.match(both.find((store) => store.id === 'publix').detail, /Instacart/);
    assert.match(both.find((store) => store.id === 'publix').detail, /choose Publix/);
    assert.match(resolveGroceryHandoff('Walmart', { kroger: true, instacart: true }).detail, /Copy this list and add it at Walmart/);
  });

  it('recognizes the store id Chloe already sends', () => {
    assert.equal(groceryStoreId('Uber Eats'), 'ubereats');
    assert.equal(groceryStoreId('publix'), 'publix');
    assert.equal(groceryStoreId('choose'), '');
    assert.equal(resolveGroceryHandoff('northfork'), null);
  });
});
