// Read-only picture audit. Pages through every recipe the API lists, then checks that each picture URL answers with an image.
// A path that answers with the app's HTML page (the single-page fallback) counts as broken, because the card shows nothing.
//   node scripts/image-audit.mjs [apiBase] [assetBase] [outFile]
// apiBase defaults to production. assetBase is where /photos is served (defaults to apiBase).
import fs from 'node:fs';
import path from 'node:path';

const API = (process.argv[2] || 'https://chefbuddy-gamma.vercel.app').replace(/\/$/, '');
const ASSETS = (process.argv[3] || API).replace(/\/$/, '');
const OUT = process.argv[4] || '';

async function json(url) {
  const response = await fetch(url, { headers: { 'user-agent': 'cuisine-image-audit' } });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.json();
}

async function collect(route) {
  const found = [];
  let cursor = '';
  for (let page = 0; page < 80; page += 1) {
    const data = await json(`${API}${route}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    found.push(...(data.recipes || []));
    cursor = data.nextCursor || '';
    if (!data.hasMore || !cursor) break;
  }
  return found;
}

const recipes = new Map();
for (const route of ['/api/recipes?limit=100', '/api/catalog/search?q=&sort=relevance&limit=50']) {
  for (const recipe of await collect(route)) if (recipe?.id && !recipes.has(recipe.id)) recipes.set(recipe.id, recipe);
}

const urls = [...new Set([...recipes.values()].map((recipe) => recipe.image).filter(Boolean))];
const verdict = new Map();
let next = 0;
async function worker() {
  while (next < urls.length) {
    const url = urls[next++];
    const full = /^https?:/i.test(url) ? url : ASSETS + url;
    try {
      const response = await fetch(full, { headers: { range: 'bytes=0-0', 'user-agent': 'Mozilla/5.0 cuisine-image-audit' } });
      const type = response.headers.get('content-type') || '';
      verdict.set(url, { status: response.status, type, ok: (response.status === 200 || response.status === 206) && type.startsWith('image/') });
    } catch (error) {
      verdict.set(url, { status: 0, type: String(error.message).slice(0, 80), ok: false });
    }
  }
}
await Promise.all(Array.from({ length: 8 }, worker));

const isRemote = (url) => /^https?:/i.test(url);
// Pictures hosted elsewhere rate-limit audits, so they are listed on their own and never fail the run.
const broken = [...recipes.values()].filter((recipe) => recipe.image && !isRemote(recipe.image) && !verdict.get(recipe.image)?.ok);
const remote = [...recipes.values()].filter((recipe) => isRemote(recipe.image || ''));
const remoteFailing = remote.filter((recipe) => !verdict.get(recipe.image)?.ok);
const noPicture = [...recipes.values()].filter((recipe) => !recipe.image);
const shared = new Map();
for (const recipe of recipes.values()) if (recipe.image) shared.set(recipe.image, [...(shared.get(recipe.image) || []), recipe.id]);
const sharedPictures = [...shared].filter(([, ids]) => ids.length > 1).map(([image, ids]) => ({ image, ids }));
// A photograph credited as generated, or a generated picture labeled a photograph, is a provenance mismatch.
const mislabeled = [...recipes.values()].filter((recipe) => recipe.image && ((recipe.imageSource === 'photograph' && /generated/i.test(recipe.imageCredit || '')) || (recipe.imageSource === 'generated' && /photograph of this dish/i.test(recipe.imageLabel || '') && !/not a photograph/i.test(recipe.imageLabel || ''))));

const report = {
  api: API,
  at: new Date().toISOString(),
  recipes: recipes.size,
  withPicture: recipes.size - noPicture.length,
  remotePictures: { total: remote.length, notConfirmed: remoteFailing.map((recipe) => ({ id: recipe.id, status: verdict.get(recipe.image)?.status })) },
  remotePictures: { total: remote.length, notConfirmed: remoteFailing.map((recipe) => ({ id: recipe.id, status: verdict.get(recipe.image)?.status })) },
  brokenCards: broken.map((recipe) => ({ id: recipe.id, title: recipe.title, image: recipe.image, ...verdict.get(recipe.image) })),
  noPicture: noPicture.map((recipe) => ({ id: recipe.id, title: recipe.title })),
  sharedPictures,
  mislabeled: mislabeled.map((recipe) => ({ id: recipe.id, image: recipe.image, imageSource: recipe.imageSource, imageCredit: recipe.imageCredit, imageLabel: recipe.imageLabel })),
};
console.log(`${API}: ${report.recipes} recipes, ${report.withPicture} with a picture, ${report.brokenCards.length} broken, ${remote.length} hosted elsewhere (${remoteFailing.length} not confirmed), ${report.noPicture.length} without a picture, ${sharedPictures.length} pictures shared by several dishes, ${report.mislabeled.length} mislabeled.`);
if (OUT) { fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(report, null, 1)); }
process.exitCode = report.brokenCards.length ? 1 : 0;
