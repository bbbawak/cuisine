// Measures search latency against any API. Read-only.
//   node scripts/search-latency.mjs [apiBase] [--rounds N] [--concurrency N] [--cold]
// Reports median, 95th and 99th percentile per query and overall, and the first call separately from repeats.
// It makes plain GET requests only. Against production, keep the rounds small and say so in the report.
const args = process.argv.slice(2);
const base = (args.find((arg) => /^https?:/.test(arg)) || 'http://localhost:5556').replace(/\/$/, '');
const flag = (name, fallback) => { const at = args.indexOf(name); return at >= 0 ? Number(args[at + 1]) || fallback : fallback; };
const rounds = flag('--rounds', 5);
const concurrency = flag('--concurrency', 1);
const queries = [
  'frech onion soup', 'shrmp scampi', 'roast turkey', 'turkey recipes', 'gumbo', 'pepper with goat meat and',
  'cornchaff', 'koki', 'jollof rice', 'jellof', 'egusi soup', 'ndole', 'vegan dinner under 30 minutes',
  'chicken and rice', 'something spicy with chicken', 'pasta without dairy', 'lasagna', 'pad thai', 'mole', 'banana bread',
];
const pct = (values, p) => { const sorted = [...values].sort((a, b) => a - b); return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]; };
const timed = async (q) => {
  const start = performance.now();
  const response = await fetch(`${base}/api/catalog/search?q=${encodeURIComponent(q)}&limit=12`, { headers: { 'user-agent': 'cuisine-search-latency' } });
  await response.arrayBuffer();
  return { ms: performance.now() - start, status: response.status, timing: response.headers.get('server-timing') || '' };
};
const first = new Map();
const repeat = [];
const perQuery = new Map();
const failures = [];
for (let round = 0; round < rounds; round += 1) {
  const queue = [...queries];
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (queue.length) {
      const q = queue.shift();
      const result = await timed(q).catch((error) => ({ ms: NaN, status: 0, timing: String(error) }));
      if (result.status !== 200) failures.push({ q, status: result.status });
      if (!perQuery.has(q)) perQuery.set(q, []);
      perQuery.get(q).push(result.ms);
      if (!first.has(q)) first.set(q, result.ms); else repeat.push(result.ms);
    }
  }));
}
const rows = [...perQuery].map(([q, values]) => ({ q, first: Math.round(first.get(q)), p50: Math.round(pct(values, 0.5)), max: Math.round(Math.max(...values)) }));
const all = [...perQuery.values()].flat().filter(Number.isFinite);
console.log(JSON.stringify({
  base, rounds, concurrency, calls: all.length, failures: failures.length,
  overall: { p50: Math.round(pct(all, 0.5)), p95: Math.round(pct(all, 0.95)), p99: Math.round(pct(all, 0.99)) },
  repeatOnly: repeat.length ? { p50: Math.round(pct(repeat, 0.5)), p95: Math.round(pct(repeat, 0.95)) } : null,
  slowest: rows.sort((a, b) => b.p50 - a.p50).slice(0, 8),
}, null, 1));
