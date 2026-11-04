// Which ingredients a cooking step uses, and how much, exactly as the recipe states them.
// recipe.stepUses[i] lists the ingredients of step i: { name, amount?, unit?, rest?, note? }.
//   no amount   → the whole ingredient is used in this step
//   amount      → a stated part ("a splash, about ¼ cup")
//   rest: true  → whatever is left after the stated parts in other steps
// A recipe without stepUses shows no step ingredients: nothing is guessed from words in the step.
import { parseQuantity } from './pantry-match.js';
import { stepMentions } from './step-text.js';

export function stepIngredients(recipe, index) {
  const uses = Array.isArray(recipe?.stepUses) ? recipe.stepUses[index] : null;
  if (!Array.isArray(uses)) {
    // No stated allocation: use only the amounts the step itself writes ("2 tbsp olive oil"), never a bare name.
    const text = Array.isArray(recipe?.steps) ? recipe.steps[index] : '';
    const ingredients = recipe?.ingredients || [];
    const seen = new Set();
    return stepMentions(String(text || ''), ingredients).filter((mention) => !seen.has(mention.index) && seen.add(mention.index)).map((mention) => ({ name: ingredients[mention.index].name, amount: String(mention.value), unit: ingredients[mention.index].unit || mention.unit, note: '' }));
  }
  const ingredients = recipe.ingredients || [];
  return uses.map((use) => {
    const item = ingredients.find((row) => String(row.name).toLowerCase() === String(use.name).toLowerCase());
    if (!item) return null;
    const total = parseQuantity(item.amount);
    if (use.amount !== undefined && use.amount !== '') return { name: item.name, amount: String(use.amount), unit: use.unit || item.unit || '', note: use.note || '' };
    if (use.rest && Number.isFinite(total)) {
      const parts = recipe.stepUses.flat().filter((other) => other !== use && String(other.name).toLowerCase() === String(use.name).toLowerCase() && other.amount !== undefined && (other.unit || item.unit) === item.unit)
        .reduce((sum, other) => sum + (parseQuantity(other.amount) || 0), 0);
      return { name: item.name, amount: String(Math.max(0, total - parts)), unit: item.unit || '', note: use.note || '' };
    }
    return { name: item.name, amount: item.amount, unit: item.unit || '', note: use.note || '' };
  }).filter(Boolean);
}
