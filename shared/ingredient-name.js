// "butternut squash, peeled, seeded, and cubed" is the food "butternut squash" with a preparation note.
// "Boneless, skinless chicken thighs" is still the food. A comma starts a note only when the
// remainder begins with a preparation word, so the food name stays whole.
const PREP_START = /^(?:and |or )?(?:peeled|seeded|cored|cubed|diced|chopped|minced|sliced|grated|crushed|trimmed|rinsed|drained|optional|halved|quartered|thinly|finely|roughly|cut|left|leave|divided|softened|melted|thawed|beaten|whisked|julienned|shredded|toasted|packed|pitted|deveined|scrubbed|stemmed|deseeded|zested|juiced|crumbled|at room|room temperature|to taste|for garnish|for serving|for frying|plus more|do not)\b/i;

export function splitIngredientName(name) {
  const text = String(name || '').replace(/\s+/g, ' ').trim();
  const comma = text.indexOf(',');
  if (comma < 3) return { name: text, prep: '' };
  const base = text.slice(0, comma).trim();
  const prep = text.slice(comma + 1).trim();
  if (!prep || !PREP_START.test(prep)) return { name: text, prep: '' };
  return { name: base, prep };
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
