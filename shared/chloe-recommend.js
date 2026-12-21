/**
 * Chloe meal picks, rank for effort, servings, and “don’t repeat yourself”.
 * Catalog search still finds candidates; this layer decides what a tired cook should hear.
 */

import { AVOID_CHOICES, canonicalAvoid, fitsAvoid } from './recipe-filters.js';

const recognizedExclusions = new Set(AVOID_CHOICES.map(choice => choice.key));

export function confirmedPantryItem(item) {
  return Boolean(item?.name && !item.uncertain && (!item.purchased || item.uncertain === false)
    && !(item.amount != null && String(item.amount).trim() && Number(item.amount) <= 0));
}

export function activeMinutes(recipe) {
  const prep = Number(recipe?.prepMinutes) || 0;
  const cook = Number(recipe?.cookMinutes) || 0;
  if (prep > 0 || cook > 0) return prep + cook;
  return Number(recipe?.minutes) || 0;
}

export function stepCount(recipe) {
  return Array.isArray(recipe?.steps) ? recipe.steps.filter(Boolean).length : 0;
}

export function ingredientCount(recipe) {
  return Array.isArray(recipe?.ingredients) ? recipe.ingredients.length : 0;
}

const HEAVY = /\b(?:tenderloin|wellington|prime.?rib|roast turkey|brisket|leg of lamb|lobster|paella|lasagna|beef wellington|pot roast|pernil)\b/i;
const QUICK_TAG = /\b(?:quick|easy|weeknight|one[- ]?pan|no[- ]?cook|toast|eggs?|wrap|salad|sandwich|soup|fried rice|quesadilla|omelet|omelette|scramble)\b/i;

export function isHeavyLift(recipe) {
  const blob = `${recipe?.title || ''} ${(recipe?.tags || []).join(' ')} ${recipe?.description || ''}`;
  if (HEAVY.test(blob)) return true;
  if (activeMinutes(recipe) > 45) return true;
  if (Number(recipe?.servings) >= 6 && activeMinutes(recipe) > 30) return true;
  return false;
}

/** True when a recipe violates hard kitchen capability limits. */
export function recipeBreaksKitchen(recipe, constraints = {}) {
  const blob = `${recipe?.title || ''} ${(recipe?.tags || []).join(' ')} ${(recipe?.equipment || []).join(' ')} ${(recipe?.steps || []).map((step) => (typeof step === 'string' ? step : '')).join(' ')}`.toLowerCase();
  for (const food of constraints.excluded || []) {
    const key = canonicalAvoid(food);
    if (recognizedExclusions.has(key)) {
      if (!fitsAvoid(recipe, key)) return true;
    } else {
      const term = String(food).trim().toLowerCase().replace(/s$/, '');
      const ingredients = recipe?.ingredients || [];
      if (term && (!ingredients.length || ingredients.some(item => String(item?.name ?? item).toLowerCase().includes(term)))) return true;
    }
  }
  const missing = constraints.gearMissing || [];
  const required = constraints.gearRequired || [];
  if (missing.includes('oven') && /\b(?:oven|bake|roast|broil)\b/.test(blob)) return true;
  if (missing.includes('stove') && /\b(?:stove|skillet|saucepan|simmer|saute|sauté|fry|boil|wok|burner)\b/.test(blob) && !/\bmicrowave\b/.test(blob)) return true;
  if (required.includes('microwave') && !/\bmicrowave\b/.test(blob) && !/\bno[- ]?cook\b/.test(blob)) {
    // Allow no-cook; otherwise must mention microwave when microwave-only.
    if (!/\b(?:no[- ]?cook|room temperature|assemble)\b/.test(blob)) return true;
  }
  if ((constraints.physical || []).includes('no-chopping') && /\b(?:chop|dice|mince|finely cut)\b/.test(blob)) return true;
  const need = (constraints.required || []).map((item) => String(item).toLowerCase());
  if (need.length) {
    const names = (recipe?.ingredients || []).map((item) => String(item?.name || '').toLowerCase()).join(' ');
    if (!need.some((food) => names.includes(food.split(' ')[0]))) return true;
  }
  return false;
}

/**
 * Rank candidates for Chloe. Tired / quick → maxActive ~20,25, exclude prior ids.
 */
export function rankChloePicks(recipes, options = {}) {
  const {
    maxActive = 0,
    excludeIds = [],
    tired = false,
    guests = 0,
    constraints = {},
  } = options;
  const banned = new Set((excludeIds || []).map(String).filter(Boolean));
  const pool = (recipes || []).filter((recipe) => {
    if (!recipe?.id || !recipe?.title) return false;
    if (banned.has(String(recipe.id))) return false;
    if (recipeBreaksKitchen(recipe, constraints)) return false;
    const active = activeMinutes(recipe);
    if (maxActive > 0 && (active <= 0 || active > maxActive)) return false;
    if (tired && isHeavyLift(recipe)) return false;
    if (tired && active > (maxActive || 25)) return false;
    if (guests <= 1 && Number(recipe.servings) >= 8 && active > 35) return false;
    return true;
  });

  const score = (recipe) => {
    const active = activeMinutes(recipe) || 99;
    const steps = stepCount(recipe) || 6;
    const foods = ingredientCount(recipe) || 8;
    const blob = `${recipe.title} ${(recipe.tags || []).join(' ')}`;
    let points = active * 3 + steps * 4 + foods;
    if (tired) {
      if (QUICK_TAG.test(blob)) points -= 40;
      if (isHeavyLift(recipe)) points += 200;
      if (active <= 15) points -= 25;
    }
    if ((constraints.gearRequired || []).includes('microwave') && /\bmicrowave\b/i.test(blob)) points -= 50;
    if ((constraints.required || []).length) {
      const names = (recipe.ingredients || []).map((item) => String(item?.name || '').toLowerCase()).join(' ');
      for (const food of constraints.required) {
        if (names.includes(String(food).toLowerCase().split(' ')[0])) points -= 30;
      }
    }
    if (guests <= 1 && Number(recipe.servings) >= 6) points += 20;
    return points;
  };

  return [...pool].sort((a, b) => score(a) - score(b) || String(a.title).localeCompare(String(b.title)));
}

export function firstRecipeStep(recipe) {
  const steps = Array.isArray(recipe?.steps) ? recipe.steps.map((step) => String(step || '').trim()).filter(Boolean) : [];
  return steps[0] || '';
}

export function chloePickLine(recipe, context = {}) {
  const title = recipe?.title || 'this';
  const active = activeMinutes(recipe);
  const tired = Boolean(context.tired);
  const guests = Number(context.guests) || 0;
  const pantryHint = String(context.pantryHint || '').trim();
  const timeBit = active > 0 ? `about ${active} minutes` : 'a short cook';
  if (tired || guests === 1) {
    const hedge = pantryHint
      ? `If you’ve got ${pantryHint}, `
      : 'If you’ve got the basics on hand, ';
    return `${tired ? 'Let’s keep it easy tonight. ' : 'Keeping it simple for one. '}${hedge}I’d make ${title}. ${timeBit.replace(/^about /, 'About ')}, low effort${tired ? ', one tired cook' : ''}.`;
  }
  if (guests >= 2) {
    return `For ${guests}, I’d go with ${title}. ${timeBit.replace(/^about /, 'About ')} of active cooking, impressive without trapping you all evening.`;
  }
  return `I’d go with ${title}. ${timeBit.replace(/^about /, 'About ')}. Want me to start you on step one?`;
}

/** Fallback when the catalog has nothing that fits a tired solo cook. */
export function pantryHas(pantry, needle) {
  const want = String(needle || '').toLowerCase();
  return Boolean(want) && (pantry || []).some((item) => confirmedPantryItem(item) && item.name.toLowerCase().includes(want));
}

/** Purchase clue vs confirmed stock, for Chloe’s first kitchen question. */
export function purchaseClue(pantry, needle) {
  const want = String(needle || '').toLowerCase();
  const row = (pantry || []).find((item) => String(item?.name || '').toLowerCase().includes(want) && item?.purchased);
  if (!row) return null;
  return { name: row.name, purchased: String(row.purchased).slice(0, 10), amount: row.amount, uncertain: row.uncertain !== false };
}

export const TIRED_FALLBACKS = [
  {
    id: 'chloe-microwave-spinach',
    title: 'Microwave spinach bowl',
    minutes: 8,
    prepMinutes: 2,
    cookMinutes: 6,
    servings: 1,
    difficulty: 'Easy',
    tags: ['quick', 'microwave', 'spinach', 'no-chopping', 'use-up'],
    equipment: ['Microwave', 'Bowl'],
    ingredients: [
      { name: 'Spinach', amount: '3', unit: 'cups' },
      { name: 'Egg', amount: '1', unit: 'pcs' },
      { name: 'Salt', amount: '1', unit: 'pinch' },
    ],
    steps: [
      'Put the spinach in a microwave-safe bowl. Microwave on high for about 90 seconds, until it wilts and looks dark green and glossy.',
      'Crack an egg on top, pierce the yolk once with a fork, and microwave 45 to 60 seconds more until the white is set.',
      'Add a pinch of salt. Sit and eat from the bowl, no stove, no chopping.',
    ],
  },
  {
    id: 'chloe-microwave-spinach-beans',
    title: 'Microwave spinach and beans',
    minutes: 8,
    prepMinutes: 2,
    cookMinutes: 6,
    servings: 1,
    difficulty: 'Easy',
    tags: ['quick', 'microwave', 'spinach', 'beans', 'no-chopping', 'use-up'],
    equipment: ['Microwave', 'Bowl'],
    ingredients: [
      { name: 'Spinach', amount: '2', unit: 'cups' },
      { name: 'Black beans', amount: '0.75', unit: 'cup' },
      { name: 'Salt', amount: '1', unit: 'pinch' },
    ],
    steps: [
      'Drain a small scoop of black beans into a microwave-safe bowl. Microwave on high about 60 seconds until hot.',
      'Pile the spinach on top and microwave another 60 to 90 seconds until the leaves wilt into the beans.',
      'Stir with a pinch of salt. Eat from the bowl, microwave only.',
    ],
  },
  {
    id: 'chloe-microwave-oats',
    title: 'Microwave savory oats',
    minutes: 6,
    prepMinutes: 1,
    cookMinutes: 5,
    servings: 1,
    difficulty: 'Easy',
    tags: ['quick', 'microwave', 'oats', 'no-chopping'],
    equipment: ['Microwave', 'Bowl'],
    ingredients: [
      { name: 'Rolled oats', amount: '0.5', unit: 'cup' },
      { name: 'Water', amount: '1', unit: 'cup' },
      { name: 'Salt', amount: '1', unit: 'pinch' },
    ],
    steps: [
      'Stir the oats, water, and a pinch of salt in a microwave-safe bowl.',
      'Microwave on high about 2 minutes, stir, then another 1 to 2 minutes until thick and steamy.',
      'Let it sit 30 seconds so it finishes thickening, then eat.',
    ],
  },
  {
    id: 'chloe-bean-tacos',
    title: 'Crispy black bean tacos',
    minutes: 10,
    prepMinutes: 4,
    cookMinutes: 6,
    servings: 1,
    difficulty: 'Easy',
    tags: ['quick', 'beans', 'tortilla', 'one-pan'],
    ingredients: [
      { name: 'Black beans', amount: '1', unit: 'cup' },
      { name: 'Tortilla', amount: '2', unit: 'pcs' },
      { name: 'Salt', amount: '1', unit: 'pinch' },
      { name: 'Oil', amount: '1', unit: 'tsp' },
    ],
    steps: [
      'Drain the beans and put about half a cup in a bowl. Mash them with a fork and a pinch of salt. Leave them a little chunky.',
      'Spread the mash onto two tortillas, fold them, and crisp both sides in a lightly oiled skillet over medium heat until the tortilla is golden, about 2 minutes a side.',
      'Eat hot. Add salsa or hot sauce if you have it, no cheese needed.',
    ],
  },
  {
    id: 'chloe-beans-on-toast',
    title: 'Black beans on toast',
    minutes: 10,
    prepMinutes: 3,
    cookMinutes: 7,
    servings: 1,
    difficulty: 'Easy',
    tags: ['quick', 'beans', 'toast', 'one-pan'],
    ingredients: [
      { name: 'Black beans', amount: '1', unit: 'cup' },
      { name: 'Bread', amount: '2', unit: 'slices' },
      { name: 'Tomato', amount: '2', unit: 'tbsp' },
      { name: 'Salt', amount: '1', unit: 'pinch' },
    ],
    steps: [
      'Warm the black beans in a small pan with a few spoonfuls of tomato and a pinch of salt until steaming, about 5 minutes.',
      'Toast the bread, pile the beans on top, and eat while it’s hot.',
    ],
  },
  {
    id: 'chloe-eggs-toast',
    title: 'Scrambled eggs on toast',
    minutes: 10,
    prepMinutes: 3,
    cookMinutes: 7,
    servings: 1,
    difficulty: 'Easy',
    tags: ['quick', 'eggs', 'toast', 'one-pan'],
    ingredients: [
      { name: 'Eggs', amount: '2', unit: 'pcs' },
      { name: 'Bread', amount: '2', unit: 'slices' },
      { name: 'Butter', amount: '1', unit: 'tsp' },
      { name: 'Salt', amount: '1', unit: 'pinch' },
    ],
    steps: [
      'Put the bread in the toaster, then crack two eggs into a bowl and beat them with a pinch of salt.',
      'Melt a little butter in a small pan over medium-low heat. Pour in the eggs and stir gently until they look softly set, about 2 to 3 minutes.',
      'Butter the toast, spoon the eggs on top, and eat while it’s hot.',
    ],
  },
  {
    id: 'chloe-hummus-wrap',
    title: 'Hummus and cucumber wrap',
    minutes: 5,
    prepMinutes: 5,
    cookMinutes: 0,
    servings: 1,
    difficulty: 'Easy',
    tags: ['quick', 'no-cook', 'wrap'],
    ingredients: [
      { name: 'Tortilla', amount: '1', unit: 'pcs' },
      { name: 'Hummus', amount: '3', unit: 'tbsp' },
      { name: 'Cucumber', amount: '0.25', unit: 'pcs' },
    ],
    steps: [
      'Warm the tortilla for 10 seconds if you like, then spread hummus over it.',
      'Add thin cucumber slices, roll it up, and cut in half.',
    ],
  },
  {
    id: 'chloe-egg-fried-rice-solo',
    title: 'Egg fried rice',
    minutes: 20,
    prepMinutes: 5,
    cookMinutes: 15,
    servings: 2,
    difficulty: 'Easy',
    tags: ['quick', 'rice', 'eggs'],
    ingredients: [
      { name: 'Cooked rice', amount: '2', unit: 'cups' },
      { name: 'Eggs', amount: '2', unit: 'pcs' },
      { name: 'Oil', amount: '1', unit: 'tbsp' },
      { name: 'Spring onion', amount: '2', unit: 'pcs' },
    ],
    steps: [
      'Heat the oil in a wide pan over medium-high heat. Scramble the eggs until just set, then push them aside.',
      'Add the cold cooked rice and stir-fry 3 to 4 minutes until hot. Toss with the eggs and sliced spring onion.',
    ],
  },
];
