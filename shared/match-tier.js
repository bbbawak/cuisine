// How closely a recipe answers what was asked, in three plain tiers. This is only about words, never about the order the
// search ranked them in, so a recipe is not promoted because it has a picture or a finished recipe.
//
//   exact    every food or dish word you typed is in the recipe's name or its alternative names
//   related  every word is somewhere in the recipe (ingredients or tags) but the name is a different dish
//   broader  only some of the words are in the recipe
//
// A named dish stays its own dish: "Peppered Goat Meat (Asun)", "Goat Pepper Soup" and "Jamaican Curry Goat" are three
// different preparations, so the tier says how close each one is and never merges them.
import { tokens } from './image-identity.js';

const FILLER = new Set(['with', 'and', 'the', 'for', 'from', 'without', 'recipe', 'recipes', 'make', 'cook', 'how', 'something', 'some', 'want', 'like', 'need', 'dish', 'dishes']);

export function askedWords(query) {
  return tokens(String(query || '').toLowerCase().split(/\s+/).filter((word) => word.length >= 3 && !FILLER.has(word)).join(' '), { keepGeneric: true });
}

export function matchTier(recipe, query) {
  const asked = askedWords(query);
  if (!asked.length) return 'exact';
  const name = new Set(tokens([recipe.title, ...(recipe.aliases || [])].join(' '), { keepGeneric: true }));
  if (asked.every((word) => name.has(word))) return 'exact';
  const body = new Set([...name, ...tokens([...(recipe.ingredients || []).map((item) => item.name), ...(recipe.tags || []), recipe.cuisine, recipe.description].join(' '), { keepGeneric: true })]);
  if (asked.every((word) => body.has(word))) return 'related';
  return 'broader';
}

export const TIER_LABELS = {
  exact: { title: 'Closest matches', note: 'The dish name matches what you typed.' },
  related: { title: 'Related dishes', note: 'These use what you named but are a different dish.' },
  broader: { title: 'More to explore', note: 'These match part of what you typed.' },
};

// Groups in a fixed order and keeps the incoming order inside each group. Returns one flat group (no headings) when every recipe is in one tier.
export function groupByTier(recipes, query) {
  const groups = { exact: [], related: [], broader: [] };
  for (const recipe of recipes) groups[matchTier(recipe, query)].push(recipe);
  const filled = Object.entries(groups).filter(([, list]) => list.length);
  if (filled.length <= 1) return [{ tier: '', recipes }];
  return filled.map(([tier, list]) => ({ tier, recipes: list, ...TIER_LABELS[tier] }));
}
