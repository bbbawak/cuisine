// The canonical recipe contract: what every published, cookable Cuisine recipe must satisfy.
// It combines the completeness audit (shared/recipe-audit.js), the culinary checks (shared/recipe-quality.js)
// and the checks below. Mechanical checks are pass/fail. Culinary judgments are listed for a person to review,
// never auto-approved. Nothing here invents data or marks a recipe verified.
import { auditRecipe } from './recipe-audit.js';
import { assessRecipe } from './recipe-quality.js';
import { recipeForServings, parseQuantity } from './pantry-match.js';
import { documentedKitchenTest, publicationState } from './recipe-provenance.js';

const SCALES = [1, 2, 4, 12];
const GENERIC = /\b(a (?:delicious|tasty|classic|simple) (?:dish|meal|recipe)|enjoy this|perfect for any occasion|a family favorite|perfect for any (?:gathering|occasion|meal))\b/i;
const EQUIPMENT_WORDS = [
  [/\boven\b/i, /\boven|roasting pan|baking (?:dish|tray|sheet)|sheet pan|loaf pan|casserole/i, 'Oven'],
  [/\bblend(?:er|ed|ing)?\b/i, /\bblender|food processor|immersion/i, 'Blender'],
  [/\bgrill\b(?! pan)/i, /\bgrill/i, 'Grill'],
  [/\bsteamer\b/i, /\bsteamer|pot/i, 'Steamer'],
  [/\bthermometer\b|reads \d/i, /\bthermometer/i, 'Thermometer'],
];
const MEAT = /\b(chicken|turkey|pork|beef|lamb|goat|veal|duck|sausage|bratwurst|ham|brisket|ribs?)\b/i;
const SAFE_CUE = /°[CF]|\breads\b|\bthermometer\b|\bjuices run clear\b|\bno longer pink\b|\bopaque\b|\bflakes?\b|\bcooked through\b|\btender\b|\bfalls? (?:off|apart)\b|\bshreds?\b/i;
// Smoked, cured or already-cooked meat used for flavor, and pan drippings, are not raw meat to bring to a safe temperature.
const SEASONING_MEAT = /\b(smoked|cured|hock|bacon|pancetta|ham hock|drippings|leftover|cooked|deli|salami|pepperoni)\b/i;

// What a missing field means, in words a cook understands.
const MISSING_WORDS = {
  'ingredient-quantities': 'Some ingredients have no amount.',
  equipment: 'The equipment is not listed.',
  instructions: 'A step is missing or too short to follow.',
  ingredients: 'The ingredients are missing.',
  servings: 'The number of servings is missing.',
  'total-time': 'The total time is missing.',
  description: 'The description is missing.',
  cuisine: 'The cuisine is missing.',
  'cuisine-is-a-filter': 'The cuisine field holds a filter, such as "Vegetarian", instead of a cuisine.',
  slug: 'The page address is missing.',
};

function check(list, id, passed, detail) {
  list.push({ id, passed: Boolean(passed), ...(passed ? {} : { detail }) });
}

export function validateRecipe(recipe = {}) {
  const mechanical = [];
  const review = [];
  const steps = (recipe.steps || []).map((step) => String(step || ''));
  const stepText = steps.join(' ');
  const ingredients = recipe.ingredients || [];

  // 1–3. Required fields, meaningful amounts, units (from the completeness audit).
  const audit = auditRecipe(recipe);
  // A dish whose origin is not known has no cuisine to state. That is a review item, not a missing part of the recipe,
  // because inventing a cuisine would be worse than leaving it empty.
  const required = audit.missing.filter((code) => code !== 'cuisine');
  check(mechanical, 'required-fields', required.length === 0, required.map((code) => MISSING_WORDS[code] || `Missing ${code.replace(/-/g, ' ')}.`).join(' '));
  if (audit.missing.includes('cuisine')) review.push({ id: 'cuisine-not-stated', detail: 'No cuisine is stated for this dish.' });
  const unusable = ingredients.filter((item) => !item.optional && !Number.isFinite(parseQuantity(item.amount)) && !/to taste|pinch|splash|handful|for (?:the pan|serving|frying)/i.test(`${item.amount} ${item.note || ''}`));
  check(mechanical, 'ingredient-amounts', !unusable.length, `No usable amount: ${unusable.map((item) => item.name).join(', ')}`);

  // 4. Serving scaling keeps every measured amount finite and positive.
  const broken = SCALES.flatMap((servings) => recipeForServings(recipe, servings).ingredients
    .filter((item, index) => Number.isFinite(parseQuantity(ingredients[index]?.amount)) && !(parseQuantity(item.amount) > 0))
    .map((item) => `${item.name} at ${servings}`));
  check(mechanical, 'scaling', !broken.length, `Scaling breaks: ${broken.join(', ')}`);

  // 5–8, 10–13, 16. Culinary checks: ingredients used, sequence, times, doneness, diet tags, safety.
  const findings = (assessRecipe(recipe).findings || []);
  const blocking = findings.filter((item) => item.severity === 'critical' || item.severity === 'major');
  check(mechanical, 'culinary-checks', !blocking.length, blocking.map((item) => item.message).join(' '));
  for (const item of findings.filter((entry) => entry.severity === 'review')) review.push({ id: item.code, detail: item.message });

  // 7. Equipment matches the method.
  const equipment = (recipe.equipment || []).join(' ');
  const missingTools = EQUIPMENT_WORDS.filter(([used, listed]) => used.test(stepText) && !listed.test(equipment)).map(([, , name]) => name);
  check(mechanical, 'equipment', !missingTools.length, `The method uses ${missingTools.join(', ')}, not in the equipment list.`);

  // 8. Times: listed total is prep + cook + wait, and no single step needs longer than the whole recipe.
  const listed = (Number(recipe.prepMinutes) || 0) + (Number(recipe.cookMinutes) || 0) + (Number(recipe.waitMinutes) || 0);
  check(mechanical, 'total-time', !listed || !recipe.minutes || Math.abs(Number(recipe.minutes) - listed) <= 1, `Total ${recipe.minutes} min, parts add to ${listed} min.`);

  // 9. Temperatures name both scales.
  const celsius = (stepText.match(/\d+\s*°C/g) || []).length;
  const fahrenheit = (stepText.match(/\d+\s*°F/g) || []).length;
  check(mechanical, 'temperature-units', celsius === fahrenheit, `Temperatures: ${celsius} in °C and ${fahrenheit} in °F.`);

  // 10. Meat, poultry and fish need a safe doneness cue.
  const meat = ingredients.some((item) => MEAT.test(item.name) && !/stock|broth|bouillon|gelatin/i.test(item.name) && !SEASONING_MEAT.test(`${item.name} ${item.note || ''}`)) && /\b(cook|roast|bake|grill|fry|simmer|braise|boil)\w*/i.test(stepText);
  check(mechanical, 'meat-doneness', !meat || SAFE_CUE.test(stepText), 'It does not say how to tell the meat is safely cooked.');

  // 16. No unsupported verification claim.
  const status = publicationState(recipe);
  const claimed = /(?<!\bnot[- ])(?<!\bun)kitchen[- ]tested/i.test(`${recipe.verificationStatus || ''} ${recipe.verification || ''}`);
  check(mechanical, 'provenance', !claimed || documentedKitchenTest(recipe.kitchenTest, recipe.revision), 'Claims kitchen-tested without a documented test for this revision.');

  // 17. Description is specific to this dish.
  const description = String(recipe.description || '');
  check(mechanical, 'specific-description', description.length >= 24 && !GENERIC.test(description), 'The description is missing, too short, or generic.');

  // Culinary judgments a person must make; they never block publication on their own.
  for (const item of audit.review || []) review.push({ id: String(item), detail: '' });

  const failed = mechanical.filter((item) => !item.passed);
  return {
    id: recipe.id || '',
    title: recipe.title || '',
    status: failed.length ? 'incomplete' : review.length ? 'needs-review' : 'complete',
    verification: status,
    mechanical,
    failed: failed.map((item) => ({ id: item.id, detail: item.detail })),
    review,
  };
}

export function validateCatalog(recipes = []) {
  const rows = recipes.map(validateRecipe);
  const count = (status) => rows.filter((row) => row.status === status).length;
  const byCheck = {};
  for (const row of rows) for (const item of row.failed) byCheck[item.id] = (byCheck[item.id] || 0) + 1;
  const reviewBy = {};
  for (const row of rows) for (const item of row.review) reviewBy[item.id] = (reviewBy[item.id] || 0) + 1;
  return { total: rows.length, complete: count('complete'), needsReview: count('needs-review'), incomplete: count('incomplete'), failedChecks: byCheck, reviewItems: reviewBy, rows };
}
