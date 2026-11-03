import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './database.js';
import { countryByCode, dishRecords } from './world.js';
import { foldSearch } from './catalog-search.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const raw = JSON.parse(fs.readFileSync(path.join(root, '.runtime', 'wikidata-dishes.json'), 'utf8'));
const cachePath = path.join(root, '.runtime', 'commons-meta.json');

function freeLicense(name = '') {
  const text = String(name).toLowerCase();
  if (/non-free|all rights reserved|copyrighted/.test(text)) return false;
  return /cc0|cc by|cc-by|public domain|\bpd\b|gfdl|no restrictions/.test(text);
}

function fileTitle(url = '') {
  const marker = '/Special:FilePath/';
  const index = url.indexOf(marker);
  if (index < 0) return '';
  const name = decodeURIComponent(url.slice(index + marker.length).split('?')[0]);
  return name ? `File:${name}` : '';
}

function plain(value = '') {
  return String(value).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function commonsMeta(titles) {
  const cache = fs.existsSync(cachePath) ? JSON.parse(fs.readFileSync(cachePath, 'utf8')) : {};
  const missing = titles.filter((title) => title && !cache[title]);
  for (let offset = 0; offset < missing.length; offset += 40) {
    const batch = missing.slice(offset, offset + 40);
    const url = new URL('https://commons.wikimedia.org/w/api.php');
    url.searchParams.set('action', 'query');
    url.searchParams.set('titles', batch.join('|'));
    url.searchParams.set('prop', 'imageinfo');
    url.searchParams.set('iiprop', 'url|extmetadata');
    url.searchParams.set('format', 'json');
    let response;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      response = await fetch(url, { headers: { 'User-Agent': 'CuisineCatalog/1.0 (local dish registry)' } });
      if (response.status !== 429) break;
      await new Promise((resolve) => setTimeout(resolve, 5000 * (attempt + 1)));
    }
    if (!response.ok) throw new Error(`Wikimedia Commons returned ${response.status}`);
    const body = await response.json();
    for (const page of Object.values(body.query?.pages || {})) {
      const info = page.imageinfo?.[0];
      const meta = info?.extmetadata || {};
      const license = plain(meta.LicenseShortName?.value || '');
      const artist = plain(meta.Artist?.value || 'Wikimedia Commons');
      cache[page.title] = freeLicense(license) ? { url: String(info?.url || '').split('?')[0], license, artist } : { url: '', license, artist: '' };
    }
    fs.writeFileSync(cachePath, JSON.stringify(cache));
    console.log(`images ${Math.min(offset + 40, missing.length)}/${missing.length}`);
    await new Promise((resolve) => setTimeout(resolve, 800));
  }
  return cache;
}

const groups = new Map();
for (const row of raw.results?.bindings || []) {
  const label = row.dishLabel?.value || '';
  const code = String(row.countryCode?.value || '').toUpperCase();
  if (!label || /^Q\d+$/.test(label) || !/^[A-Z]{2}$/.test(code)) continue;
  const qid = String(row.dish?.value || '').split('/').pop();
  if (!qid) continue;
  const group = groups.get(qid) || { qid, label, codes: new Set(), aliases: new Set(), image: '' };
  group.codes.add(code);
  for (const alias of String(row.aliases?.value || '').split('|').map((item) => item.trim()).filter(Boolean)) group.aliases.add(alias);
  if (!group.image && row.image?.value) group.image = row.image.value;
  groups.set(qid, group);
}

const titles = [...new Set([...groups.values()].map((group) => fileTitle(group.image)).filter(Boolean))];
const photos = await commonsMeta(titles);
const curated = dishRecords();
const byName = new Map();
for (const dish of curated) for (const code of dish.countryCodes || []) for (const name of [dish.name, ...(dish.aliases || [])]) byName.set(`${code}:${foldSearch(name)}`, dish.id);

const fresh = [];
let matched = 0;
let photographed = 0;
for (const group of groups.values()) {
  let existing = '';
  for (const code of group.codes) {
    existing = byName.get(`${code}:${foldSearch(group.label)}`) || [...group.aliases].map((alias) => byName.get(`${code}:${foldSearch(alias)}`)).find(Boolean) || '';
    if (existing) break;
  }
  const photo = photos[fileTitle(group.image)] || null;
  const image = photo?.url || '';
  const imageCredit = image ? `${photo.artist || 'Wikimedia Commons'} · ${photo.license} · Wikimedia Commons` : '';
  if (image) photographed += 1;
  if (existing) {
    matched += 1;
    const dish = curated.find((item) => item.id === existing);
    if (dish && image && !dish.image) {
      dish.image = image;
      dish.imageCredit = imageCredit;
      dish.imageSource = 'photograph';
      dish.wikidataId = group.qid;
    }
    continue;
  }
  const codes = [...group.codes];
  fresh.push({
    id: `wd-${group.qid}`,
    name: group.label,
    countries: codes.map((code) => countryByCode(code)?.name || code),
    countryCodes: codes,
    shared: codes.length > 1,
    recipeId: '',
    meals: [],
    mealsVerified: false,
    aliases: [...group.aliases].filter((alias) => foldSearch(alias) !== foldSearch(group.label)).slice(0, 12),
    source: 'wikidata',
    sourceId: group.qid,
    wikidataId: group.qid,
    license: 'CC0',
    image,
    imageCredit,
    imageSource: image ? 'photograph' : '',
  });
}

const database = await openDatabase({
  directory: path.join(root, '.runtime', 'database'),
  connectionString: process.env.DATABASE_URL,
  importDirectory: root,
});
await database.upsertDishes([...curated, ...fresh]);
const stored = await database.dishes();
console.log(JSON.stringify({
  wikidataRows: groups.size,
  alreadyKnown: matched,
  added: fresh.length,
  photographs: photographed,
  stored: stored.length,
  cameroon: stored.filter((dish) => (dish.countryCodes || []).includes('CM')).length,
}, null, 2));
await database.close();
