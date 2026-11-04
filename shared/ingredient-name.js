// "butternut squash, peeled, seeded, and cubed" is the food "butternut squash" with a preparation note.
// Keeping preparation out of the name makes labels readable, keeps them whole, and lets the pantry match the food.
export function splitIngredientName(name) {
  const text = String(name || '').replace(/\s+/g, ' ').trim();
  const comma = text.indexOf(',');
  if (comma < 3) return { name: text, prep: '' };
  const base = text.slice(0, comma).trim();
  const prep = text.slice(comma + 1).trim();
  return prep ? { name: base, prep } : { name: base, prep: '' };
}

export function tidyIngredients(recipe) {
  if (!recipe || !Array.isArray(recipe.ingredients)) return recipe;
  let changed = false;
  const ingredients = recipe.ingredients.map((item) => {
    const { name, prep } = splitIngredientName(item?.name);
    if (!prep) return item;
    changed = true;
    return { ...item, name, note: [prep, item.note].filter(Boolean).join('; ') };
  });
  return changed ? { ...recipe, ingredients } : recipe;
}
