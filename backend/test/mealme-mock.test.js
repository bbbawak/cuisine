import assert from 'node:assert/strict';
import {mockEnabled,mockQuote,mockCheckout,mockRestaurants} from '../mealme-mock.js';
describe('MealMe mock sandbox',()=>{
  it('requires explicit opt-in',()=>{
    assert.equal(mockEnabled({}),false);
    assert.equal(mockEnabled({MEALME_MODE:'mock'}),true);
  });
  it('compares deterministic simulated per-package prices',()=>{
    const quote=mockQuote([{name:'chicken'},{name:'rice'}]);
    assert.equal(quote.simulated,true);
    assert.equal(quote.stores[0].subtotalCents,1048);
    assert.ok(quote.stores[1].subtotalCents>1048);
    assert.equal(mockQuote([{name:'unlisted product'}]).stores[0].complete,false);
    assert.throws(()=>mockQuote([]));
  });
  it('requires confirmation and never charges or creates a real order',()=>{
    const input={items:[{name:'eggs'}],storeId:'market-a'};
    assert.throws(()=>mockCheckout(input));
    const result=mockCheckout({...input,confirmed:true});
    assert.equal(result.charged,false);
    assert.equal(result.ordered,false);
    assert.throws(()=>mockCheckout({...input,items:[{name:'unlisted'}],confirmed:true}));
  });
  it('clearly labels fictional dining results',()=>{
    assert.equal(mockRestaurants({query:'Italian',area:'30253'}).simulated,true);
    assert.throws(()=>mockRestaurants({query:'Italian',area:''}));
  });
});
