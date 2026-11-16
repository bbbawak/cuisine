// Mechanical consistency every recipe gets on its way to a cook, whether it was written by hand, imported or drafted.
// It never changes what the dish is: it adds the Fahrenheit value next to a Celsius one, and lists equipment that the
// steps already use. Anything that needs culinary judgment is left to the recipe contract's review list.

import { completeSeedMetadata } from './recipe-audit.js';

// Oven settings are printed on dials in 25 °F steps; food-safety temperatures have fixed official values.
const SAFE_F = { 54: 130, 57: 135, 60: 140, 63: 145, 65: 150, 68: 155, 71: 160, 74: 165, 77: 170, 82: 180, 85: 185, 88: 190, 90: 195, 93: 200, 95: 205, 100: 212 };

export function fahrenheit(celsius) {
  const c = Number(celsius);
  if (SAFE_F[c]) return SAFE_F[c];
  const exact = c * 9 / 5 + 32;
  return c >= 120 ? Math.round(exact / 25) * 25 : Math.round(exact / 5) * 5;
}

// "Bake at 200°C" -> "Bake at 200°C / 400°F". Text that already names °F nearby is left alone.
export function withFahrenheit(text) {
  // "350°F (175°C)" already names both; only a Celsius value with no Fahrenheit on either side gets one.
  return String(text ?? '').replace(/(\d{2,3})\s*°\s*C\b(?!\s*(?:\/|\(|or)\s*\d{2,3}\s*°\s*F)/g, (match, c, offset, whole) => (/°\s*F\s*(?:\/|\(|or)\s*$/.test(whole.slice(Math.max(0, offset - 12), offset)) ? match : `${c}°C / ${fahrenheit(c)}°F`));
}

// "Bake at 350°F" -> "Bake at 175°C / 350°F" when the recipe gives only Fahrenheit.
const SAFE_C = Object.fromEntries(Object.entries({ 54: 130, 57: 135, 60: 140, 63: 145, 65: 150, 68: 155, 71: 160, 74: 165, 77: 170, 82: 180, 85: 185, 88: 190, 90: 195, 93: 200, 95: 205, 100: 212 }).map(([c, f]) => [f, Number(c)]));
export function celsius(f) {
  const value = Number(f);
  if (SAFE_C[value]) return SAFE_C[value];
  const exact = (value - 32) * 5 / 9;
  return value >= 250 ? Math.round(exact / 5) * 5 : Math.round(exact);
}
export function withCelsius(text) {
  return String(text ?? '').replace(/(?<!°C\s*(?:\/|\(|or)\s*)(?<![°\d]\s*C\s*\/\s*)\b(\d{2,3})\s*°\s*F\b(?!\s*(?:\/|\(|or)\s*\d{2,3}\s*°\s*C)/g, (match, f, offset, whole) => (/°\s*C\s*(?:\/|\(|or)\s*$/.test(whole.slice(Math.max(0, offset - 12), offset)) ? match : `${celsius(f)}°C / ${f}°F`));
}

const TOOLS = [
  [/\boven\b|\bbakes? (?:for|at|until|uncovered|covered)\b/i, /\boven\b/i, 'Oven'],
  [/\bblend(?:s|ed|ing)?\b|\bblender\b/i, /\bblender|food processor|immersion/i, 'Blender'],
  [/\bthermometer\b|\breads \d/i, /\bthermometer/i, 'Food thermometer'],
  [/\bgrill\b(?! pan)/i, /\bgrill/i, 'Grill'],
  [/\bsteamer\b/i, /\bsteamer/i, 'Steamer'],
];

export function withUsedEquipment(recipe) {
  const steps = (recipe.steps || []).map((step) => String(step || '')).join(' ');
  const equipment = Array.isArray(recipe.equipment) ? [...recipe.equipment] : [];
  const listed = equipment.join(' ');
  for (const [used, has, name] of TOOLS) if (used.test(steps) && !has.test(listed)) equipment.push(name);
  return equipment.length === (recipe.equipment || []).length ? recipe : { ...recipe, equipment };
}

export function normalizeRecipe(recipe) {
  if (!recipe || typeof recipe !== 'object') return recipe;
  // Slug, aliases and inferred equipment for a recipe that has none (community recipes are left as written).
  const filled = recipe.source === 'community' || recipe.ownerId ? recipe : completeSeedMetadata(recipe);
  const both = (text) => withCelsius(withFahrenheit(text));
  const steps = Array.isArray(filled.steps) ? filled.steps.map((step) => (typeof step === 'string' ? both(step) : step)) : filled.steps;
  const next = { ...filled, steps, ...(filled.description ? { description: both(filled.description) } : {}) };
  return withUsedEquipment(next);
}
