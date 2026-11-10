import { fitsDiet, fitsTime } from './recipe-filters.js';
import { interpretCookingRequest, recipeHasFood } from './cooking-intent.js';
// One lookup for a dish, a place, and a diet. Servings are scaled later.
// A different country or a different diet is a different recipe.
// This does not decide that a dish belongs to one country.

import { cuisinePlace, matchCountry } from './world.js';
import { exactDishes, generatedTitleFits, recipeMatchKind } from './dish-identity.js';

const STOP = new Set(['how', 'to', 'cook', 'make', 'recipe', 'recipes', 'for', 'a', 'an', 'the', 'of', 'do', 'i', 'please', 'show', 'me', 'best', 'way', 'my', 'some', 'with', 'and', 'in', 'from', 'style']);
const AMBIGUOUS = new Set(['turkey', 'guinea', 'chile', 'chili']);
const flights = new Map();

function fold(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function placeOf(phrase) {
  const text = fold(phrase);
  if (!text || AMBIGUOUS.has(text)) return null;
  // The whole phrase has to be the place. "Cameroon jollof" is not Cameroon.
  const direct = matchCountry(text);
  if (direct) return direct;
  if (text.includes(' ')) return null;
  return cuisinePlace(text);
}

function takePlace(words) {
  const windows = [];
  for (const count of [3, 2, 1]) {
    if (words.length >= count) windows.push([0, count]);
    if (words.length > count) windows.push([words.length - count, count]);
  }
  for (const [start, count] of windows) {
    const phrase = words.slice(start, start + count).join(' ');
    const hit = placeOf(phrase);
    if (!hit) continue;
    const next = words[start + count] || '';
    if (count === 1 && /^(fowl|hen|pepper|bean|beans)$/.test(next)) continue;
    const rest = words.filter((_, index) => index < start || index >= start + count);
    if (!rest.length) continue;
    return { place: hit.name, words: rest };
  }
  return null;
}

export function recipeRequest(query, options = {}) {
  const heard = interpretCookingRequest(query);
  const source = heard.constrained && heard.dish ? heard.dish : query;
  let text = fold(source)
    .replace(/\b(?:under|within|less than|up to|in)\s+\d{1,3}\s*(?:minutes?|mins?|min)\b/g, ' ')
    .replace(/\b(for|serves|serving|servings)\s+\d+\b/g, ' ')
    .replace(/\b\d+\s+(servings|people|portions)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  let diet = options.diet === 'vegan' || options.diet === 'vegetarian' ? options.diet : '';
  if (!diet && /\bvegan\b/.test(text)) diet = 'vegan';
  else if (!diet && /\bvegetarian\b/.test(text)) diet = 'vegetarian';
  text = text.replace(/\b(vegan|vegetarian|gluten free|halal|kosher)\b/g, ' ');
  const marked = text.match(/\b(?:in|from)\s+([a-z]+(?:\s+[a-z]+){0,3})\b/);
  let markedPlace = '';
  if (marked) {
    const words = marked[1].split(' ');
    for (let count = Math.min(3, words.length); count >= 1; count -= 1) {
      const hit = placeOf(words.slice(0, count).join(' '));
      if (hit) { markedPlace = hit.name; break; }
    }
  }
  let words = text.split(' ').filter((word) => word && !STOP.has(word) && !/^\d+$/.test(word));
  let place = String(options.place || markedPlace || '').trim();
  if (!place) {
    const found = takePlace(words);
    if (found) { place = found.place; words = found.words; }
  } else {
    const folded = fold(place);
    words = words.filter((word) => word !== folded && !placeOf(word));
  }
  const name = words.join(' ');
  const matches = exactDishes(name);
  const dish = matches.length === 1 && !matches[0].broad ? fold(matches[0].name) : name;
  place = placeOf(place)?.name || place;
  const protein = options.protein === 'with' || options.protein === 'without' ? options.protein : '';
  const requestedMinutes=Number(options.minutes || heard.minutes);
  const minutes = Number.isInteger(requestedMinutes)&&requestedMinutes>0&&requestedMinutes<=240 ? String(requestedMinutes) : '';
  const required = [...new Set([...(heard.required || []), ...(Array.isArray(options.required) ? options.required : [])].map((food) => fold(food)).filter(Boolean))].sort();
  const excluded = [...new Set([...(heard.excluded || []), ...(Array.isArray(options.excluded) ? options.excluded : [])].map((food) => fold(food)).filter(Boolean))].sort();
  let key = ['v2', dish, fold(place), diet, protein, minutes].join('|');
  if (required.length || excluded.length) key += `|${required.join(',')}|${excluded.join(',')}`;
  return { key, dish, place, diet, protein, minutes, required, excluded };
}

export function recipeFitsRequest(recipe, request) {
  if (!recipe || (recipe.privacy && recipe.privacy !== 'public')) return false;
  if (request?.dish && recipe.title) {
    const kind = recipeMatchKind(request.dish, recipe);
    if (!['exact', 'alias', 'variant', 'regional'].includes(kind) && !generatedTitleFits(request.dish, recipe.title) && recipeRequest(recipe.title).dish !== request.dish) return false;
  }
  if (recipe.quality?.status === 'blocked' || recipe.validation?.confidence === 'blocked' || recipe.record?.publication === 'blocked') return false;
  if (!fitsDiet(recipe,request?.diet)) return false;
  if (!fitsTime(recipe,request?.minutes)) return false;
  if ((request?.required || []).some((food) => !recipeHasFood(recipe, food))) return false;
  if ((request?.excluded || []).some((food) => recipeHasFood(recipe, food, true))) return false;
  if (request?.protein==='without'&&!fitsDiet(recipe,'vegetarian'))return false;
  if (request?.place) {
    const got = cuisinePlace(recipe.cuisine)?.name || matchCountry(recipe.cuisine)?.name || '';
    if (got !== request.place) return false;
  }
  return true;
}

// One generation for one key inside this server process. A crash releases the key.
export function rememberFlight(key, work) {
  const existing = flights.get(key);
  if (existing) return existing;
  const job = Promise.resolve().then(work).finally(() => { if (flights.get(key) === job) flights.delete(key); });
  flights.set(key, job);
  return job;
}
