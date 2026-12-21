import nodeTest from 'node:test';
import assert from 'node:assert/strict';
import { createMealMeDiscovery } from '../mealme-discovery.js';

const test = globalThis.it || nodeTest;

const env = { MEALME_DISCOVERY_ENABLED: '1', MEALME_API_KEY: 'offline-test-token' };
const search = { actorId: 'local-test-actor', body: { latitude: 33.4567, longitude: -84.3219, type: 'grocery', query: 'Bread & Milk', address: 'private fixture' } };
const yes = async () => true;
const never = () => assert.fail('Unexpected side effect');
const success = payload => Response.json(payload);

test('guest, off, missing config, malformed input and no durable limiter never call upstream', async () => {
  const call = cfg => createMealMeDiscovery({ fetcher: never, consumeLimit: never, ...cfg });
  assert.equal((await call({ env })({ body: search.body })).status, 401);
  assert.equal((await call({ env: {} })(search)).body.status, 'disabled');
  assert.equal((await call({ env: { MEALME_DISCOVERY_ENABLED: '1' } })(search)).body.status, 'unconfigured');
  assert.equal((await call({ env })({ ...search, body: { ...search.body, latitude: '33' } })).status, 400);
  assert.equal((await call({ env })({ ...search, body: { ...search.body, longitude: Infinity } })).status, 400);
  assert.equal((await call({ env })({ ...search, body: { ...search.body, query: 'a'.repeat(81) } })).status, 400);
  assert.equal((await call({ env, consumeLimit: undefined })(search)).body.status, 'unavailable');
});

test('enforces per-user and shared durable ceilings before paid endpoint', async () => {
  const buckets = [];
  const lookup = createMealMeDiscovery({ env, fetcher: never, consumeLimit: async (...args) => { buckets.push(args); return buckets.length === 1; } });
  assert.deepEqual(await lookup(search), { status: 429, body: { status: 'rate_limited' } });
  assert.deepEqual(buckets, [['mealme-discovery:user:local-test-actor', 6, 3600], ['mealme-discovery:total', 30, 3600]]);
});

test('uses fixed read-only endpoint, reduced location precision and safe store fields', async () => {
  let calls = 0;
  const lookup = createMealMeDiscovery({ env, consumeLimit: yes, fetcher: async (url, options) => {
    calls++;
    assert.equal(url.origin + url.pathname, 'https://api.mealme.ai/search/store/v3');
    assert.equal(options.method, 'GET');
    assert.equal(options.headers['Id-Token'], env.MEALME_API_KEY);
    assert.equal(options.redirect, 'error');
    assert.equal(url.searchParams.get('latitude'), '33.46');
    assert.equal(url.searchParams.get('longitude'), '-84.32');
    assert.equal(url.searchParams.get('query'), search.body.query);
    assert.equal(url.searchParams.get('fetch_quotes'), 'false');
    assert.doesNotMatch(url.href, /private|actor|offline-test-token/);
    const store = { _id: 'g1', name: 'Fixture grocery', type: 'grocery', address: { city: 'Fixture city', state: 'GA', street_addr: 'omit' }, is_open: false, quotes: ['omit'], extra: env.MEALME_API_KEY };
    return success({ stores: [store, store, { ...store, _id: 'g2', name: env.MEALME_API_KEY }] });
  } });
  assert.deepEqual(await lookup(search), {
    status: 200, body: { status: 'ok', source: 'mealme', stores: [{ id: 'g1', name: 'Fixture grocery', type: 'grocery', city: 'Fixture city', region: 'GA', open: false }] },
  });
  assert.equal(calls, 1);
});

test('distinguishes valid empty results from malformed data or upstream errors', async () => {
  const call = fetcher => createMealMeDiscovery({ env, consumeLimit: yes, fetcher })(search);
  assert.deepEqual((await call(async () => success({ stores: [] }))).body.stores, []);
  for (const fetcher of [
    async () => success({ error: env.MEALME_API_KEY }),
    async () => new Response(env.MEALME_API_KEY, { status: 401 }),
    async () => Response.redirect('https://invalid.example'),
    async () => success({ stores: ['x'] }),
    async () => { throw new Error(env.MEALME_API_KEY); },
    async () => success({ stores: [], oversized: 'x'.repeat(600_000) }),
  ]) {
    assert.deepEqual(await call(fetcher), { status: 503, body: { status: 'unavailable' } });
  }
});

test('timeouts abort both the request and response streaming without exposing details', async () => {
  const keepAlive = setTimeout(never, 1000);
  try {
    const timeout = (url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('request details suppressed')), { once: true });
    });
    const streaming = async (url, { signal }) => new Response(new ReadableStream({
      start(controller) { signal.addEventListener('abort', () => controller.error(new Error('body details suppressed')), { once: true }); },
    }), { headers: { 'content-type': 'application/json' } });
    for (const fetcher of [timeout, streaming]) {
      const lookup = createMealMeDiscovery({ env, fetcher, consumeLimit: yes, timeoutMs: 10 });
      assert.deepEqual(await lookup(search), { status: 503, body: { status: 'unavailable' } });
    }
  } finally {
    clearTimeout(keepAlive);
  }
});
