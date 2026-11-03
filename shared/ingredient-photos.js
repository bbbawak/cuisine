// Freely licensed ingredient photographs from Wikimedia Commons, one per ingredient article.
// Written by scripts/fetch-ingredient-photos.mjs. Rows are checked in order: specific foods first.
export const INGREDIENT_PHOTOS = [];

const fold = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const PATTERNS = INGREDIENT_PHOTOS.map((row) => [new RegExp(`(^| )(${row.match})( |$)`), row]);

export function ingredientPhoto(name) {
  const text = fold(name);
  if (!text) return null;
  return PATTERNS.find(([pattern]) => pattern.test(text))?.[1] || null;
}
