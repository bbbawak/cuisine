// Culinary Accuracy Engine — flags, never silent production rewrites.
// Dish profiles hold defining ingredients and quantity bands for review, not averaged "consensus."

import { validateIngredientSteps } from './ingredient-step-validate.js';
import { publicationState, documentedKitchenTest } from './recipe-provenance.js';

const TBSP_ML = 14.7868;
const CUP_ML = 236.588;

function fold(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function toMl(amount, unit) {
  const n = Number(String(amount).replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return null;
  const u = String(unit || '').toLowerCase();
  if (/^(tsp|teaspoons?)$/.test(u)) return n * (TBSP_ML / 3);
  if (/^(tbsp|tablespoons?)$/.test(u)) return n * TBSP_ML;
  if (/^(cup|cups|c)$/.test(u)) return n * CUP_ML;
  if (/^(ml|millilit)/.test(u)) return n;
  if (/^(l|litres?|liters?)$/.test(u)) return n * 1000;
  return null;
}

function toGrams(amount, unit) {
  const n = Number(String(amount).replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return null;
  const u = String(unit || '').toLowerCase();
  if (/^(g|grams?)$/.test(u)) return n;
  if (/^(kg|kilograms?)$/.test(u)) return n * 1000;
  if (/^(oz|ounces?)$/.test(u)) return n * 28.3495;
  if (/^(lb|lbs|pounds?)$/.test(u)) return n * 453.592;
  return null;
}

function findIngredient(recipe, pattern) {
  return (recipe.ingredients || []).find((item) => pattern.test(fold(item.name)));
}

/** Liquid taxonomy — these are not interchangeable. */
export const LIQUID_KINDS = {
  reserved_cooking_liquid: /\b(reserved|cooking liquid|from the (?:meat|fish|bones)|meat (?:cooking )?liquid)\b/i,
  unsalted_broth: /\bunsalted (?:stock|broth)\b/i,
  stock_or_broth: /^(?:stock|broth|chicken stock|beef stock|vegetable stock|fish stock)\b/i,
  seasoning_cube: /\b(seasoning cube|stock cube|bouillon cube|maggi)\b/i,
  stockfish: /\bstockfish\b/i,
  plain_water: /^(?:water|cold water|hot water|warm water)$/i,
  palm_oil: /\bpalm oil\b/i,
};

export function classifyLiquid(name = '', note = '') {
  const text = `${name} ${note}`;
  if (LIQUID_KINDS.stockfish.test(text)) return 'stockfish';
  if (LIQUID_KINDS.seasoning_cube.test(text)) return 'seasoning_cube';
  if (LIQUID_KINDS.reserved_cooking_liquid.test(text)) return 'reserved_cooking_liquid';
  if (LIQUID_KINDS.unsalted_broth.test(text)) return 'unsalted_broth';
  if (LIQUID_KINDS.palm_oil.test(text)) return 'palm_oil';
  if (LIQUID_KINDS.plain_water.test(fold(name))) return 'plain_water';
  if (LIQUID_KINDS.stock_or_broth.test(fold(name)) || /\b(stock|broth)\b/i.test(name)) return 'generic_stock';
  return 'other';
}

/**
 * Reference bands for review. Sources disagree — bands flag outliers; they do not force a rewrite.
 * Palm oil for Eru: published home pots range from light tbsp adaptations to multi-cup batches.
 */
export const DISH_PROFILES = {
  eru: {
    id: 'eru',
    region: 'Cameroon',
    required: [/eru|okok/, /waterleaf|water leaf/],
    forbiddenSilent: [/spinach/, /\bstock\b/, /\bbroth\b/],
    optional: [/onion/, /cow ?skin|kanda/, /beef/, /crayfish/, /smoked fish/, /pepper/, /salt/, /palm oil/],
    oils: {
      name: /palm oil/,
      // Per 4 servings: light adaptation ~3 tbsp; many home pots ½–1½ cups; some batches higher.
      perServingMl: { low: 11, typicalLow: 30, typicalHigh: 90, high: 240 },
      notes: 'Afroculture Media cites ~1–1½ cups; Meals of Cameroon 2–4 cups for its batch; Recettes Africaines uses 3 tbsp in a lighter four-portion adaptation. Cuisine must label light adaptations.',
    },
    liquids: { prefer: 'waterleaf_moisture', discourageGenericStock: true },
  },
  ndole: {
    id: 'ndole',
    region: 'Cameroon',
    required: [/bitter ?leaf|ndol[eé]/i, /peanut|groundnut/],
    oils: { name: /oil/, perServingMl: { low: 5, typicalLow: 7, typicalHigh: 30, high: 60 } },
    liquids: { prefer: 'reserved_cooking_liquid', discourageGenericStock: true },
  },
  egusi: {
    id: 'egusi',
    region: 'Nigeria',
    required: [/egusi/],
    optional: [/spinach|ugu|bitterleaf|waterleaf/, /stock|broth/, /palm oil|oil/, /pepper/, /onion/],
    oils: { name: /oil|palm oil/, perServingMl: { low: 5, typicalLow: 10, typicalHigh: 40, high: 80 } },
    liquids: { prefer: 'named_broth', discourageGenericStock: false },
    substitutions: [{ from: /spinach/, note: 'Spinach is a common stand-in; traditional pots often use ugu or other greens. Label the adaptation.' }],
  },
  'egusi-cm': {
    id: 'egusi-cm',
    region: 'Cameroon',
    required: [/egusi/, /waterleaf|crayfish|palm oil/],
    liquids: { prefer: 'named_broth', discourageGenericStock: true },
  },
  jollof: {
    id: 'jollof',
    region: 'Nigeria',
    required: [/rice/, /tomato/, /pepper|onion/, /stock|broth|water/],
    liquids: { prefer: 'named_broth', discourageGenericStock: false },
  },
  koki: {
    id: 'koki',
    region: 'Cameroon',
    required: [/black.?eyed|cowpea|bean/, /palm oil/, /banana leaf/],
  },
  ekwang: {
    id: 'ekwang',
    region: 'Cameroon',
    required: [/cocoyam|ekwang|grated/],
  },
};

function profileFor(recipe) {
  const id = String(recipe.id || '').toLowerCase();
  if (DISH_PROFILES[id]) return DISH_PROFILES[id];
  const title = fold(recipe.title);
  for (const profile of Object.values(DISH_PROFILES)) {
    if (profile.id !== 'egusi-cm' && title.includes(profile.id.replace(/-/g, ' '))) return profile;
  }
  return null;
}

function finding(severity, code, detail, extra = {}) {
  return { severity, code, detail, ...extra };
}

function checkOilBand(recipe, profile, findings) {
  if (!profile?.oils) return;
  const oil = findIngredient(recipe, profile.oils.name);
  if (!oil) {
    findings.push(finding('medium', 'missing-oil', `${recipe.title || recipe.id}: expected an oil/fat matching the dish profile.`, { ingredient: 'oil' }));
    return;
  }
  const ml = toMl(oil.amount, oil.unit);
  const servings = Math.max(1, Number(recipe.servings) || 4);
  if (ml == null) return;
  const per = ml / servings;
  const band = profile.oils.perServingMl;
  if (per < band.low) {
    findings.push(finding('high', 'quantity-low', `${oil.name} looks very light for ${servings} servings (${Math.round(ml)} ml total ≈ ${Math.round(per)} ml/serving). Flag for culinary review — do not auto-raise.`, {
      ingredient: oil.name, amount: oil.amount, unit: oil.unit, perServingMl: per, band, notes: profile.oils.notes || '',
    }));
  } else if (per > band.high) {
    findings.push(finding('medium', 'quantity-high', `${oil.name} is far above typical home bands for ${servings} servings. May be a large-batch method — preserve variation, require review.`, {
      ingredient: oil.name, amount: oil.amount, unit: oil.unit, perServingMl: per, band,
    }));
  } else if (per < band.typicalLow && !(recipe.preparationStyle === 'light-adaptation' || recipe.variation === 'simplified' || /light|adaptation|simplified/i.test(`${recipe.originNote || ''} ${recipe.adaptationNote || ''} ${recipe.description || ''}`))) {
    findings.push(finding('high', 'light-unlabeled', `${oil.name} sits in a light-adaptation band but the recipe is not labeled as a light/home adaptation.`, {
      ingredient: oil.name, amount: oil.amount, unit: oil.unit, perServingMl: per, band, notes: profile.oils.notes || '',
    }));
  }
}

function checkLiquids(recipe, profile, findings) {
  for (const item of recipe.ingredients || []) {
    const kind = classifyLiquid(item.name, item.note || '');
    if (kind === 'generic_stock') {
      const explained = /reserv|unsalted|chicken|beef|vegetable|fish|from the|store-bought|does not cook/i.test(`${item.note || ''} ${item.name}`);
      if (!explained || fold(item.name) === 'stock' || fold(item.name) === 'broth') {
        findings.push(finding('high', 'generic-stock', `Ingredient “${item.name}” collapses distinct liquids (reserved cooking liquid, named broth, seasoning cube, water). Name the kind or mark optional.`, {
          ingredient: item.name, note: item.note || '',
        }));
      }
    }
  }
  if (profile?.liquids?.discourageGenericStock) {
    const method = (recipe.steps || []).map((step) => (typeof step === 'string' ? step : step?.text || '')).join('\n');
    const notes = `${recipe.originNote || ''}\n${recipe.adaptationNote || ''}\n${recipe.guidance?.map((item) => item.body).join('\n') || ''}`;
    const listsStock = (recipe.ingredients || []).some((item) => classifyLiquid(item.name, item.note || '') === 'generic_stock');
    const stockMentions = method.match(/\b(?:stock|broth)\b/gi) || [];
    const affirmsStock = stockMentions.some((word, index) => {
      const at = method.toLowerCase().indexOf(word.toLowerCase());
      const window = method.slice(Math.max(0, at - 40), at + word.length + 24);
      return !/\b(does not|don't|do not|without|no|not|never)\b[\s\S]{0,28}\b(stock|broth)\b/i.test(window)
        && !/\b(stock|broth)\b[\s\S]{0,16}\b(not|never)\b/i.test(window);
    });
    if (listsStock || (affirmsStock && !/\bdoes not start with a cup of stock\b/i.test(`${method}\n${notes}`))) {
      findings.push(finding('high', 'dish-discourages-stock', `${recipe.title || recipe.id}: this preparation typically relies on ${profile.liquids.prefer.replace(/_/g, ' ')}, not a generic cup of stock.`, {
        prefer: profile.liquids.prefer,
      }));
    }
  }
}

function checkRequired(recipe, profile, findings) {
  if (!profile?.required?.length) return;
  const names = (recipe.ingredients || []).map((item) => fold(item.name)).join(' | ');
  for (const need of profile.required) {
    if (!need.test(names) && !need.test(fold(recipe.title))) {
      findings.push(finding('high', 'missing-essential', `Missing a defining ingredient for ${profile.id}: /${need.source}/.`, { pattern: String(need) }));
    }
  }
  for (const bad of profile.forbiddenSilent || []) {
    if (bad.test(names) && !/adaptation|substitut|optional|stand-?in/i.test(`${recipe.originNote || ''} ${recipe.adaptationNote || ''} ${recipe.description || ''}`)) {
      findings.push(finding('high', 'silent-substitution', `Ingredient matching /${bad.source}/ appears without an adaptation label.`, { pattern: String(bad) }));
    }
  }
  for (const rule of profile.substitutions || []) {
    if ((recipe.ingredients || []).some((item) => rule.from.test(fold(item.name)))) {
      const labeled = /adaptation|substitut|stand-?in|instead of/i.test(`${recipe.originNote || ''} ${recipe.adaptationNote || ''} ${recipe.description || ''}`);
      if (!labeled) findings.push(finding('medium', 'unlabeled-substitution', rule.note, { pattern: String(rule.from) }));
    }
  }
}

function checkAuthenticityClaims(recipe, findings) {
  const state = publicationState(recipe);
  const text = `${recipe.description || ''} ${recipe.originNote || ''} ${recipe.imageLabel || ''}`;
  if ((state === 'ai-assisted' || recipe.source === 'generated' || recipe.aiAssisted) && /\b(kitchen-tested|authentic|chef-verified|professionally verified)\b/i.test(text)) {
    findings.push(finding('high', 'false-authority', 'AI or unverified copy claims kitchen-tested / authentic / professionally verified.'));
  }
  if (documentedKitchenTest(recipe.kitchenTest, recipe.revision) === false && /\bkitchen-tested\b/i.test(text) && !/\bnot kitchen-tested\b/i.test(text)) {
    findings.push(finding('high', 'false-kitchen-tested', 'Recipe text claims kitchen-tested without a documented cooking record.'));
  }
}

/**
 * Full accuracy pass for one recipe. Findings are for review queues — never applied as silent edits.
 */
export function assessCulinaryAccuracy(recipe = {}) {
  const findings = [];
  if (!recipe || typeof recipe !== 'object') return { ok: false, findings: [finding('high', 'empty', 'No recipe.')], profile: null, reviewRequired: true };
  const profile = profileFor(recipe);
  checkRequired(recipe, profile, findings);
  checkOilBand(recipe, profile, findings);
  checkLiquids(recipe, profile, findings);
  checkAuthenticityClaims(recipe, findings);
  for (const item of validateIngredientSteps(recipe) || []) {
    findings.push(finding(item.severity || 'medium', item.code || 'ingredient-step', item.detail || '', { from: 'ingredient-step-validate' }));
  }
  const high = findings.filter((item) => item.severity === 'high').length;
  const reviewRequired = high > 0 || findings.some((item) => ['quantity-low', 'generic-stock', 'light-unlabeled', 'dish-discourages-stock', 'missing-essential'].includes(item.code));
  return {
    ok: findings.length === 0,
    recipeId: recipe.id || '',
    title: recipe.title || '',
    profile: profile?.id || null,
    findings,
    reviewRequired,
    preparationStyle: recipe.preparationStyle || recipe.variation || '',
  };
}

/** Stage a proposed correction — never mutates the live recipe. */
export function stageCorrection(recipe, proposal, reason) {
  return {
    stagedAt: new Date().toISOString(),
    recipeId: recipe?.id || '',
    title: recipe?.title || '',
    reason,
    original: {
      ingredients: recipe?.ingredients || [],
      servings: recipe?.servings,
      originNote: recipe?.originNote || '',
      preparationStyle: recipe?.preparationStyle || '',
    },
    proposed: proposal,
    status: 'pending-review',
    approvalRequired: true,
  };
}

export function auditRecipeCollection(recipes = []) {
  const rows = [];
  let questionableIngredients = 0;
  let questionableQuantities = 0;
  let missingEssential = 0;
  let substitutions = 0;
  let reviewRequired = 0;
  let passing = 0;
  for (const recipe of recipes) {
    const result = assessCulinaryAccuracy(recipe);
    rows.push(result);
    if (result.ok) passing += 1;
    if (result.reviewRequired) reviewRequired += 1;
    if (result.findings.some((item) => ['generic-stock', 'missing-essential', 'silent-substitution', 'unlabeled-substitution', 'dish-discourages-stock'].includes(item.code))) questionableIngredients += 1;
    if (result.findings.some((item) => ['quantity-low', 'quantity-high', 'light-unlabeled'].includes(item.code))) questionableQuantities += 1;
    if (result.findings.some((item) => item.code === 'missing-essential')) missingEssential += 1;
    if (result.findings.some((item) => /substitution/i.test(item.code))) substitutions += 1;
  }
  return {
    generatedAt: new Date().toISOString(),
    total: recipes.length,
    passing,
    reviewRequired,
    questionableIngredients,
    questionableQuantities,
    missingEssential,
    suspectedSubstitutions: substitutions,
    rows,
  };
}

/** Regression fixtures used by tests — amounts are illustrative bands, not consensus averages. */
export function regressionTargets() {
  return ['eru', 'ndole', 'egusi', 'egusi-cm', 'jollof', 'koki', 'ramen', 'biryani'].map((id) => ({ id, profile: DISH_PROFILES[id] || null }));
}
