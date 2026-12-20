import test from 'node:test';
import assert from 'node:assert/strict';
import {mockSearch,mockQuote,mockCheckout,dollars} from '../src/lib/mealmeMock.ts';
test('mock catalog filters products and never presents real merchants',()=>{
 assert.equal(mockSearch('grocery','milk').length,2);
 assert.equal(mockSearch('restaurant','jollof')[0].id,'demo-kitchen');
 assert.equal(mockSearch('grocery','nonexistent').length,0);
 assert.ok(mockSearch('grocery').every(s=>s.id.startsWith('demo-')));
});
test('cart comparison, fees, quantity and integer cents',()=>{
 const lines=[{productId:'milk',quantity:2},{productId:'eggs',quantity:1}];
 const a=mockQuote('demo-market',lines,'delivery');const b=mockQuote('demo-pantry',lines,'pickup');
 assert.equal(a.subtotalCents,1127); assert.equal(a.totalCents,1605); assert.notEqual(a.subtotalCents,b.subtotalCents);
 assert.equal(dollars(a.totalCents),'$16.05');
});
test('invalid, duplicate and out-of-store products rejected',()=>{
 for(const items of [[{productId:'fake',quantity:1}],[{productId:'milk',quantity:0}],[{productId:'milk',quantity:1.5}],[{productId:'milk',quantity:100}],[{productId:'milk',quantity:1},{productId:'milk',quantity:1}]]) assert.throws(()=>mockQuote('demo-market',items,'pickup'));
});
test('checkout requires confirmation and never places or charges an order',()=>{
 const lines=[{productId:'rice',quantity:1}];
 assert.throws(()=>mockCheckout('demo-market',lines,'pickup',false));
 assert.throws(()=>mockCheckout('demo-market',[],'pickup',true));
 const order=mockCheckout('demo-market',lines,'pickup',true);
 assert.equal(order.mode,'mock');assert.equal(order.status,'simulated');assert.equal(order.charged,false);assert.equal(order.orderPlaced,false);
});
