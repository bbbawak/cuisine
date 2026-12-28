// Measures the real API on this computer: 100 requests in flight, an empty test database and a made-up store.
// It says nothing about production, provider or voice speed. Run: npm run test:performance
import { mkdirSync, writeFileSync } from 'node:fs';
import { startApi } from '../backend/test/live-server.js';
import { approvedOrder, cartOf, fakeStore, ledgerFor, tempDatabase } from '../backend/test/order-fixture.js';

const USERS = 100, LIMITS = { api: 1000, list: 2000, cart: 2000 };
const SEARCHES = ['rice', 'chicken', 'soup', 'turkey', 'okra', 'goat', 'beans', 'salad', 'pasta', 'fish', 'curry', 'pie', 'jollof', 'tacos', 'bread', 'stew', 'eggs', 'shrimp', 'plantain', 'noodles'];
const p = (times, share) => Math.round([...times].sort((a, b) => a - b)[Math.min(times.length - 1, Math.ceil(times.length * share) - 1)]);
const rows = [];
let coldSearchMs = 0;
async function measure(name, limitMs, rounds, work) {
  const times = [], errors = {};
  const user = async (index) => {
    for (let round = 0; round < rounds; round += 1) {
      const start = performance.now();
      try { await work(index, round); } catch (error) { errors[error.message] = (errors[error.message] || 0) + 1; }
      times.push(performance.now() - start);
    }
  };
  await Promise.all(Array.from({ length: USERS }, (_, index) => user(index)));
  const p95Ms = p(times, 0.95), failed = Object.values(errors).reduce((sum, count) => sum + count, 0);
  rows.push({ name, concurrent: USERS, requests: times.length, failed, errors, p50Ms: p(times, 0.5), p95Ms, limitMs, passed: failed === 0 && p95Ms < limitMs });
}
const api = await startApi({ OPENAI_API_KEY: '' }); // The AI service is off, so its speed is not part of these numbers.
try {
  // Sign-up allows ten accounts per address, so 100 users share ten accounts.
  const people = [];
  for (let i = 0; i < 10; i += 1) people.push(await api.signUp());
  const ok = async (...args) => { const out = await api.call(...args); if (out.status >= 300) throw new Error(args[1].split('?')[0] + ' ' + out.status); return out.body; };
  const token = (index) => people[index % people.length].token;
  await measure('Health check', LIMITS.api, 5, () => ok('GET', '/api/system/health'));
  await measure('Read my orders', LIMITS.api, 2, (index) => ok('GET', '/api/orders', { token: token(index) }));
  // The first search on a new empty database also prepares every recipe. It is reported, not hidden, and not mixed in.
  const cold = performance.now();
  await ok('GET', '/api/catalog/search?q=rice', { token: token(0) });
  coldSearchMs = Math.round(performance.now() - cold);
  await measure('Search recipes, 20 different searches at once', LIMITS.api, 3, (index, round) => ok('GET', '/api/catalog/search?q=' + SEARCHES[(index + round) % SEARCHES.length], { token: token(index) }));
  await measure('Search recipes others just searched', LIMITS.api, 3, (index, round) => ok('GET', '/api/catalog/search?q=' + SEARCHES[(index + round) % SEARCHES.length], { token: token(index) }));
  await measure('Read shared grocery lists', LIMITS.list, 2, (index) => ok('GET', '/api/shopping/shared', { token: token(index) }));
} finally { await api.stop(); }

const temp = await tempDatabase();
try {
  const store = fakeStore(), { ledger, payments } = ledgerFor(temp.db, { store });
  await measure('Price, approve and submit an order (made-up store)', LIMITS.cart, 1, async (index) => {
    const order = await approvedOrder(ledger, 'load-' + index, cartOf({ rice: 1 }));
    const done = await ledger.submit('load-' + index, order.id);
    if (done.state !== 'CONFIRMED') throw new Error(done.state);
  });
  if (store.placed() !== USERS || payments.log.filter((entry) => entry.kind === 'capture').length !== USERS) rows.push({ name: 'One order and one charge each', passed: false });
} finally { await temp.close(); }

const report = { ranAt: new Date().toISOString(), environment: 'local computer, empty test database, made-up store', firstSearchAfterStartMs: coldSearchMs, notMeasured: ['Voice first response', 'Production', 'Real providers'], results: rows };
mkdirSync('test-results', { recursive: true });
writeFileSync('test-results/chloe-performance.json', JSON.stringify(report, null, 2) + '\n');
console.log('First search after start: ' + coldSearchMs + ' ms');
for (const row of rows) console.log((row.passed ? 'PASS ' : 'FAIL ') + row.name + ': P95 ' + row.p95Ms + ' ms (limit ' + row.limitMs + '), ' + row.failed + ' of ' + row.requests + ' failed ' + JSON.stringify(row.errors || {}));
process.exit(rows.every((row) => row.passed) ? 0 : 1);
