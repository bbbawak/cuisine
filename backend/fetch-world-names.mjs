// Wikidata names only. No recipe steps, and no packaged-product labels.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const headers = { Accept: 'application/sparql-results+json', 'User-Agent': 'CuisineCatalog/1.0 (world food names)' };
const regions = [
  ['African', 'Q386284'],
  ['European', 'Q579316'],
  ['Asian', 'Q728206'],
  ['North American', 'Q4120078'],
  ['South American', 'Q10686720'],
  ['Latin American', 'Q2707196'],
  ['Caribbean', 'Q1729345'],
  ['Middle Eastern', 'Q1547037'],
  ['Oceanian', 'Q17068130'],
];
const foodClasses = [
  ['spice', 'Q42527'],
  ['herb', 'Q207123'],
  ['vegetable', 'Q11004'],
  ['fruit', 'Q3314483'],
  ['cheese', 'Q10943'],
  ['cereal', 'Q12117'],
  ['nut', 'Q3320037'],
  ['fish', 'Q600396'],
];

async function sparql(query) {
  const url = new URL('https://query.wikidata.org/sparql');
  url.searchParams.set('query', query);
  let last = '';
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(url, { headers });
    last = await response.text();
    if (response.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 4000 * (attempt + 1)));
      continue;
    }
    if (response.ok && !last.startsWith('SPARQL') && last.startsWith('{')) return JSON.parse(last).results.bindings;
    await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
  }
  throw new Error(last.slice(0, 160).replace(/\s+/g, ' '));
}

const qidOf = (value = '') => String(value).split('/').pop();
const usable = (name) => {
  const text = String(name || '').trim();
  if (text.length < 2 || text.length > 80 || /^Q\d+$/.test(text)) return '';
  if (/wikimedia|wikipedia/i.test(text)) return '';
  return text;
};

const regionCache = path.join(root, 'backend/.runtime/cuisine-regions.json');
const cuisineRegion = new Map();
if (fs.existsSync(regionCache)) {
  for (const [name, region] of Object.entries(JSON.parse(fs.readFileSync(regionCache, 'utf8')))) cuisineRegion.set(name, region);
  console.log(`cuisine names cached ${cuisineRegion.size}`);
}
if (cuisineRegion.size < 20) {
for (const [region, id] of regions) {
  let rows = [];
  try {
    rows = await sparql(`SELECT ?c ?en WHERE { { ?c wdt:P279 wd:${id} } UNION { ?c wdt:P279/wdt:P279 wd:${id} } UNION { ?c wdt:P279/wdt:P279/wdt:P279 wd:${id} } ?c rdfs:label ?en FILTER(LANG(?en)="en") }`);
  } catch (error) {
    console.log(`${region} cuisine list failed ${error.message}`);
  }
  cuisineRegion.set(region.toLowerCase(), region);
  for (const row of rows) {
    const name = usable(row.en?.value);
    if (name) cuisineRegion.set(name.toLowerCase(), region);
  }
  console.log(`${region} cuisine names ${rows.length}`);
  await new Promise((resolve) => setTimeout(resolve, 300));
}
fs.mkdirSync(path.dirname(regionCache), { recursive: true });
fs.writeFileSync(regionCache, JSON.stringify(Object.fromEntries(cuisineRegion)));
}

const dishes = new Map();
const dishQueries = [
  'SELECT ?item ?en WHERE { ?item wdt:P31 wd:Q746549 . ?item rdfs:label ?en FILTER(LANG(?en)="en") }',
  'SELECT ?item ?en WHERE { ?type wdt:P279 wd:Q746549 . ?item wdt:P31 ?type . ?item rdfs:label ?en FILTER(LANG(?en)="en") }',
];
for (const query of dishQueries) {
  for (let offset = 0; offset < 20000; offset += 1000) {
  let rows = [];
  try {
    rows = await sparql(`${query} LIMIT 1000 OFFSET ${offset}`);
  } catch (error) {
    console.log(`dishes ${offset} failed ${error.message}`);
    break;
  }
  if (!rows.length) break;
  for (const row of rows) {
    const name = usable(row.en?.value);
    const qid = qidOf(row.item?.value);
    if (!name || !qid || /cuisine/i.test(name)) continue;
    dishes.set(qid, { qid, name, cuisines: [], countries: [] });
  }
  console.log(`dishes ${dishes.size}`);
  await new Promise((resolve) => setTimeout(resolve, 300));
  }
}

const dishList = [...dishes.values()];
for (let start = 0; start < dishList.length; start += 40) {
  const batch = dishList.slice(start, start + 40);
  const values = batch.map((item) => `wd:${item.qid}`).join(' ');
  let rows = [];
  try {
    rows = await sparql(`SELECT ?item ?cuisineLabel ?code WHERE { VALUES ?item { ${values} } OPTIONAL { ?item wdt:P2012 ?cuisine . ?cuisine rdfs:label ?cuisineLabel FILTER(LANG(?cuisineLabel)="en") } OPTIONAL { ?item wdt:P495 ?country . ?country wdt:P297 ?code } }`);
  } catch (error) {
    console.log(`dish links ${start} failed ${error.message}`);
    continue;
  }
  for (const row of rows) {
    const dish = dishes.get(qidOf(row.item?.value));
    if (!dish) continue;
    const cuisine = usable(row.cuisineLabel?.value);
    if (cuisine) {
      dish.cuisines.push(cuisine);
      const region = cuisineRegion.get(cuisine.toLowerCase());
      if (region) dish.cuisines.push(region);
    }
    const code = String(row.code?.value || '').trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(code)) dish.countries.push(code);
  }
  if (start % 400 === 0) console.log(`dish links ${start}/${dishList.length}`);
  await new Promise((resolve) => setTimeout(resolve, 250));
}

const foods = new Map();
for (const [group, id] of foodClasses) {
  let rows = [];
  try {
    rows = await sparql(`SELECT DISTINCT ?item ?en WHERE { { ?item wdt:P31 wd:${id} } UNION { ?item wdt:P279 wd:${id} } ?item rdfs:label ?en FILTER(LANG(?en)="en") } LIMIT 4000`);
  } catch (error) {
    console.log(`${group} failed ${error.message}`);
    continue;
  }
  let added = 0;
  for (const row of rows) {
    const name = usable(row.en?.value);
    const qid = qidOf(row.item?.value);
    if (!name || !qid || foods.has(qid)) continue;
    foods.set(qid, { qid, name, group });
    added += 1;
  }
  console.log(`${group} ${added}${rows.length === 4000 ? ' TRUNCATED' : ''}`);
  await new Promise((resolve) => setTimeout(resolve, 300));
}

if (!dishes.size && !foods.size) {
  console.log('WROTE nothing');
  process.exit(1);
}
const dishOut = [...dishes.values()].map((dish) => ({
  qid: dish.qid,
  name: dish.name,
  cuisines: [...new Set(dish.cuisines)].sort(),
  countries: [...new Set(dish.countries)].sort(),
})).sort((left, right) => left.name.localeCompare(right.name));
const foodOut = [...foods.values()].sort((left, right) => left.name.localeCompare(right.name));
fs.writeFileSync(path.join(root, 'shared/wikidata-dishes.js'), `// Wikidata dish names. These are names, not recipes.\nexport const WIKIDATA_DISHES = ${JSON.stringify(dishOut)};\n`);
fs.writeFileSync(path.join(root, 'shared/wikidata-pantry-foods.js'), `// Wikidata spices, herbs, and food classes. A similar name is not the same food.\nexport const WIKIDATA_PANTRY_FOODS = ${JSON.stringify(foodOut)};\n`);
console.log(`WROTE dishes ${dishOut.length} foods ${foodOut.length}`);
