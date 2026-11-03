// Three records stay separate.
// Ingredients can carry a USDA FoodData Central row when the name is the same food.
// Dishes stay in the recipe catalog. Packaged products are read from Open Food Facts and are not copied here.
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const rows = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'usda-foods.json'), 'utf8'));
export const USDA_FOOD_COUNT = rows.length;

const ALIASES = {
  tomatoes: 'Tomato',
  eggs: 'Egg',
};

export function ingredientRecord(name) {
  const plain = String(name || '').trim().toLowerCase();
  const canonical = ALIASES[plain] || name;
  const hit = rows.find((row) => row.name.toLowerCase() === String(canonical || '').trim().toLowerCase());
  if (!hit || hit.per100g?.calories == null || hit.per100g?.protein == null) return null;
  return {
    source: 'USDA FoodData Central',
    fdcId: hit.fdcId,
    description: hit.description,
    per100g: {
      calories: hit.per100g.calories,
      protein: hit.per100g.protein,
      carbs: hit.per100g.carbs,
      fat: hit.per100g.fat,
    },
    note: 'Per 100 g of this USDA food. It is not the nutrition of the cooked recipe.',
  };
}
