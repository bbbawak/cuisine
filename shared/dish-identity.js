// Dish identity for search. A shared word, a shared ingredient, or a near spelling of a
// different known dish is not the dish that was asked for.
import { dishRecords, matchCountry, cuisinePlace } from './world.js';
import { stemWord } from './word-stem.js';
import { explicitSimplified, requestedVersionMiss, versionClaim } from './dish-version.js';

const SATISFIES = new Set(['exact', 'alias', 'variant', 'regional']);
const STOP = new Set(['with', 'and', 'style', 'home', 'the', 'a']);
const PROTEIN = new Set(['shrimp', 'prawn', 'prawns', 'chicken', 'beef', 'pork', 'fish', 'tofu', 'lamb', 'vegetable', 'vegetables', 'egg', 'eggs', 'goat', 'meat', 'mutton', 'duck', 'crab', 'sausage', 'seafood', 'turkey', 'bacon', 'ham', 'salmon', 'tuna', 'oxtail', 'mushroom', 'mushrooms', 'bean', 'beans', 'lentil', 'chickpea', 'cheese', 'veggie', 'plantain', 'plantains']);
const METHOD = new Set(['fried', 'baked', 'grilled', 'roasted', 'steamed', 'boiled', 'braised', 'stir', 'oven']);

// Dish and alias names are folded on every search, so each distinct text is folded once and remembered.
const folded = new Map();
export function foldIdentity(value) {
  const text = String(value || '');
  let result = folded.get(text);
  if (result === undefined) {
    result = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (folded.size > 50000) folded.clear();
    folded.set(text, result);
  }
  return result;
}

const stem = stemWord;

let names = null;
function dishNames() {
  if (names) return names;
  names = new Set();
  for (const dish of dishRecords()) {
    names.add(foldIdentity(dish.name));
    for (const alias of dish.aliases || []) names.add(foldIdentity(alias));
  }
  return names;
}

export function exactDishes(query) {
  const needle = foldIdentity(query);
  if (!needle || needle.length < 3) return [];
  return dishRecords().filter((dish) => foldIdentity(dish.name) === needle || (dish.aliases || []).some((alias) => foldIdentity(alias) === needle));
}

// A known dish is never "corrected" into a different known dish.
export function isExactDishName(value) {
  return dishNames().has(foldIdentity(value));
}

function placeWord(word) {
  return Boolean(matchCountry(word) || cuisinePlace(word));
}

function simplified(recipe, namesForDish, title) {
  if (recipe?.adaptation === true || recipe?.simplified === true) return true;
  if (/inspired by|two-ingredient/i.test(title)) return true;
  // A stored recipe whose title is the dish stays that dish. "Simplified" in its description is a label, not a different plate.
  return /simplified/i.test(`${title} ${recipe?.description || ''}`) && !namesForDish.some((name) => title === name);
}

function differentExactDish(needle, title) {
  const owners = exactDishes(title);
  if (!owners.length) return false;
  const asked = exactDishes(needle);
  const askedName = asked[0] ? foldIdentity(asked[0].name) : needle;
  return owners.some((dish) => foldIdentity(dish.name) !== askedName);
}

// A generated title may lead with a place or protein, or gloss the dish after a dash.
// A method word in the title itself, or a different known dish, still does not count.
export function generatedTitleFits(query, title) {
  const needle = foldIdentity(query);
  const full = foldIdentity(title);
  if (!needle || !full || differentExactDish(needle, full)) return false;
  const wanted = needle.split(' ').filter((word) => word.length > 2 && !STOP.has(word)).map(stem);
  const head = foldIdentity(String(title).split(/\s*[—–:]\s*/)[0]);
  const tokens = head.split(' ').filter(Boolean);
  const stems = tokens.map(stem);
  if (!wanted.length || !wanted.every((word) => stems.includes(word))) return false;
  const extra = tokens.filter((word) => !wanted.includes(stem(word)));
  return !extra.some((word) => METHOD.has(word) && !wanted.includes(word));
}

function matchKind(query, recipe) {
  const needle = foldIdentity(query);
  const title = foldIdentity(recipe?.title);
  if (!needle || !title) return 'none';
  const dishes = exactDishes(needle);
  const dish = dishes[0];
  const namesForDish = dish ? [foldIdentity(dish.name), ...(dish.aliases || []).map((alias) => foldIdentity(alias))] : [needle];
  const aliases = (recipe?.aliases || []).map((alias) => foldIdentity(alias));
  // "Senegalese Thiéboudienne" is that dish. A simplified note in the description does not make it a different plate.
  const phraseFirst = namesForDish.find((name) => name && (title === name || title.startsWith(`${name} `) || title.endsWith(` ${name}`) || title.includes(` ${name} `)));
  if (phraseFirst) {
    const placeRest = title.replace(phraseFirst, ' ').split(' ').filter(Boolean);
    if (placeRest.length && placeRest.every((word) => placeWord(word) || STOP.has(word))) return 'regional';
  }
  if (simplified(recipe, namesForDish, title) && namesForDish.some((name) => name === needle || title.includes(name))) return 'adaptation';
  if (title === needle || aliases.includes(needle) || namesForDish.some((name) => title === name)) return namesForDish.includes(needle) || title === needle ? 'exact' : 'alias';
  const owner = dishRecords().find((item) => foldIdentity(item.name) === title || (item.aliases || []).some((alias) => foldIdentity(alias) === title));
  if (owner && (!dish || foldIdentity(owner.name) !== foldIdentity(dish.name))) {
    const ownerName = foldIdentity(owner.name);
    const dishName = dish ? foldIdentity(dish.name) : needle;
    const shares = ownerName === dishName || ownerName.startsWith(`${dishName} `) || ownerName.endsWith(` ${dishName}`) || ownerName.includes(` ${dishName} `) || dishName.startsWith(`${ownerName} `) || dishName.endsWith(` ${ownerName}`) || dishName.includes(` ${ownerName} `);
    if (shares) return 'related';
  }
  const phrase = namesForDish.find((name) => name && (title === name || title.startsWith(`${name} `) || title.endsWith(` ${name}`) || title.includes(` ${name} `)));
  if (!phrase) {
    const titleStems = title.split(' ').map(stem);
    const wantedStems = (dish ? foldIdentity(dish.name) : needle).split(' ').filter((word) => word.length > 2).map(stem);
    if (wantedStems.length && wantedStems.every((word) => titleStems.includes(word))) return 'related';
    const text = foldIdentity([recipe?.description, ...(recipe?.ingredients || []).map((item) => item?.name || item)].join(' '));
    const wanted = needle.split(' ').filter((word) => word.length > 2).map(stem);
    if (wanted.length && wanted.every((word) => text.split(' ').map(stem).includes(word))) return 'mention';
    return 'none';
  }
  const rest = title.replace(phrase, ' ').split(' ').filter(Boolean);
  if (rest.some((word) => METHOD.has(word) && !phrase.split(' ').includes(word))) return 'related';
  if (rest.every((word) => STOP.has(word) || PROTEIN.has(stem(word)) || PROTEIN.has(word))) return 'variant';
  if (rest.every((word) => placeWord(word) || STOP.has(word))) return 'regional';
  // "Vietnamese Chicken Pho": a place and a protein around the dish name are still that dish.
  if (rest.every((word) => placeWord(word) || STOP.has(word) || PROTEIN.has(stem(word)) || PROTEIN.has(word))) return 'variant';
  return 'related';
}

export function recipeMatchKind(query, recipe) {
  const kind = matchKind(query, recipe);
  if (['exact', 'alias', 'variant', 'regional'].includes(kind) && requestedVersionMiss(query, recipe)) return 'adaptation';
  const claim = versionClaim(recipe);
  if (claim && explicitSimplified(recipe) && /\bsimplified\b/i.test(String(query || '')) && claim.names.some((name) => String(query || '').toLowerCase().includes(name))) return 'exact';
  return kind;
}

function choicesFor(dish, recipes) {
  const versions = (dish.versions || []).map((version) => {
    if (version && typeof version === 'object') return { name: version.name, label: version.label || version.name, query: version.name, kind: 'dish' };
    return { name: String(version), label: String(version), query: String(version), kind: 'dish' };
  });
  const seen = new Set(versions.map((item) => foldIdentity(item.query)));
  for (const recipe of recipes) {
    const kind = recipeMatchKind(dish.name, recipe);
    if (kind !== 'related' && kind !== 'mention') continue;
    const label = recipe.title;
    if (!label || seen.has(foldIdentity(label))) continue;
    seen.add(foldIdentity(label));
    versions.push({ name: label, label, query: label, kind: 'dish' });
    if (versions.length >= 6) break;
  }
  return versions;
}

// ready: a saved recipe may answer. resolving: the dish is known and has no complete recipe.
// needs_clarification: the name covers more than one dish. unscoped: not a known dish name.
export function classifyQuery(query, recipes = []) {
  // "Egg tart recipe" names the dish Egg tart; a trailing "recipe" is not part of the name.
  const dishes = exactDishes(query).length ? exactDishes(query) : exactDishes(String(query || '').replace(/\s+recipes?\s*$/i, ''));
  if (!dishes.length) return { status: 'unscoped', dishes: [], recipes: [], clarifications: [] };
  if (dishes.length > 1 || dishes.some((dish) => dish.broad)) {
    const clarifications = dishes.flatMap((dish) => dish.broad ? choicesFor(dish, recipes) : [{ name: dish.name, label: dish.name, query: dish.name, kind: 'dish' }]);
    return { status: 'needs_clarification', dishes, recipes: [], clarifications, match: 'ambiguous' };
  }
  const dish = dishes[0];
  const satisfying = [];
  const adaptations = [];
  for (const recipe of recipes) {
    const kind = recipeMatchKind(query, recipe);
    if (SATISFIES.has(kind)) satisfying.push(recipe);
    else if (kind === 'adaptation') adaptations.push(recipe);
  }
  if (satisfying.length) return { status: 'ready', dishes, recipes: satisfying, adaptations, clarifications: [], match: recipeMatchKind(query, satisfying[0]), dish };
  return { status: 'resolving', dishes, recipes: [], adaptations, clarifications: [], match: 'missing', dish };
}

function separateRelated(query, recipes = []) {
  const seen = new Set();
  const related = [];
  for (const recipe of recipes) {
    const id = recipe?.id || recipe?.title;
    if (!id || seen.has(id) || recipeMatchKind(query, recipe) !== 'related') continue;
    seen.add(id);
    related.push(recipe);
  }
  return related;
}

export function guardRecipes(query, recipes = [], related = []) {
  const plan = classifyQuery(query, recipes);
  if (plan.status === 'unscoped') return null;
  const keptRelated = separateRelated(query, [...related, ...recipes]);
  if (plan.status === 'needs_clarification') {
    return { recipes: [], related: keptRelated, adaptations: [], clarifications: plan.clarifications };
  }
  return {
    recipes: plan.recipes,
    adaptations: plan.adaptations || [],
    clarifications: null,
    related: keptRelated,
  };
}

export function guardSearchResult(query, result) {
  if (!result) return result;
  const guarded = guardRecipes(query, result.recipes || [], result.related || []);
  if (!guarded) return result;
  if (guarded.clarifications) {
    return {
      ...result,
      recipes: [],
      total: 0,
      hasMore: false,
      clarifications: [...(result.clarifications || []), ...guarded.clarifications].filter((choice, index, list) => list.findIndex((item) => `${item.kind || ''}:${item.name}` === `${choice.kind || ''}:${choice.name}`) === index),
      related: guarded.related,
      adaptations: [],
    };
  }
  return {
    ...result,
    recipes: guarded.recipes,
    total: guarded.recipes.length < (result.recipes || []).length ? guarded.recipes.length : (typeof result.total === 'number' ? result.total : guarded.recipes.length),
    hasMore: guarded.recipes.length < (result.recipes || []).length ? false : result.hasMore,
    related: guarded.related,
    // A simplified version found by an earlier step stays offered, labelled, beside the ones found here.
    adaptations: [...guarded.adaptations, ...(result.adaptations || []).filter((recipe) => !guarded.adaptations.some((item) => item.id === recipe.id) && !guarded.recipes.some((item) => item.id === recipe.id))],
  };
}
