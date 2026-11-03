import { Recipe } from '@/lib/chefApi';

function measured(recipe: Recipe) {
  return (recipe.ingredients || []).filter((item) => item && String(item.name || '').trim() && String(item.amount || '').trim());
}

export function completeness(recipe: Recipe) {
  const ingredients = measured(recipe);
  const steps = (recipe.steps || []).filter((step) => String(step).trim().length >= 40);
  return Math.min(ingredients.length, 8) * 8
    + Math.min(steps.length, 6) * 6
    + (Number(recipe.minutes) > 0 ? 8 : 0)
    + (Number(recipe.servings) > 0 ? 4 : 0);
}

function signature(recipe: Recipe) {
  return measured(recipe)
    .map((item) => String(item.name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim())
    .filter(Boolean)
    .sort()
    .join('|');
}

const familyRank: Record<string, number> = { dish: 0, recipe: 1, variation: 2 };

export function rankRecipes(recipes: Recipe[]) {
  const list = (recipes || []).filter((recipe) => recipe && recipe.id);
  if (list.length < 2) return { bestId: list[0]?.id || '', quickestId: '', groups: [] as { ids: string[] }[] };
  const scored = list.map((recipe) => ({ recipe, quality: completeness(recipe) }));
  scored.sort((a, b) => b.quality - a.quality
    || (familyRank[a.recipe.family || ''] ?? 1) - (familyRank[b.recipe.family || ''] ?? 1)
    || (Number(a.recipe.minutes) || 9999) - (Number(b.recipe.minutes) || 9999)
    || String(a.recipe.title).localeCompare(String(b.recipe.title)));
  const best = scored[0].recipe;
  const quicker = scored
    .filter((item) => item.recipe.id !== best.id && Number(item.recipe.minutes) > 0 && Number(item.recipe.minutes) < Number(best.minutes || 9999))
    .sort((a, b) => Number(a.recipe.minutes) - Number(b.recipe.minutes) || b.quality - a.quality)[0];
  const buckets = new Map<string, Recipe[]>();
  list.forEach((recipe) => {
    const key = signature(recipe);
    if (!key) return;
    const rows = buckets.get(key) || [];
    rows.push(recipe);
    buckets.set(key, rows);
  });
  const groups = [...buckets.values()].filter((rows) => rows.length > 1).map((rows) => ({
    ids: rows.map((recipe) => recipe.id),
  }));
  return { bestId: best.id, quickestId: quicker ? quicker.recipe.id : '', groups };
}
