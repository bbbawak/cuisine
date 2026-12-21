// Finds a real, freely licensed photograph for every dish in the world directory and writes
// shared/dish-photos.js. A photo is only taken from a Wikipedia article that is about food, and the
// Commons author and licence are kept so the app can credit them. Dishes with no match are left out;
// the app then uses the dish's own recipe photo or a labelled AI image.
//   node scripts/fetch-dish-photos.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dishRecords } from '../shared/world.js';

const AGENT = { 'User-Agent': 'CuisineApp/1.0 (recipe app; dish photo credits)' };
const FOOD = /\b(dish|food|cuisine|soup|stew|sauce|bread|cake|pastry|dessert|snack|salad|porridge|dumpling|curry|noodle|rice|meat|fish|drink|beverage|condiment|pudding|meal|delicacy|sandwich|pie|flatbread|staple|recipe|fritter|doughnut|sausage|kebab|cooking|plat|soupe|mets|spécialité|pâtisserie|gâteau|beignet|boisson|ragoût|galette|fromage|biscuit|pancake|dip|paste|relish|preparation)\b/i;
const NOT_PHOTO = /(map|flag|logo|location|icon|coat[_ ]of[_ ]arms|seal|locator|\.svg$|\.gif$|\.tif)/i;
const fold = (value) => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function json(url) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(url, { headers: AGENT }).catch(() => null);
    if (response?.ok) return response.json();
    await wait(response?.status === 429 ? 8000 : 1500 * (attempt + 1));
  }
  return {};
}

async function pages(lang, titles) {
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageimages|description&piprop=name&titles=${encodeURIComponent(titles.join('|'))}`;
  return Object.values((await json(url)).query?.pages || {}).filter((page) => page.pageid);
}

async function search(lang, text) {
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=6&prop=pageimages|description&piprop=name&gsrsearch=${encodeURIComponent(text)}`;
  return Object.values((await json(url)).query?.pages || {}).sort((a, b) => a.index - b.index);
}

const named = (page, names) => names.some((name) => { const title = fold(page.title.replace(/\(.*\)/, '')); return title === name || title.includes(name) || (title.length >= 4 && name.includes(title)); });
const usable = (page, names) => page?.pageimage && !NOT_PHOTO.test(page.pageimage) && FOOD.test(page.description || '') && named(page, names);

async function commons(file, lang) {
  // Wikipedia answers for Commons files too, with the same author and licence fields.
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=1280&titles=${encodeURIComponent(`File:${file}`)}`;
  const info = Object.values((await json(url)).query?.pages || {})[0]?.imageinfo?.[0];
  if (!info) return null;
  const wide = Number(info.thumbwidth || info.width || 0);
  if (!info?.thumburl || wide < 640) return null;
  const meta = info.extmetadata || {};
  const license = String(meta.LicenseShortName?.value || '').trim();
  if (!license || /fair use|non-free/i.test(license)) return null;
  const artist = String(meta.Artist?.value || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Unknown author';
  return { image: info.thumburl, credit: `Photo: ${artist} · ${license} · Wikimedia Commons`, license, file: info.descriptionurl };
}

async function find(dish) {
  const names = [dish.name, ...(dish.aliases || [])].map(fold).filter(Boolean);
  for (const lang of ['en', 'fr']) {
    const titles = [dish.name, ...(dish.aliases || []), `${dish.name} (dish)`, `${dish.name} (food)`].slice(0, 8);
    const direct = (await pages(lang, titles)).find((page) => usable(page, names));
    if (direct) return { page: direct, lang };
    const found = (await search(lang, `${dish.name} ${dish.countries[0] || ''} ${lang === 'fr' ? 'plat' : 'dish'}`)).find((page) => usable(page, names));
    if (found) return { page: found, lang };
  }
  return null;
}

const out = {};
try {
  const existing = readFileSync(new URL('../shared/dish-photos.js', import.meta.url), 'utf8');
  const start = existing.indexOf('{');
  const saved = JSON.parse(existing.slice(start, existing.lastIndexOf('}') + 1));
  Object.assign(out, saved);
} catch { /* The first run starts from an empty library. */ }
const used = new Set(Object.values(out).map((photo) => photo.image));
const missing = [];
const file = new URL('../shared/dish-photos.js', import.meta.url);
function save() {
  writeFileSync(file, `// Freely licensed photographs from Wikimedia Commons, matched to dishes through their Wikipedia articles.
// Written by scripts/fetch-dish-photos.mjs; each entry keeps the author and licence for the credit line.
export const DISH_PHOTOS = ${JSON.stringify(out, null, 1)};
`);
}
async function accept(dish, page, lang) {
  if (!page || out[dish.id]) return;
  const photo = await commons(page.pageimage, lang);
  if (!photo || used.has(photo.image)) return;
  const fileText = fold(decodeURIComponent(`${photo.file || ''} ${photo.image || ''}`));
  const nameText = fold(dish.name);
  if (['banana', 'banane', 'eba'].some((word) => fileText.includes(word) && !nameText.includes(word))) return;
  used.add(photo.image);
  out[dish.id] = { ...photo, article: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}` };
  save();
  process.stdout.write('.');
}
const only = new Set(String(process.env.CUISINE_PHOTO_IDS || '').split(',').map((id) => id.trim()).filter(Boolean));
const dishes = dishRecords().filter((dish) => !only.size || only.has(dish.id));
for (let index = 0; index < dishes.length; index += 20) {
  const chunk = dishes.slice(index, index + 20);
  for (const lang of ['en', 'fr']) {
    const found = await pages(lang, [...chunk.map((dish) => dish.name), ...chunk.flatMap((dish) => dish.aliases || [])].slice(0, 40));
    for (const dish of chunk) {
      if (out[dish.id]) continue;
      const names = [dish.name, ...(dish.aliases || [])].map(fold).filter(Boolean);
      await accept(dish, found.find((page) => usable(page, names)), lang);
    }
    await wait(500);
  }
}
if (process.env.CUISINE_PHOTO_SEARCH === '1') for (const dish of dishes) {
  if (out[dish.id]) continue;
  const names = [dish.name, ...(dish.aliases || [])].map(fold).filter(Boolean);
  let match = null;
  for (const lang of ['en', 'fr']) {
    const page = (await search(lang, `${dish.name} ${dish.countries[0] || ''} ${lang === 'fr' ? 'plat' : 'dish'}`)).find((item) => usable(item, names));
    if (page) { match = { page, lang }; break; }
    await wait(80);
  }
  if (match) await accept(dish, match.page, match.lang);
  if (!out[dish.id]) { missing.push(dish.name); process.stdout.write('x'); }
  await wait(120);
}
console.log(`\nphotos ${Object.keys(out).length}, still missing ${missing.length}`);