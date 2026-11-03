import { assessRecipe } from '../shared/recipe-quality.js';

// Publication uses the same critical checks as the recipe quality engine.
// Step count is not fixed: a short method can be complete, and a long one can be blocked.

export function reviewRecipe(recipe) {
  const quality = assessRecipe(recipe);
  const issues = quality.findings.filter((finding) => finding.severity === 'critical').map((finding) => finding.message);
  if (recipe.nutrition) issues.push('Nutrition grams are attached without a measured source.');
  return { id: recipe.id, title: recipe.title, publishable: issues.length === 0, issues };
}

export function auditRecipes(recipes) {
  const rows = (recipes || []).map(reviewRecipe);
  return {
    total: rows.length,
    publishable: rows.filter((row) => row.publishable).map((row) => row.id),
    incomplete: rows.filter((row) => !row.publishable),
  };
}
