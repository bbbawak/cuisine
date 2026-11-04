// Pulls foods Wikidata says are used in a dish of a cuisine. One row per food.
// A regional name is not treated as the same food. Open Food Facts is not read.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

const headers = { Accept: 'application/sparql-results+json', 'User-Agent': 'CuisineCatalog/1.0 (ingredient coverage)' };

async function sparql(query) {
  const url = new URL('https://query.wikidata.org/sparql');
  url.searchParams.set('query', query);
  let last = '';
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(url, { headers });
    last = await response.text();
    if (response.ok && !last.startsWith('SPARQL')) return JSON.parse(last).results.bindings;
    await new Promise((resolve) => setTimeout(resolve, 2500 * (attempt + 1)));
  }
  throw new Error(last.slice(0, 160).replace(/\s+/g, ' '));
}

function qidOf(value = '') {
  return String(value).split('/').pop();
}

function cuisineName(name) {
  const text = String(name || '').trim();
  if (text.length < 2 || text.length > 80 || /^Q\d+$/.test(text)) return '';
  if (!/cuisine/i.test(text)) return '';
  return text;
}

function usable(name) {
  const text = String(name || '').trim();
  if (text.length < 2 || text.length > 60 || /^Q\d+$/.test(text)) return '';
  if (/cuisine|wikimedia|wikipedia/i.test(text)) return '';
  if (!/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} '’.,()-]*$/u.test(text)) return '';
  return text;
}

const foods = new Map();
function add(qid, name, labels) {
  const clean = usable(name);
  if (!qid || !clean) return;
  const row = foods.get(qid) || { qid, name: clean, cuisines: new Set() };
  if (row.name.length > clean.length) row.name = clean;
  for (const label of labels) if (['African', 'European', 'Asian', 'North American', 'South American', 'Latin American', 'Caribbean', 'Middle Eastern', 'Oceanian'].includes(label) || cuisineName(label)) row.cuisines.add(label);
  foods.set(qid, row);
}

for (const [region, id] of regions) {
  let rows = [];
  try {
    rows = await sparql(`SELECT ?c ?en WHERE { { ?c wdt:P279 wd:${id} } UNION { ?c wdt:P279/wdt:P279 wd:${id} } UNION { ?c wdt:P279/wdt:P279/wdt:P279 wd:${id} } ?c rdfs:label ?en FILTER(LANG(?en)="en") }`);
  } catch (error) {
    console.log(`${region} descendants failed ${error.message}`);
    try { rows = await sparql(`SELECT ?c ?en WHERE { ?c wdt:P279 wd:${id} . ?c rdfs:label ?en FILTER(LANG(?en)="en") }`); } catch { rows = []; }
  }
  const cuisines = [{ qid: id, name: region }];
  for (const row of rows) {
    const name = cuisineName(row.en?.value);
    const qid = qidOf(row.c?.value);
    if (name && qid) cuisines.push({ qid, name });
  }
  console.log(`${region} cuisines ${cuisines.length}`);
  for (let start = 0; start < cuisines.length; start += 8) {
    const batch = cuisines.slice(start, start + 8);
    const values = batch.map((item) => `wd:${item.qid}`).join(' ');
    let found = [];
    try {
      found = await sparql(`SELECT DISTINCT ?cuisine ?ingredient ?en WHERE { VALUES ?cuisine { ${values} } ?dish wdt:P2012 ?cuisine ; wdt:P186 ?ingredient . ?ingredient rdfs:label ?en FILTER(LANG(?en)="en") }`);
    } catch (error) {
      console.log(`skip ${region} ${start} ${error.message}`);
      continue;
    }
    const names = new Map(batch.map((item) => [item.qid, item.name]));
    for (const row of found) {
      const cuisineId = qidOf(row.cuisine?.value);
      const specific = names.get(cuisineId);
      add(qidOf(row.ingredient?.value), row.en?.value, specific && specific !== region ? [region, specific] : [region]);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  const inRegion = [...foods.values()].filter((row) => row.cuisines.has(region));
  console.log(`${region} foods ${inRegion.length} example ${inRegion.slice(0, 8).map((row) => row.name).join(', ')}`);
}

const list = [...foods.values()].map((row) => ({ qid: row.qid, name: row.name, cuisines: [...row.cuisines].sort() })).sort((left, right) => left.name.localeCompare(right.name));
const target = path.join(path.dirname(fileURLToPath(import.meta.url)), '../shared/wikidata-cuisine-ingredients.js');
fs.writeFileSync(target, `// Foods Wikidata connects to a dish of that cuisine. A name here is not an automatic match for a different food.\nexport const WIKIDATA_CUISINE_FOODS = ${JSON.stringify(list)};\n`);
console.log(`WROTE ${list.length}`);
