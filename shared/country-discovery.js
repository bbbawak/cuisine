// Country dish discovery from Wikipedia category membership.
//
// What this is: a list of pages that editors filed under a country's cuisine category, each judged by a deterministic rule.
// What this is not: proof of origin. A dish in "Gambian cuisine" is eaten or cooked in The Gambia. It may come from Senegal.
// Wikidata was tried first and holds no dishes with origin = The Gambia (P495), so it is not the primary source here.
// One source family (Wikimedia). A result is therefore never "verified"; it stays a candidate until a person or a second
// independent family supports it. Nothing here calls a language model.
import { pageKind, firstSentence, fold, hasWord } from './food-page.js';

export const SOURCE = Object.freeze({ id: 'wikipedia-category', name: 'Wikipedia', family: 'wikimedia', license: 'CC BY-SA 4.0', note: 'Cuisine category membership. Association, not origin.' });
const API = 'https://en.wikipedia.org/w/api.php';
const UA = 'cuisine-discovery/1.0 (country dish discovery; rate-limited; contact via project repo)';
const SUBCATEGORY = /(cuisine|dishes|foods?|drinks|beverages|breads?|soups?|stews?|desserts?|snacks?|street food|sauces?|pastries|rice|meat|fish|salads?|sweets|porridges|beers?|alcoholic)/i;
const NOT_A_DISH = /^(list of |lists of |cuisine of |category:|outline of |history of )|(cuisine|cuisines)$/i;

export const MAX_PAGES = 600;

export function categoryNames({ name, demonyms = [] }) {
  const out = new Set();
  for (const demonym of demonyms.filter((value) => value && !/s$/i.test(value))) out.add(`${demonym} cuisine`);
  if (name) { out.add(`Cuisine of ${name}`); out.add(`${name} cuisine`); out.add(`Cuisine of the ${name}`); }
  return [...out].slice(0, 6);
}

// "Tapalapa (bread)" and "Yassa (food)" are the dish names Tapalapa and Yassa.
export const plainName = (title) => String(title).replace(/\s*\([^)]*\)\s*$/, '').trim();

export function candidateId(title) {
  return `wikipedia:${fold(title).replace(/ /g, '-')}`;
}

function http({ fetchImpl, sleep, minGapMs }) {
  let last = 0;
  return async function get(params) {
    const url = `${API}?${new URLSearchParams({ format: 'json', ...params })}`;
    let lastError = null;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const wait = last + minGapMs - Date.now();
      if (wait > 0) await sleep(wait);
      last = Date.now();
      try {
        const response = await fetchImpl(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
        if (response.ok) return await response.json();
        const asked = Number(response.headers?.get?.('retry-after')) || 0;
        lastError = new Error(`Wikipedia answered ${response.status}`);
        await sleep(response.status === 429 ? Math.max(asked * 1000, 30000 * (attempt + 1)) : 2000 * (attempt + 1));
      } catch (error) {
        lastError = error;
        await sleep(2000 * (attempt + 1));
      }
    }
    throw lastError || new Error('Wikipedia could not be reached');
  };
}

async function members(get, title, { depth = 1, seen = new Set(), budget }) {
  const pages = [];
  let cmcontinue;
  do {
    const data = await get({ action: 'query', list: 'categorymembers', cmtitle: `Category:${title}`, cmlimit: '500', cmtype: 'page|subcat', ...(cmcontinue ? { cmcontinue } : {}) });
    for (const item of data.query?.categorymembers || []) {
      if (item.ns === 14) {
        const sub = item.title.replace(/^Category:/, '');
        if (depth > 0 && SUBCATEGORY.test(sub) && !seen.has(sub)) { seen.add(sub); pages.push(...await members(get, sub, { depth: depth - 1, seen, budget })); }
      } else if (item.ns === 0 && pages.length + budget.count < MAX_PAGES) pages.push({ title: item.title, category: title });
    }
    cmcontinue = data.continue?.cmcontinue;
  } while (cmcontinue && pages.length + budget.count < MAX_PAGES);
  budget.count += pages.length;
  return pages;
}

async function introductions(get, titles) {
  const out = new Map();
  for (let at = 0; at < titles.length; at += 20) {
    const batch = titles.slice(at, at + 20);
    const data = await get({ action: 'query', redirects: '1', prop: 'extracts|pageprops', exintro: '1', explaintext: '1', exlimit: String(batch.length), ppprop: 'disambiguation', titles: batch.join('|') });
    const redirects = new Map((data.query?.redirects || []).map((item) => [item.from, item.to]));
    const normalized = new Map((data.query?.normalized || []).map((item) => [item.from, item.to]));
    const byTitle = new Map(Object.values(data.query?.pages || {}).map((page) => [page.title, page]));
    for (const title of batch) {
      const resolved = redirects.get(normalized.get(title) || title) || normalized.get(title) || title;
      const page = byTitle.get(resolved);
      if (page && !('missing' in page)) out.set(title, { title: page.title, extract: page.extract || '', disambiguation: Boolean(page.pageprops && 'disambiguation' in page.pageprops) });
    }
  }
  return out;
}

// Deterministic. known is [{ id, name, aliases }] from the catalog.
// Names the page gives itself ("also known as maafe") that match a stored dish. A hint, not a merge.
function sameDishHint(extract, index) {
  const text = firstSentence(extract);
  const aka = /\b(?:also\s+(?:known|called|spelled|spelt|written)\s+as|aka)\s+([^.]{3,160}?)(?=\s+(?:is|are|was|were)\b|[.;]|$)/i.exec(text);
  if (!aka) return null;
  const folded = fold(aka[1]);
  for (const [key, id] of index) if (key.length >= 4 && hasWord(folded, key)) return id;
  return null;
}

export function triage({ page, intro, known, place = null }) {
  const name = plainName(page.title);
  if (NOT_A_DISH.test(page.title) || NOT_A_DISH.test(name)) return { status: 'rejected', reason: 'a list or overview page, not a dish' };
  if (!intro) return { status: 'rejected', reason: 'page could not be read' };
  if (intro.disambiguation) return { status: 'rejected', reason: 'disambiguation page' };
  const kind = pageKind(intro.extract);
  if (!kind.food) return { status: 'rejected', reason: kind.reason };
  const match = known.get(fold(name)) || known.get(fold(plainName(intro.title)));
  if (match) return { status: 'known', dishId: match };
  const text = fold(`${intro.title} ${intro.extract}`);
  const named = place ? [place.name, ...(place.demonyms || [])].filter(Boolean).some((word) => hasWord(text, word)) : null;
  // A page that never mentions the country sits in the category by an editor's choice. Show it, but as weaker.
  return { status: 'candidate', description: firstSentence(intro.extract).slice(0, 240), countryNamedInIntro: named, confidence: named === false ? 'low' : 'medium', possibleDuplicateOf: sameDishHint(intro.extract, known) };
}

export function knownIndex(dishes) {
  const index = new Map();
  for (const dish of dishes) for (const label of [dish.name, ...(dish.aliases || [])]) if (label) index.set(fold(plainName(label)), dish.id);
  return index;
}

export async function discoverCountry({ code, name, demonyms = [], known = [], fetchImpl = globalThis.fetch, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), minGapMs = 700, now = () => new Date() }) {
  const get = http({ fetchImpl, sleep, minGapMs });
  const index = knownIndex(known);
  const budget = { count: 0 };
  const categories = [];
  const found = new Map();
  for (const title of categoryNames({ name, demonyms })) {
    const pages = await members(get, title, { budget, seen: new Set([title]) });
    categories.push({ title, members: pages.length });
    for (const page of pages) if (!found.has(page.title)) found.set(page.title, page);
  }
  const intros = await introductions(get, [...found.keys()]);
  const candidates = [], knownHits = [], rejected = [];
  for (const page of found.values()) {
    const verdict = triage({ page, intro: intros.get(page.title), known: index, place: { name, demonyms } });
    const base = { id: candidateId(page.title), name: plainName(page.title), wikipedia: intros.get(page.title)?.title || page.title, url: `https://en.wikipedia.org/wiki/${encodeURIComponent((intros.get(page.title)?.title || page.title).replace(/ /g, '_'))}`, countries: [code], category: page.category, association: 'cuisine-category', originClaimed: false, source: SOURCE.id, license: SOURCE.license };
    if (verdict.status === 'candidate') candidates.push({ ...base, status: 'candidate', description: verdict.description, countryNamedInIntro: verdict.countryNamedInIntro, confidence: verdict.confidence, possibleDuplicateOf: verdict.possibleDuplicateOf });
    else if (verdict.status === 'known') knownHits.push({ ...base, status: 'known', dishId: verdict.dishId });
    else rejected.push({ ...base, status: 'rejected', reason: verdict.reason });
  }
  return { code, name, source: SOURCE, categories, pagesRead: found.size, truncated: budget.count >= MAX_PAGES, candidates, known: knownHits, rejected, finishedAt: now().toISOString() };
}
