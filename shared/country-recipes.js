// Attach a written recipe to the country it names. A Nigerian recipe never fills a Cameroon chip.

import { namedCountry } from './cuisine.js';
import { sameDish } from './recipe-pipeline.js';

export function recipeCountry(recipe) {
  return namedCountry(recipe?.cuisine) || namedCountry(recipe?.title);
}

export function cooksDish(recipe, dish) {
  const names = [dish?.name, ...(dish?.aliases || [])].filter(Boolean);
  return names.some((name) => sameDish(recipe?.title, name));
}

export function withCountryRecipes(dish, catalog = []) {
  if (!dish) return dish;
  const extras = (catalog || []).filter((recipe) => recipe?.id && cooksDish(recipe, dish) && recipeCountry(recipe));
  const byId = new Map((dish.recipes || []).map((recipe) => [recipe.id, recipe]));
  for (const recipe of extras) {
    if (!byId.has(recipe.id)) {
      byId.set(recipe.id, {
        ...recipe,
        source: recipe.source || 'catalog',
        sourceLabel: recipe.sourceLabel || 'Recipe in Cuisine',
        aiAssisted: Boolean(recipe.aiAssisted),
      });
    }
  }
  const recipes = [...byId.values()];
  const regional = (dish.regional || []).map((region) => ({
    ...region,
    recipeIds: recipes.filter((recipe) => recipeCountry(recipe) === region.name).map((recipe) => recipe.id),
  }));
  return { ...dish, recipes, regional };
}
