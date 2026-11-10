// For dishes whose Wikipedia pointer failed the judge, searches Wikipedia for a better page and keeps only candidates
// that define a food, name the dish or an alias, and name an asserted country. Output is a SUGGESTION list for human review;
// it never edits the ground truth. Usage: node suggest-titles.mjs [id ...]   (default: every dish without usable evidence)
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import path from 'node:path';
import { ROOT, loadCountries, loadDishes } from './lib/ground-truth.mjs';
import { pageKind, namesThisDish, countryNamed } from './lib/page-judge.mjs';

const countries = loadCountries();
const dishes = loadDishes();
const evidence = JSON.parse(readFileSync(path.join(ROOT, 'ground-truth', 'evidence.v1.json'), 'utf8')).checked;
const only = process.argv.slice(2);
const usable = new Set(['source-checked', 'page-exists-country-unconfirmed']);
const targets = dishes.filter((dish) => (only.length ? only.includes(dish.id) : !usable.has(evidence[dish.id]?.status) || process.argv.includes('--all')));
const out = path.join(ROOT, 'results', 'evidence-integrity', 'title-suggestions.json');
const memo = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : {};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const UA = 'cuisine-benchmark/1.0 (pointer repair suggestions; rate-limited)';

async function api(params) {
  const url = `https://en.wikipedia.org/w/api.php?format=json&${new URLSearchParams(params)}`;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const response = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(30000) }).catch(() => null);
    if (response?.ok) { try { return await response.json(); } catch { /* retry */ } }
    const wait = response?.status === 429 ? 45000 * (attempt + 1) : 4000 * (attempt + 1);
    console.error(`retry ${attempt + 1} (${response?.status || 'network'}) ${wait / 1000}s`);
    await sleep(wait);
  }
  return null;
}

for (const dish of targets) {
  if (memo[dish.id]) continue;
  const place = countries[dish.countries[0]]?.name || '';
  const queries = [`${dish.name} ${place} dish`, `${dish.name} food`];
  const titles = new Set();
  for (const q of queries) {
    const data = await api({ action: 'query', list: 'search', srsearch: q, srlimit: '5' });
    for (const hit of data?.query?.search || []) titles.add(hit.title);
    await sleep(700);
  }
  const candidates = [];
  const list = [...titles].slice(0, 10);
  for (let at = 0; at < list.length; at += 10) {
    const data = await api({ action: 'query', redirects: '1', prop: 'extracts|pageprops', exintro: '1', explaintext: '1', exlimit: String(list.length), ppprop: 'disambiguation', titles: list.join('|') });
    for (const page of Object.values(data?.query?.pages || {})) {
      if (page.pageprops && 'disambiguation' in page.pageprops) continue;
      const kind = pageKind(page.extract || '');
      const named = namesThisDish({ names: [dish.name, ...dish.aliases, ...dish.taggedAliases.map((a) => a.text)], title: page.title, intro: page.extract || '' });
      const text = `${page.title} ${page.extract || ''}`;
      const confirmed = dish.countries.filter((code) => [countries[code].name, ...countries[code].demonyms].some((word) => countryNamed(text, word)));
      if (kind.food && named) candidates.push({ title: page.title, countryConfirmed: confirmed, named, firstSentence: kind.sentence.slice(0, 220) });
    }
  }
  memo[dish.id] = { name: dish.name, asserted: dish.countries, previous: dish.wikipedia, candidates };
  writeFileSync(`${out}.tmp`, JSON.stringify(memo, null, 1)); renameSync(`${out}.tmp`, out);
  console.log(`${dish.id}: ${candidates.length ? candidates.map((c) => `${c.title}${c.countryConfirmed.length ? ' [' + c.countryConfirmed + ']' : ' [no country]'}`).join(' | ') : 'none'}`);
}
