import { catalogFromWritten } from './search-access.js';
import { isMealSide, searchCatalog } from './catalog-search.js';
import { fitsTime } from './recipe-filters.js';
import { canDisplayRecipePhoto } from './dish-photo-fit.js';

// Page after selecting cookable, pictured recipes: text-only catalog rows can fill an
// entire first page even when this meal has plenty of verified editorial photographs.
export function writtenHomeMealCatalog(recipes, meal) {
  const eligible = recipes.filter(recipe => recipe?.id && canDisplayRecipePhoto(recipe) && isHomeMealRecipe(recipe, meal));
  return catalogFromWritten(eligible, { meal, time: 45 }, 0, 48, searchCatalog).recipes;
}

/** Choose one useful default meal without hiding any manually selectable meal. */
export function homeMealAt(hour) {
  return hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : 'dinner';
}

/** Keep the most relevant lead; vary the other origins without inventing a source. */
export function chooseHomePicks(cards) {
  const usable = cards.filter((card) => card?.id);
  if (!usable.length) return [];
  const [lead, ...rest] = usable;
  const seenIds = new Set([lead.id]);
  const origin = (card) => (card.origin || '').trim().toLowerCase();
  const seenOrigins = new Set([origin(lead)].filter(Boolean));
  const chosen = [lead];
  for (const card of rest) {
    const cuisine = origin(card);
    if (seenIds.has(card.id) || !cuisine || seenOrigins.has(cuisine)) continue;
    chosen.push(card);
    seenIds.add(card.id);
    seenOrigins.add(cuisine);
    if (chosen.length === 3) return chosen;
  }
  for (const card of rest) {
    if (seenIds.has(card.id)) continue;
    chosen.push(card);
    seenIds.add(card.id);
    if (chosen.length === 3) break;
  }
  return chosen;
}

/** Defense in depth: an editorial meal shelf never shows an unrelated or incomplete recipe. */
export function isHomeMealRecipe(recipe, meal) {
  return Boolean(recipe?.id && recipe.meals?.includes(meal) && recipe.ingredients?.length
    && recipe.steps?.length && recipe.quality?.status !== 'blocked' && recipe.source !== 'historical'
    && fitsTime(recipe, 45) && !isMealSide(recipe, meal));
}

/** Keep every live selection and fill only missing slots from the same-meal written selection. */
export function mergeHomePicks(live = [], written = [], liveIsWritten = false) {
  const items = chooseHomePicks(live);
  const liveCount = items.length;
  const ids = new Set(items.map(card => card.id));
  const origin = card => (card.origin || '').trim().toLowerCase();
  const origins = new Set(items.map(origin).filter(Boolean));
  const candidates = chooseHomePicks(written).filter(card => !ids.has(card.id));
  for (const diverse of [true, false]) {
    for (const card of candidates) {
      if (items.length >= 3) break;
      const cuisine = origin(card);
      if (ids.has(card.id) || (diverse && (!cuisine || origins.has(cuisine)))) continue;
      items.push(card); ids.add(card.id); if (cuisine) origins.add(cuisine);
    }
  }
  const source = !items.length ? 'empty' : liveIsWritten || !liveCount ? 'written' :
    items.length > liveCount ? 'mixed' : 'live';
  return { items, source };
}

export const homePhotoKey = card => `${card.id}:${card.image || ''}`;

// Rank only genuinely displayable images. Locally hosted, credited photographs
// are most reliable; generated editorial illustrations retain their existing label.
function photoTier(card, failed) {
  if (!canDisplayRecipePhoto(card) || failed.has(homePhotoKey(card))) return 5;
  const local = /^\/photos\//i.test(card.image);
  if (card.imageSource === 'photograph') return local ? 0 : 1;
  if (card.imageSource === 'generated') return local ? 2 : 3;
  return 4;
}

/** Select from both bounded meal pools, then fill only genuine gaps. Failed
 * URLs never compete again for this shelf; same recipe with a different valid
 * image may still be shown. Text-only recipes remain in the full catalog. */
export function selectHomePhotoPicks(live = [], written = [], liveIsWritten = false, failed = new Set()) {
  const candidates = [...live.map(card => ({card, source: liveIsWritten ? 'written' : 'live'})),
    ...written.map(card => ({card, source: 'written'}))].filter(({card}) => card?.id);
  const selected = [], ids = new Set(), origins = new Set();
  const cuisine = card => (card.origin || card.cuisine || '').trim().toLowerCase();
  for (let tier=0;tier<=5 && selected.length<3;tier++) {
    const pool = candidates.filter(({card}) => photoTier(card, failed) === tier);
    for (const diverse of [true,false]) {
      for (const item of pool) {
        if (selected.length===3) break;
        const key=cuisine(item.card);
        if (ids.has(item.card.id) || (diverse && (!key || origins.has(key)))) continue;
        selected.push(item);ids.add(item.card.id);if(key)origins.add(key);
      }
    }
  }
  const source = !selected.length ? 'empty' : selected.every(item=>item.source==='written') ? 'written' :
    selected.every(item=>item.source==='live') ? 'live' : 'mixed';
  return {items:selected.map(item=>item.card),source};
}
