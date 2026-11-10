// Checks each ground-truth dish against its English Wikipedia introduction (public API, no key, no cost).
// This verifies that the pointer exists, is not a disambiguation page, that the page is about a food (not a town, surname or film),
// that it names the dish or an alias, and that the text names an asserted country or demonym.
// It does NOT verify recipes, ingredient lists, or authenticity. Results go to ground-truth/evidence.v1.json.
// Requests are batched (20 titles each) and back off on HTTP 429, per Wikimedia API etiquette.
import { writeFileSync, existsSync, readFileSync, renameSync, copyFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, loadCountries, loadDishes } from './lib/ground-truth.mjs';
import { pageKind, namesThisDish, countryNamed } from './lib/page-judge.mjs';

// Bump when the judging rules change, so a checkpoint written under older rules is never reused.
const JUDGE = 2;

const countries = loadCountries();
const dishes = loadDishes();
const missingCountries = [...new Set(dishes.flatMap((dish) => dish.countries))].filter((code) => !countries[code]);
if (missingCountries.length) throw new Error(`countries.v1.txt lacks: ${missingCountries.join(', ')}`);

const fold = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const partial = path.join(ROOT, 'ground-truth', '.evidence-progress.json');
// --fresh ignores the checkpoint so every dish is read again. The previous result is kept as evidence.v1.prev.json.
const fresh = process.argv.includes('--fresh');
const loaded = !fresh && existsSync(partial) ? JSON.parse(readFileSync(partial, 'utf8')) : {};
const checked = Object.fromEntries(Object.entries(loaded).filter(([, row]) => row.judge === JUDGE));
// A file is written to a temporary name and renamed, so an interrupted run never leaves half a file.
const atomicWrite = (file, text) => { const temporary = `${file}.${process.pid}.tmp`; writeFileSync(temporary, text); renameSync(temporary, file); };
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
    if (!page || 'missing' in page) { checked[dish.id] = { status: 'not-found', judge: JUDGE, wikipedia: dish.wikipedia, confirmedCountries: [] }; continue; }
    const intro = page.extract || '';
    const disambiguation = Boolean(page.pageprops && 'disambiguation' in page.pageprops);
    const base = { judge: JUDGE, wikipedia: page.title, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`, checkedAt: new Date().toISOString().slice(0, 10) };
    if (disambiguation) { checked[dish.id] = { status: 'disambiguation', ...base, confirmedCountries: [] }; continue; }
    // The page must define a food. Otherwise it is another subject with the same name.
    const kind = pageKind(intro);
    if (!kind.food) { checked[dish.id] = { status: 'wrong-page', ...base, confirmedCountries: [], reason: kind.reason, sentence: kind.sentence.slice(0, 200) }; continue; }
    // The page must name this dish or an alias. A broader page (a cuisine, a family of dishes) proves nothing about one dish.
    const named = namesThisDish({ names: [dish.name, ...dish.aliases, ...dish.taggedAliases.map((a) => a.text)], title: page.title, intro });
    if (!named) { checked[dish.id] = { status: 'identity-unconfirmed', ...base, confirmedCountries: [], reason: `page does not name "${dish.name}" or an alias` }; continue; }
    const text = `${page.title} ${intro}`;
    const confirmed = dish.countries.filter((code) => [countries[code].name, ...countries[code].demonyms].some((word) => countryNamed(text, word)));
    checked[dish.id] = { status: confirmed.length ? 'source-checked' : 'page-exists-country-unconfirmed', ...base, confirmedCountries: confirmed, matchedName: named };
  }
  atomicWrite(partial, JSON.stringify(checked));
  await sleep(1500);
}

const tally = {};
for (const row of Object.values(checked)) tally[row.status] = (tally[row.status] || 0) + 1;
const complete = dishes.every((dish) => checked[dish.id]);
const target = path.join(ROOT, 'ground-truth', 'evidence.v1.json');
if (!complete) {
  // The audit does not pass, and the last complete result is not overwritten.
  console.log(JSON.stringify({ complete: false, dishes: dishes.length, checked: Object.keys(checked).length, missing: dishes.filter((dish) => !checked[dish.id]).length, tally }, null, 2));
  process.exit(2);
}
if (existsSync(target)) copyFileSync(target, path.join(ROOT, 'ground-truth', 'evidence.v1.prev.json'));
atomicWrite(target, JSON.stringify({ method: 'English Wikipedia introduction text via the MediaWiki API: page exists, is not a disambiguation page, and the text names an asserted country or demonym.', limits: 'Does not verify recipes, ingredients, or authenticity. A page that exists but names no asserted country stays usable for dish identity only; its country list is excluded from country-attribution scoring.', checkedAt: new Date().toISOString(), checked }, null, 1));
console.log(JSON.stringify({ complete: true, dishes: dishes.length, checked: Object.keys(checked).length, tally }, null, 2));
