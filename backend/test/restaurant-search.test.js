import assert from 'node:assert/strict';
import { findRestaurants } from '../restaurant-search.js';
import { diningIntent } from '../../shared/dining-intent.js';

describe('Chloe dining',()=>{
  it('preserves the cuisine and user-supplied location from voice',()=>{
    assert.deepEqual(diningIntent('Find me Italian restaurants near Atlanta'),{query:'Italian',area:'Atlanta',mode:'find'});
    assert.equal(diningIntent('Find restaurants near me').area,'');
    assert.equal(diningIntent('Reserve a table').mode,'reserve');
    assert.equal(diningIntent('Order takeout').mode,'order');
    assert.equal(diningIntent('Cook Italian food'),null);
    // Speech transcripts end with a period; it is not part of the city.
    assert.equal(diningIntent('Find me Italian restaurants near Atlanta.').area,'Atlanta');
  });
  it('uses Places API v1 with minimal field mask and no invented location or restaurant details',async()=>{
    const result=await findRestaurants({ query:'Italian',area:'Atlanta',apiKey:'test',fetcher:async(url,options)=>{
      assert.equal(url,'https://places.googleapis.com/v1/places:searchText');
      assert.equal(options.headers['X-Goog-Api-Key'],'test');
      assert.equal(options.headers['X-Goog-FieldMask'],'places.id,places.displayName,places.formattedAddress');
      assert.equal(JSON.parse(options.body).textQuery,'Italian in Atlanta');
      return Response.json({places:[{id:'abc',displayName:{text:'Example'},formattedAddress:'123 Example St',rating:5},{id:'abc',displayName:{text:'Duplicate'},formattedAddress:'123 Example St'}]});
    }});
    assert.deepEqual(result,{restaurants:[{id:'abc',name:'Example',address:'123 Example St'}],provider:'Google Maps'});
  });
  it('declines missing credentials, missing city and provider failures',async()=>{
    await assert.rejects(findRestaurants({area:'Atlanta'}),{status:503});
    await assert.rejects(findRestaurants({apiKey:'test'}),{status:400});
    await assert.rejects(findRestaurants({area:'Atlanta',apiKey:'test',fetcher:async()=>Response.json({}, {status:403})}),{status:502});
  });
});
