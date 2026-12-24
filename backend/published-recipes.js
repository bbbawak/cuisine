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

const foldTitle = (value) => String(value || '').toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export function choosePublishedDish(found, name) {
  const wanted = foldTitle(name);
  if (!wanted) return null;
  const exact = found.find((recipe) => foldTitle(recipe.title) === wanted);
  const relevant = found.filter((recipe) => foldTitle(recipe.title).includes(wanted));
  return exact || relevant.find((recipe) => typeof recipe.image === 'string' && recipe.image.trim()) ||
    relevant[0] || found.find((recipe) => typeof recipe.image === 'string' && recipe.image.trim()) || found[0] || null;
}

export async function publishedDish(name) {
  if (!foldTitle(name)) return null;
  return choosePublishedDish(await publishedRecipes({ q: name }), name);
}
