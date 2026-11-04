import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';

type Written = { id?: string; title?: string };

type DraftChoices = { place?: string; servings?: number; protein?: '' | 'with' | 'without'; ingredients?: string; minutes?: number };

// The public recipe API. A catalog dish is returned as itself. A name with no recipe is written and labeled AI-generated.
// place is the cook's selected country. It files the draft there and does not make the title a traditional national recipe.
export async function writePublicRecipe(q: string, choices: DraftChoices = {}) {
  const asked = q.trim();
  if (asked.length < 3 || asked.length > 120) throw new Error('Name the dish you want.');
  const body = await requestJson<{ recipes: Written[] }>(`${getApiUrl()}/api/recipes/search`, {
    method: 'POST',
    body: JSON.stringify({ q: asked, single: true, place: choices.place || '', servings: choices.servings || 0, protein: choices.protein || '', ingredients: choices.ingredients || '', minutes: choices.minutes || 0 }),
  }, 'Could not write the recipe.', 125000);
  const recipe = (body.recipes || []).find((item) => item.id && item.title);
  if (!recipe?.id) throw new Error('A complete recipe could not be written. Please try again.');
  return recipe;
}
