// Finds a real, freely licensed photograph for every dish in the world directory and writes
// shared/dish-photos.js. A photo is only taken from a Wikipedia article that is about food, and the
// Commons author and licence are kept so the app can credit them. Dishes with no match are left out;
// the app then uses the dish's own recipe photo or a labelled AI image.
//   node scripts/fetch-dish-photos.mjs
import { writeFileSync } from 'node:fs';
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
    await wait(1500 * (attempt + 1));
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
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=800&titles=${encodeURIComponent(`File:${file}`)}`;
  const info = Object.values((await json(url)).query?.pages || {})[0]?.imageinfo?.[0];
  if (!info?.thumburl) return null;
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
const missing = [];
for (const dish of dishRecords()) {
  const match = await find(dish);
  const photo = match && await commons(match.page.pageimage, match.lang);
  if (photo) out[dish.id] = { ...photo, article: `https://${match.lang}.wikipedia.org/wiki/${encodeURIComponent(match.page.title.replace(/ /g, '_'))}` };
  else missing.push(dish.name);
  process.stdout.write(photo ? '.' : 'x');
  await wait(150);
}
writeFileSync(new URL('../shared/dish-photos.js', import.meta.url), `// Freely licensed photographs from Wikimedia Commons, matched to dishes through their Wikipedia articles.
// Written by scripts/fetch-dish-photos.mjs; each entry keeps the author and licence for the credit line.
export const DISH_PHOTOS = ${JSON.stringify(out, null, 1)};
`);
console.log(`\n${Object.keys(out).length} photos; no match for ${missing.length}: ${missing.join(', ')}`);
