// Audit of every recipe picture state in what production lists: the 403 bundled recipes plus the recipes only the live database holds.
// Free and read-only: local files, the local API's listing, the public production listing. It calls no image or vision service.
//   node scripts/image-audit-states.mjs [--local http://localhost:5556] [--prod https://chefbuddy-gamma.vercel.app]
// Writes benchmark/results/image-audit-states.json and docs/CUISINE_IMAGE_AUDIT.md.
// What it can establish: the file exists, opens, size, exact and near duplicates, whether credit and a licence are recorded, what the picture is
// labelled as, and (from the earlier recorded vision pass) whether a model blind-named the dish like the title. What it cannot establish:
// regional preparation, the visible ingredients, or the right to use a photograph. Those are listed as unverified, never as passed.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const arg = (name, fallback) => { const at = process.argv.indexOf(name); return at >= 0 ? process.argv[at + 1] : fallback; };
const LOCAL = String(arg('--local', 'http://localhost:5556')).replace(/\/$/, '');
const PROD = String(arg('--prod', 'https://chefbuddy-gamma.vercel.app')).replace(/\/$/, '');
const sharp = require(path.join(root, 'backend', 'node_modules', 'sharp'));
const { recipes: bundle } = require(path.join(root, 'backend', 'data.js'));
const { holidayRecipes } = await import(path.join(root, 'backend', 'holiday-recipes.js'));
const { unpicturedRecipes } = await import(path.join(root, 'shared', 'dish-photo-fit.js'));
const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
const vision = new Map((readJson(path.join(root, 'benchmark/results/image-vision.json'), { results: [] }).results || []).map((row) => [row.id, row]));
const review = readJson(path.join(root, 'backend/data/image-review.json'), {});
// Withheld on purpose: the user asked that these three stay hidden until attribution and usage rights are verified.
const RIGHTS_WITHHELD = new Set(['cornchaff', 'eru', 'katikati']);

const json = async (url) => { const response = await fetch(url, { headers: { 'user-agent': 'cuisine-image-audit-states' } }); if (!response.ok) throw new Error(`${response.status} ${url}`); return response.json(); };
const page = async (base, route) => {
  const found = []; let cursor = '';
  for (let n = 0; n < 80; n += 1) {
    // The empty search pages by offset when it gives no cursor.
    const data = await json(`${base}${route}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}${!cursor && n > 0 ? `&offset=${found.length}` : ''}`);
    found.push(...(data.recipes || []));
    cursor = data.nextCursor || '';
    if (!data.hasMore || !(data.recipes || []).length) break;
  }
  return found;
};

const bundleIds = new Set([...bundle, ...holidayRecipes].map((recipe) => recipe.id));
const prodListing = new Map();
for (const route of ['/api/recipes?limit=100', '/api/catalog/search?q=&sort=relevance&limit=50']) for (const recipe of await page(PROD, route)) if (recipe?.id && !prodListing.has(recipe.id)) prodListing.set(recipe.id, recipe);
const localListing = new Map();
for (const recipe of await page(LOCAL, '/api/catalog/search?q=&sort=relevance&limit=50')) if (recipe?.id) localListing.set(recipe.id, recipe);
// Recipes served by production = the bundle (what this code serves) plus ids the live database holds that the bundle lacks.
const catalogIds = new Set([...bundle].map((recipe) => recipe.id));
const states = new Map();
for (const id of catalogIds) if (localListing.has(id)) states.set(id, { ...localListing.get(id), where: 'bundled' });
for (const [id, recipe] of prodListing) if (!states.has(id)) states.set(id, { ...recipe, where: 'live-only' });
for (const id of catalogIds) if (!states.has(id)) states.set(id, { ...(bundle.find((recipe) => recipe.id === id)), where: 'bundled-not-listed-locally' });

const LICENCE = /\b(cc[ -]?by(?:[- ]sa)?|cc0|public domain|unsplash licen[cs]e|pexels licen[cs]e|pixabay licen[cs]e|creative commons|wikimedia commons)\b/i;
const rightsOf = (recipe) => {
  if (!recipe.image) return 'no-picture';
  if (recipe.imageSource === 'generated') return 'ai-generated';
  if (LICENCE.test(`${recipe.imageCredit || ''} ${recipe.imageLabel || ''}`)) return 'credited-licensed';
  if (String(recipe.imageCredit || '').trim()) return 'credited-no-licence-recorded';
  return 'no-credit-no-licence';
};

async function inspect(recipe) {
  const url = recipe.image;
  if (!url) return {};
  if (/^https?:/i.test(url)) return { remote: true };
  let bytes;
  const file = path.join(root, 'web', url.replace(/^\//, ''));
  if (fs.existsSync(file)) bytes = fs.readFileSync(file);
  else {
    const response = await fetch(PROD + url, { headers: { 'user-agent': 'cuisine-image-audit-states' } }).catch(() => null);
    if (!response?.ok || !String(response.headers.get('content-type') || '').startsWith('image/')) return { fileMissing: true };
    bytes = Buffer.from(await response.arrayBuffer());
  }
  try {
    const meta = await sharp(bytes).metadata();
    const small = await sharp(bytes).greyscale().resize(8, 8, { fit: 'fill' }).raw().toBuffer();
    const mean = small.reduce((sum, value) => sum + value, 0) / small.length;
    const ahash = [...small].map((value) => (value >= mean ? '1' : '0')).join('');
    // Sharpness: the spread of a Laplacian over a 256 px version. Low means soft or flat; it is a screen, not a verdict.
    const lap = await sharp(bytes).greyscale().resize(256, 256, { fit: 'inside' }).convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0] }).raw().toBuffer();
    const avg = lap.reduce((sum, value) => sum + value, 0) / lap.length;
    const sharpness = Math.sqrt(lap.reduce((sum, value) => sum + (value - avg) ** 2, 0) / lap.length);
    return { hash: crypto.createHash('sha256').update(bytes).digest('hex'), width: meta.width, height: meta.height, bytes: bytes.length, ahash, sharpness: Math.round(sharpness * 10) / 10 };
  } catch (error) { return { unreadable: String(error.message).slice(0, 80) }; }
}

const rows = [];
let next = 0;
const list = [...states.values()];
await Promise.all(Array.from({ length: 6 }, async () => {
  while (next < list.length) {
    const recipe = list[next++];
    const withheldWrong = unpicturedRecipes.has(recipe.id) && !RIGHTS_WITHHELD.has(recipe.id);
    const withheldRights = RIGHTS_WITHHELD.has(recipe.id);
    const shown = !withheldWrong && !withheldRights && Boolean(recipe.image);
    const detail = shown ? await inspect(recipe) : {};
    const seen = vision.get(recipe.id);
    rows.push({
      id: recipe.id, title: recipe.title, where: recipe.where, country: recipe.country || recipe.cuisine || '',
      state: withheldWrong ? 'withheld-wrong-dish' : withheldRights ? 'withheld-rights' : shown ? 'shown' : 'none',
      image: shown ? recipe.image : '', imageSource: shown ? recipe.imageSource || '' : '', imageLabel: shown ? recipe.imageLabel || '' : '', credit: shown ? recipe.imageCredit || '' : '',
      rights: shown ? rightsOf(recipe) : 'n/a', ...detail,
      visionBlindName: seen ? { shows: seen.shows, saw: seen.saw, reviewedBy: seen.review || null } : null,
      personReview: review[recipe.id] || null,
      ingredients: (recipe.ingredients || []).length, steps: (recipe.steps || []).length, hasAmounts: (recipe.ingredients || []).length > 0 && (recipe.ingredients || []).every((item) => String(item.amount ?? '').trim() !== '' || /salt|water|oil|pepper/i.test(item.name || '')),
      sourceLabel: recipe.sourceLabel || '', originSources: (recipe.originSources || []).length, contract: recipe.contract?.status || '',
    });
  }
}));
rows.sort((a, b) => a.id.localeCompare(b.id));

// Wikimedia Commons keeps the author and licence for every file. Pictures hot-linked from Commons are checked against it (read-only API).
const strip = (html) => String(html || '').replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
const UA = { 'user-agent': 'cuisine-image-audit-states/1.0 (read-only licence check; contact: repository owner)' };
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Commons rate-limits quickly. A refusal is retried with a pause and reported as "lookup failed", never as "not found".
async function commonsJson(api) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await fetch(api, { headers: UA }).catch(() => null);
    const text = response ? await response.text() : '';
    try { return JSON.parse(text); } catch { await pause(6000 * (attempt + 1)); }
  }
  return null;
}
async function commons(title) {
  const api = `https://commons.wikimedia.org/w/api.php?action=query&format=json&redirects=1&prop=imageinfo&iiprop=extmetadata|url&titles=${encodeURIComponent(title)}`;
  const data = await commonsJson(api);
  if (!data) return { found: false, lookupFailed: true };
  const page = Object.values(data?.query?.pages || {})[0];
  const meta = page?.imageinfo?.[0]?.extmetadata;
  if (!meta) return { found: false };
  return { found: true, title, author: strip(meta.Artist?.value), licence: strip(meta.LicenseShortName?.value), attributionRequired: strip(meta.AttributionRequired?.value), url: page.imageinfo[0].descriptionurl || '' };
}
const fileTitle = (url) => { const match = /\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?]+)/.exec(url); return match ? `File:${decodeURIComponent(match[1])}` : ''; };
for (const row of rows.filter((item) => item.remote && /wikimedia\.org/.test(item.image))) {
  row.commons = await commons(fileTitle(row.image));
  await pause(1500);
}
// Koki: the credit names a photographer. List that photographer's uploads on Commons and compare each koki-like file with the file we serve.
const kokiRow = rows.find((item) => item.id === 'koki');
if (kokiRow?.ahash) {
  const uploads = await commonsJson('https://commons.wikimedia.org/w/api.php?action=query&format=json&list=allimages&aiuser=Adesolive&aisort=timestamp&ailimit=200&aiprop=');
  const search = await commonsJson('https://commons.wikimedia.org/w/api.php?action=query&format=json&list=search&srnamespace=6&srlimit=10&srsearch=' + encodeURIComponent('koki banana leaves'));
  const candidates = [...new Set([...(uploads?.query?.allimages || []).map((item) => item.title), ...(search?.query?.search || []).map((item) => item.title)])].filter((title) => /koki|moi|moin|banana|leaf|leaves|bean|plantain/i.test(title)).slice(0, 12);
  const checks = [];
  for (const title of candidates) {
    const info = await commons(title);
    const api = `https://commons.wikimedia.org/w/api.php?action=query&format=json&redirects=1&prop=imageinfo&iiprop=url&iiurlwidth=960&titles=${encodeURIComponent(title)}`;
    const thumb = Object.values((await commonsJson(api))?.query?.pages || {})[0]?.imageinfo?.[0]?.thumburl;
    let distance = null;
    if (thumb) {
      const bytes = Buffer.from(await (await fetch(thumb, { headers: UA })).arrayBuffer());
      const small = await sharp(bytes).greyscale().resize(8, 8, { fit: 'fill' }).raw().toBuffer();
      const mean = small.reduce((sum, value) => sum + value, 0) / small.length;
      const bits = [...small].map((value) => (value >= mean ? '1' : '0')).join('');
      distance = [...bits].reduce((sum, bit, index) => sum + (bit === kokiRow.ahash[index] ? 0 : 1), 0);
    }
    checks.push({ ...info, distance });
    await pause(1500);
  }
  const match = checks.filter((item) => item.distance != null && item.distance <= 6).sort((a, b) => a.distance - b.distance)[0];
  kokiRow.commonsMatch = match || { found: false, searched: checks.map((item) => ({ title: item.title, distance: item.distance })), uploadsListed: uploads ? (uploads.query?.allimages || []).length : 'lookup failed' };
}

// Duplicates: identical bytes, and near-identical images (8x8 average hash within 3 bits) between different recipes.
const dupes = [];
const byHash = new Map();
for (const row of rows.filter((item) => item.hash)) byHash.set(row.hash, [...(byHash.get(row.hash) || []), row.id]);
for (const ids of byHash.values()) if (ids.length > 1) dupes.push({ kind: 'identical file', ids });
const withHash = rows.filter((item) => item.ahash);
const hamming = (a, b) => [...a].reduce((sum, bit, index) => sum + (bit === b[index] ? 0 : 1), 0);
for (let i = 0; i < withHash.length; i += 1) for (let j = i + 1; j < withHash.length; j += 1) if (withHash[i].hash !== withHash[j].hash && hamming(withHash[i].ahash, withHash[j].ahash) <= 3) dupes.push({ kind: 'near-identical', ids: [withHash[i].id, withHash[j].id] });
const sameFileSameUrl = new Map();
for (const row of rows.filter((item) => item.image)) sameFileSameUrl.set(row.image, [...(sameFileSameUrl.get(row.image) || []), row.id]);
for (const [image, ids] of sameFileSameUrl) if (ids.length > 1 && !dupes.some((item) => item.ids.join() === ids.join())) dupes.push({ kind: `same URL ${image}`, ids });

const shown = rows.filter((row) => row.state === 'shown');
const sharpnessSorted = shown.filter((row) => row.sharpness != null).map((row) => row.sharpness).sort((a, b) => a - b);
const softCut = sharpnessSorted[Math.floor(sharpnessSorted.length * 0.05)] ?? 0;
const quality = {
  small: shown.filter((row) => row.width && Math.min(row.width, row.height) < 800).map((row) => ({ id: row.id, size: `${row.width}x${row.height}` })),
  soft: shown.filter((row) => row.sharpness != null && row.sharpness <= softCut).map((row) => ({ id: row.id, sharpness: row.sharpness })),
  unreadable: rows.filter((row) => row.unreadable || row.fileMissing).map((row) => row.id),
  remote: shown.filter((row) => row.remote).map((row) => row.id),
};

// The recipes with no picture, sorted by what would have to happen before a replacement could be generated. Nothing is generated here.
const missing = rows.filter((row) => row.state !== 'shown');
const GENERIC = /^(home cooking|recipe|dish|meal|food|untitled)\b/i;
const classify = (row) => {
  if (row.state === 'withheld-wrong-dish') return { group: 'withheld: the file showed a different dish', next: 'Replace only after the dish is verified; do not re-show the old file.' };
  if (row.state === 'withheld-rights') return { group: 'withheld: attribution and usage rights not verified', next: 'Keep hidden until the photographer or source and licence are on record, or replace with a clearly labelled AI-generated image.' };
  // "needs-review" is the contract status of nearly every recipe, so it cannot gate anything; only "incomplete" counts as thin here.
  const thin = [row.ingredients < 4 ? 'fewer than 4 ingredients' : '', row.steps < 3 ? 'fewer than 3 steps' : '', row.hasAmounts ? '' : 'amounts missing', row.contract === 'incomplete' ? 'recipe contract incomplete' : ''].filter(Boolean);
  const named = row.country && !GENERIC.test(row.title || '');
  if (!named) return { group: 'identity unclear: no country or a generic title', next: 'Decide what the dish is before any image.' };
  if (thin.length) return { group: `description thin: ${thin.join(', ')}`, next: 'Complete the recipe first; an image of a thin recipe cannot be checked.' };
  if (row.originSources > 0) return { group: 'eligible A: sourced identity and a complete recipe', next: 'First batch for premium generation once you approve the budget.' };
  return { group: 'eligible B: complete recipe, identity from internal review only', next: 'Generate only after a person confirms the dish and the regional preparation.' };
};
for (const row of missing) Object.assign(row, classify(row));
const groups = {};
for (const row of missing) (groups[row.group] ||= []).push(row.id);

const byState = rows.reduce((acc, row) => { acc[row.state] = (acc[row.state] || 0) + 1; return acc; }, {});
const byRights = shown.reduce((acc, row) => { acc[row.rights] = (acc[row.rights] || 0) + 1; return acc; }, {});
const bySource = shown.reduce((acc, row) => { acc[row.imageSource || 'unrecorded'] = (acc[row.imageSource || 'unrecorded'] || 0) + 1; return acc; }, {});
const visionCovered = shown.filter((row) => row.visionBlindName);
const visionOk = visionCovered.filter((row) => row.visionBlindName.shows === 'consistent' || row.visionBlindName.reviewedBy);
const out = { generatedAt: new Date().toISOString(), total: rows.length, byState, byRights, bySource, bundled: rows.filter((row) => row.where.startsWith('bundled')).length, liveOnly: rows.filter((row) => row.where === 'live-only').length, duplicates: dupes, quality, softCut, vision: { covered: visionCovered.length, agree: visionOk.length, notCovered: shown.length - visionCovered.length }, missingGroups: Object.fromEntries(Object.entries(groups).map(([key, ids]) => [key, ids.length])), rows };
fs.writeFileSync(path.join(root, 'benchmark/results/image-audit-states.json'), `${JSON.stringify(out)}\n`);

const list2 = (ids, max = 12) => ids.slice(0, max).join(', ') + (ids.length > max ? `, … ${ids.length - max} more` : '');
const md = [
  '# Picture audit: every recipe picture state', '',
  `Generated ${out.generatedAt} by \`scripts/image-audit-states.mjs\` (free, read-only; no image or vision service was called). Full per-recipe rows: \`benchmark/results/image-audit-states.json\`.`, '',
  `**${rows.length} recipes** (${out.bundled} bundled, ${out.liveOnly} only in the live database). Shown: **${byState.shown || 0}**. Not shown: **${rows.length - (byState.shown || 0)}** (${Object.entries(byState).filter(([key]) => key !== 'shown').map(([key, count]) => `${key} ${count}`).join(', ')}).`, '',
  '## What is established for the shown pictures',
  `- File opens and is an image: ${shown.length - quality.unreadable.length - quality.remote.length} of ${shown.length}; hosted elsewhere and not fetched here: ${quality.remote.length} (${list2(quality.remote)}); unreadable or missing: ${quality.unreadable.length}${quality.unreadable.length ? ` (${list2(quality.unreadable)})` : ''}.`,
  `- Duplicates: ${dupes.length ? dupes.map((item) => `${item.kind}: ${item.ids.join(' + ')}`).join('; ') : 'none (identical bytes, near-identical image, or the same URL on two dishes)'}.`,
  `- Under 800 px on the short side: ${quality.small.length}${quality.small.length ? ` (${list2(quality.small.map((item) => `${item.id} ${item.size}`))})` : ''}. Softest 5% by a Laplacian screen (a screen, not a verdict): ${list2(quality.soft.map((item) => item.id))}.`,
  `- Label on the picture: ${JSON.stringify(bySource)}.`,
  `- Blind dish naming by a vision model (recorded earlier, ${vision.size} calls): ${out.vision.covered} of ${shown.length} shown pictures were covered; ${out.vision.agree} agree with the title or were reviewed by a person; ${out.vision.notCovered} were never checked this way.`, '',
  '## What is NOT established (so it is not claimed)',
  `- **Rights.** Credit and licence on record: ${JSON.stringify(byRights)}. Only \`credited-licensed\` has a licence the code can read. \`credited-no-licence-recorded\` and \`no-credit-no-licence\` photographs have no verifiable right to use. \`ai-generated\` pictures are our own output and must keep the "AI-generated image" label.`,
  '- **Regional preparation and visible ingredients.** A name match says the picture is of the dish named, not of the version described (for example a Nigerian versus a Cameroonian Jollof, or the garnish). No automated check here establishes that. Pictures of dishes with strong regional variants need a person; the contact sheets (`scripts/image-contact-sheets.mjs`) are the review tool.',
  '- **Visual quality** is screened by size and sharpness only.', '',
  '## The pictures that are not shown, by what must happen next',
  ...Object.entries(groups).map(([group, ids]) => `- **${group}**: ${ids.length}. ${list2(ids, 10)}`), '',
  'No picture has been generated. Premium generation should start with the "eligible A" group after you approve a budget, then "eligible B" after a person confirms each dish.', '',
  '## Photographs shown with no credit and no licence on record',
  ...(() => {
    const open = shown.filter((row) => row.rights === 'no-credit-no-licence');
    const lines = [`${open.length} shown photographs have nothing on file about who took them or under what licence. Hot-linked Commons images were looked up on Wikimedia Commons (read-only); local files have no source to look up.`, ''];
    for (const row of open) {
      const c = row.commons;
      lines.push(`- \`${row.id}\`${row.remote ? ' (hot-linked from Wikimedia)' : ' (local file, source unknown)'}${c?.found ? `: Commons says author "${c.author}", licence ${c.licence}${/true|yes/i.test(c.attributionRequired) ? ', attribution REQUIRED, and none is shown' : ''}` : c?.lookupFailed ? ': lookup failed (Commons rate limit); not checked' : c ? ': not found on Commons under that file name' : ''}`);
    }
    return lines;
  })(), '',
  '## Koki (shown provisionally)',
  ...(() => {
    const k = rows.find((row) => row.id === 'koki');
    const m = k?.commonsMatch;
    return [`File \`${k?.image}\`, ${k?.width}x${k?.height}. Credit on file: "${k?.credit}". Label on file: "${k?.imageLabel}"`, m?.title ? `Matched on Commons: ${m.title} (image distance ${m.distance} of 64), author "${m.author}", licence ${m.licence}, ${m.url}.` : `No Commons file matched the served image closely enough (${JSON.stringify(m?.searched || [])}). The credit on file is therefore NOT confirmed against the source.`, `Blind vision naming said: "${k?.visionBlindName?.saw}" (a banana dish; the label already says it is not this exact preparation).`];
  })(), '',
  '## The three withheld for rights', '- `cornchaff`, `eru`, `katikati` stay hidden until attribution and usage rights are recorded.', '',
].join('\n');
fs.writeFileSync(path.join(root, 'docs/CUISINE_IMAGE_AUDIT.md'), `${md}\n`);
console.log(md);
