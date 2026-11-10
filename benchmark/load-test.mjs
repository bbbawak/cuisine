// Concurrent load test against an isolated Cuisine API. Read-only GETs, no model key, so no paid calls are possible.
// usage: node load-test.mjs --base http://127.0.0.1:5611 [--levels 10,50,100,300] [--rounds 5] [--out results/load-test.json]
// Every level fires N requests at the same moment (a barrier), then waits for all of them, for `rounds` rounds.
// This is true concurrency from one client process. It is not N separate users on N networks.
import { writeFileSync } from 'node:fs';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, item, index, all) => (item.startsWith('--') ? [...acc, [item.slice(2), all[index + 1]]] : acc), []));
const base = args.base || 'http://127.0.0.1:5611';
const levels = (args.levels || '10,50,100,300').split(',').map(Number);
const rounds = Number(args.rounds || 5);

const KNOWN = ['jollof rice', 'koki', 'domoda', 'egusi soup', 'pad thai', 'miso soup', 'ndole', 'eru', 'corn chaff', 'spaghetti carbonara', 'thieboudienne', 'ramen'];
const TYPOS = ['jolloff', 'domodah', 'tapa lapa', 'thiebodienne', 'carbonaraa', 'koky'];
const PHRASES = ['food from the Gambia', 'vegetarian ghanaian meals', 'cameroon breakfast under 30 minutes', 'what can i cook with rice tomato chicken'];

const percentile = (list, p) => { if (!list.length) return null; const sorted = [...list].sort((a, b) => a - b); return Math.round(sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)] * 10) / 10; };
const summarize = (rows) => ({ n: rows.length, errors: rows.filter((row) => !row.ok).length, errorRate: rows.length ? Math.round((rows.filter((row) => !row.ok).length / rows.length) * 10000) / 100 : 0, p50: percentile(rows.map((row) => row.ms), 50), p95: percentile(rows.map((row) => row.ms), 95), p99: percentile(rows.map((row) => row.ms), 99), max: percentile(rows.map((row) => row.ms), 100) });

async function hit(kind, path) {
  const started = performance.now();
  try {
    const response = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(30000) });
    await response.arrayBuffer();
    return { kind, ok: response.status < 400, status: response.status, ms: performance.now() - started };
  } catch (error) {
    return { kind, ok: false, status: String(error.name || error), ms: performance.now() - started };
  }
}

let unique = 0;
function pick(level, index) {
  const roll = index % 10;
  if (roll < 4) return ['cachedSearch', `/api/catalog/search?q=${encodeURIComponent(KNOWN[index % KNOWN.length])}`];
  if (roll < 6) return ['suggest', `/api/catalog/suggest?q=${encodeURIComponent(KNOWN[index % KNOWN.length].slice(0, 4))}&limit=10`];
  if (roll < 7) return ['typoSearch', `/api/catalog/search?q=${encodeURIComponent(TYPOS[index % TYPOS.length])}`];
  if (roll < 8) return ['phraseSearch', `/api/catalog/search?q=${encodeURIComponent(PHRASES[index % PHRASES.length])}`];
  // A query nobody has asked before, so it cannot come from any cache. Retrieval only: no key, so nothing is generated.
  unique += 1;
  return ['uncachedSearch', `/api/catalog/search?q=${encodeURIComponent(`unlisted dish ${level}-${unique}-${Math.random().toString(36).slice(2, 7)}`)}`];
}

const health = await hit('health', '/api/catalog/coverage?limit=1');
console.log('reachable:', health.ok, Math.round(health.ms), 'ms');
// Warm the known queries once so "cachedSearch" is genuinely repeat traffic.
for (const name of KNOWN) await hit('warm', `/api/catalog/search?q=${encodeURIComponent(name)}`);

const out = { base, startedAt: new Date().toISOString(), rounds, note: 'one client process, read-only GETs, isolated API without a model key', levels: [] };
for (const level of levels) {
  const rows = [];
  const started = performance.now();
  for (let round = 0; round < rounds; round += 1) {
    const batch = Array.from({ length: level }, (_, index) => pick(level, index + round));
    rows.push(...await Promise.all(batch.map(([kind, path]) => hit(kind, path))));
  }
  const seconds = (performance.now() - started) / 1000;
  const byKind = {};
  for (const row of rows) (byKind[row.kind] ||= []).push(row);
  const entry = { concurrency: level, requests: rows.length, seconds: Math.round(seconds * 10) / 10, throughputPerSecond: Math.round((rows.length / seconds) * 10) / 10, overall: summarize(rows), byKind: Object.fromEntries(Object.entries(byKind).map(([kind, list]) => [kind, summarize(list)])), statuses: rows.reduce((acc, row) => ({ ...acc, [row.status]: (acc[row.status] || 0) + 1 }), {}) };
  out.levels.push(entry);
  console.log(`c=${level} n=${entry.requests} err=${entry.overall.errorRate}% p50=${entry.overall.p50}ms p95=${entry.overall.p95}ms p99=${entry.overall.p99}ms | cached p95=${entry.byKind.cachedSearch?.p95} uncached p95=${entry.byKind.uncachedSearch?.p95} | ${entry.throughputPerSecond}/s`);
}
out.finishedAt = new Date().toISOString();
if (args.out) writeFileSync(args.out, JSON.stringify(out, null, 2));
