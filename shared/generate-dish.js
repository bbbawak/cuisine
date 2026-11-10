// A generated recipe is for a dish name the catalog does not contain. Short fragments and place searches stay on the catalog.
export function shouldWriteGeneratedDish(query, options = {}) {
  const text = String(query || '').trim();
  const words = text.split(/\s+/).filter(Boolean);
  if (options.published || options.country || options.place) return false;
  // A named dish with no saved recipe is still written when other results were filtered out.
  if ((options.excluded || options.filtered) && !options.dish) return false;
  if (text.length < 4 || text.length > 120) return false;
  return words.some((word) => word.length >= 4);
}
