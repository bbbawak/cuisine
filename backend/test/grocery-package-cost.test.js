import { groceryQuantityError, readAmount } from '../../shared/grocery-merge.js';
import assert from 'node:assert/strict';
import { packageSurplus, purchaseCost, splitGroceryQuantity, summarizeGroceryBaskets } from '../../shared/grocery-package-cost.js';
import { krogerProductQuote } from '../kroger-checkout.js';
import { groceryPriceIngredient, groceryPriceItems } from '../../shared/grocery-prices.js';

describe('Kroger measured grocery quotes', () => {
  it('keeps a named single-item request and measured unchecked groceries', () => {
    assert.equal(groceryPriceIngredient('How much does mozzarella cost near 30253?'), 'mozzarella');
    assert.deepEqual(splitGroceryQuantity('2 lb mozzarella'), { name: 'mozzarella', amount: '2 lb' });
    assert.deepEqual(groceryPriceItems(null, { items: [
      { name: 'Mozzarella', amount: '2 lb' }, { name: 'Eggs', done: true },
    ] }), ['2 lb Mozzarella']);
  });

  it('compares actual package counts using regular prices', async () => {
    assert.deepEqual(purchaseCost('2 lb', '16 oz', 3), { packages: 2, total: 6, unitCost: 6.61, unit: 'kg' });
    assert.equal(purchaseCost('500 g', '16 fl oz', 4), null);
    const fetcher = async () => Response.json({ data: [
      { description: 'Mozzarella 8 oz', items: [{ size: '8 oz', price: { regular: 2, promo: 1 } }] },
      { description: 'Mozzarella 16 oz', items: [{ size: '16 oz', price: { regular: 3.5 } }] },
    ] });
    const result = await krogerProductQuote('mozzarella', '111', 'fake', fetcher, '2 lb');
    assert.equal(result.purchase.total, 7);
    assert.equal(result.purchase.packages, 2);
    const noMatch = await krogerProductQuote('whole groundnuts', '111', 'fake',
      async () => Response.json({ data: [{ description: 'Groundnuts Peanut Butter', items: [{ size: '16 oz', price: { regular: 2 } }] }] }), '2 lb');
    assert.equal(noMatch, null);
  });

  it('never ranks a cheaper partial subtotal ahead of a complete estimate', () => {
    const items = [{ name: 'rice', amount: '1 lb' }, { name: 'beans', amount: '1 lb' }];
    const baskets = summarizeGroceryBaskets(items, [
      { storeId: 'A', store: 'A', item: 'rice', purchase: { total: 2 } },
      { storeId: 'B', store: 'B', item: 'rice', purchase: { total: 4 } },
      { storeId: 'B', store: 'B', item: 'beans', purchase: { total: 3 } },
    ]);
    assert.equal(baskets[0].store, 'B');
    assert.deepEqual(baskets[1].missing, ['beans']);
  });
});

it('uses cooking volume to buy whole packages without guessing density', () => {
  assert.equal(purchaseCost('1 tsp', '2 fl oz', 3).packages, 1);
  assert.equal(purchaseCost('2 cups', '8 fl oz', 3).packages, 2);
  assert.equal(purchaseCost('1 tsp', '1.85 oz', 3), null);
  assert.deepEqual(splitGroceryQuantity('2 fl oz vanilla'), { name: 'vanilla', amount: '2 fl oz' });
});


it('shows unused package contents without converting weight to volume', () => {
  assert.deepEqual(packageSurplus('100 ml', '250 ml', 1), { amount: 150, unit: 'ml' });
  assert.equal(packageSurplus('250 ml', '250 ml', 1), null);
  assert.equal(packageSurplus('1 tsp', '1 oz', 1), null);
});

describe('measured punch groceries', () => {
  it('searches for the produce name and computes an explicitly sized multipack', () => {
    assert.deepEqual(splitGroceryQuantity('1 piece orange'), {name: 'orange', amount: '1 piece'});
    assert.deepEqual(purchaseCost('1 piece', '1 ct', 0.99), {packages: 1, total: 0.99, unitCost: 0.99, unit: 'each'});
    assert.deepEqual(purchaseCost('500 ml', '12 ct / 12 fl oz', 5.49), {packages: 1, total: 5.49, unitCost: 1.29, unit: 'L'});
    assert.equal(purchaseCost('1 piece', '3 lb', 4.99), null);
  });
});

describe('grocery quantities agree across editing and price comparison', () => {
  it('accepts every supported household fraction and locale decimal', () => {
    for (const text of ['1/2 lb','0 1/2 cup','⅜ cup','1½ lb','1 1/2 tbsp','2⅔ cups','1,5 lb','500g','1 bunch']) assert.equal(groceryQuantityError(text), '', text);
    assert.equal(readAmount('1,5 lb').amount, 1.5);
  });
  it('rejects malformed, zero or negative quantities without silently using numerators', () => {
    for (const text of ['1/0 lb','1 2/0 cup','1/2/3 lb','1 / 0 lb','0 cup','-1 cup','1 -2 cup','0/2 cup','foo','1.2.3 cup']) assert.ok(groceryQuantityError(text), text);
    assert.equal(purchaseCost('1/0 lb','8 oz',2),null);
    assert.equal(purchaseCost('1 constructor','8 oz',2),null);
  });
  it('searches the food and buys enough actual packages for fractional quantities', ()=>{
    assert.deepEqual(splitGroceryQuantity('1½ lb Mozzarella'),{name:'Mozzarella',amount:'1½ lb'});
    assert.deepEqual(splitGroceryQuantity('⅜ cup milk'),{name:'milk',amount:'⅜ cup'});
    assert.deepEqual(splitGroceryQuantity('500g rice'),{name:'rice',amount:'500 g'});
    assert.deepEqual(splitGroceryQuantity('7 Up soda'),{name:'7 Up soda',amount:''});
    assert.equal(purchaseCost('1 1/2 lb','8 oz',3).total,9);
    assert.equal(purchaseCost('⅜ cup','2 fl oz',2).packages,2);
    assert.equal(purchaseCost('1,5 lb','16 oz',4).total,8);
  });
});
