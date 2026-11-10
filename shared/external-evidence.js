// External culinary evidence for dishes the stored catalog does not hold.
//
// Rules this module enforces:
//  - No single source is required. Wikipedia and Wikidata are two optional adapters among others. A failing or silent
//    adapter never blocks a search and never counts as evidence against a dish.
//  - A source supports a recipe only when it names the same dish. A near name is not a match.
//  - Evidence is claims (names, origin, ingredients), with the source, licence and time they were read.
//    Recipe instructions are never copied from a source.
//  - The tier a recipe gets says how much evidence stands behind it. "verified" is never assigned here.
import { foldText as foldSearch } from './search-text.js';

export const TIERS = ['verified', 'source-supported', 'ai-assisted', 'insufficient'];

const FOOD_WORDS = /\b(dish|food|soup|stew|rice|bread|sauce|salad|snack|dessert|breakfast|porridge|curry|noodle|noodles|sandwich|pastry|cake|pie|dumpling|meal|cuisine|beverage|drink|sausage|fritter|pancake|casserole|barbecue|roast|ragout|paste|condiment|cheese|biscuit)\b/i;

const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const words = (value) => foldSearch(value).split(' ').filter(Boolean);
export const sameName = (a, b) => {
  const x = foldSearch(a), y = foldSearch(b);
  return Boolean(x) && x === y;
};

// A source names the dish when the asked name equals its title or one of its aliases.
export function namesDish(query, source) {
  return [source.title, ...(source.claims?.aliases || [])].some((name) => sameName(query, name));
}

function withTimeout(fetchImpl, ms) {
  return async (url, options = {}) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try { return await fetchImpl(url, { ...options, signal: controller.signal, headers: { 'User-Agent': 'CuisineEvidence/1.0 (recipe research; contact via app)', Accept: 'application/json', ...(options.headers || {}) } }); }
    finally { clearTimeout(timer); }
  };
}

// Public culinary APIs rate-limit by address. Calls to one host are spaced, and a 429 or 503 is retried after the
// wait the host asks for, up to a short cap. A host that keeps refusing is reported as failed, never as "no match".
const lastCall = new Map();
const MIN_GAP_MS = Number(process.env.CUISINE_EVIDENCE_GAP_MS || 350);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function spaced(host) {
  const wait = Math.max(0, (lastCall.get(host) || 0) + MIN_GAP_MS - Date.now());
  lastCall.set(host, Date.now() + wait);
  if (wait) await sleep(wait);
}

async function json(fetchImpl, url, { retries = 2 } = {}) {
  const host = new URL(url).host;
  for (let attempt = 0; ; attempt += 1) {
    await spaced(host);
    const response = await fetchImpl(url);
    if (response.ok) return response.json();
    if ((response.status === 429 || response.status === 503) && attempt < retries) {
      const asked = Number(response.headers?.get?.('retry-after'));
      await sleep(Math.min(3000, Number.isFinite(asked) && asked > 0 ? asked * 1000 : 800 * (attempt + 1)));
      continue;
    }
    throw new Error(`HTTP ${response.status}`);
  }
}

// ---------- Adapters. Each returns { sources: [...] } or throws. ----------

export const wikidataAdapter = {
  id: 'wikidata',
  name: 'Wikidata',
  license: 'CC0 1.0',
  async fetch(query, { fetchImpl, language = 'en' }) {
    const api = process.env.CUISINE_WIKIDATA_API || 'https://www.wikidata.org/w/api.php';
    const found = await json(fetchImpl, `${api}?action=wbsearchentities&format=json&type=item&limit=7&language=${language}&uselang=${language}&search=${encodeURIComponent(query)}`);
    const ids = (found.search || []).map((item) => item.id);
    if (!ids.length) return { sources: [] };
    const got = await json(fetchImpl, `${api}?action=wbgetentities&format=json&ids=${ids.join('|')}&props=labels|aliases|descriptions|claims&languages=${language}|fr|es|pt|ar|sw`);
    const entities = ids.map((id) => got.entities?.[id]).filter(Boolean);
    const countryIds = new Set();
    for (const entity of entities) for (const claim of entity.claims?.P495 || []) { const id = claim.mainsnak?.datavalue?.value?.id; if (id) countryIds.add(id); }
    const ingredientIds = new Set();
    for (const entity of entities) for (const claim of entity.claims?.P527 || []) { const id = claim.mainsnak?.datavalue?.value?.id; if (id) ingredientIds.add(id); }
    const labelIds = [...new Set([...countryIds, ...ingredientIds])].slice(0, 50);
    const labels = labelIds.length ? (await json(fetchImpl, `${api}?action=wbgetentities&format=json&ids=${labelIds.join('|')}&props=labels&languages=${language}`)).entities || {} : {};
    const labelOf = (id) => labels[id]?.labels?.[language]?.value || '';
    const sources = [];
    for (const entity of entities) {
      const label = entity.labels?.[language]?.value || '';
      const aliases = Object.values(entity.aliases || {}).flat().map((item) => item.value);
      const otherLabels = Object.values(entity.labels || {}).map((item) => item.value);
      const description = entity.descriptions?.[language]?.value || '';
      const countries = (entity.claims?.P495 || []).map((claim) => labelOf(claim.mainsnak?.datavalue?.value?.id)).filter(Boolean);
      const ingredients = (entity.claims?.P527 || []).map((claim) => labelOf(claim.mainsnak?.datavalue?.value?.id)).filter(Boolean);
      // An item about a food has a food description or a country of origin. A person or a place with the same name has neither.
      if (!FOOD_WORDS.test(description) && !countries.length) continue;
      sources.push({
        kind: 'external', adapter: 'wikidata', id: entity.id, title: label, url: `https://www.wikidata.org/wiki/${entity.id}`,
        license: 'CC0 1.0', retrievedAt: new Date().toISOString(),
        claims: { aliases: [...new Set([...aliases, ...otherLabels.filter((name) => name !== label)])].slice(0, 20), description, countries, ingredients },
      });
    }
    return { sources };
  },
};

// Optional. Contributes a description and nothing else. Never decides whether a dish exists.
export const wikipediaAdapter = {
  id: 'wikipedia',
  name: 'Wikipedia',
  license: 'CC BY-SA 4.0',
  async fetch(query, { fetchImpl, language = 'en' }) {
    const title = clean(query).replace(/\s+/g, '_');
    const data = await json(fetchImpl, `https://${language}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}?redirect=true`).catch((error) => { if (/HTTP 404/.test(error.message)) return null; throw error; });
    if (!data || data.type === 'disambiguation' || !data.extract) return { sources: [] };
    if (!FOOD_WORDS.test(`${data.description || ''} ${data.extract.slice(0, 300)}`)) return { sources: [] };
    return { sources: [{ kind: 'external', adapter: 'wikipedia', id: String(data.pageid || data.title), title: data.title, url: data.content_urls?.desktop?.page || '', license: 'CC BY-SA 4.0', retrievedAt: new Date().toISOString(), claims: { aliases: [], description: clean(data.extract).slice(0, 400), countries: [], ingredients: [] } }] };
  },
};

// Ingredient lists from TheMealDB identify what goes into a named dish. Terms are for non-commercial use on the
// free key, so this adapter is off unless CUISINE_EVIDENCE_THEMEALDB=1 and a licence has been checked. Only the name,
// area and ingredient names are read. The method text is never read.
export const themealdbAdapter = {
  id: 'themealdb',
  name: 'TheMealDB',
  license: 'Free tier: non-commercial. Check terms before commercial use.',
  enabled: () => process.env.CUISINE_EVIDENCE_THEMEALDB === '1',
  async fetch(query, { fetchImpl }) {
    const data = await json(fetchImpl, `https://www.themealdb.com/api/json/v1/${process.env.THEMEALDB_KEY || '1'}/search.php?s=${encodeURIComponent(query)}`);
    const sources = [];
    for (const meal of data.meals || []) {
      const ingredients = [];
      for (let index = 1; index <= 20; index += 1) { const name = clean(meal[`strIngredient${index}`]); if (name) ingredients.push(name); }
      sources.push({ kind: 'external', adapter: 'themealdb', id: String(meal.idMeal), title: clean(meal.strMeal), url: `https://www.themealdb.com/meal/${meal.idMeal}`, license: 'See adapter note', retrievedAt: new Date().toISOString(), claims: { aliases: [], description: '', countries: meal.strArea ? [clean(meal.strArea)] : [], ingredients } });
    }
    return { sources };
  },
};

export const DEFAULT_ADAPTERS = [wikidataAdapter, wikipediaAdapter, themealdbAdapter];

// ---------- Gathering ----------

const memory = new Map();

// Runs every enabled adapter at the same time. An adapter that fails or times out is recorded and skipped.
export async function gatherExternalEvidence(query, { adapters = DEFAULT_ADAPTERS, fetchImpl = globalThis.fetch, timeoutMs = 4000, ttlMs = 24 * 3600 * 1000, language = 'en', store = memory } = {}) {
  const asked = clean(query).slice(0, 120);
  const key = `${language}:${foldSearch(asked)}:${adapters.map((adapter) => adapter.id).join(',')}`;
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return { ...hit.value, cached: true };
  if (!asked || typeof fetchImpl !== 'function') return { query: asked, sources: [], adapters: [], cached: false };
  const bounded = withTimeout(fetchImpl, timeoutMs);
  // CUISINE_EVIDENCE_ADAPTERS=wikidata,themealdb limits the sources used, for staging and for tests.
  const only = String(process.env.CUISINE_EVIDENCE_ADAPTERS || '').split(',').map((item) => item.trim()).filter(Boolean);
  const active = adapters.filter((adapter) => (!adapter.enabled || adapter.enabled()) && (!only.length || only.includes(adapter.id)));
  const runs = await Promise.all(active.map(async (adapter) => {
    const started = Date.now();
    try {
      const result = await adapter.fetch(asked, { fetchImpl: bounded, language });
      return { adapter: adapter.id, ok: true, ms: Date.now() - started, sources: result.sources || [] };
    } catch (error) {
      return { adapter: adapter.id, ok: false, ms: Date.now() - started, error: error?.name === 'AbortError' ? 'timeout' : String(error?.message || error).slice(0, 120), sources: [] };
    }
  }));
  const value = { query: asked, sources: runs.flatMap((run) => run.sources), adapters: runs.map(({ adapter, ok, ms, error, sources }) => ({ adapter, ok, ms, error, count: sources.length })), cached: false };
  // Only a clean answer is remembered. A run in which an adapter failed is tried again next time.
  if (runs.every((run) => run.ok)) store.set(key, { at: Date.now(), value });
  return value;
}

export function clearEvidenceMemory() { memory.clear(); }

// ---------- Assessment ----------

const ordered = (list) => [...new Set(list.map(clean).filter(Boolean))];

// Decides how much evidence stands behind a dish. The result is a tier and the reasons, so the page can say them.
//  verified          a recipe stored in Cuisine that someone reviewed (supplied by the caller as `storedVerified`)
//  source-supported  two independent outside sources (Wikimedia counts once) name this dish, and at least one gives an origin or an ingredient list
//  ai-assisted       one source, or a stored dish record, identifies the dish. There is no recipe evidence.
//  insufficient      nothing identifies the dish
export function assessEvidence(query, { sources = [], adapters = [], storedVerified = false, dishRecord = null } = {}) {
  const named = sources.filter((source) => source.kind === 'external' && namesDish(query, source));
  // Wikipedia and Wikidata come from one project and share editors, so together they count as one source.
  const family = (source) => (source.adapter === 'wikidata' || source.adapter === 'wikipedia' ? 'wikimedia' : source.adapter);
  const independent = new Set(named.map(family));
  const countries = ordered(named.flatMap((source) => source.claims?.countries || []));
  const ingredients = ordered(named.flatMap((source) => source.claims?.ingredients || []));
  const reasons = [];
  const ran = adapters.filter((adapter) => adapter.ok);
  const failed = adapters.filter((adapter) => !adapter.ok);
  if (failed.length) reasons.push(`${failed.map((adapter) => adapter.adapter).join(', ')} could not be reached.`);
  let tier;
  if (storedVerified) { tier = 'verified'; reasons.push('A reviewed recipe is stored in Cuisine.'); }
  else if (independent.size >= 2 && (countries.length || ingredients.length)) { tier = 'source-supported'; reasons.push(`${[...independent].join(' and ')} name this dish${countries.length ? `, with origin ${countries.join(', ')}` : ''}.`); }
  else if (independent.size >= 1 || dishRecord) { tier = 'ai-assisted'; reasons.push(independent.size ? `${[...independent].join(', ')} names this dish. No second source confirms the recipe.` : 'Cuisine has a dish record. No outside source confirmed it.'); }
  else { tier = 'insufficient'; reasons.push(ran.length && !failed.length ? 'No source names this dish.' : ran.length ? 'The sources that answered do not name this dish.' : 'No source could be reached to identify this dish.'); }
  const identified = tier !== 'insufficient';
  // If a source failed and none named the dish, the dish was not checked. That is different from a dish nobody knows.
  const inconclusive = tier === 'insufficient' && failed.length > 0;
  if (inconclusive) reasons.push('The check was incomplete, so this is not proof that the dish is unknown.');
  return {
    tier,
    identified,
    inconclusive,
    // Silent sources are not proof that a dish does not exist. Only a source that answered counts.
    sourcesAnswered: ran.length,
    sourcesFailed: failed.length,
    countries,
    ingredients: ingredients.slice(0, 30),
    aliases: ordered(named.flatMap((source) => source.claims?.aliases || [])).slice(0, 20),
    reasons,
    citations: named.map((source) => ({ adapter: source.adapter, id: source.id, title: source.title, url: source.url, license: source.license, retrievedAt: source.retrievedAt })),
  };
}

// The sentence a cook sees. It never says authentic, traditional, verified or kitchen-tested unless the tier earns it.
export function tierLabel(tier, { countries = [] } = {}) {
  const where = countries.length ? ` Origin per sources: ${countries.slice(0, 2).join(', ')}.` : '';
  switch (tier) {
    case 'verified': return 'Reviewed recipe.';
    case 'source-supported': return `AI-assisted recipe, name and origin supported by two outside sources.${where} Not kitchen-tested.`;
    case 'ai-assisted': return `AI-assisted recipe. The dish is recognized, but no source confirms this recipe.${where} Not kitchen-tested.`;
    default: return 'AI-assisted recipe. No source identified this dish, so treat it as a suggestion. Not kitchen-tested.';
  }
}

// A recipe built from evidence must keep the dish's origin and defining ingredients. Returns problems, not edits.
export function checkAgainstEvidence(recipe, assessment) {
  const problems = [];
  if (!assessment || !assessment.identified) return problems;
  const written = foldSearch([recipe?.title, ...(recipe?.ingredients || []).map((item) => item.name)].join(' '));
  if (assessment.tier === 'source-supported' && assessment.ingredients.length >= 3) {
    const hits = assessment.ingredients.filter((name) => words(name).every((part) => written.includes(part)));
    if (hits.length < Math.min(2, assessment.ingredients.length)) problems.push(`The sources list ${assessment.ingredients.slice(0, 5).join(', ')}, and the draft uses almost none of them.`);
  }
  return problems;
}
