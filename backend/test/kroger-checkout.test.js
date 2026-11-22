import assert from 'node:assert/strict';
import { addKrogerCart, exchangeKrogerCode, findKrogerProducts, krogerAuthorization, validKrogerState } from '../kroger-checkout.js';

describe('Kroger cart integration', () => {
  const config = { clientId: 'test-app', redirectUri: 'https://example.test/api/shopping/kroger/callback', clientSecret: 'test-secret' };

  it('requests the registered scopes and validates an exact authorization state', () => {
    const auth = krogerAuthorization(config);
    const query = new URL(auth.url).searchParams;
    assert.equal(query.get('scope'), 'cart.basic:write product.compact');
    assert.equal(query.get('redirect_uri'), config.redirectUri);
    assert.ok(validKrogerState(auth.state, query.get('state')));
    assert.equal(validKrogerState(auth.state, krogerAuthorization(config).state), false);
  });

  it('exchanges the authorization code on the backend', async () => {
    const accessToken = await exchangeKrogerCode('test-code', { ...config, fetcher: async (url, request) => {
      assert.equal(new URL(url).pathname, '/v1/connect/oauth2/token');
      assert.equal(request.body.get('grant_type'), 'authorization_code');
      assert.equal(request.body.get('redirect_uri'), config.redirectUri);
      return Response.json({ access_token: 'test-access' });
    } });
    assert.equal(accessToken, 'test-access');
  });

  it('searches for store-specific products and adds only the chosen package quantity', async () => {
    const upc = '0001111033490';
    const products = await findKrogerProducts('rice', '01400943', 'test-access', async (url) => {
      assert.equal(new URL(url).searchParams.get('filter.locationId'), '01400943');
      return Response.json({ data: [{ upc, description: 'Long grain rice', items: [{ size: '1 lb' }] }] });
    });
    assert.deepEqual(products, [{ upc, name: 'Long grain rice', size: '1 lb' }]);
    await addKrogerCart([{ ...products[0], quantity: 2 }], 'test-access', async (url, request) => {
      assert.equal(new URL(url).pathname, '/v1/cart/add');
      assert.equal(request.method, 'PUT');
      assert.deepEqual(JSON.parse(request.body), { items: [{ upc, quantity: 2 }] });
      return new Response(null, { status: 204 });
    });
    await assert.rejects(addKrogerCart([{ upc, quantity: 0.5 }], 'test-access'), /package quantities/);
  });
});
