import { resolvePublicRecipe, type Resolution } from '@/lib/resolveRecipe';

type Written = { id?: string; title?: string };
type DraftChoices = { place?: string; servings?: number; protein?: '' | 'with' | 'without'; diet?: '' | 'vegan' | 'vegetarian'; ingredients?: string; minutes?: number };

// The shared resolver. A saved recipe returns immediately. A missing dish is prepared, checked, and saved.
export async function writePublicRecipe(q: string, choices: DraftChoices = {}) {
  const result: Resolution = await resolvePublicRecipe(q, choices);
  if (result.status === 'needs_clarification') {
    const labels = (result.clarifications || []).map((choice) => choice.label || choice.name).filter(Boolean);
    throw Object.assign(new Error(labels.length ? `Choose a version: ${labels.join(', ')}.` : 'That name matches more than one dish.'), { clarifications: result.clarifications || [] });
  }
  if (result.status === 'failed' || result.persisted === false) throw new Error(result.error || 'The recipe could not be saved.');
  const recipe = (result.recipes || []).find((item) => item.id && item.title) || result.recipe;
  if (!recipe?.id) throw new Error(result.error || 'A complete recipe could not be written. Please try again.');
  return recipe as Written;
}
