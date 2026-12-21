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
    let price = 2.79;
    let timeout = false;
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
          case '/v1/connect/oauth2/token': return Response.json({ access_token: 'simulated-token', expires_in: 1800 });
          case '/v1/locations': return Response.json({ data: [{ locationId: '12345', name: 'Kroger Test', address: { addressLine1: '10 Test Rd', city: 'Test City', state: 'GA', zipCode: '30253' } }] });
          case '/v1/products': return Response.json({ data: [{ upc: '0001111033490', description: 'Long grain rice', items: [{ size: '1 lb', price: { regular: price } }] }] });
          case '/v1/cart/add':
            writes.push(JSON.parse(request.body));
            if (timeout) throw new Error('Timed out after sending');
            return new Response(null, { status: 204 });
          default: throw new Error('Unexpected request');
        }
      },
    });
    function call(path, { body, query, method = 'POST', from = origin } = {}) {
      const req = {
        method, path, body, query, ip: '127.0.0.1',
        get: name => name === 'origin' ? from : name === 'cookie' ? [...cookies].map(([key, value]) => `${key}=${value}`).join('; ') : undefined,
      };
      const layer = router.stack.find(entry => entry.route?.path === path && entry.route.methods[method.toLowerCase()]);
      const middleware = router.stack.find(entry => !entry.route && entry.name !== 'urlencodedParser');
      return new Promise((resolve, reject) => {
        const res = {
          code: 200, status(code) { this.code = code; return this; },
          set(headers) { this.headers = headers; return this; }, type() { return this; },
          cookie(name, value) { cookies.set(name, value); return this; },
          clearCookie(name) { cookies.delete(name); return this; },
          redirect(status, location) { resolve({ status, location }); },
          send(value) { resolve({ status: this.code, headers: this.headers, value }); },
          json(value) { this.send(value); },
        };
        middleware.handle(req, res, () => layer.handle(req, res, error => reject(error || new Error('No route response'))));
      });
    }

    const body = { items: [{ name: 'Rice', amount: '500 g' }], fulfillment: 'delivery' };
    assert.equal((await call('/start', { body, from: 'https://other.example' })).status, 403);
    const start = await call('/start', { body });
    const state = new URL(start.value.url).searchParams.get('state');
    assert.equal((await call('/callback', { method: 'GET', query: { code: 'test', state: 'wrong' } })).status, 400);
    assert.equal((await call('/callback', { method: 'GET', query: { code: 'test', state } })).status, 303);
    const zipForm = await call('/review', { method: 'GET' });
    assert.match(zipForm.value, /Find your Kroger store/);
    assert.equal(zipForm.headers['Referrer-Policy'], 'same-origin');
    for (const from of ['', 'null', origin]) {
      assert.match((await call('/stores', { from, body: { token: state, zip: '12345' } })).value, /Kroger Test/);
      assert.equal((await call('/stores', { from, body: { token: 'invalid', zip: '12345' } })).status, 400);
    }
    assert.equal((await call('/stores', { from: 'https://other.example', body: { token: state, zip: '12345' } })).status, 403);
    assert.equal((await call('/start', { from: 'null', body })).status, 403);
    const review = await call('/products', { body: { token: state, store: '12345' } });
    assert.match(review.value, /Recipe needs 500 g/);
    assert.match(review.value, /Long grain rice/);
    assert.match(review.value, /\$2\.79/);
    assert.deepEqual(writes, []);
    const offer = review.value.match(/name="offer" value="([^"]+)"/)[1];
    const originalNow = Date.now;
    const issued = originalNow();
    try {
      Date.now = () => issued + 15 * 60_000;
      assert.equal((await call('/review', { method: 'GET' })).status, 200);
      Date.now = () => issued + 31 * 60_000;
      const expired = await call('/add', { body: { token: state, offer } });
      assert.equal(expired.status, 400);
      assert.match(expired.value, /href="\/cookbook\/shopping"/);
      assert.deepEqual(writes, []);
    } finally {
      Date.now = originalNow;
    }
    const confirm = { token: state, offer, item0: '0001111033490', qty0: '2' };
    assert.equal((await call('/add', { body: { ...confirm, item0: '0001111033491' } })).status, 400);
    price = 3.29;
    const changed = await call('/add', { body: confirm });
    assert.equal(changed.status, 409);
    assert.match(changed.value, /Review the updated basket/);
    assert.deepEqual(writes, []);
    price = 2.79;
    const oldCookies = [...cookies];
    const success = await call('/add', { body: confirm });
    assert.match(success.value, /Kroger confirmed your cart update|Review Kroger cart/);
    assert.match(success.value, /place the order with Kroger/i);
    oldCookies.forEach(([key, value]) => cookies.set(key, value));
    assert.equal((await call('/add', { body: confirm })).status, 409);
    assert.deepEqual(writes, [{ items: [{ upc: '0001111033490', quantity: 2, modality: 'DELIVERY' }] }]);
    const remembered = await call('/start', { body: { ...body, zip: '30253' } });
    const rememberedState = new URL(remembered.value.url).searchParams.get('state');
    await call('/callback', { method: 'GET', query: { code: 'test', state: rememberedState } });
    const replay = await call('/callback', { method: 'GET', query: { code: 'test', state: rememberedState } });
    assert.equal(replay.status, 400);
    const located = await call('/review', { method: 'GET' });
    assert.match(located.value, /Kroger Test/);
    assert.match(located.value, /Use a different ZIP/);
    assert.match(located.value, /https:\/\/maps\.apple\.com\/\?daddr=10\+Test\+Rd/);
    assert.match(located.value, /https:\/\/www\.google\.com\/maps\/dir\/\?api=1&amp;destination=10\+Test\+Rd/);
    const retryReview = await call('/products', { body: { token: rememberedState, store: '12345' } });
    const retry = { ...confirm, token: rememberedState, offer: retryReview.value.match(/name="offer" value="([^"]+)"/)[1] };
    const savedCookies = [...cookies];
    timeout = true;
    const uncertain = await call('/add', { body: retry });
    assert.equal(uncertain.status, 502);
    assert.match(uncertain.value, /check your Kroger cart first/);
    savedCookies.forEach(([key, value]) => cookies.set(key, value));
    assert.equal((await call('/add', { body: retry })).status, 409);
    assert.equal(writes.length, 2);
    const exactStart = await call('/start', { body: {
      ...body, items: [{ name: 'Long grain rice', amount: '500 g', packageSize: '2 lb' }],
    } });
    const exactState = new URL(exactStart.value.url).searchParams.get('state');
    await call('/callback', { method: 'GET', query: { code: 'test', state: exactState } });
    const unmatched = await call('/products', { body: { token: exactState, store: '12345' } });
    assert.match(unmatched.value, /The requested package wasn’t found/);
    assert.match(unmatched.value, /Long grain rice · 1 lb/);
    assert.doesNotMatch(unmatched.value, /<option value="0001111033490"/);
    const unmatchedOffer = unmatched.value.match(/name="offer" value="([^"]+)"/)[1];
    const unapproved = await call('/add', { body: {
      token: exactState, offer: unmatchedOffer, item0: '0001111033490', qty0: '1',
    } });
    assert.equal(unapproved.status, 400);
    assert.equal(writes.length, 2);

    assert.match(success.value, /Continue to Kroger checkout/);
    assert.match(success.value, /https:\/\/www\.kroger\.com\/cart/);
  });
});
