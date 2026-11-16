// Builds labeled contact sheets so a person can check, dish by dish, that each picture shows its recipe.
//   node scripts/image-contact-sheets.mjs [apiBase] [outDir] [perSheet]
// Reads the API and web/photos. Writes sheet-01.png ... and index.json (which dish is on which sheet).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'backend', 'package.json'));
const sharp = require('sharp');

const API = (process.argv[2] || 'http://127.0.0.1:5577').replace(/\/$/, '');
const OUT = path.resolve(process.argv[3] || path.join(root, 'docs', 'image-review'));
const PER = Number(process.argv[4] || 20);
const COLS = 5;
const TILE = 220;
const LABEL = 44;

async function page(route) {
  const found = [];
  let cursor = '';
  for (let n = 0; n < 80; n += 1) {
    const response = await fetch(`${API}${route}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    const data = await response.json();
    found.push(...(data.recipes || []));
    cursor = data.nextCursor || '';
    if (!data.hasMore || !cursor) break;
  }
  return found;
}

const byId = new Map();
for (const route of ['/api/recipes?limit=100', '/api/catalog/search?q=&sort=relevance&limit=50']) {
  for (const recipe of await page(route)) if (recipe?.id && recipe.image && !byId.has(recipe.id)) byId.set(recipe.id, recipe);
}
const recipes = [...byId.values()].sort((a, b) => String(a.cuisine || '').localeCompare(String(b.cuisine || '')) || String(a.title).localeCompare(String(b.title)));

async function pictureFor(recipe) {
  const url = recipe.image;
  try {
    if (url.startsWith('/photos/')) return await sharp(path.join(root, 'web', url)).resize(TILE, TILE, { fit: 'cover' }).jpeg({ quality: 70 }).toBuffer();
    const response = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 cuisine-contact-sheet' } });
    if (!response.ok) throw new Error(String(response.status));
    return await sharp(Buffer.from(await response.arrayBuffer())).resize(TILE, TILE, { fit: 'cover' }).jpeg({ quality: 70 }).toBuffer();
  } catch {
    return await sharp({ create: { width: TILE, height: TILE, channels: 3, background: '#bbbbbb' } }).jpeg().toBuffer();
  }
}

const escape = (text) => String(text).replace(/[<>&"]/g, (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[char]);
fs.mkdirSync(OUT, { recursive: true });
const index = [];
for (let start = 0, sheet = 1; start < recipes.length; start += PER, sheet += 1) {
  const group = recipes.slice(start, start + PER);
  const rows = Math.ceil(group.length / COLS);
  const composites = [];
  for (let i = 0; i < group.length; i += 1) {
    const recipe = group[i];
    const left = (i % COLS) * TILE;
    const top = Math.floor(i / COLS) * (TILE + LABEL);
    composites.push({ input: await pictureFor(recipe), left, top });
    const kind = recipe.imageSource === 'photograph' ? 'photo' : 'AI';
    const svg = `<svg width="${TILE}" height="${LABEL}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#fff"/><text x="4" y="16" font-family="Helvetica" font-size="13" font-weight="700" fill="#000">${escape(recipe.title).slice(0, 30)}</text><text x="4" y="33" font-family="Helvetica" font-size="11" fill="#444">${escape(String(recipe.cuisine || '').slice(0, 18))} · ${kind} · ${escape(recipe.id).slice(0, 18)}</text></svg>`;
    composites.push({ input: Buffer.from(svg), left, top: top + TILE });
    index.push({ sheet, id: recipe.id, title: recipe.title, cuisine: recipe.cuisine, image: recipe.image, imageSource: recipe.imageSource });
  }
  const name = `sheet-${String(sheet).padStart(2, '0')}.jpg`;
  await sharp({ create: { width: COLS * TILE, height: rows * (TILE + LABEL), channels: 3, background: '#ffffff' } }).composite(composites).jpeg({ quality: 72 }).toFile(path.join(OUT, name));
}
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 1));
console.log(`${recipes.length} pictures on ${Math.ceil(recipes.length / PER)} sheets in ${OUT}`);
