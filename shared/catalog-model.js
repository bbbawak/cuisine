import { matchCountry } from './world.js';
import { countryOf } from './cuisine.js';
import { seedRegions } from './catalog-regions.js';
const unique = (values) => [...new Set(values.filter((value) => typeof value === 'string').map((value) => value.trim()).filter(Boolean))];
export function classifications(recipe) {
  // A legacy cuisine label can establish a geographic association, never exclusive origin.
  const associatedCountry = matchCountry(recipe.country) || matchCountry(countryOf(recipe.cuisine));
  const countries = recipe.countries?.length ? recipe.countries : associatedCountry ? [associatedCountry.name] : [];
  return {
    cuisines: unique([recipe.cuisine || '', ...(recipe.cuisines || [])]),
    countries: unique(countries), regions: unique(recipe.regions?.length ? recipe.regions : seedRegions[associatedCountry?.name] || seedRegions[countryOf(recipe.cuisine)] || seedRegions[recipe.cuisine] || []),
    traditions: unique(recipe.traditions || []), styles: unique(recipe.cookingStyles || []),
  };
}
export function catalogRecord(recipe, source = 'catalog') {
  const labels = classifications(recipe);
  return { ...recipe, ...labels, cookingStyles: labels.styles, aliases: unique(recipe.aliases || []),
    source, author: recipe.ownerName || recipe.author || '', description: recipe.description || '',
    cuisine: recipe.cuisine || labels.cuisines[0] || '', diet: recipe.diet || [], tags: recipe.tags || [],
    meals: recipe.meals || [], difficulty: recipe.difficulty || '', image: recipe.image || '',
    minutes: Number(recipe.minutes) || 0, servings: Number(recipe.servings) || 1,
    ingredients: recipe.ingredients || [], steps: recipe.steps || [],
  };
}
export function publishedCatalog(seed, creatorRecipes = []) {
  const records = [...seed.map((recipe) => catalogRecord(recipe, 'catalog')), ...creatorRecipes.filter((recipe) => recipe.privacy === 'public').map((recipe) => catalogRecord(recipe, 'community'))];
  return [...new Map(records.map((recipe) => [recipe.id, recipe])).values()];
}
export function cuisineDirectory(recipes) {
  const entries = new Map();
  for (const recipe of recipes) {
    const labels = classifications(recipe);
    for (const [kind, names] of Object.entries(labels)) for (const name of names) {
      const key = `${kind}:${name.toLowerCase()}`;
      if (!entries.has(key)) entries.set(key, { key, name, kind, recipeIds: [] });
      if (!entries.get(key).recipeIds.includes(recipe.id)) entries.get(key).recipeIds.push(recipe.id);
    }
  }
  return [...entries.values()].sort((a, b) => a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind));
}
