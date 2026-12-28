import { recipeForServings } from './pantry-match.js';

/**
 * A reply with its own instructions replaces the voice session's, including the open recipe. This puts the
 * written recipe back, so "Do I cover it?" is answered about this dish instead of "What are you cooking?".
 * @param {any} recipe
 * @param {{ title?: string, step?: number, instruction?: string } | null} [view] step is zero-based
 * @param {number} [servings]
 */
export function cookFactsPrompt(recipe, view = null, servings = 0) {
  const title = String(view?.title || recipe?.title || '').trim();
  if (!title) return '';
  const card = recipe && Number(servings) > 0 ? recipeForServings(recipe, Number(servings)) : recipe;
  const step = Number.isInteger(view?.step) ? Number(view?.step) : null;
  const facts = {
    dish: title,
    ...(card?.servings ? { servings: card.servings } : {}),
    ...(step === null ? {} : { currentStep: step + 1 }),
    ...(view?.instruction ? { currentInstruction: String(view.instruction).slice(0, 600) } : {}),
    ingredients: (card?.ingredients || []).slice(0, 40).map((item) => [item.amount, item.unit, item.name, item.note].filter(Boolean).join(' ')),
    steps: (card?.steps || []).slice(0, 30).map((text, index) => `${index + 1}. ${String(text).slice(0, 500)}`),
  };
  return ` The cook is making this dish now, so never ask what they are cooking: ${JSON.stringify(facts)}. "It" means this dish at the current step.`
    + ' Take amounts, times and covering from this recipe and name the step they come from. If the recipe does not say, say so, then give brief general guidance.';
}
