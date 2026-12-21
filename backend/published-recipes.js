// The published Cuisine catalog. A tool result that names a different dish does not answer the question.

let catalog;

async function recipes() {
  if (!catalog) catalog = (await import('./data.js')).recipes;
  return catalog;
}

export function recipeBlob(recipe) {
  const foods = (recipe?.ingredients || []).map((item) => (typeof item === 'string' ? item : (item?.name || item?.item || ''))).join(' ');
  return `${recipe?.title || ''} ${recipe?.cuisine || ''} ${foods}`.toLowerCase();
}

const SKIP = new Set(['with', 'from', 'that', 'this', 'show', 'make', 'want', 'have', 'your', 'them', 'then', 'all']);

export function askWords(query) {
  return String(query || '').toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 3 && !SKIP.has(word));
}

export function matchesAsk(recipe, query) {
  const words = askWords(query);
  if (!words.length) return true;
  const blob = recipeBlob(recipe);
  return words.some((word) => blob.includes(word));
}

export async function publishedRecipes(options = {}) {
  const { searchCatalog } = await import('../shared/catalog-search.js');
  const result = searchCatalog(await recipes(), options);
  return (result.recipes || []).slice(0, 8);
}

export async function publishedDish(name) {
  const found = await publishedRecipes({ q: name });
  const exact = found.find((recipe) => recipeBlob(recipe).includes(String(name || '').toLowerCase()));
  // With no exact title, lead with a match that has its own verified photo, so Chloe never shows a blank card when a pictured one fits.
  return exact || found.find((recipe) => recipe.image) || found[0] || null;
}
