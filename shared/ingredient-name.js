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

// The app filters by Easy, Medium and Hard; other words an AI draft uses are mapped to those three.
const LEVELS = { easy: 'Easy', beginner: 'Easy', simple: 'Easy', medium: 'Medium', moderate: 'Medium', intermediate: 'Medium', hard: 'Hard', advanced: 'Hard', difficult: 'Hard', challenging: 'Hard' };
export function tidyDifficulty(value) {
  const key = String(value || '').trim().toLowerCase();
  return LEVELS[key] || String(value || '');
}

export function tidyIngredients(recipe) {
  if (recipe && recipe.difficulty && tidyDifficulty(recipe.difficulty) !== recipe.difficulty) recipe = { ...recipe, difficulty: tidyDifficulty(recipe.difficulty) };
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
