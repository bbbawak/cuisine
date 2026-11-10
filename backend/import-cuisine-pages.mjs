// Dish names listed in English Wikipedia cuisine pages. The page title and section are the provenance.
// Article prose is not stored. A name here is not a recipe.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { countryDirectory, cuisineNamesFor, dishRecords } from '../shared/world.js';
import { foldSearch } from '../shared/catalog-search.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(root, '.runtime', 'cuisine-page-dishes.json');
const headers = { 'User-Agent': 'CuisineCatalog/1.0 (cuisine dish names; names only, no recipe text)' };
const INGREDIENTS = new Set(['peanut', 'groundnut', 'rice', 'onion', 'tomato', 'pepper', 'salt', 'water', 'oil', 'fish', 'meat', 'millet', 'okra', 'ginger', 'vanilla', 'cassava', 'cabbage', 'potato', 'pumpkin', 'corn', 'maize', 'bread', 'stock', 'sauce', 'soup', 'stew', 'catfish', 'palm oil', 'black pepper', 'tomato paste', 'parsley', 'cloves', 'tamarind', 'hibiscus', 'baobab', 'lemon', 'chili', 'yam', 'plantain', 'beans', 'egg', 'eggs', 'chicken', 'beef', 'goat']);
const FOOD_SECTION = /dish|beverage|drink|snack|dessert|breakfast|street|food|meal|specialt/i;

function candidates(country) {
  const titles = [];
  for (const adjective of cuisineNamesFor(country.code)) titles.push(`${adjective.slice(0, 1).toUpperCase()}${adjective.slice(1)} cuisine`);
  titles.push(`${country.name} cuisine`, `Cuisine of ${country.name}`, `Cuisine of the ${country.name}`);
  return [...new Set(titles)];
}

function acceptable(title) {
  const name = String(title || '').replace(/_/g, ' ').trim();
  if (!name || name.length < 3 || name.length > 60) return '';
  if (/^(?:File|Category|Wikipedia|Template|Help|Portal):/i.test(name)) return '';
  if (/\b(?:language|people|peoples|religion|ethnic group|tribe|brewery|dynasty|empire)\b/i.test(name)) return '';
  if (/\((?:plant|genus|species|fish|bird|moth|beetle)\)/i.test(name)) return '';
  if (/^[A-Z][a-z]+ [a-z]+$/.test(name) && !/\(food\)/i.test(name)) return '';
  const plain = name.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  if (INGREDIENTS.has(foldSearch(plain))) return '';
  return plain;
}

async function wiki(params) {
  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.searchParams.set('format', 'json');
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  let last = '';
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const response = await fetch(url, { headers });
    last = await response.text();
    if (response.status === 429 || /too many requests/i.test(last)) {
      await new Promise((resolve) => setTimeout(resolve, 5000 * (attempt + 1)));
      continue;
    }
    if (!response.ok) throw new Error(`Wikipedia returned ${response.status}`);
    return JSON.parse(last);
  }
  throw new Error(last.slice(0, 160));
}

function dishesFromWikitext(text, country) {
  const found = [];
  const seen = new Set();
  for (const part of String(text || '').split(/\n(?===+[^=])/)) {
    const heading = (part.match(/^==+([^=]+)==+/) || [])[1] || '';
    if (heading && !FOOD_SECTION.test(heading)) continue;
    if (!heading && !part.includes('[[')) continue;
    for (const line of part.match(/^\*+.*$/gm) || []) {
      const links = [...line.matchAll(/\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]/g)];
      for (const link of links) {
        const target = acceptable(link[1]);
        const display = acceptable(link[2]);
        const name = display || target;
        if (!name) continue;
        const key = foldSearch(name);
        if (seen.has(key)) break;
        seen.add(key);
        const alias = target && foldSearch(target) !== key ? target : '';
        found.push({ name, alias, section: heading.replace(/<[^>]+>/g, '').trim() || 'Intro' });
        break;
      }
    }
  }
  return found.map((dish) => ({ ...dish, country: country.code }));
}

const countries = countryDirectory();
const wanted = new Map();
for (const country of countries) for (const title of candidates(country)) wanted.set(title, country);
const pages = new Map();
const titles = [...wanted.keys()];
for (let start = 0; start < titles.length; start += 40) {
  const batch = titles.slice(start, start + 40);
  const body = await wiki({ action: 'query', titles: batch.join('|'), redirects: '1' });
  const redirects = new Map((body.query?.redirects || []).map((row) => [row.from, row.to]));
  for (const page of Object.values(body.query?.pages || {})) {
    if (!page || page.missing != null || page.invalid != null) continue;
    const asked = batch.find((title) => title === page.title || redirects.get(title) === page.title);
    const country = wanted.get(asked) || [...wanted.entries()].find(([, item]) => candidates(item).includes(page.title))?.[1];
    if (!country || pages.has(country.code)) continue;
    pages.set(country.code, { title: page.title, country });
  }
  console.log(`titles ${Math.min(start + 40, titles.length)}/${titles.length} pages ${pages.size}`);
  await new Promise((resolve) => setTimeout(resolve, 1200));
}

const curated = new Set(dishRecords().flatMap((dish) => [dish.name, ...(dish.aliases || [])].map((name) => foldSearch(name))));
const dishes = [];
const byName = new Map();
let index = 0;
for (const page of pages.values()) {
  index += 1;
  const body = await wiki({ action: 'parse', page: page.title, prop: 'wikitext' });
  const text = body.parse?.wikitext?.['*'] || '';
  const sourceUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`;
  for (const dish of dishesFromWikitext(text, page.country)) {
    const key = foldSearch(dish.name);
    if (curated.has(key)) continue;
    const prior = byName.get(key);
    if (prior) {
      if (!prior.countryCodes.includes(page.country.code)) {
        prior.countryCodes.push(page.country.code);
        prior.countries.push(page.country.name);
        prior.shared = prior.countryCodes.length > 1;
      }
      continue;
    }
    const slug = key.replace(/ /g, '-');
    const record = {
      id: `wiki-${page.country.code.toLowerCase()}-${slug}`,
      name: dish.name,
      aliases: dish.alias ? [dish.alias] : [],
      countries: [page.country.name],
      countryCodes: [page.country.code],
      shared: false,
      recipeId: '',
      meals: [],
      mealsVerified: false,
      source: 'wikipedia',
      sourceId: `enwiki:${page.title}#${dish.section}`,
      sourceUrl,
      license: 'CC BY-SA 4.0',
      summary: `Named in the ${dish.section} section of the English Wikipedia page “${page.title}”. This is not a recipe.`,
    };
    byName.set(key, record);
    dishes.push(record);
  }
  if (index % 20 === 0) console.log(`parsed ${index}/${pages.size} dishes ${dishes.length}`);
  await new Promise((resolve) => setTimeout(resolve, 1100));
}

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ pages: pages.size, dishes: dishes.length, records: dishes }, null, 2));
const gambia = dishes.filter((dish) => dish.countryCodes.includes('GM'));
console.log(JSON.stringify({ pages: pages.size, dishes: dishes.length, gambia: gambia.length, gambiaNames: gambia.map((dish) => dish.name) }, null, 2));
