import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PHOTO_FILES } from './photo-files.js';

// A recipe card must never point at a picture this deploy does not serve.
// The database keeps a copy of every shipped recipe from the last time it was synced. A serverless deploy does
// not re-sync recipes, so that copy can name a picture an older run produced and no deploy ever shipped
// (72 holiday cards did exactly that: the file answered with the app's HTML page, so the card showed nothing).

const shipped = new Set(PHOTO_FILES);
const webPhotos = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'photos');

function localName(url) {
  const text = String(url || '');
  if (!text.startsWith('/photos/')) return null;
  try { return decodeURIComponent(text.slice('/photos/'.length).split('?')[0].split('#')[0]); } catch { return text.slice('/photos/'.length); }
}

// True for remote pictures (hosted elsewhere) and for local files this deploy ships. False for a local path with no file.
export function photoIsShipped(url) {
  const name = localName(url);
  if (name === null) return Boolean(String(url || '').trim());
  if (!name || name.includes('..') || name.includes('/')) return false;
  if (shipped.has(name)) return true;
  // Outside serverless, a picture added since the list was generated still counts if the file is on disk.
  return !process.env.VERCEL && fs.existsSync(path.join(webPhotos, name));
}

// The shipped code is the source for a shipped recipe's own picture. Copy only the fields that choose and credit it.
export function shippedPicture(stored, live) {
  if (!stored || !live || !live.image || stored.id !== live.id) return stored;
  if (!photoIsShipped(live.image)) return stored;
  const next = { ...stored, image: live.image };
  if (live.imageSource !== undefined) next.imageSource = live.imageSource;
  if (live.imageModel !== undefined) next.imageModel = live.imageModel;
  if (live.credit !== undefined) next.credit = live.credit;
  return next;
}

// A picture with no file shows as "no picture yet", never as a broken image or a wrong dish.
export function withoutMissingPicture(recipe) {
  if (!recipe || typeof recipe !== 'object' || !recipe.image || photoIsShipped(recipe.image)) return recipe;
  return { ...recipe, image: '', imageId: '', imageSource: '', imageStatus: '', imageLevel: 0, imageLabel: '', imageCredit: '' };
}
