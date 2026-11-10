import { classifications } from './catalog-model.js';

export const slideshowCategories = ['All dishes', 'Seafood', 'Italian', 'Thai', 'Asian', 'African', 'American', 'French'];
export function slideMatches(recipe, category) {
  const cuisine = String(recipe.cuisine || '').toLowerCase();
  if (!category || category === 'All dishes') return true;
  if (category === 'Seafood') return (recipe.ingredients || []).some(i => /\b(shrimp|prawn|salmon|mussels?|white fish|cod|tuna|lobster|clams?)\b/i.test(i.name));
  if (category === 'Asian') return /japan|chinese|korean|indian|indonesian|vietnam/.test(cuisine);
  if (category === 'African') return /cameroon|nigeria|ghana|congo|morocc|egypt|senegal|ethiopia/.test(cuisine);
  const labels = classifications(recipe);
  return [...labels.regions, ...labels.cuisines, ...labels.traditions].some(
    (label) => label.toLowerCase() === category.toLowerCase(),
  );
}
export function nextSlide(index, length, direction = 1) { return length ? ((index + direction) % length + length) % length : 0; }

export function featuredCategories(recipes) {
  const choices = new Set(slideshowCategories);
  for (const recipe of recipes) {
    const labels = classifications(recipe);
    for (const label of [...labels.regions, ...labels.cuisines, ...labels.traditions]) choices.add(label);
  }
  return [...choices].filter((category) => category === 'All dishes' || recipes.some((recipe) => slideMatches(recipe, category)));
}
