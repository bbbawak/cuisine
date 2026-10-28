export function recipeSlug(title) {
  return String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'recipe';
}

export function recipeKey(title, taken) {
  const base = recipeSlug(title);
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`.slice(0, 60);
}

export function freshFamily(recipes, blockedTitles = []) {
  const titles = new Set(blockedTitles.map((title) => recipeSlug(title)));
  return recipes.filter((recipe) => {
    const slug = recipeSlug(recipe.title);
    if (!recipe.title || titles.has(slug)) return false;
    titles.add(slug);
    return true;
  });
}

export function mergeFamily(primary, extras) {
  const titles = new Set(primary.map((recipe) => recipeSlug(recipe.title)));
  const ids = new Set(primary.map((recipe) => recipe.id));
  const out = primary.map((recipe) => ({
    ...recipe,
    family: recipe.family || 'dish',
    dish: recipe.dish || recipe.title,
  }));
  extras.forEach((recipe) => {
    const slug = recipeSlug(recipe.title);
    if (!recipe.title || titles.has(slug) || (recipe.id && ids.has(recipe.id))) return;
    titles.add(slug);
    if (recipe.id) ids.add(recipe.id);
    out.push(recipe);
  });
  const rank = { dish: 0, recipe: 1, variation: 2 };
  return out.sort((a, b) => (rank[a.family] ?? 1) - (rank[b.family] ?? 1) || String(a.title).localeCompare(String(b.title)));
}

export function familyIsThin(recipes) {
  return recipes.filter((recipe) => recipe.family === 'recipe' || recipe.family === 'variation').length < 4;
}
