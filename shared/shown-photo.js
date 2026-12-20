// Which picture a recipe shows today: an upload, a credited photograph, a plated photo, a reference plate, a
// licensed Wikimedia Commons photograph, or the recipe's own file. The server and the image report both use this,
// so the report counts what a cook actually sees.
import { chooseLicensedPhoto } from './licensed-dish-photo.js';
import { platedByTitle, platedPhoto } from './plated-photos.js';
import { recipePhotoWithheld } from './dish-photo-fit.js';
import { verifiedPhoto } from './verified-photos.js';
import { referencePlate } from './reference-plates.js';
import { DISH_PHOTOS } from './dish-photos.js';

// The author and licence for a Commons file, by file name. A thumbnail URL and the original share the name.
const commonsFile = (url) => { const match = /\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?]+)/.exec(String(url || '')); if (!match) return ''; try { return decodeURIComponent(match[1]).toLowerCase(); } catch { return match[1].toLowerCase(); } };
const CREDIT_BY_FILE = (() => {
  const index = new Map();
  for (const entry of Object.values(DISH_PHOTOS)) { const key = commonsFile(entry.image) || commonsFile(entry.file); if (key && entry.credit && !index.has(key)) index.set(key, entry.credit); }
  return index;
})();

// A photograph from Commons is shown with the credit its licence requires (CC BY and CC BY-SA require the author's name).
// Several routes return the stored photo without it, so the credit is recovered here from the recipe's own record or the Commons table.
export function preferLicensedPhoto(recipe, photo) {
  const chosen = choosePhoto(recipe, photo);
  if (!chosen || chosen.source !== 'photograph' || !chosen.url || chosen.attribution) return chosen;
  const file = commonsFile(chosen.url);
  if (!file) return chosen;
  const own = commonsFile(recipe.image) === file ? recipe.imageCredit || recipe.credit : '';
  const credit = own || CREDIT_BY_FILE.get(file) || '';
  return credit ? { ...chosen, attribution: credit } : chosen;
}

function choosePhoto(recipe, photo) {
  if (recipePhotoWithheld(recipe.id, photo?.url)) return { ...photo, url: '', source: '', status: '', level: 0, label: '', attribution: '' };
  if (photo?.source === 'upload' && photo.url) return photo;
  // A photograph checked against its Commons page beats a render or an old file that did not look like the dish.
  const verified = verifiedPhoto(recipe.id);
  if (verified) return { ...photo, url: verified.image, source: 'photograph', status: 'approved', level: 2, label: `${recipe.title}. ${verified.label}`, attribution: verified.credit };
  if (photo?.source === 'photograph' && photo.url) return photo;
  const plated = platedPhoto(recipe.id) || platedByTitle(recipe.title);
  if (plated) return { ...photo, url: plated.image, source: 'photograph', status: 'approved', level: 2, label: `${recipe.title}. ${plated.label}`, attribution: plated.credit };
  const reference = referencePlate(recipe.id);
  if (reference) {
    return { ...photo, url: reference.image, source: 'generated', status: 'approved', level: 2, label: `${recipe.title}. ${reference.label}`, attribution: '' };
  }
  if (String(photo?.url || '').startsWith('/photos/')) return photo;
  if (photo?.source === 'photograph' && photo.url) return photo;
  if (recipe.id === 'jollof-cm' || recipe.id === 'egusi-cm') return photo;
  const licensed = chooseLicensedPhoto(recipe.title) || chooseLicensedPhoto(recipe.dish);
  const own = String(recipe.image || '');
  const commons = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(own) ? { image: own, credit: recipe.imageCredit || recipe.credit || '' } : null;
  const chosen = licensed || commons;
  if (!chosen) return photo;
  return {
    ...photo,
    url: chosen.image,
    source: 'photograph',
    status: 'approved',
    level: 2,
    label: licensed ? `${recipe.title}. Wikimedia Commons photograph of this dish, not a photograph of this exact preparation.` : (recipe.imageLabel || `${recipe.title}. Wikimedia Commons photograph of this dish, not a photograph of this exact preparation.`),
    attribution: chosen.credit || '',
  };
}
