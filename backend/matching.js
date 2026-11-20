const PANTRY = new Set(['salt', 'water', 'oil', 'vegetable oil', 'olive oil', 'cooking oil', 'black pepper']);
const SPECIFIC = new Set(['paste', 'sauce', 'noodles', 'oil', 'butter', 'powder', 'stock', 'broth', 'cream', 'milk', 'cheese']);
const FILLER = new Set(['ground', 'fresh', 'dried', 'red', 'green', 'large', 'medium', 'chopped', 'whole', 'white']);

const DEFINING = [
  { test: /egusi/i, items: [{ name: 'Ground egusi seeds', amount: '1', unit: 'cup', role: 'essential' }] },
  { test: /moambe|nyembwe/i, items: [{ name: 'Palm nut sauce', amount: '1', unit: 'cup', role: 'essential' }] },
  { test: /jollof/i, items: [
    { name: 'Red pepper', amount: '2', unit: 'pcs', role: 'essential' },
    { name: 'Tomato paste', amount: '2', unit: 'tbsp', role: 'essential' },
    { name: 'Chicken or vegetable broth', amount: '2', unit: 'cups', role: 'essential' },
  ] },
  { test: /ndole/i, items: [{ name: 'Bitterleaf', amount: '300', unit: 'g', role: 'essential' }] },
  { test: /griot/i, items: [{ name: 'Pork', amount: '1', unit: 'kg', role: 'essential' }] },
];

const CUISINES = {
  chad: 'Chad',
  chadian: 'Chad',
  nigeria: 'Nigeria',
  nigerian: 'Nigeria',
  cameroon: 'Cameroon',
  cameroonian: 'Cameroon',
  congo: 'Congo',
  congolese: 'Congo',
  ghana: 'Ghana',
  ghanaian: 'Ghana',
  haiti: 'Haiti',
  haitian: 'Haiti',
  morocco: 'Morocco',
  moroccan: 'Morocco',
  egypt: 'Egypt',
  egyptian: 'Egypt',
  senegal: 'Senegal',
  senegalese: 'Senegal',
  ethiopia: 'Ethiopia',
  ethiopian: 'Ethiopia',
  kenya: 'Kenya',
  kenyan: 'Kenya',
  thailand: 'Thai',
  india: 'Indian',
  mexico: 'Mexican',
  italy: 'Italian',
  greece: 'Greek',
  japan: 'Japanese',
  china: 'Chinese',
  lebanon: 'Lebanese',
  turkey: 'Turkish',
};

export function ingredientText(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function stem(word) {
  if (SPECIFIC.has(word)) return word;
  return word.endsWith('s') && word.length > 3 ? word.slice(0, -1) : word;
}

function sameFoodWord(a, b) {
  if (a === b) return true;
  const left = stem(a);
  const right = stem(b);
  return left.length >= 3 && left === right;
}

function words(value) {
  return ingredientText(value).split(' ').filter((word) => word.length >= 3);
}

export function covers(pickedName, itemName) {
  const picked = words(pickedName);
  const item = words(itemName);
  if (!picked.length || !item.length) return false;
  const unmatchedSpecific = item.filter((word) => SPECIFIC.has(stem(word)) && !picked.some((piece) => sameFoodWord(piece, word)));
  if (unmatchedSpecific.length) return false;
  const core = item.filter((word) => !SPECIFIC.has(stem(word)) && !FILLER.has(word));
  if (core.length && core.every((word) => picked.some((piece) => sameFoodWord(piece, word)))) return true;
  return picked.every((word) => item.some((piece) => sameFoodWord(piece, word)));
}

export function usesIngredient(recipe, name) {
  return (recipe.ingredients || []).some((item) => covers(name, item.name) || covers(item.name, name));
}

export { knownCuisine } from './places.js';

export function cuisineName(value) {
  const plain = ingredientText(value);
  if (!plain || ['asian', 'african', 'comfort food', 'fusion'].includes(plain)) return 'Home cooking';
  return CUISINES[plain] || value;
}

function alreadyListed(recipe, name) {
  return (recipe.ingredients || []).some((item) => covers(item.name, name));
}

function isEssential(title, name) {
  return DEFINING.some((rule) => rule.test.test(title) && rule.items.some((item) => covers(name, item.name) || covers(item.name, name)));
}

export function withRequiredIngredients(recipe) {
  // Drafts must be validated as written, not silently changed to a generic dish template.
  if (recipe.aiAssisted || recipe.source === 'generated') return recipe;
  const title = `${recipe.title || ''} ${recipe.id || ''}`;
  const extras = DEFINING.filter((rule) => rule.test.test(title)).flatMap((rule) => rule.items).filter((item) => !alreadyListed(recipe, item.name));
  const simplified = /shakshuka/i.test(title) && !alreadyListed(recipe, 'pepper') && !alreadyListed(recipe, 'cumin');
  const ingredients = [...(recipe.ingredients || []), ...extras].map((item) => (
    isEssential(title, item.name) ? { ...item, role: item.role || 'essential' } : item
  ));
  if (!extras.length && !simplified && ingredients.every((item, index) => item === (recipe.ingredients || [])[index])) return recipe;
  return {
    ...recipe,
    variation: simplified ? 'simplified' : recipe.variation || '',
    ingredients,
  };
}

export function matchRecipe(recipe, picked) {
  const full = withRequiredIngredients(recipe);
  const used = picked.filter((name) => (full.ingredients || []).some((item) => covers(name, item.name)));
  const missing = [];
  const assumed = [];
  const definingMissing = [];
  for (const item of full.ingredients || []) {
    if (item.optional) continue;
    const plain = ingredientText(item.name);
    if (picked.some((name) => covers(name, item.name))) continue;
    if (PANTRY.has(plain)) {
      assumed.push(item.name);
      continue;
    }
    missing.push(item.name);
    if (item.role === 'essential') definingMissing.push(item.name);
  }
  let status = 'explore';
  if (!used.length) status = 'skip';
  else if (definingMissing.length) status = 'explore';
  else if (!missing.length) status = 'cook';
  else if (missing.length <= 2) status = 'almost';
  return {
    recipe: full,
    status,
    used,
    missing,
    assumed,
    definingMissing,
    variation: full.variation || '',
  };
}
