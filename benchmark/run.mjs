// Runs a split of the benchmark against a Cuisine API (default: isolated local staging instance, no model key).
// usage: node run.mjs --label iter-00 --split dev|holdout [--base http://127.0.0.1:5601] [--concurrency 6] [--only cat1,cat2] [--limit N]
// Holdout runs print aggregates only. Do not read the holdout per-request file to choose fixes.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { ROOT, loadCountries, loadDishes } from './lib/ground-truth.mjs';
import { scoreRequest, clusterInterval } from './lib/score.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, item, index, all) => (item.startsWith('--') ? [...acc, [item.slice(2), all[index + 1] && !all[index + 1].startsWith('--') ? all[index + 1] : 'true']] : acc), []));
const base = args.base || 'http://127.0.0.1:5601';
const split = args.split || 'dev';
const label = args.label || `run-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '')}`;
const concurrency = Number(args.concurrency || 6);
const only = args.only ? new Set(args.only.split(',')) : null;
const limit = Number(args.limit || 0);
const perCategory = Number(args['per-category'] || 0);
const sealed = split === 'holdout';

const dishes = loadDishes();
const byId = new Map(dishes.map((dish) => [dish.id, dish]));
const countries = loadCountries();
const context = { dishes, byId, countries };

const requestFile = args.requests ? path.resolve(args.requests) : path.join(ROOT, 'requests', `${split}.v1.jsonl`);
let requests = readFileSync(requestFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
if (only) requests = requests.filter((item) => only.has(item.category));
if (perCategory) {
  // Deterministic stratified sample: within each category, the first N requests ordered by a hash of the request id.
  const { createHash } = await import('node:crypto');
  const rank = (item) => createHash('sha1').update(item.id).digest('hex');
  const groups = new Map();
  for (const item of requests) { if (!groups.has(item.category)) groups.set(item.category, []); groups.get(item.category).push(item); }
  requests = [...groups.values()].flatMap((list) => list.sort((a, b) => rank(a).localeCompare(rank(b))).slice(0, perCategory)).sort((a, b) => a.id.localeCompare(b.id));
}
if (limit) requests = requests.slice(0, limit);

async function call(request) {
  const route = request.surface === 'suggest' ? '/api/catalog/suggest' : '/api/catalog/search';
  const url = `${base}${route}?q=${encodeURIComponent(request.text)}${request.surface === 'suggest' ? '&limit=10' : ''}`;
  const started = performance.now();
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
    const body = await response.json().catch(() => ({}));
    return { status: response.status, ms: performance.now() - started, body };
  } catch (error) {
    return { status: 0, ms: performance.now() - started, body: {}, error: String(error.message || error) };
  }
}

// World index pagination: follow the cursor until it ends, to measure real country coverage (no fixed cap).
async function paginateCountry(request) {
  const names = [];
  let cursor = '';
  let pages = 0;
  let total = 0;
  while (pages < 60) {
    const url = `${base}/api/search/dishes?q=${encodeURIComponent(request.text)}&limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) }).catch(() => null);
    if (!response?.ok) break;
    const body = await response.json().catch(() => ({}));
    pages += 1;
    total = Math.max(total, Number(body.total) || 0);
    for (const row of body.results || []) names.push(row);
    if (!body.nextCursor) break;
    cursor = body.nextCursor;
  }
  return { names, pages, total };
}

const results = new Array(requests.length);
let next = 0;
let done = 0;
const started = Date.now();
async function worker() {
  while (next < requests.length) {
    const index = next++;
    const request = requests[index];
    if (request.expect.type === 'assistant') { results[index] = { id: request.id, category: request.category, type: 'assistant', ok: null, verdict: 'not-run', tier: request.evidenceTier, ms: 0 }; done += 1; continue; }
    const reply = await call(request);
    const scored = reply.status === 200 ? scoreRequest(request, reply.body, context) : { id: request.id, category: request.category, type: request.expect.type, ok: false, verdict: reply.status ? `http-${reply.status}` : 'network-error', tier: request.evidenceTier, answered: false, top: [] };
    scored.ms = Math.round(reply.ms * 10) / 10;
    scored.text = request.text;
    scored.status = reply.status;
    if (request.expect.type === 'country' && request.expect.form === 'food-from' && reply.status === 200) {
      const walked = await paginateCountry(request);
      const known = (request.expect.known || []).filter((id) => byId.has(id));
      const { nameIdentifies } = await import('./lib/score.mjs');
      const hit = known.filter((id) => walked.names.some((row) => [row.name, ...(row.aliases || [])].some((name) => nameIdentifies(name, byId.get(id)))));
      const foreign = walked.names.filter((row) => { const match = dishes.find((dish) => [row.name, ...(row.aliases || [])].some((name) => nameIdentifies(name, dish))); return match && !match.countries.includes(request.expect.code); }).map((row) => row.name);
      scored.walk = { pages: walked.pages, listed: walked.names.length, reportedTotal: walked.total, knownTotal: known.length, knownHit: hit.length, foreign: foreign.slice(0, 5), foreignCount: foreign.length, consistent: walked.total === 0 || walked.total === walked.names.length };
    }
    results[index] = scored;
    done += 1;
    if (done % 1000 === 0) console.error(`${done}/${requests.length} (${Math.round((Date.now() - started) / 1000)}s)`);
  }
}
await Promise.all(Array.from({ length: concurrency }, worker));

// ---------- aggregate ----------
const request = new Map(requests.map((item) => [item.id, item]));
const scoredRows = results.filter((row) => row.ok !== null && row.ok !== undefined);
const gate = (row) => row.tier !== 'C';
const rate = (rows, pred) => (rows.length ? rows.filter(pred).length / rows.length : null);
const pct = (value) => (value === null ? null : Math.round(value * 10000) / 100);
const ci = (rows, pred) => { const interval = clusterInterval(rows, (row) => (pred(row) ? 1 : 0), (row) => row.dish || row.id); return interval ? interval.map(pct) : null; };

const byCategory = {};
for (const row of results) {
  const entry = byCategory[row.category] || (byCategory[row.category] = { total: 0, pass: 0, fail: 0, unscored: 0, notRun: 0, verdicts: {} });
  entry.total += 1;
  if (row.verdict === 'not-run') entry.notRun += 1;
  else if (row.ok === null) entry.unscored += 1;
  else if (row.ok) entry.pass += 1;
  else entry.fail += 1;
  entry.verdicts[row.verdict] = (entry.verdicts[row.verdict] || 0) + 1;
}
for (const entry of Object.values(byCategory)) { const scored = entry.pass + entry.fail; entry.passRate = scored ? pct(entry.pass / scored) : null; }

const identityRows = (cats) => results.filter((row) => cats.includes(row.category) && row.type === 'identity' && gate(row));
const named = identityRows(['exact-name', 'rare-dish', 'alias']);
const typos = identityRows(['typo']);
const regional = results.filter((row) => ['authenticity', 'ambiguous'].includes(row.category) && row.type === 'identity' && gate(row));
const countryRows = results.filter((row) => row.type === 'country' && gate(row));
const foodFrom = countryRows.filter((row) => row.walk);
const constraintRows = results.filter((row) => row.type === 'constraint');
const latencies = results.filter((row) => row.ms > 0).map((row) => row.ms).sort((a, b) => a - b);
const quantile = (q) => (latencies.length ? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * q))] : null);

const summary = {
  label, split, base, requests: requests.length, scored: scoredRows.length, notRun: results.filter((row) => row.verdict === 'not-run').length, unscored: results.filter((row) => row.ok === null && row.verdict !== 'not-run').length,
  elapsedSeconds: Math.round((Date.now() - started) / 1000), concurrency,
  gates: {
    knownDishPrecisionAt1: { definition: 'correct top result / queries that returned a top result, exact names + aliases + rare dishes, tier A/B', value: pct(rate(named.filter((row) => row.answered), (row) => row.correct1)), ci95Dish: ci(named.filter((row) => row.answered), (row) => row.correct1), n: named.filter((row) => row.answered).length, target: '>=99' },
    knownDishCoverageAt1: { definition: 'correct top result / all such queries (includes dishes the index does not hold)', value: pct(rate(named, (row) => row.correct1)), ci95Dish: ci(named, (row) => row.correct1), n: named.length },
    wrongDishRate: { definition: 'queries whose top result is a different dish / all exact-name, alias and rare-dish queries', value: pct(rate(named, (row) => row.wrongDish)), confirmedWrongAgainstGroundTruth: pct(rate(named, (row) => row.confirmedWrong)), n: named.length, target: '<0.1' },
    typoRecallAt10: { definition: 'dish appears within first 10 results or hints / typo queries', value: pct(rate(typos, (row) => row.recallK)), ci95Dish: ci(typos, (row) => row.recallK), n: typos.length, target: '>=95' },
    typoPrecisionAt1: { value: pct(rate(typos.filter((row) => row.answered), (row) => row.correct1)), n: typos.filter((row) => row.answered).length },
    countryDishAccuracy: { definition: 'correct top result for "<dish> from <right country>" and nationality-qualified dish queries', value: pct(rate(regional.filter((row) => request.get(row.id)?.expect.regional), (row) => row.correct1)), n: regional.filter((row) => request.get(row.id)?.expect.regional).length, target: '>=98' },
    countryRecognition: { value: pct(rate(countryRows, (row) => row.placeOk)), n: countryRows.length },
    countryBrowseRecallKnownDishes: { definition: 'ground-truth dishes found after following every page of "food from <country>"', value: foodFrom.length ? pct(foodFrom.reduce((sum, row) => sum + row.walk.knownHit, 0) / Math.max(1, foodFrom.reduce((sum, row) => sum + row.walk.knownTotal, 0))) : null, n: foodFrom.length },
    countryBrowseInconsistentPagination: { definition: 'reported total differs from the number of dishes actually listed across pages', value: foodFrom.filter((row) => !row.walk.consistent).length, n: foodFrom.length },
    hardConstraintViolations: { definition: 'recipes shown that break a stated diet, allergy, time or required ingredient, or a conflicting dish shown with no notice', value: constraintRows.reduce((sum, row) => sum + (row.hardCount || 0) + (row.silentRelax ? 1 : 0), 0), requestsWithViolation: constraintRows.filter((row) => !row.ok && (row.hardCount || row.silentRelax)).length, n: constraintRows.length, target: '0' },
    searchLatencyMs: { p50: quantile(0.5), p95: quantile(0.95), p99: quantile(0.99), note: `single local instance, concurrency ${concurrency}; not the specified staging load` },
  },
  byCategory,
};
const outDir = path.join(ROOT, 'results', label);
mkdirSync(outDir, { recursive: true });
writeFileSync(path.join(outDir, `${split}.summary.json`), JSON.stringify(summary, null, 2));
writeFileSync(path.join(outDir, sealed ? 'holdout.sealed.jsonl' : `${split}.results.jsonl`), results.map((row) => JSON.stringify(row)).join('\n') + '\n');
console.log(JSON.stringify({ label, split, requests: summary.requests, scored: summary.scored, notRun: summary.notRun, elapsedSeconds: summary.elapsedSeconds, gates: summary.gates, categories: Object.fromEntries(Object.entries(byCategory).map(([key, value]) => [key, `${value.pass}/${value.pass + value.fail}${value.passRate === null ? '' : ` (${value.passRate}%)`}`])) }, null, 1));
