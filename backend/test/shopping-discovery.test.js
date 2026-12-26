import assert from 'node:assert/strict';
import { nearbyInstacartRetailers } from '../shopping-discovery.js';
import { groceryOrderIntent } from '../../shared/grocery-order.js';
import { commerceVoiceIntent } from '../../shared/chloe-commerce-intent.js';
import { convertForDisplay } from '../../shared/units.js';
import { recipeForServings, parseQuantity } from '../../shared/pantry-match.js';

describe('Chloe unified shopping', () => {
  it('queries actual Instacart v1 retailer endpoint with ZIP and country and deduplicates', async () => {
    const result = await nearbyInstacartRetailers({ postalCode: '30253', apiKey: 'test', fetcher: async (url, options) => {
      assert.equal(url, 'https://connect.instacart.com/idp/v1/retailers?postal_code=30253&country_code=US');
      assert.equal(options.headers.Authorization, 'Bearer test');
      return Response.json({ retailers: [
        { retailer_key: 'publix', name: 'Publix' },
        { retailer_key: 'publix', name: 'Duplicate' },
        { retailer_key: 'aldi', name: 'ALDI' },
        { retailer_key: 'invalid key', name: 'Invalid' },
      ] });
    }});
    assert.deepEqual(result.retailers, [{ key: 'publix', name: 'Publix' }, { key: 'aldi', name: 'ALDI' }]);
    assert.equal(result.provider, 'instacart');
  });
  it('supports Canadian postal codes and the documented development host', async () => {
    await nearbyInstacartRetailers({ postalCode: 'M5V 2T6', countryCode: 'CA', apiKey:'test', development:true,
      fetcher: async url => { assert.equal(url, 'https://connect.dev.instacart.tools/idp/v1/retailers?postal_code=M5V2T6&country_code=CA');return Response.json({ retailers:[] }); } });
  });
  it('handles missing credentials, invalid locations, provider failures and invalid responses', async () => {
    await assert.rejects(nearbyInstacartRetailers({ postalCode:'12345' }),{status:503});
    await assert.rejects(nearbyInstacartRetailers({ postalCode:'street', apiKey:'test' }),{status:400});
    await assert.rejects(nearbyInstacartRetailers({ postalCode:'12345', apiKey:'test', fetcher:async()=>Response.json({}, {status:403}) }),{status:502});
    await assert.rejects(nearbyInstacartRetailers({ postalCode:'12345', apiKey:'test', fetcher:async()=>Response.json({}) }),{status:502});
    await assert.rejects(nearbyInstacartRetailers({ postalCode:'12345', apiKey:'test', fetcher:async()=>{throw Error('network');} }),{status:502});
  });
  it('routes discovery and fulfillment but not price queries or payment to discovery', () => {
    assert.equal(groceryOrderIntent('Which grocery stores are near 30253?').zip,'30253');
    assert.equal(groceryOrderIntent('Find nearby grocery stores').kind,'nearby-retailers');
    assert.equal(groceryOrderIntent('I want grocery delivery').fulfillment,'delivery');
    assert.equal(groceryOrderIntent('Pickup for my Kroger grocery cart').store,'kroger');
    assert.equal(groceryOrderIntent('Grocery delivery from Walmart').store,'walmart');
    assert.equal(groceryOrderIntent('Compare grocery stores by price'),null);
    assert.equal(groceryOrderIntent('Pay for the grocery delivery order').kind,'place-or-pay');
    assert.equal(groceryOrderIntent('Add two pounds of chicken to my Instacart for pickup').item.name.toLowerCase(),'chicken');
    assert.equal(groceryOrderIntent('Do not find nearby grocery stores'),null);
  });
  it('keeps the store name out of a signed-in commerce item', () => {
    const intent = commerceVoiceIntent('Add two pounds of chicken to my Instacart for pickup', null);
    assert.deepEqual(intent.actions[0].patch.add, [{ name: 'chicken', quantity: 2, unit: 'pound' }]);
  });
  it('scales a two-person recipe precisely to four, without converting weights to volume', () => {
    const recipe={servings:2,ingredients:[{name:'rice',amount:'1/2',unit:'cup'},{name:'chicken',amount:'250',unit:'g'},{name:'salt',amount:'1/4',unit:'tsp'}],steps:[]};
    const scaled=recipeForServings(recipe,4);
    assert.deepEqual(scaled.ingredients.map(i=>i.amount),['1','500','0.5']);
    assert.equal(recipe.ingredients[1].amount,'250');
    assert.equal(convertForDisplay('500','g','us').unit,'oz');
    assert.ok(parseQuantity(convertForDisplay('1','g','us').amount)>0);
    assert.ok(parseQuantity(convertForDisplay('1','ml','us').amount)>0);
  });
});
