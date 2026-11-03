// A generated recipe is for a dish name the catalog does not contain. Short fragments and place searches stay on the catalog.
export function shouldWriteGeneratedDish(query, options = {}) {
  const text = String(query || '').trim();
  const words = text.split(/\s+/).filter((word) => word.length > 2);
  if (options.published || options.country || options.excluded) return false;
  return text.length >= 8 && text.length <= 120 && words.length >= 2;
}
