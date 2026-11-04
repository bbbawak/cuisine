import { normalizeSearch } from './search-suggestions.js';
import { classifications } from './catalog-model.js';
import { countryByCode, discover, dishKnowledge, matchCountry } from './world.js';
import { countryOf, spreadCuisines } from './cuisine.js';
import { matchesRecipeSource } from './recipe-provenance.js';
import { fitsDiet, fitsTime } from './recipe-filters.js';

export function foldSearch(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const stem = (word) => ({ tomatoes: 'tomato', potatoes: 'potato', leaves: 'leaf' }[word] || (word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word));
const words = (value) => foldSearch(value).split(' ').filter(Boolean).map(stem);
// Alternate names for the same food. They widen a match; they do not invent a recipe.
const SAME_FOOD = [['eggplant', 'aubergine'], ['cilantro', 'coriander'], ['zucchini', 'courgette'], ['shrimp', 'prawn'], ['chickpea', 'garbanzo']];
const sameFood = (token) => SAME_FOOD.find((group) => group.includes(token)) || [token];
const tokenHits = (token, text) => text.some((word) => word === token || (token.length >= 3 && word.startsWith(token))) || sameFood(token).some((name) => name !== token && text.includes(name));

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 0; i < a.length; i += 1) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j += 1) next.push(Math.min(next[j] + 1, row[j + 1] + 1, row[j] + (a[i] === b[j] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
}

// A misspelling of the whole name: "jellof" for Jollof, "egussi" for Egusi. Sharing one word
// ("chicken korma" and "Chicken Tagine") is not a misspelling.
export function nearSpelling(asked, name) {
  const a = foldSearch(asked), b = foldSearch(name);
  if (a.length < 4 || !b || a === b) return false;
  const limit = a.length >= 7 ? 2 : 1;
  if (distance(a, b) <= limit) return true;
  // "jellof" is one letter from the word "jollof" in "Jollof rice". An exact word is a different search.
  return b.split(' ').some((word) => word.length >= 5 && word !== a && distance(a, word) <= limit);
}

const REGION_WORDS = { african: 'Africa', european: 'Europe', asian: 'Asia' };

// Corrects each misspelled word against the names the catalog uses: "jellof roce" becomes "jollof rice",
// "eupropen" becomes "europe". A word already in the catalog is never changed. Returns '' when nothing changed.
export function correctQuery(query, recipes = []) {
  const typed = foldSearch(query).split(' ').filter(Boolean);
  if (!typed.length) return '';
  const vocabulary = new Set(Object.keys(REGION_WORDS));
  for (const recipe of recipes) {
    const labels = Object.values(classifications(recipe)).flat();
    for (const text of [recipe.title, recipe.cuisine, ...labels, ...(dishKnowledge(recipe.id)?.names || []), ...(recipe.aliases || []), ...(recipe.ingredients || []).map((item) => item.name)]) {
      for (const word of foldSearch(text).split(' ')) if (word.length >= 3) vocabulary.add(word);
    }
  }
  const words = [...vocabulary];
  let changed = false;
  const fixed = typed.map((word) => {
    if (word.length < 4 || vocabulary.has(word) || vocabulary.has(stem(word)) || words.some((known) => known.startsWith(word))) return word;
    const limit = word.length >= 7 ? 2 : 1;
    let best = '', bestDistance = Infinity;
    for (const known of words) {
      if (Math.abs(known.length - word.length) > limit) continue;
      const d = distance(word, known);
      if (d < bestDistance || (d === bestDistance && known < best)) { best = known; bestDistance = d; }
    }
    if (bestDistance > limit) return word;
    changed = true;
    return best;
  });
  return changed ? fixed.join(' ') : '';
}

// Deterministic support for common cooking requests, not an unrestricted language model.
// Explicit filters win; ingredient specificity and negative terms are never discarded.
export function parseSearchIntent(options = {}) {
  const parsed = { ...options };
  let q = String(options.q || '').trim().slice(0, 120);
  const duration = q.match(/\b(?:under|within|less than|up to|in)\s+(\d{1,3})\s*(?:minutes?|mins?)\b/i);
  if (duration && Number(duration[1]) > 0) { if (!(Number(parsed.time) > 0)) parsed.time = Number(duration[1]); q = q.replace(duration[0], ' '); }
  q = q.replace(/^(?:what can (?:i|we) (?:make|cook)(?: with)?|(?:show|find|give) me(?: some)?|i (?:want|need)(?: to cook)?)\s+/i, '');
  q = q.replace(/\b(?:recipes?|dishes?|foods?|cuisines?|meals?|cooking|style)\b/gi, ' ').replace(/\b(?:with|and)\b/gi, ' ');
  // Recipes are labelled with the region ("Africa"), so "African food" searches the region.
  q = q.replace(/\b(african|european|asian)\b/gi, (word) => REGION_WORDS[word.toLowerCase()]).replace(/\s+/g, ' ').trim();
  parsed.q = q;
  return parsed;
}

// A country browse is the country itself ("Thai", "Thailand", country=TH).
// A dish that merely contains that word ("pad thai") stays a text search.
export function browseCountry(query = '', country = '') {
  if (String(country || '').trim()) return countryByCode(country) || matchCountry(country);
  if (matchCountry(query)) return matchCountry(query);
  const words = foldSearch(query).split(' ').filter(Boolean);
  if (words.length !== 1) return null;
  return matchCountry(countryOf(query));
}

// Browsing always searches written catalog records. It never generates content or calls an AI API.
export function searchCatalog(recipes, options = {}) {
  const { q = '', country = '', cuisine = '', diet = '', time = 0, difficulty = '', meal = '', source = '', ingredients = '', sort = 'relevance' } = parseSearchIntent(options);
  const query = String(q || '').trim().slice(0, 120);
  const needle = foldSearch(normalizeSearch(query));
  const found = discover({ q: query, country });
  const demonym = recipes.some((recipe) => foldSearch(recipe.cuisine) === needle) ? matchCountry(countryOf(query)) : null;
  const chosen = country ? countryByCode(country) || matchCountry(country) : found.country || demonym;
  const scope = chosen ? discover({ country: chosen.code }) : null;
  const queryIsPlace = !country && chosen && (found.country || demonym);
  const tokens = queryIsPlace ? [] : words(normalizeSearch(query));
  const available = recipes.filter((recipe) => recipe.id && recipe.ingredients?.length >= 1 && recipe.steps?.length);
  const pool = available.filter((recipe) => !country || chosen).filter((recipe) => !chosen || classifications(recipe).cuisines.some((name) => countryOf(name) === chosen.name) || classifications(recipe).countries.some((name) => foldSearch(name) === foldSearch(chosen.name) || name.toUpperCase() === chosen.code));
  const aliases = new Set(found.dishes.map((dish) => dish.recipeId).filter(Boolean));
  const filtered = pool.filter((recipe) => {
    const labels = classifications(recipe);
    if (!matchesRecipeSource(recipe, source)) return false;
    const required = String(ingredients || '').slice(0, 500).split(',').map((name) => name.trim()).filter(Boolean);
    if (!required.every((name) => words(name).length > 0 && (recipe.ingredients || []).some((item) => words(name).every((token) => words(item.name).includes(token))))) return false;
    if (cuisine && !Object.values(labels).flat().some((name) => foldSearch(name) === foldSearch(cuisine))) return false;
    if (!fitsDiet(recipe, diet)) return false;
    if (!fitsTime(recipe, time)) return false;
    if (difficulty && foldSearch(recipe.difficulty) !== foldSearch(difficulty)) return false;
    if (meal && !(recipe.meals || []).includes(meal)) return false;
    return true;
  });
  const ranked = filtered.map((recipe) => {
    const title = foldSearch(recipe.title);
    const names = [...(dishKnowledge(recipe.id)?.names || []), ...(recipe.aliases || [])];
    const labels = Object.values(classifications(recipe)).flat();
    const text = words([recipe.title, recipe.id, recipe.description, recipe.author || recipe.ownerName || '', ...labels, recipe.cuisine, countryOf(recipe.cuisine), ...(recipe.tags || []), ...(recipe.diet || []), ...(recipe.meals || []), ...names, normalizeSearch((recipe.ingredients||[]).map(item=>item.name).join(' ')), ...(recipe.equipment || []), ...(recipe.ingredients || []).map((item) => item.name)].join(' '));
    const matches = !tokens.length || aliases.has(recipe.id) || tokens.every((token) => tokenHits(token, text));
    const score = title === needle ? 0 : names.some((name) => foldSearch(name) === needle) ? 1 : title.startsWith(needle) ? 2 : tokens.length && tokens.every((token) => words(recipe.title).some((word) => word === token || word.startsWith(token))) ? 3 : aliases.has(recipe.id) ? 4 : 5;
    return { recipe, matches, score };
  }).filter((item) => item.matches).sort((a, b) => (sort === 'fastest' ? (Number(a.recipe.minutes) || Infinity) - (Number(b.recipe.minutes) || Infinity) : sort === 'alphabetical' ? 0 : a.score - b.score) || a.recipe.title.localeCompare(b.recipe.title));
  const suggestions = [];
  const names = [...new Set(available.flatMap((recipe) => [recipe.title, ...(dishKnowledge(recipe.id)?.names || []), recipe.cuisine, ...(recipe.ingredients || []).map((item) => item.name)].filter(Boolean)))];
  if (!ranked.length && needle.length >= 4 && !chosen) {
    const limit = needle.length >= 7 ? 2 : 1;
    for (const name of names.sort((a, b) => distance(needle, foldSearch(a)) - distance(needle, foldSearch(b)) || a.localeCompare(b))) {
      const near = distance(needle, foldSearch(name)) <= limit || words(name).some((word) => word.length >= 5 && tokens.some((token) => token.length >= 5 && distance(token, word) <= 1));
      if (near && !suggestions.some((item) => foldSearch(item) === foldSearch(name))) suggestions.push(name);
      if (suggestions.length === 6) break;
    }
  }
  const seenCompletions = new Set();
  const completions = needle.length < 2 ? [] : names.filter((name) => {
    const folded = foldSearch(name);
    if (!folded || folded === needle || seenCompletions.has(folded)) return false;
    const hit = folded.startsWith(needle) || words(name).some((word) => word.startsWith(needle));
    if (hit) seenCompletions.add(folded);
    return hit;
  }).sort((a, b) => a.localeCompare(b)).slice(0, 6);
  const shown = new Set(ranked.map((item) => item.recipe.id));
  const matchesWords = (recipe) => {
    const namesForRecipe = [...(dishKnowledge(recipe.id)?.names || []), ...(recipe.aliases || [])];
    const labels = Object.values(classifications(recipe)).flat();
    const text = words([recipe.title, recipe.id, recipe.description, recipe.author || recipe.ownerName || '', ...labels, recipe.cuisine, countryOf(recipe.cuisine), ...(recipe.tags || []), ...(recipe.diet || []), ...(recipe.meals || []), ...namesForRecipe, ...(recipe.equipment || []), ...(recipe.ingredients || []).map((item) => item.name)].join(' '));
    return aliases.has(recipe.id) || tokens.every((token) => tokenHits(token, text));
  };
  const extraFilter = Boolean(cuisine || diet || Number(time) > 0 || difficulty || meal || source || ingredients);
  const placeHidden = chosen && extraFilter ? pool.filter((recipe) => (tokens.length ? matchesWords(recipe) : true) && !shown.has(recipe.id)).slice(0, 60) : [];
  const excluded = placeHidden.length ? placeHidden : (!ranked.length && !queryIsPlace && tokens.length ? available.filter((recipe) => matchesWords(recipe) && !shown.has(recipe.id)).slice(0, 60) : []);
  const distinctive = tokens.filter((token) => token.length >= 4);
  const narrowed = Boolean(country || cuisine || diet || Number(time) > 0 || difficulty || meal || source || ingredients);
  const relatedPool = narrowed ? filtered : available;
  const excludedIds = new Set(excluded.map((recipe) => recipe.id));
  const related = !ranked.length && !queryIsPlace ? relatedPool.filter((recipe) => !excludedIds.has(recipe.id)).map((recipe) => ({ recipe, hits: distinctive.filter((token) => tokenHits(token, words(recipe.title))).length })).filter((item) => item.hits > 0).sort((a, b) => b.hits - a.hits || a.recipe.title.localeCompare(b.recipe.title)).slice(0, 24).map((item) => item.recipe) : [];
  const ordered = ranked.map((item) => item.recipe);
  const result = !needle && sort !== 'fastest' && sort !== 'alphabetical' ? spreadCuisines(ordered) : ordered;
  if (!result.length && tokens.length && options.correct !== false) {
    const fixed = correctQuery(query, available);
    if (fixed) {
      const retry = searchCatalog(recipes, { ...options, q: fixed, correct: false });
      if (retry.total) return { ...retry, corrected: fixed, asked: String(options.q || '').trim() };
    }
  }
  const longer = Number(time) > 0 && options.longer !== false ? searchCatalog(recipes, { ...options, time: 0, longer: false, q: String(options.q || '').replace(/\b(?:under|within|less than|up to|in)\s+\d{1,3}\s*(?:minutes?|mins?)\b/gi, ' ') }).recipes.filter((recipe) => Number(recipe.minutes) > Number(time)) : [];
  const poolDishes = scope && queryIsPlace ? scope.dishes : found.dishes;
  const listedDishes = Number(time) > 0 ? [] : poolDishes.filter((dish) => !meal || (dish.meals || []).includes(meal));
  const unrecorded = Number(time) > 0 || !meal ? [] : poolDishes.filter((dish) => !(dish.meals || []).includes(meal));
  return { recipes: result, total: result.length, countries: found.countries, country: chosen ? { code: chosen.code, name: chosen.name } : null, dishes: listedDishes, unrecorded, suggestions, completions, related, excluded, longer };
}

// Stored dishes join the country catalog. A meal filter keeps untagged dishes visible as unrecorded.
export function mergeDishCatalog(base, stored = [], options = {}) {
  const meal = String(options.meal || '');
  const time = Number(options.time) || 0;
  const code = String(options.country || '');
  const needle = foldSearch(options.q || '');
  const place = Boolean(code) && (!needle || foldSearch(options.placeName || '') === needle);
  const relevant = stored.filter((dish) => (!code || (dish.countryCodes || []).includes(code)) && (code || needle));
  const storedByName = new Map(relevant.flatMap((dish) => [dish.name, ...(dish.aliases || [])].map((name) => [foldSearch(name), dish])));
  const enrich = (dish) => {
    const extra = storedByName.get(foldSearch(dish.name));
    if (!extra) return dish;
    return { ...dish, image: dish.image || extra.image || '', imageCredit: dish.imageCredit || extra.imageCredit || '', imageSource: dish.imageSource || extra.imageSource || '' };
  };
  const seen = new Set([...(base.dishes || []), ...(base.unrecorded || [])].map((dish) => foldSearch(dish.name)));
  const extra = relevant.filter((dish) => {
    if (seen.has(foldSearch(dish.name))) return false;
    if (place) return true;
    const names = [dish.name, ...(dish.aliases || [])].map((name) => foldSearch(name));
    return names.some((name) => name === needle || name.startsWith(`${needle} `) || name.split(' ').some((word) => word.startsWith(needle)));
  });
  const all = [...(base.dishes || []), ...(base.unrecorded || [])].map(enrich).concat(extra);
  if (time > 0) return { dishes: [], unrecorded: [] };
  if (meal) return { dishes: all.filter((dish) => (dish.meals || []).includes(meal)), unrecorded: all.filter((dish) => !(dish.meals || []).includes(meal)) };
  return { dishes: all, unrecorded: [] };
}
