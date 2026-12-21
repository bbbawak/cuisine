const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const ts = require('typescript');
const { outputText } = ts.transpileModule(readFileSync('src/features/commerce/mealMeSearch.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const compiled = { exports: {} };
new Function('exports', 'module', outputText)(compiled.exports, compiled);
const { searchMealMe } = compiled.exports;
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
