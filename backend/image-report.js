// Counts what each recipe really shows, from files on disk and records, not from field names.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createLibrary } from './images.js';
import { preferLicensedPhoto } from '../shared/shown-photo.js';

function fileHash(file) {
  try { return createHash('sha1').update(fs.readFileSync(file)).digest('hex'); } catch { return ''; }
}

// `recipes`: every recipe to count. `libraryRecords`: records from image-library.json. `ledger`: the image ledger.
// `roots`: folders that are served as the site root (web, web-build). Read only: nothing is written.
export function imageReport({ recipes, libraryRecords = [], ledger, roots = [], holidayIds = [] }) {
  const library = createLibrary();
  library.records.push(...structuredClone(libraryRecords));
  library.seed(recipes);
  const hashes = new Map();
  const rows = recipes.map((recipe) => {
    const published = ledger?.publishedFor(recipe.id);
    const records = ledger?.forRecipe(recipe.id) || [];
    const shown = preferLicensedPhoto(recipe, library.attach(recipe));
    const url = published?.files?.variants?.length ? published.files.variants.find((variant) => variant.name === 'hero')?.url || '' : shown.url;
    const local = String(url).startsWith('/photos/');
    const onDisk = local ? roots.some((root) => fs.existsSync(path.join(root, url))) : null;
    const file = local ? roots.map((root) => path.join(root, url)).find((candidate) => fs.existsSync(candidate)) : '';
    const hash = file ? fileHash(file) : '';
    if (hash) hashes.set(hash, [...(hashes.get(hash) || []), recipe.id]);
    const open = records.filter((record) => ['queued', 'generating', 'generated', 'approved'].includes(record.state));
    let status;
    if (published) status = 'published';
    else if (open.length) status = open.some((record) => record.state === 'approved') ? 'approved-not-published' : open.some((record) => record.state === 'generated') ? 'awaiting-review' : 'queued';
    else if (!url) status = records.some((record) => record.state === 'rejected') ? 'rejected-no-picture' : records.some((record) => record.state === 'failed') ? 'failed-no-picture' : 'missing';
    else if (local && !onDisk) status = 'legacy-file-missing';
    else status = 'legacy';
    let provenance = 'none';
    if (published) provenance = 'ledger';
    else if (url && shown.source === 'generated' && shown.model) provenance = 'library-model-only';
    else if (url && shown.source === 'generated') provenance = 'generated-unrecorded';
    else if (url && shown.source === 'photograph' && shown.attribution) provenance = 'photograph-credited';
    else if (url && shown.source === 'photograph') provenance = 'photograph-uncredited';
    else if (url) provenance = 'unrecorded';
    return { id: recipe.id, title: recipe.title, url, status, provenance, source: published ? 'generated' : shown.source, onDisk, hash, rejected: records.filter((record) => record.state === 'rejected').length, holiday: holidayIds.includes(recipe.id) };
  });
  const shared = [...hashes.values()].filter((ids) => ids.length > 1);
  const count = (list, field) => list.reduce((out, row) => { out[row[field]] = (out[row[field]] || 0) + 1; return out; }, {});
  const holiday = rows.filter((row) => row.holiday);
  return {
    recipes: rows.length,
    withPicture: rows.filter((row) => row.url).length,
    withoutPicture: rows.filter((row) => !row.url).length,
    status: count(rows, 'status'),
    provenance: count(rows, 'provenance'),
    sharedFiles: shared.map((ids) => ids.slice(0, 6)),
    holiday: { recipes: holiday.length, withPicture: holiday.filter((row) => row.url).length, status: count(holiday, 'status'), provenance: count(holiday, 'provenance'), filesMissing: holiday.filter((row) => row.status === 'legacy-file-missing').map((row) => row.id) },
    rows,
  };
}
