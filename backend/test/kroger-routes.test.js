import assert from 'node:assert/strict';
import { krogerCallback, krogerRoutes } from '../kroger-routes.js';

describe('Cuisine Kroger cart review', () => {
  it('only advertises cart setup when the backend callback configuration is valid', () => {
    const redirectUri = 'https://cuisine.example/api/shopping/kroger/callback';
    const config = { clientId: 'test', clientSecret: 'simulated-secret', redirectUri };
    assert.equal(krogerCallback(config)?.href, redirectUri);
    assert.equal(krogerCallback({ ...config, clientSecret: ' ' }), null);
    assert.equal(krogerCallback({ ...config, redirectUri: 'https://cuisine.example/home' }), null);
  });

  it('takes a guest from OAuth to store and product review and adds only confirmed packages once', async () => {
    const origin = 'https://cuisine.example';
    const cookies = new Map();
    const consumed = new Set();
    const writes = [];
    const router = krogerRoutes({
      getConfig: () => ({ clientId: 'test', clientSecret: 'simulated-secret', redirectUri: `${origin}/api/shopping/kroger/callback` }),
      consume: async (key, limit) => {
        if (limit !== 1) return true;
        if (consumed.has(key)) return false;
        consumed.add(key);
        return true;
      },
      fetcher: async (url, request) => {
        switch (new URL(url).pathname) {
          case '/v1/connect/oauth2/token': return Response.json({ access_token: 'simulated-token' });
          case '/v1/locations': return Response.json({ data: [{ locationId: '12345', name: 'Kroger Test' }] });
          case '/v1/products': return Response.json({ data: [{ upc: '0001111033490', description: 'Long grain rice', items: [{ size: '1 lb', price: { regular: 2.79 } }] }] });
          case '/v1/cart/add':
            writes.push(JSON.parse(request.body));
            return new Response(null, { status: 204 });
          default: throw new Error('Unexpected request');
        }
      },
    });
    function call(path, { body, query, method = 'POST', from = origin } = {}) {
      const req = {
        method, body, query, ip: '127.0.0.1',
        get: name => name === 'origin' ? from : name === 'cookie' ? [...cookies].map(([key, value]) => `${key}=${value}`).join('; ') : undefined,
      };
      const layer = router.stack.find(entry => entry.route?.path === path && entry.route.methods[method.toLowerCase()]);
      const middleware = router.stack.find(entry => !entry.route && entry.name !== 'urlencodedParser');
      return new Promise((resolve, reject) => {
        const res = {
          code: 200, status(code) { this.code = code; return this; },
          set() { return this; }, type() { return this; },
          cookie(name, value) { cookies.set(name, value); return this; },
          clearCookie(name) { cookies.delete(name); return this; },
          redirect(status, location) { resolve({ status, location }); },
          send(value) { resolve({ status: this.code, value }); },
          json(value) { this.send(value); },
        };
        middleware.handle(req, res, () => layer.handle(req, res, error => reject(error || new Error('No route response'))));
      });
    }

    const body = { items: [{ name: 'Rice', amount: '500 g' }] };
    assert.equal((await call('/start', { body, from: 'https://other.example' })).status, 403);
    const start = await call('/start', { body });
    const state = new URL(start.value.url).searchParams.get('state');
    assert.equal((await call('/callback', { method: 'GET', query: { code: 'test', state: 'wrong' } })).status, 400);
    assert.equal((await call('/callback', { method: 'GET', query: { code: 'test', state } })).status, 303);
    assert.match((await call('/review', { method: 'GET' })).value, /Find your Kroger store/);
    assert.match((await call('/stores', { body: { token: state, zip: '12345' } })).value, /Kroger Test/);
    const review = await call('/products', { body: { token: state, store: '12345' } });
    assert.match(review.value, /Recipe needs 500 g/);
    assert.match(review.value, /Long grain rice/);
    assert.match(review.value, /\$2\.79/);
    assert.deepEqual(writes, []);
    const offer = review.value.match(/name="offer" value="([^"]+)"/)[1];
    const confirm = { token: state, offer, item0: '0001111033490', qty0: '2' };
    assert.equal((await call('/add', { body: { ...confirm, item0: '0001111033491' } })).status, 400);
    const oldCookies = [...cookies];
    const success = await call('/add', { body: confirm });
    assert.match(success.value, /Kroger confirmed your cart update|Review Kroger cart/);
    assert.match(success.value, /does not place or pay for the order/i);
    oldCookies.forEach(([key, value]) => cookies.set(key, value));
    assert.equal((await call('/add', { body: confirm })).status, 409);
    assert.deepEqual(writes, [{ items: [{ upc: '0001111033490', quantity: 2 }] }]);
  });
});
