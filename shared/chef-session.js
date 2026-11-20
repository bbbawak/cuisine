// Session cooking plans for Cuisine Chef — work even when the catalog has no match.
// The plan stays in conversation until the cook saves it.

import { cuisinePlace } from './world.js';
import { isChefNameOnly, mealForHour } from './chef-voice.js';
import { QUICK_MINUTES } from './cooking-intent.js';
import { pantryReadiness } from './pantry-match.js';

function fold(text) {
  return String(text || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim();
}

function unique(list) {
  const seen = new Set();
  const out = [];
  for (const item of list || []) {
    const key = fold(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(String(item).trim());
  }
  return out;
}

/**
 * A cooking plan the AI Chef builds in conversation, from a catalog recipe or from named foods.
 * @typedef {{ id: string, title: string, why: string, source: string, sourceLabel: string, meal: string,
 *   minutes: number | null, servings: number, cuisine: string, recipeId?: string, noOven?: boolean,
 *   foods: string[], excluded: string[], ingredients: any[], steps: { id: string, text: string, minutes?: number | null }[],
 *   stepIndex: number, constraints: Record<string, any> } & Record<string, any>} CookingPlan
 */

/**
 * Build a conversational cooking plan from foods + constraints (catalog optional).
 * @param {{ foods?: string[], constraints?: Record<string, any>, catalogRecipes?: any[] }} [options]
 * @returns {CookingPlan}
 */
export function improviseCookingPlan({ foods = [], constraints = {}, catalogRecipes = [] } = {}) {
  const have = unique(foods).filter((food) => !isChefNameOnly(food) && !/^(?:hey|hi|hello|chloe|chlo|cloe|chef)$/i.test(fold(food)));
  const minutes = constraints.minutes || (constraints.mood === 'quick' ? QUICK_MINUTES : null) || 35;
  const noOven = (constraints.gearMissing || []).includes('oven') || constraints.noOven;
  const country = constraints.countryName || '';
  const meal = constraints.meal || mealForHour();
  const excluded = unique(constraints.excluded || []);

  // Prefer a catalog hit only when it truly fits; otherwise invent a session plan.
  const catalogHit = (catalogRecipes || []).find((recipe) => {
    if (!recipe?.title || !(recipe.steps || []).length) return false;
    if (noOven && /\b(?:oven|bake|roast|broil)\b/i.test([recipe.title, ...(recipe.steps || []).map((s) => (typeof s === 'string' ? s : s?.text || ''))].join(' '))) return false;
    if (minutes && recipe.minutes && recipe.minutes > minutes + 10) return false;
    if (excluded.some((food) => (recipe.ingredients || []).some((item) => fold(item?.name || item).includes(fold(food))))) return false;
    if (country && !fold(recipe.cuisine || '').includes(fold(country).slice(0, 5))) return false;
    if (have.length && !have.some((food) => (recipe.ingredients || []).some((item) => fold(item?.name || item).includes(fold(food))))) return false;
    return true;
  });

  if (catalogHit) {
    return planFromRecipe(catalogHit, { servings: constraints.servings || catalogHit.servings || 2, source: 'catalog' });
  }

  const protein = have.find((f) => /\b(?:chicken|beef|pork|fish|shrimp|tofu|egg|eggs|turkey|lamb)\b/i.test(f)) || '';
  const starch = have.find((f) => /\b(?:rice|pasta|noodle|potato|bread|tortilla|fufu|plantain)\b/i.test(f)) || '';
  const cookedRice = have.some((f) => /cooked rice|leftover rice/i.test(f)) || (starch && /rice/i.test(starch) && /cooked/i.test(have.join(' ')));

  let title = 'Skillet supper';
  let why = 'A stovetop meal that respects what you named.';
  const ingredients = [];
  const steps = [];

  if (protein && /chicken/i.test(protein) && (starch || cookedRice) && noOven) {
    title = cookedRice || /rice/i.test(starch) ? 'Ginger-garlic skillet chicken with rice' : `Skillet ${protein} supper`;
    why = noOven
      ? 'You asked for something quick with no oven — a skillet keeps dinner moving while the rice is already handled.'
      : 'Chicken and rice cook well together on the stove.';
    ingredients.push(
      { name: 'chicken', amount: '500', unit: 'g', form: 'thighs or breasts' },
      { name: cookedRice ? 'cooked rice' : 'rice', amount: cookedRice ? '2' : '1', unit: 'cup', form: cookedRice ? 'cooked' : 'uncooked' },
      { name: 'garlic', amount: '3', unit: 'clove' },
      { name: 'fresh ginger', amount: '1', unit: 'tbsp' },
      { name: 'oil', amount: '2', unit: 'tbsp' },
      { name: 'salt', amount: '1', unit: 'tsp' },
      { name: 'water or broth', amount: '60', unit: 'ml' },
    );
    steps.push(
      { text: 'Pat the chicken dry and cut into bite-size pieces. Season with salt.', minutes: 5 },
      { text: 'Warm the oil in a skillet over medium-high heat. Add the chicken in one layer and cook until the underside is golden, about 4 minutes, then turn and cook until opaque in the center (74°C / 165°F).', minutes: 10 },
      { text: 'Push the chicken aside. Soften the garlic and ginger for 30–45 seconds until fragrant, then stir everything together with the water or broth. Simmer 1–2 minutes until the pan smells savory and the liquid reduces slightly.', minutes: 3 },
      { text: cookedRice
        ? 'Warm the cooked rice in the pan or a separate pot until steaming hot. Taste and adjust salt. Serve the chicken over the rice.'
        : 'Meanwhile cook the rice according to the package until tender. Serve the chicken over the rice.', minutes: cookedRice ? 3 : 18 },
    );
  } else if (protein && /chicken/i.test(protein) && noOven) {
    title = 'Quick skillet chicken';
    why = 'Stovetop only, ready fast — matches no-oven and a short window.';
    ingredients.push(
      { name: 'chicken', amount: '500', unit: 'g' },
      { name: 'oil', amount: '2', unit: 'tbsp' },
      { name: 'onion', amount: '1', unit: 'piece' },
      { name: 'garlic', amount: '2', unit: 'clove' },
      { name: 'salt', amount: '1', unit: 'tsp' },
      { name: 'pepper', amount: '0.5', unit: 'tsp' },
    );
    steps.push(
      { text: 'Cut the chicken into even pieces and season with salt and pepper.', minutes: 5 },
      { text: 'Heat oil in a skillet over medium-high. Soften the onion 3–4 minutes, then add garlic for 30 seconds.', minutes: 5 },
      { text: 'Add the chicken and cook, turning, until browned and the thickest piece reads 74°C / 165°F.', minutes: 12 },
    );
  } else if (country && /cameroon/i.test(country)) {
    title = 'Quick Cameroonian-style tomato chicken';
    why = `${country} direction with a shorter stovetop method${noOven ? ' and no oven' : ''}.`;
    ingredients.push(
      { name: 'chicken', amount: '500', unit: 'g' },
      { name: 'tomato', amount: '3', unit: 'piece' },
      { name: 'onion', amount: '1', unit: 'piece' },
      { name: 'garlic', amount: '3', unit: 'clove' },
      { name: 'oil', amount: '3', unit: 'tbsp' },
      { name: 'salt', amount: '1', unit: 'tsp' },
    );
    steps.push(
      { text: 'Chop the onion, garlic, and tomatoes. Cut the chicken into pieces and season with salt.', minutes: 8 },
      { text: 'Heat the oil in a pot over medium. Soften the onion 4 minutes, then garlic 30 seconds.', minutes: 5 },
      { text: 'Add the chicken and brown lightly. Stir in the tomatoes with a splash of water. Cover and simmer until the chicken is cooked through (74°C / 165°F) and the sauce thickens.', minutes: 20 },
    );
  } else {
    title = have.length ? `${have[0]} skillet supper` : `${meal} in a skillet`;
    why = 'A flexible stovetop plan from what you said — not a catalog recipe.';
    for (const food of have.slice(0, 6)) ingredients.push({ name: food, amount: '1', unit: 'portion' });
    if (!ingredients.some((i) => /oil|salt/i.test(i.name))) {
      ingredients.push({ name: 'oil', amount: '2', unit: 'tbsp' }, { name: 'salt', amount: '1', unit: 'tsp' });
    }
    steps.push(
      { text: `Prep what you have (${have.slice(0, 4).join(', ') || 'your foods'}). Keep pieces even so they cook at the same pace.`, minutes: 8 },
      { text: 'Heat a little oil in a skillet or pot over medium. Cook the firmer foods first, then softer ones, until everything is hot and seasoned to taste.', minutes: Math.min(20, minutes) },
      { text: 'Taste for salt. Serve when the main protein (if any) is cooked through and the pan smells done.', minutes: 2 },
    );
  }

  // Drop excluded foods from the plan.
  const filteredIngredients = ingredients.filter((item) => !excluded.some((food) => fold(item.name).includes(fold(food))));
  const totalMinutes = steps.reduce((sum, step) => sum + (Number(step.minutes) || 0), 0);

  return {
    id: `session-${Date.now().toString(36)}`,
    title,
    why,
    source: 'conversation',
    sourceLabel: 'Conversation plan — not kitchen-tested',
    meal,
    minutes: totalMinutes || minutes,
    servings: Number(constraints.servings) || 2,
    cuisine: country || '',
    noOven: Boolean(noOven),
    foods: have,
    excluded,
    ingredients: filteredIngredients,
    steps: steps.map((step, index) => ({ id: `s${index + 1}`, ...step })),
    stepIndex: 0,
    constraints: { ...constraints, minutes, meal },
  };
}

/**
 * @param {any} recipe
 * @param {{ servings?: number | null, source?: string }} [options]
 * @returns {CookingPlan}
 */
export function planFromRecipe(recipe, { servings = null, source = 'catalog' } = {}) {
  const size = Number(servings) || Number(recipe.servings) || 2;
  return {
    id: recipe.id || `session-${Date.now().toString(36)}`,
    title: recipe.title,
    why: recipe.cuisine ? `From your Cuisine catalog (${recipe.cuisine}).` : 'From your Cuisine catalog.',
    source,
    sourceLabel: source === 'catalog' ? 'Cuisine catalog recipe' : 'Conversation plan',
    meal: (recipe.meals || [])[0] || mealForHour(),
    minutes: recipe.minutes || null,
    servings: size,
    cuisine: recipe.cuisine || '',
    recipeId: recipe.id || '',
    foods: [],
    excluded: [],
    ingredients: (recipe.ingredients || []).map((item) => ({ ...item })),
    steps: (recipe.steps || []).map((step, index) => ({
      id: `s${index + 1}`,
      text: typeof step === 'string' ? step : step?.text || '',
      minutes: typeof step === 'object' ? step.minutes : null,
    })),
    stepIndex: 0,
    constraints: {},
  };
}

export function scalePlanServings(plan, servings) {
  const next = Number(servings);
  if (!plan || !next || next < 1 || next > 24) return plan;
  const from = Number(plan.servings) || 2;
  const factor = next / from;
  return {
    ...plan,
    servings: next,
    ingredients: (plan.ingredients || []).map((item) => {
      const amount = Number(item.amount);
      if (!Number.isFinite(amount)) return item;
      const scaled = Math.round(amount * factor * 100) / 100;
      return { ...item, amount: String(scaled) };
    }),
  };
}

export function applyPlanSubstitution(plan, { from, to } = {}) {
  if (!plan || !from || !to) return plan;
  const next = {
    ...plan,
    ingredients: (plan.ingredients || []).map((item) => (
      fold(item.name).includes(fold(from)) ? { ...item, name: to, note: `substituted for ${item.name}` } : item
    )),
    steps: (plan.steps || []).map((step) => ({
      ...step,
      text: String(step.text || '').replace(new RegExp(from, 'ig'), to),
    })),
    substitutions: [...(plan.substitutions || []), { from, to }],
  };
  return next;
}

export function describePantryAgainstPlan(plan, inventory = []) {
  if (!plan) return { line: 'Pick a meal first, then I can check your pantry.', review: null };
  const recipe = {
    title: plan.title,
    servings: plan.servings,
    ingredients: plan.ingredients || [],
  };
  const review = pantryReadiness(recipe, inventory, { servings: plan.servings, assumeStaples: true });
  const enough = (review.lines || []).filter((line) => line.state === 'available').map((line) => line.name);
  const missing = (review.lines || []).filter((line) => line.state === 'missing');
  const unknown = (review.lines || []).filter((line) => line.state === 'unknown');
  const bits = [];
  bits.push(`For ${plan.servings} serving${plan.servings === 1 ? '' : 's'} of ${plan.title}:`);
  if (enough.length) bits.push(`You have enough ${enough.slice(0, 4).join(', ')}.`);
  if (missing.length) bits.push(`Still need: ${missing.map((line) => line.text.replace(/^[^:]+:\s*/, '')).join('; ')}.`);
  if (unknown.length) bits.push(`Check quantity: ${unknown.map((line) => line.name).join(', ')}.`);
  if (!missing.length && !unknown.length) bits.push('You’re covered for the staples I’m assuming (oil, salt, water).');
  bits.push('Want me to add the missing items to groceries, or start prep?');
  return { line: bits.join(' '), review, missing, unknown, enough };
}

/**
 * @param {any} review
 * @returns {{ name: string, amount: string, unit: string }[]}
 */
export function missingGroceryItems(review) {
  return (review?.lines || [])
    .filter((line) => line.state === 'missing')
    .map((line) => ({
      name: line.name,
      amount: line.amount == null ? '' : String(line.amount),
      unit: line.unit || '',
    }));
}

export function currentStepLine(plan) {
  if (!plan?.steps?.length) return 'There is no step list yet — say walk me through it after we pick a meal.';
  const index = Math.max(0, Math.min(plan.stepIndex || 0, plan.steps.length - 1));
  const step = plan.steps[index];
  return `Step ${index + 1} of ${plan.steps.length}: ${step.text}${step.minutes ? ` (about ${step.minutes} min)` : ''}`;
}

export function advancePlanStep(plan, direction = 'next') {
  if (!plan?.steps?.length) return plan;
  const delta = direction === 'back' ? -1 : 1;
  const next = Math.max(0, Math.min(plan.steps.length - 1, (plan.stepIndex || 0) + delta));
  return { ...plan, stepIndex: next };
}

export function parseHaveFoods(text) {
  const raw = String(text || '');
  const have = raw.match(/\b(?:i have|i've got|ive got|we have)\s+(.+?)(?:[.!?]|$)/i);
  if (!have) return [];
  return unique(have[1].split(/,| and |&/i).map((part) => part.replace(/\bno oven\b/ig, '').trim()).filter(Boolean));
}

export function wantsPantryCheck(text) {
  return /\b(?:check (?:my )?pantry|do i have(?: enough)?|what (?:do )?i (?:still )?need|enough for)\b/i.test(text);
}

export function wantsGroceryAdd(text) {
  return /\b(?:add (?:the )?missing|put .+ on (?:my )?(?:list|groceries)|add .+ to (?:my )?(?:list|groceries)|shopping list)\b/i.test(text);
}

export function wantsGuide(text) {
  return /\b(?:walk me through|start (?:prep|cooking)|guide me|let'?s (?:cook|prep)|start cook(?:ing)?)\b/i.test(text);
}

export function wantsSavePlan(text) {
  return /\b(?:save (?:this|the) (?:version|plan|recipe)|save (?:it|this))\b/i.test(text);
}

export function parseServingsAsk(text) {
  const hit = String(text || '').match(/\b(?:for|serves?|make it for)\s+(\d{1,2}|two|three|four|five|six)\b/i);
  if (!hit) return null;
  const words = { two: 2, three: 3, four: 4, five: 5, six: 6 };
  return Number(hit[1]) || words[hit[1].toLowerCase()] || null;
}

export function parseThighsSub(text) {
  if (/\b(?:thighs?|use thighs?)\b/i.test(text) && /\b(?:chicken|instead|can i)\b/i.test(text)) {
    return { from: 'chicken', to: 'chicken thighs' };
  }
  return null;
}

export function retailerSearchUrl(store, query, zip = '') {
  const q = encodeURIComponent(String(query || '').trim());
  const z = encodeURIComponent(String(zip || '').trim());
  const key = fold(store);
  if (key.includes('publix') || key.includes('instacart')) {
    return `https://www.instacart.com/store/publix/s?k=${q}${z ? `&zipcode=${z}` : ''}`;
  }
  if (key.includes('kroger')) {
    return `https://www.kroger.com/search?query=${q}${z ? `&searchType=products&fulfillment=all` : ''}`;
  }
  if (key.includes('walmart')) {
    return `https://www.walmart.com/search?q=${q}`;
  }
  if (key.includes('doordash')) {
    return `https://www.doordash.com/search/store/${q}${z ? `?cursor=&pickup=false` : ''}`;
  }
  return `https://www.google.com/search?q=${encodeURIComponent(`${store} ${query} ${zip}`.trim())}`;
}

export function detectRetailer(text) {
  const t = fold(text);
  if (/\bpublix\b|\binstacart\b/.test(t)) return 'Publix';
  if (/\bkroger\b/.test(t)) return 'Kroger';
  if (/\bwalmart\b/.test(t)) return 'Walmart';
  if (/\bdoordash\b/.test(t)) return 'DoorDash';
  return '';
}

export function extractZip(text) {
  const hit = String(text || '').match(/\b(\d{5})(?:-\d{4})?\b/);
  return hit ? hit[1] : '';
}

export function recommendLine(plan) {
  if (!plan) return 'Tell me what you have, how much time, or a cuisine — I’ll pick something.';
  const gear = plan.noOven ? ' No oven needed.' : '';
  const time = plan.minutes ? ` About ${plan.minutes} minutes.` : '';
  return `I’d make ${plan.title}.${time}${gear} ${plan.why} ${plan.source === 'conversation' ? 'This is a conversation plan, not a kitchen-tested catalog recipe.' : ''} Want me to check your pantry, set servings, or walk you through it?`;
}
