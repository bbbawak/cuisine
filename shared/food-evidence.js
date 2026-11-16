// Decides what Cuisine already knows before any paid research runs.
// A similar dish is never treated as the dish that was asked for.

const fold = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function names(dish) {
  return [dish?.name, ...(dish?.aliases || [])].map(fold).filter(Boolean);
}

export function coverageDecision({ query = '', dishes = [], recipes = [] } = {}) {
  const asked = fold(query);
  const exact = dishes.filter((dish) => names(dish).includes(asked));
  const cookable = recipes.filter((recipe) => recipe?.id && Array.isArray(recipe.steps) && recipe.steps.length > 0);
  if (!asked) return { state: 'not_verified', research: false, dish: null, related: [] };
  if (exact.length > 1) return { state: 'ambiguous_identity', research: false, dish: null, related: exact.map((dish) => dish.name) };
  if (exact.length === 1 && cookable.length) return { state: 'identified_with_recipe_evidence', research: false, dish: exact[0], related: [] };
  if (exact.length === 1) return { state: 'identified_insufficient_recipe_evidence', research: true, dish: exact[0], related: [] };
  return { state: 'not_verified', research: true, dish: null, related: dishes.map((dish) => dish.name).filter(Boolean).slice(0, 6) };
}
