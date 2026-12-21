import assert from 'node:assert/strict';
import { applyShopList, commerceBlock, shopUtterance } from '../../shared/chloe-shop-list.js';

describe('hands-free grocery list edits', () => {
  it('adds a measured food and does not duplicate it', () => {
    const added = applyShopList([], shopUtterance('Add two gallons of milk'));
    assert.equal(added.changed, true);
    assert.equal(added.items[0].name, 'milk');
    assert.equal(added.items[0].amount, '2 gallon');
    assert.match(added.say, /I added 2 gallon milk/);
    const again = applyShopList(added.items, shopUtterance('Add two gallons of milk'));
    assert.equal(again.changed, false);
    assert.equal(again.items.length, 1);
    assert.match(again.say, /already on the list/);
  });

  it('removes, checks off, and reads the list that was saved', () => {
    const start = applyShopList([], shopUtterance('Add orange juice and some bread')).items;
    const removed = applyShopList([{ id: '1', name: 'Onion', amount: '2', done: false }, ...start], shopUtterance('Remove onions. I already have some.'));
    assert.equal(removed.items.some((item) => item.name === 'Onion'), false);
    const bought = applyShopList(removed.items, shopUtterance('I got the milk'));
    assert.equal(bought.changed, false);
    const juice = applyShopList(removed.items, shopUtterance('I got the orange juice'));
    assert.equal(juice.items.find((item) => item.name === 'orange juice').done, true);
    assert.match(applyShopList(juice.items, shopUtterance("What's next?")).say, /bread/);
    assert.match(applyShopList(juice.items, shopUtterance('How many bread do I need?')).say, /not recorded|bread/i);
  });

  it('refuses an invented total, coupon, sale list, pickup, and delivery', () => {
    assert.match(applyShopList([{ name: 'Rice', amount: '1 bag', done: false }], shopUtterance('How much have I spent?')).say, /won’t invent a total/);
    assert.doesNotMatch(applyShopList([{ name: 'Rice', amount: '1 bag', done: false, price: 4.5 }], shopUtterance('How much have I spent?')).say, /84\.75|2\.49/);
    assert.match(applyShopList([{ name: 'Rice', price: 4.5, done: false }], shopUtterance('How much have I spent?')).say, /\$4\.50/);
    for (const line of [
      commerceBlock('Apply the coupon too.'),
      commerceBlock("What's on sale at Publix this week?"),
      commerceBlock('Find a pickup slot after work.'),
      commerceBlock('When will my groceries arrive?'),
      commerceBlock('Can I get these groceries delivered?'),
    ]) {
      assert.ok(line);
      assert.doesNotMatch(line, /\$\d/);
    }
  });
});
