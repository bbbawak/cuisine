// Routine reading stays on the small model. A full recipe uses the stronger model.
// The stronger model does not make a recipe tested or traditional.

export const LIGHT_MODEL = 'gpt-4o-mini';
export const RECIPE_MODEL = 'gpt-6.1-sol';

export function recipeModelOptions(maxTokens) {
  return {
    model: RECIPE_MODEL,
    reasoning_effort: 'low',
    max_completion_tokens: maxTokens,
  };
}
