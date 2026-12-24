const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const ts = require('typescript');
const { outputText } = ts.transpileModule(readFileSync('src/features/commerce/mealMeSearch.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const compiled = { exports: {} };
new Function('exports', 'module', outputText)(compiled.exports, compiled);
const { searchMealMe, searchDining } = compiled.exports;
const signal = () => new AbortController().signal;
const base = 'https://fixture.invalid';

test('validates ZIP before any call', async () => {
  await assert.rejects(searchMealMe(() => assert.fail('must not call backend'), base, 'restaurant', 'Atlanta', 'pizza', signal()), /five-digit/);
});
test('unavailable or offline readiness never POSTs discovery', async () => {
  for (const result of [() => ({ ready: false }), () => { throw new Error('network'); }]) {
    let calls = 0;
    await assert.rejects(searchMealMe(async (url) => {
      calls++;
      assert.match(url, /\/readiness$/);
      return result();
    }, base, 'grocery', '30303', '', signal()), /unavailable/);
    assert.equal(calls, 1);
  }
});
test('sends only ZIP, lane and bounded query after explicit readiness', async () => {
  let calls = 0;
  const store = { id: 'one', name: 'Fixture', city: '', region: 'GA', open: null };
  const result = await searchMealMe(async (url, init) => {
    if (++calls === 1) return { ready: true };
    assert.equal(url, base + '/api/commerce/discovery');
    assert.equal(init.method, 'POST');
    assert.deepEqual(JSON.parse(init.body), { zipCode: '30303', type: 'restaurant', fulfillment: 'pickup', query: 'pizza'.repeat(16) });
    return { status: 'ok', stores: [store] };
  }, base, 'restaurant', ' 30303 ', 'pizza'.repeat(20), signal(), 'pickup');
  assert.deepEqual(result, [store]);
});
test('expired session and rate limits have actionable copy', async () => {
  for (const [status, copy] of [[401, /Sign in/], [429, /limit/]]) {
    await assert.rejects(searchMealMe(async () => { throw Object.assign(new Error('provider detail'), { status }); }, base, 'restaurant', '30303', '', signal()), copy);
  }
});

const unavailableGoogle = () => Object.assign(new Error('Google is not configured'), {
  status: 503, body: { code: 'dining_provider_unconfigured' },
});

test('primary Dining hands off only an explicitly unconfigured Google ZIP search to ready MealMe', async () => {
  const calls = [];
  const store = { id: 'mealme-fixture', name: 'Fixture Pizza', city: 'Atlanta', region: 'GA', open: null };
  const result = await searchDining(async (url, init) => {
    calls.push(url);
    if (calls.length === 1) throw unavailableGoogle();
    if (calls.length === 2) return { ready: true };
    assert.deepEqual(JSON.parse(init.body), { zipCode: '30303', type: 'restaurant', fulfillment: 'delivery', query: 'pizza' });
    return { status: 'ok', stores: [store] };
  }, base, '30303', 'pizza', signal(), 'delivery');
  assert.deepEqual(calls.map(url => new URL(url).pathname), [
    '/api/dining/search', '/api/commerce/discovery/readiness', '/api/commerce/discovery',
  ]);
  assert.deepEqual(result, { source: 'mealme', stores: [store] });
});

test('primary Dining never falls back for successful Google, other 503s, 429s, or invalid responses', async () => {
  for (const failure of [{ status: 503 }, { status: 429, body: { code: 'dining_provider_unconfigured' } }, { status: 502 }]) {
    let count = 0;
    await assert.rejects(searchDining(async () => {
      count++; throw Object.assign(new Error('Google failure'), failure);
    }, base, '30303', 'pizza', signal(), 'pickup'), /Google failure/);
    assert.equal(count, 1);
  }
  let count = 0;
  const result = await searchDining(async () => { count++; return { restaurants: [] }; }, base, '30303', 'pizza', signal(), 'pickup');
  assert.deepEqual(result, { source: 'google', places: [] });
  await assert.rejects(searchDining(async () => { count++; return {}; }, base, '30303', 'pizza', signal(), 'pickup'), /invalid result/);
  assert.equal(count, 2);
});

test('primary Dining refuses a city-only fallback, guest, disabled readiness and cancellation before any discovery POST', async () => {
  for (const [place, readiness, expectedCalls, failure] of [
    ['Atlanta', null, 1, /five-digit/],
    ['30303', () => { throw Object.assign(new Error('guest'), { status: 401 }); }, 2, /Sign in/],
    ['30303', () => ({ ready: false }), 2, /unavailable/],
  ]) {
    let calls = 0;
    await assert.rejects(searchDining(async () => {
      if (++calls === 1) throw unavailableGoogle();
      assert.equal(calls, 2, 'no discovery POST');
      return readiness();
    }, base, place, 'pizza', signal(), 'pickup'), failure);
    assert.equal(calls, expectedCalls);
  }
  const cancelled = new AbortController();
  cancelled.abort();
  await assert.rejects(searchDining(() => assert.fail('no requests expected'), base, '30303', 'pizza', cancelled.signal, 'pickup'), /canceled/);
});

test('primary Dining reports an honest empty MealMe response without another provider call', async () => {
  let calls = 0;
  const result = await searchDining(async () => {
    if (++calls === 1) throw unavailableGoogle();
    if (calls === 2) return { ready: true };
    if (calls === 3) return { status: 'ok', stores: [] };
    assert.fail('no second provider or order call');
  }, base, '30303', '', signal(), 'pickup');
  assert.deepEqual(result, { source: 'mealme', stores: [] });
  assert.equal(calls, 3);
});
