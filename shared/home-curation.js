import { catalogFromWritten } from './search-access.js';
import { isMealSide, searchCatalog } from './catalog-search.js';
import { fitsTime } from './recipe-filters.js';

// Page after selecting cookable, pictured recipes: text-only catalog rows can fill an
// entire first page even when this meal has plenty of verified editorial photographs.
export function writtenHomeMealCatalog(recipes, meal) {
  const eligible = recipes.filter(recipe => recipe?.image && isHomeMealRecipe(recipe, meal));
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
