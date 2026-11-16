// Which picture a recipe shows today: an upload, a credited photograph, a plated photo, a reference plate, a
// licensed Wikimedia Commons photograph, or the recipe's own file. The server and the image report both use this,
// so the report counts what a cook actually sees.
import { chooseLicensedPhoto } from './licensed-dish-photo.js';
import { platedByTitle, platedPhoto } from './plated-photos.js';
import { unpicturedRecipes } from './dish-photo-fit.js';
import { verifiedPhoto } from './verified-photos.js';
import { referencePlate } from './reference-plates.js';

export function preferLicensedPhoto(recipe, photo) {
  if (photo?.source === 'upload' && photo.url) return photo;
  // A photograph checked against its Commons page beats a render or an old file that did not look like the dish.
  const verified = verifiedPhoto(recipe.id);
  if (verified) return { ...photo, url: verified.image, source: 'photograph', status: 'approved', level: 2, label: `${recipe.title}. ${verified.label}`, attribution: verified.credit };
  if (unpicturedRecipes.has(recipe.id)) return { ...photo, url: '', source: '', status: '', level: 0, label: '', attribution: '' };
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
