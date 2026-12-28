import { searchSuggestions } from './search-suggestions.js';
// Immediate preview from the curated dish list while the catalog search answers.
// It uses the same dish records the database indexes. It does not invent dishes.
import { foldSearch, searchEditDistance } from './catalog-search.js';
import { cuisinePlace, dishRecords, matchCountry } from './world.js';
import { exactDishes } from './dish-identity.js';
import { interpretPlaceQuery } from './food-discovery.js';

const FAMILY = {
  chicken: ['poulet', 'pollo', 'coq'],
  poulet: ['chicken'],
  pollo: ['chicken'],
  rice: ['nasi', 'arroz', 'riz'],
  nasi: ['rice'],
  arroz: ['rice'],
  soup: ['soupe'],
  soupe: ['soup'],
};
const PLACE_FILLER = new Set(['food', 'foods', 'dish', 'dishes', 'recipe', 'recipes', 'meal', 'meals', 'cuisine', 'cuisines', 'from', 'in', 'of', 'the', 'all', 'some']);

const MEALS = new Set(['breakfast', 'lunch', 'dinner']);

function forms(token) {
  return [token, ...(FAMILY[token] || [])];
}

// The same few typed words meet the same dish words thousands of times in one lookup, so each pair is worked out once.
let scores = new Map();
function wordScore(token, word) {
  const key = `${token} ${word}`;
  let score = scores.get(key);
  if (score === undefined) scores.set(key, score = scoreWord(token, word));
  return score;
}
function isDish(token) {
  let known = scores.get(token);
  if (known === undefined) scores.set(token, known = exactDishes(token).length > 0);
  return known;
}
function scoreWord(token, word) {
  if (token === word) return 0;
  // Koki is already a dish, so it is not a misspelling of Tavë kosi.
  if (isDish(token)) return 100;
  // "gith" suggests Githeri. "ric" suggests rice. A different word that merely shares letters, such as "with", does not.
  if (token.length >= 3 && word.startsWith(token) && word.length > token.length && !cuisinePlace(word)) return 1;
  // "arroz" can suggest a rice dish, after dishes whose names actually start with arroz.
  if (forms(token).some((form) => form === word)) return 5;
  if (token.length >= 4 && forms(token).some((form) => form.length >= 4 && form[0] === word[0] && Math.abs(form.length - word.length) <= 2 && searchEditDistance(form, word) === 1)) return 1;
  if (token.length >= 7 && forms(token).some((form) => form.length >= 7 && form.slice(0, 2) === word.slice(0, 2) && searchEditDistance(form, word) === 2)) return 2;
  return 100;
}

// Every word used in a dish or alias name. "Beef" is one of them, so it is not a misspelling of "beet".
let nameWords = null;
function knownWord(token) {
  if (!nameWords) nameWords = new Set(dishRecords().flatMap((dish) => [dish.name, ...(dish.aliases || [])]).flatMap((name) => foldSearch(name).split(' ')));
  return forms(token).some((form) => nameWords.has(form));
}
function scoreDish(tokens, dish) {
  const names = [dish.name, ...(dish.aliases || [])];
  let best = 100;
  let label = dish.name;
  for (const name of names) {
    const words = foldSearch(name).split(' ').filter(Boolean);
    if (!words.length) continue;
    const used = new Set();
    let cost = 0;
    let ok = true;
    for (const token of tokens) {
      let hit = 100;
      let at = -1;
      words.forEach((word, index) => {
        if (used.has(index)) return;
        const next = wordScore(token, word);
        if (next < hit) { hit = next; at = index; }
      });
      if (hit === 100) { ok = false; break; }
      used.add(at);
      cost = Math.max(cost, hit);
    }
    if (!ok) continue;
    const extra = words.length > tokens.length ? 4 : 0;
    const score = cost === 0 && extra === 0 ? 0 : cost === 1 ? 1 : cost === 5 && (dish.kinds || []).some((kind) => foldSearch(kind).includes(tokens[0])) ? 11 : 4 + extra + cost;
    if (score < best) { best = score; label = name; }
  }
  if (best === 100 && tokens.length === 1) {
    const kind = (dish.kinds || []).some((item) => forms(tokens[0]).some((form) => foldSearch(item).includes(form)));
    if (kind) best = 12;
  }
  return { score: best, label };
}

function diversify(ranked, limit) {
  const picked = [];
  const seen = new Set();
  const countries = new Set();
  const take = (item, spread) => {
    const key = foldSearch(item.label);
    if (seen.has(key) || picked.length >= limit) return;
    const country = (item.cuisines || [])[0] || key;
    if (spread && countries.has(country)) return;
    seen.add(key);
    countries.add(country);
    picked.push(item);
  };
  ranked.forEach((item) => take(item, true));
  ranked.forEach((item) => take(item, false));
  return picked;
}

function placeRow(choice) {
  return { id: `${choice.kind || 'place'}:${choice.code || ''}:${choice.name}`, label: choice.name, kind: choice.kind || 'country', aliases: [], recipeId: '', available: false, score: 2, cuisines: [choice.countryName || choice.label || choice.name].filter(Boolean), minutes: null, image: '', ingredients: [], servings: null };
}

export function previewDishes(query, limit = 8, recipes = []) {
  scores = new Map();
  const asked = String(query || '').trim().slice(0, 120);
  const needle = foldSearch(asked);
  const dishPrefix = needle.length >= 3 && dishRecords().some((dish) =>
    [dish.name, ...(dish.aliases || [])].some((name) => foldSearch(name).startsWith(needle)));
  const location = interpretPlaceQuery(asked);
  const geographic = dishPrefix && (location?.clarify || location?.distance > 0) ? null : location;
  if (geographic?.clarify) {
    const suggestions = (geographic.choices || []).slice(0, limit).map(placeRow);
    return { suggestions, related: [], corrected: '', total: suggestions.length, mealNote: '' };
  }
  const mealWord = foldSearch(asked).split(' ').find((word) => MEALS.has(word)) || '';
  const located = geographic && !geographic.clarify ? geographic : null;
  const place = located?.code ? { code: located.code, name: located.countryName || located.name } : matchCountry(asked) || cuisinePlace(asked) || matchCountry(foldSearch(asked).split(' ').find((word) => matchCountry(word) || cuisinePlace(word)) || '');
  const placeWords = new Set(foldSearch(`${located?.name || ''} ${located?.countryName || ''}`).split(' ').filter(Boolean));
  const tokens = foldSearch(asked).split(' ').filter((word) => word && word !== mealWord && !(place && (matchCountry(word) || cuisinePlace(word) || placeWords.has(word) || PLACE_FILLER.has(word))));
  const dishes = dishRecords().filter((dish) => !place || !tokens.length || (dish.countryCodes || []).includes(place.code));
  if (!asked) return { suggestions: [], related: [], corrected: '', total: 0, mealNote: '' };
  if (place && !tokens.length) {
    const rows = dishes.filter((dish) => (dish.countryCodes || []).includes(place.code));
    const tagged = mealWord ? rows.filter((dish) => (dish.meals || []).includes(mealWord)) : rows;
    const used = tagged;
    const suggestions = used.slice(0, limit).map((dish) => ({
      id: dish.id, label: dish.name, kind: 'dish', aliases: dish.aliases || [], recipeId: dish.countryCodes.length === 1 ? dish.recipeId || '' : '', available: dish.countryCodes.length === 1 && Boolean(dish.recipeId), score: 2, cuisines: dish.countries || [], minutes: null, image: dish.image || '', ingredients: [], servings: null,
    }));
    return { suggestions, related: [], corrected: '', total: used.length, mealNote: mealWord && !tagged.length ? `No ${place.name} dish is recorded as ${mealWord}.` : '' };
  }
  const allMeals = /^(?:(?:all|every|any)\s+)?meals?$/i.test(asked);
  if (allMeals || (mealWord && !tokens.length && !place)) {
    const rows = dishes.filter((dish) => allMeals ? (dish.meals || []).length > 0 : (dish.meals || []).includes(mealWord));
    const suggestions = rows.slice(0, limit).map((dish) => ({
      id: dish.id, label: dish.name, kind: 'dish', aliases: dish.aliases || [], recipeId: dish.recipeId || '', available: Boolean(dish.recipeId), score: 2, cuisines: dish.countries || [], minutes: null, image: dish.image || '', ingredients: [], servings: null,
    }));
    return { suggestions, related: [], corrected: '', total: rows.length, mealNote: rows.length ? '' : `No dish is recorded as ${mealWord || 'a meal'}.` };
  }
  if (!tokens.length) return { suggestions: [], related: [], corrected: '', total: 0, mealNote: '' };
  const ranked = [];
  const spelledRight = tokens.every(knownWord);
  for (const dish of dishes) {
    const scored = scoreDish(tokens, dish);
    // A near spelling of a word that is already right is only a loose suggestion, listed last.
    if (scored.score === 1 && spelledRight) scored.score = 13;
    if (scored.score >= 100) continue;
    const recipeId = place && dish.countryCodes.length > 1 ? '' : dish.recipeId || '';
    ranked.push({
      id: dish.id, label: scored.label, kind: 'dish', aliases: dish.aliases || [], recipeId, available: Boolean(recipeId), score: scored.score, cuisines: dish.countries || [], minutes: null, image: dish.image || '', ingredients: [], servings: null, related: dish.related || [],
    });
  }
  ranked.sort((a, b) => a.score - b.score || Number(b.available) - Number(a.available) || a.label.localeCompare(b.label));
  const typed = tokens.join(' ');
  const leading = ranked.filter((item) => { const label = foldSearch(item.label); return label === typed || label.startsWith(`${typed} `) || label.startsWith(typed); });
  const others = ranked.filter((item) => !leading.includes(item));
  const exact = ranked.filter((item) => item.score <= 1);
  const broad = tokens.length === 1 && exact.length === 0 && !leading.length;
  const ordered = leading.length ? [...leading, ...others] : ranked;
  const selected = (broad ? diversify(ranked, limit) : ordered.slice(0, limit)).map(({ related, ...item }) => item);
  const suggestions = selected.length ? selected : searchSuggestions(asked, recipes, limit).filter(item => item.kind === 'dish' || item.kind === 'recipe').map(item => ({...item, score:8, minutes:null, image:item.image || '', ingredients:[], servings:null}));
  const lead = exact[0];
  const related = [];
  if (lead) {
    const dish = dishes.find((item) => item.id === lead.id);
    for (const name of dish?.related || []) {
      const found = dishes.find((item) => foldSearch(item.name) === foldSearch(name));
      if (!found || suggestions.some((item) => item.id === found.id)) continue;
      related.push({ id: found.id, label: found.name, kind: 'dish', aliases: found.aliases || [], recipeId: found.recipeId || '', available: Boolean(found.recipeId), score: 9, cuisines: found.countries || [], minutes: null, image: found.image || '', ingredients: [], servings: null });
    }
  }
  // A corrected spelling has as many words as were typed: "biriyani" is Biryani, not Egg Biryani.
  const respelled = exact.find((item) => foldSearch(item.label).split(' ').length === tokens.length);
  const corrected = !respelled || foldSearch(asked) === foldSearch(respelled.label) ? '' : respelled.label;
  return { suggestions, related, corrected, total: ranked.length, mealNote: '' };
}
