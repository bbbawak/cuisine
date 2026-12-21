import assert from 'node:assert/strict';
import { createMealMeDiscovery } from '../mealme-discovery.js';

describe('MealMe fulfillment selection (no provider calls)', () => {
  for (const mode of ['pickup','delivery']) {
    it('forwards '+mode+' to v2 discovery and never calls order endpoints', async () => {
      const urls = [];
      const fetcher = async (url, options) => {
        const parsed = new URL(url); urls.push(parsed);
        assert.equal(options.method, 'GET');
        const body = parsed.pathname.endsWith('/account') ? { data: { apiCallsFree: true } } : { data: { restaurants: [] } };
        return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
      };
      const discover = createMealMeDiscovery({ env: { MEALME_DISCOVERY_ENABLED: '1', MEALME_DISCOVERY_API:'v2', MEALME_API_KEY:'fixture-only' }, consumeLimit:async()=>true, fetcher });
      const result = await discover({ actorId:'fixture', body: { zipCode:'30303', type:'grocery', fulfillment:mode } });
      assert.equal(result.status, 200);
      assert.equal(urls.length, 2);
      assert.equal(urls[1].searchParams.get('fulfillment'), mode);
      assert.equal(urls.some(url=>url.pathname.includes('order')),false);
    });
  }
  it('rejects unsupported modes before network access', async () => {
    const discover = createMealMeDiscovery({ env:{MEALME_DISCOVERY_ENABLED:'1',MEALME_DISCOVERY_API:'v2',MEALME_API_KEY:'fixture-only'}, fetcher:()=>assert.fail('unexpected call') });
    assert.equal((await discover({actorId:'fixture',body:{zipCode:'30303',type:'grocery',fulfillment:'in-store'}})).status,400);
  });
});
