// Checks each ground-truth dish against its English Wikipedia introduction (public API, no key, no cost).
// This verifies that the pointer exists, is not a disambiguation page, and that the text names an asserted country or demonym.
// It does NOT verify recipes, ingredient lists, or authenticity. Results go to ground-truth/evidence.v1.json.
// Requests are batched (20 titles each) and back off on HTTP 429, per Wikimedia API etiquette.
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, loadCountries, loadDishes } from './lib/ground-truth.mjs';

const countries = loadCountries();
const dishes = loadDishes();
const missingCountries = [...new Set(dishes.flatMap((dish) => dish.countries))].filter((code) => !countries[code]);
if (missingCountries.length) throw new Error(`countries.v1.txt lacks: ${missingCountries.join(', ')}`);

const fold = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const partial = path.join(ROOT, 'ground-truth', '.evidence-progress.json');
const checked = existsSync(partial) ? JSON.parse(readFileSync(partial, 'utf8')) : {};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const UA = 'cuisine-benchmark/1.0 (local research project; ground-truth existence check; batched, rate-limited)';

async function fetchBatch(titles) {
  const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=extracts|pageprops&exintro=1&explaintext=1&exlimit=${titles.length}&ppprop=disambiguation&titles=${encodeURIComponent(titles.join('|'))}`;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const response = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(30000) }).catch(() => null);
    if (response?.ok) return response.json();
    const wait = response?.status === 429 ? 45000 * (attempt + 1) : 3000 * (attempt + 1);
    console.error(`batch retry ${attempt + 1} (${response?.status || 'network'}), waiting ${wait / 1000}s`);
    await sleep(wait);
  }
  return null;
}

const pending = dishes.filter((dish) => !checked[dish.id]);
for (let at = 0; at < pending.length; at += 20) {
  const batch = pending.slice(at, at + 20);
  const data = await fetchBatch(batch.map((dish) => dish.wikipedia));
  if (!data) { console.error('giving up; progress saved'); break; }
  const alias = new Map();
  for (const item of data.query?.normalized || []) alias.set(item.from, item.to);
  const redirected = new Map();
  for (const item of data.query?.redirects || []) redirected.set(item.from, item.to);
  const pages = Object.values(data.query?.pages || {});
  const byTitle = new Map(pages.map((page) => [page.title, page]));
  for (const dish of batch) {
    let title = alias.get(dish.wikipedia) || dish.wikipedia;
    title = redirected.get(title) || title;
    const page = byTitle.get(title);
    if (!page || 'missing' in page) { checked[dish.id] = { status: 'not-found', wikipedia: dish.wikipedia }; continue; }
    const text = fold(`${page.title} ${page.extract || ''}`);
    const disambiguation = Boolean(page.pageprops && 'disambiguation' in page.pageprops);
    const confirmed = dish.countries.filter((code) => [countries[code].name, ...countries[code].demonyms].some((word) => new RegExp(`(^|[^a-z])${fold(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(text)));
    checked[dish.id] = {
      status: disambiguation ? 'disambiguation' : confirmed.length ? 'source-checked' : 'page-exists-country-unconfirmed',
      wikipedia: page.title,
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
      confirmedCountries: confirmed,
      checkedAt: new Date().toISOString().slice(0, 10),
    };
  }
  writeFileSync(partial, JSON.stringify(checked));
  await sleep(1500);
}

const tally = {};
for (const row of Object.values(checked)) tally[row.status] = (tally[row.status] || 0) + 1;
writeFileSync(path.join(ROOT, 'ground-truth', 'evidence.v1.json'), JSON.stringify({ method: 'English Wikipedia introduction text via the MediaWiki API: page exists, is not a disambiguation page, and the text names an asserted country or demonym.', limits: 'Does not verify recipes, ingredients, or authenticity. A page that exists but names no asserted country stays usable for dish identity only; its country list is excluded from country-attribution scoring.', checked }, null, 1));
console.log(JSON.stringify({ dishes: dishes.length, checked: Object.keys(checked).length, tally }, null, 2));
