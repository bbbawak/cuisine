// Cuisine Quality Report: measured numbers only, from this checkout, with every figure labelled by how it was obtained.
//   node scripts/quality-report.mjs [--out benchmark/results] [--live https://chefbuddy-gamma.vercel.app] [--api http://localhost:5556]
// --api runs the query corpus through the real HTTP search route (database merge, spelling, filters), which is what the app calls. [--api http://localhost:5556]
// --api runs the query corpus through the real HTTP search route (database merge, spelling, filters), which is what the app calls.
// It writes quality-report.json and quality-report.md. Nothing here is a kitchen test, a human relevance judgement or a production
// measurement unless the line says so. Anything not measured says "not measured" instead of showing a number.
//
// Exit code 1 when a hard gate fails: a hard-filter violation, a mismatched or shared picture, an unreviewed doubted picture,
// a dish that is not found by its own name, or a typed unknown dish that was bent into another dish.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { searchCatalog } from '../shared/catalog-search.js';
import { interpretCookingRequest } from '../shared/cooking-intent.js';
import { fleshIn, animalIn, ingredientNames, ALLERGEN_ORACLES } from '../shared/diet-oracle.js';
import { fitsTime } from '../shared/recipe-filters.js';
import { identityVerdict, provenanceProblems, sharedPictures, applyReview } from '../shared/image-identity.js';
import { unpicturedRecipes } from '../shared/dish-photo-fit.js';
import { auditRecipes } from '../shared/recipe-quality.js';
import { validateCatalog } from '../shared/recipe-contract.js';
import { askedWords } from '../shared/match-tier.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const OUT = path.resolve(root, option('--out', 'benchmark/results'));
const LIVE = option('--live', '');
const API = option('--api', '').replace(/\/$/, '');
const SUFFIX = API ? '-api' : '';

const { recipes } = require(path.join(root, 'backend', 'data.js'));
const corpus = JSON.parse(fs.readFileSync(path.join(root, 'benchmark', 'corpus', 'queries.json'), 'utf8'));
const review = JSON.parse(fs.readFileSync(path.join(root, 'backend', 'data', 'image-review.json'), 'utf8'));
const visionFile = path.join(root, 'benchmark', 'results', 'image-vision.json');
const vision = fs.existsSync(visionFile) ? JSON.parse(fs.readFileSync(visionFile, 'utf8')) : null;

const published = searchCatalog(recipes, { q: '', mode: 'all', limit: '1000' }).recipes;
const fold = (text) => String(text || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const timed = (fn) => { const start = performance.now(); const value = fn(); return [value, performance.now() - start]; };
const percentile = (list, p) => { const sorted = [...list].sort((a, b) => a - b); return sorted.length ? +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))].toFixed(1) : null; };
const search = (q, extra = {}) => searchCatalog(recipes, { q, limit: '12', mode: 'all', ...extra });

// ---- 1. The query corpus -------------------------------------------------------------------------------------------------
const latencies = [];
const byCategory = {};
const failures = [];
const apiAnswers = new Map();
if (API) {
  for (const item of corpus) {
    const start = performance.now();
    try {
      const response = await fetch(`${API}/api/catalog/search?mode=all&limit=12&q=${encodeURIComponent(item.q)}`, { signal: AbortSignal.timeout(60000) });
      apiAnswers.set(item.q, [await response.json(), performance.now() - start]);
    } catch (error) { apiAnswers.set(item.q, [{ recipes: [], notice: `request failed: ${error.message}` }, performance.now() - start]); }
  }
}
for (const item of corpus) {
  const [found, ms] = API ? apiAnswers.get(item.q) : timed(() => search(item.q));
  latencies.push(ms);
  const ids = (found.recipes || []).map((recipe) => recipe.id);
  const failed = [];
  if (item.top3 && !item.top3.some((id) => ids.slice(0, 3).includes(id))) failed.push(`expected one of ${item.top3.join(', ')} in the first three, got ${ids.slice(0, 3).join(', ') || 'nothing'}`);
  if (item.notFirst && item.notFirst.includes(ids[0])) failed.push(`${ids[0]} must not lead`);
  if (item.diet === 'vegetarian') for (const recipe of found.recipes || []) if (fleshIn(recipe).length) failed.push(`${recipe.id} has ${fleshIn(recipe).join(', ')}`);
  if (item.diet === 'vegan') for (const recipe of found.recipes || []) if (animalIn(recipe).length) failed.push(`${recipe.id} has ${animalIn(recipe).join(', ')}`);
  if (item.maxMinutes) for (const recipe of found.recipes || []) if (!fitsTime(recipe, item.maxMinutes)) failed.push(`${recipe.id} takes ${recipe.minutes} min`);
  if (item.without) for (const recipe of found.recipes || []) if (ingredientNames(recipe).some((name) => new RegExp(`\\b${item.without}s?\\b`, 'i').test(name))) failed.push(`${recipe.id} contains ${item.without}`);
  if (item.noInventedFood) {
    const typed = new Set(fold(item.q).split(/\s+/));
    for (const food of interpretCookingRequest(item.q).required || []) if (/\b(?:and|or|with)$/i.test(food) || fold(food).split(/\s+/).some((word) => !typed.has(word))) failed.push(`invented or unclean food "${food}"`);
  }
  if (item.hasResults && !ids.length) failed.push('no result');
  // A simplified recipe is offered as one, never as the dish itself (shared/dish-identity.js).
  if (item.adaptation && !(found.adaptations || []).some((recipe) => recipe.id === item.adaptation)) failed.push(`${item.adaptation} was not offered as a labelled simplified version`);
  if (item.adaptation && ids.includes(item.adaptation)) failed.push(`${item.adaptation} is simplified and must not be listed as the dish`);
  // A constraint that cannot be checked ("cheap") is never silently dropped: either it is said, or nothing is claimed.
  if (item.emptyNeedsNotice && !ids.length && !found.notice) failed.push('empty result with no explanation');
  if (item.noWrongSubstitution) {
    const words = new Set(askedWords(item.q));
    for (const recipe of (found.recipes || []).slice(0, 3)) {
      const named = new Set(askedWords([recipe.title, ...(recipe.aliases || [])].join(' ')));
      const ingredients = new Set(askedWords(ingredientNames(recipe).join(' ')));
      if (![...words].some((word) => named.has(word) || ingredients.has(word))) failed.push(`${recipe.id} shares no word with "${item.q}"`);
    }
  }
  if (item.mustNotClaimFast) for (const recipe of found.recipes || []) if (Number(recipe.minutes) > 10) failed.push(`${recipe.id} takes ${recipe.minutes} min`);
  const bucket = (byCategory[item.category] ||= { run: 0, passed: 0 });
  bucket.run += 1;
  if (!failed.length) bucket.passed += 1; else failures.push({ category: item.category, q: item.q, why: failed.slice(0, 3) });
}

// ---- 2. Synthetic recall from the catalog's own names (not human-judged) ---------------------------------------------------
function recall(label, make, sampleEvery = 1) {
  let run = 0, top1 = 0, top3 = 0;
  const lost = [];
  published.forEach((recipe, index) => {
    if (index % sampleEvery) return;
    const q = make(recipe.title);
    if (!q) return;
    run += 1;
    const ids = search(q).recipes.map((item) => item.id);
    if (ids[0] === recipe.id) top1 += 1;
    if (ids.slice(0, 3).includes(recipe.id)) top3 += 1; else lost.push(`${q} -> ${ids[0] || 'nothing'}`);
  });
  return { label, run, top1: +(top1 / run).toFixed(3), top3: +(top3 / run).toFixed(3), lostSample: lost.slice(0, 5) };
}
const cutMiddle = (title) => { const w = fold(title).split(' '); const at = w.findIndex((word) => word.length >= 7); if (at < 0) return ''; const k = Math.floor(w[at].length / 2); w[at] = w[at].slice(0, k) + w[at].slice(k + 1); return w.join(' '); };
const synthetic = [
  recall('exact title', (title) => title),
  recall('lower case, no accents', (title) => fold(title)),
  recall('one missing letter in a long word', cutMiddle, 2),
];

// ---- 3. Hard filters across the whole catalog, through the structured filters -----------------------------------------------
const hard = { vegetarianResults: 0, vegetarianViolations: [], veganResults: 0, veganViolations: [], timeViolations: [], allergen: {}, allergenViolations: [] };
const veg = searchCatalog(recipes, { diet: 'vegetarian', limit: '1000', mode: 'all' }).recipes;
hard.vegetarianResults = veg.length;
hard.vegetarianViolations = veg.filter((recipe) => fleshIn(recipe).length).map((recipe) => `${recipe.id}: ${fleshIn(recipe).join(', ')}`);
const vegan = searchCatalog(recipes, { diet: 'vegan', limit: '1000', mode: 'all' }).recipes;
hard.veganResults = vegan.length;
hard.veganViolations = vegan.filter((recipe) => animalIn(recipe).length).map((recipe) => `${recipe.id}: ${animalIn(recipe).join(', ')}`);
for (const [diet, oracle] of Object.entries(ALLERGEN_ORACLES)) {
  const list = searchCatalog(recipes, { diet, limit: '1000', mode: 'all' }).recipes;
  const bad = list.filter((recipe) => oracle(recipe).length).map((recipe) => `${diet} ${recipe.id}: ${oracle(recipe).join(', ')}`);
  hard.allergen[diet] = { results: list.length, violations: bad.length };
  hard.allergenViolations.push(...bad);
}
for (const limit of [15, 30, 45, 60]) for (const recipe of searchCatalog(recipes, { time: String(limit), limit: '1000', mode: 'all' }).recipes) if (!fitsTime(recipe, limit)) hard.timeViolations.push(`${recipe.id} > ${limit}`);

// ---- 4. Pictures --------------------------------------------------------------------------------------------------------------
const pictured = recipes.filter((recipe) => !unpicturedRecipes.has(recipe.id));
const verdicts = pictured.map((recipe) => ({ id: recipe.id, ...applyReview(identityVerdict(recipe, pictured), review[recipe.id]) }));
const doubted = vision ? vision.results.filter((item) => item.shows === 'differs' || item.shows === 'not-food') : [];
const pictures = {
  recipes: recipes.length,
  withPicture: pictured.filter((recipe) => recipe.image).length,
  withheldBecauseWrongDish: unpicturedRecipes.size,
  withoutPicture: pictured.filter((recipe) => !recipe.image).length,
  fileNameNamesTheDish: verdicts.filter((item) => item.status === 'match').length,
  mismatched: verdicts.filter((item) => item.status === 'mismatch').map((item) => item.id),
  unverifiedByName: verdicts.filter((item) => item.status === 'unverified').map((item) => item.id),
  sharedFiles: sharedPictures(pictured).length,
  provenanceUnrecorded: pictured.filter((recipe) => provenanceProblems(recipe).length).map((recipe) => recipe.id),
  visionPass: vision ? { model: vision.model, calls: vision.calls, estimatedSpendUsd: vision.estimatedSpendUsd, doubted: doubted.length, doubtedAndReviewed: doubted.filter((item) => review[item.id]).length, doubtedNotReviewed: doubted.filter((item) => !review[item.id]).map((item) => item.id) } : 'not measured',
  reviewRecords: Object.values(review).reduce((out, entry) => ({ ...out, [entry.status]: (out[entry.status] || 0) + 1 }), {}),
};

// ---- 5. Recipe completeness ---------------------------------------------------------------------------------------------------
const audit = auditRecipes(published, []);
const contract = validateCatalog(published);
const completeness = {
  audited: audit.audited, pass: audit.pass, review: audit.review, blocked: audit.blocked,
  contract: { checked: published.length, problems: Array.isArray(contract) ? contract.length : contract?.problems?.length ?? contract?.failed?.length ?? 'see test suite' },
  withoutQuantities: published.filter((recipe) => (recipe.ingredients || []).some((item) => !String(item.amount ?? '').trim() && !/salt|water|oil|pepper|to taste/i.test(item.name))).length,
  fewerThanThreeSteps: published.filter((recipe) => (recipe.steps || []).length < 3).length,
};

// ---- 6. Coverage, with the honest denominator -----------------------------------------------------------------------------------
const countries = new Set(published.map((recipe) => recipe.country || recipe.cuisine));
const coverage = {
  recipesListedByExplore: published.length,
  declaredDuplicatesHidden: recipes.filter((recipe) => recipe.duplicateOf).length,
  cuisinesRepresented: countries.size,
  note: 'This counts written recipes in this checkout. It says nothing about how many dishes exist, and no figure here is a claim of national coverage.',
};

// ---- 7. Live production, read-only, when asked ---------------------------------------------------------------------------------
let live = 'not measured (pass --live <url>)';
if (LIVE) {
  try {
    const base = LIVE.replace(/\/$/, '');
    const list = await (await fetch(`${base}/api/catalog/search?q=&limit=1`)).json();
    const feed = await (await fetch(`${base}/api/home/feed?hour=12`)).json();
    live = { api: base, exploreTotal: list.total, homeHeadline: feed.totals?.recipes, headlineMatchesExplore: list.total === feed.totals?.recipes };
  } catch (error) { live = { error: String(error.message).slice(0, 100) }; }
}

const gates = {
  'No hard-filter violation in the corpus or the whole-catalog sweep': !failures.some((item) => item.category.startsWith('hard filter')) && !hard.vegetarianViolations.length && !hard.veganViolations.length && !hard.allergenViolations.length && !hard.timeViolations.length,
  'No mismatched or shared picture, and every doubted picture reviewed': !pictures.mismatched.length && !pictures.sharedFiles && (pictures.visionPass === 'not measured' || !pictures.visionPass.doubtedNotReviewed.length),
  'Every dish is found by its own name': synthetic[0].top3 >= 0.99,
  'An unknown dish is never bent into another dish': !failures.some((item) => item.category === 'unknown dish'),
  'An unfinished sentence never invents a food': !failures.some((item) => item.category === 'incomplete sentence'),
};

const report = {
  at: new Date().toISOString(),
  basis: 'Measured in this checkout with scripts/quality-report.mjs. The query corpus is hand-written (benchmark/corpus/queries.json) and checked by rules, not by a person. Synthetic recall is derived from the catalog\'s own titles and says so.',
  gates,
  corpus: { queries: corpus.length, passed: corpus.length - failures.length, byCategory, failures },
  synthetic,
  latency: { measuredOn: 'in-process search over the bundled catalog, this machine', p50Ms: percentile(latencies, 0.5), p95Ms: percentile(latencies, 0.95) },
  hardFilters: hard,
  pictures,
  completeness,
  coverage,
  live,
  notMeasured: ['search relevance judged by people', 'real cooking tests', 'production latency and cost per discovery', 'end-to-end journey success in production', 'recommendation quality'],
};

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, `quality-report${SUFFIX}.json`), JSON.stringify(report, null, 2));
const pct = (value) => (typeof value === 'number' ? `${(value * 100).toFixed(1)}%` : 'not measured');
const lines = [
  `# Cuisine Quality Report`, ``, `Generated ${report.at}. ${report.basis}`, ``,
  `## Release gates`, ...Object.entries(gates).map(([name, ok]) => `- ${ok ? 'PASS' : 'FAIL'}  ${name}`), ``,
  `## Query corpus${API ? ` over the HTTP API at ${API}` : ''} (${report.corpus.passed}/${report.corpus.queries} pass)`, ...Object.entries(byCategory).map(([name, value]) => `- ${name}: ${value.passed}/${value.run}`),
  ...(failures.length ? [``, `Failures:`, ...failures.map((item) => `- [${item.category}] "${item.q}": ${item.why.join('; ')}`)] : []), ``,
  `## Recall from the catalog's own names (synthetic, not human-judged)`, ...synthetic.map((item) => `- ${item.label}: first place ${pct(item.top1)}, top three ${pct(item.top3)} (${item.run} queries)`), ``,
  `## Hard filters over the whole catalog`, `- Vegetarian: ${hard.vegetarianResults} results, ${hard.vegetarianViolations.length} violations by an independent ingredient reading`, ...Object.entries(hard.allergen).map(([diet, value]) => `- ${diet}: ${value.results} results, ${value.violations} violations`), `- Vegan: ${hard.veganResults} results, ${hard.veganViolations.length} violations`, `- Time limits 15/30/45/60: ${hard.timeViolations.length} violations`, ``,
  `## Pictures`, `- ${pictures.withPicture} recipes show a picture; ${pictures.withheldBecauseWrongDish} are withheld because the picture showed a different dish; ${pictures.withoutPicture} have none and show a labelled placeholder`, `- File names naming the dish: ${pictures.fileNameNamesTheDish}; mismatched: ${pictures.mismatched.length}; shared files: ${pictures.sharedFiles}`, `- Source not recorded for ${pictures.provenanceUnrecorded.length} (${pictures.provenanceUnrecorded.join(', ')})`,
  typeof pictures.visionPass === 'object' ? `- Vision pass (${pictures.visionPass.model}, ${pictures.visionPass.calls} pictures, about $${pictures.visionPass.estimatedSpendUsd}): ${pictures.visionPass.doubted} doubted, ${pictures.visionPass.doubtedAndReviewed} reviewed by a person` : `- Vision pass: not measured`, ``,
  `## Recipe completeness`, `- Written-recipe audit: ${completeness.pass} pass, ${completeness.review} need review, ${completeness.blocked} blocked, of ${completeness.audited}`, `- Fewer than three steps: ${completeness.fewerThanThreeSteps}; ingredients with no quantity (excluding salt, water, oil, pepper): ${completeness.withoutQuantities} recipes`, ``,
  `## Coverage`, `- ${coverage.recipesListedByExplore} recipes listed; ${coverage.cuisinesRepresented} cuisines represented. ${coverage.note}`, ``,
  `## Speed`, `- Search over the bundle: median ${report.latency.p50Ms} ms, 95th percentile ${report.latency.p95Ms} ms (${report.latency.measuredOn})`, ``,
  `## Live`, `- ${typeof live === 'string' ? live : JSON.stringify(live)}`, ``,
  `## Not measured`, ...report.notMeasured.map((item) => `- ${item}`), ``,
];
fs.writeFileSync(path.join(OUT, `quality-report${SUFFIX}.md`), lines.join('\n'));
console.log(lines.join('\n'));
process.exit(Object.values(gates).every(Boolean) ? 0 : 1);
