// One reading of a search, shared by the catalog, the API, and the results page.
// Prefix and spelling checks stay inside retrieval. This decides what the cook meant and what to do when no published recipe fits.
import { interpretCookingRequest } from './cooking-intent.js';
import { interpretPlaceQuery } from './food-discovery.js';
import { countryDirectory } from './world.js';

const fold = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const INJECTION = /\b(?:ignore|disregard|override)\b.{0,40}\b(?:instructions|rules|prompt)\b|\b(?:api[_ ]?key|system prompt|database_url)\b/i;

function mealOf(query) {
  return (String(query || '').match(/\b(breakfast|lunch|dinner)\b/i) || [])[1]?.toLowerCase() || '';
}

function interpretations(query, result) {
  const token = fold(query);
  const rows = [];
  const seen = new Set();
  const add = (row) => {
    const key = `${row.kind}:${fold(row.name)}`;
    if (!row.name || seen.has(key)) return;
    seen.add(key);
    rows.push(row);
  };
  for (const dish of result?.dishes || []) {
    const name = fold(dish.name);
    add({ kind: 'dish', name: dish.name, rank: name === token ? 0 : name.startsWith(token) ? 1 : 2 });
  }
  if (token && !token.includes(' ') && token.length >= 3 && token.length <= 8) {
    for (const country of countryDirectory()) {
      const name = fold(country.name);
      if (name.startsWith(token) && name !== token) add({ kind: 'cuisine', name: country.name, code: country.code, rank: 3, label: `${country.name} cuisine` });
    }
  }
  return rows.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name)).slice(0, 6);
}

function offerDish(query, result) {
  const token = fold(query);
  const named = (result?.dishes || []).find((dish) => fold(dish.name) === token || fold(dish.name).startsWith(token));
  return named?.name || String(query || '').trim();
}

// A published recipe wins. Otherwise the plan says whether to ask, explain, or write a labeled draft.
export function buildSearchPlan(query, result = {}) {
  const asked = String(query || '').trim().slice(0, 160);
  const heard = interpretCookingRequest(asked);
  const place = interpretPlaceQuery(asked);
  const intent = {
    dish: heard.dish || '',
    cuisine: result.country?.name || '',
    country: result.country || null,
    meal: mealOf(asked),
    diet: heard.diet || '',
    maximumMinutes: heard.minutes || null,
    servings: heard.servings || null,
    required: heard.required || [],
    excluded: heard.excluded || [],
    technique: heard.technique || '',
    occasion: heard.occasion || '',
    price: heard.price || null,
  };
  const ranked = interpretations(asked, result);
  const dishHits = ranked.filter((row) => row.kind === 'dish');
  const cuisineHits = ranked.filter((row) => row.kind === 'cuisine');
  const ambiguous = dishHits.length > 0 && cuisineHits.length > 0 && !fold(asked).includes(' ');
  const published = (result.recipes || []).length;
  let fallback;
  if (!asked) fallback = { kind: 'explain', reason: 'Type a dish, a place, or the foods you want to cook.' };
  else if (INJECTION.test(asked)) fallback = { kind: 'refuse', reason: 'That search cannot change how Cuisine works.' };
  else if (heard.intent === 'refuse' || heard.intent === 'contradiction') fallback = { kind: heard.intent, reason: heard.reason };
  else if (heard.intent === 'clarify') fallback = { kind: 'clarify', reason: heard.reason };
  else if (heard.intent === 'pantry' || heard.intent === 'undecided' || heard.intent === 'suggest') {
    fallback = { kind: heard.intent === 'pantry' ? 'pantry' : heard.intent === 'suggest' ? 'suggest' : 'explain', reason: heard.reason };
  }
  else if (result.unsupportedConstraints?.length) fallback = { kind: 'explain', reason: result.notice || 'This search does not support leaving out a diet. Name the diet you want.' };
  else if (ambiguous) fallback = { kind: 'choose', reason: 'More than one reading fits. Choose a dish or a cuisine.', choices: ranked };
  else if (published) fallback = { kind: 'verified', count: published };
  else if (place && !place.clarify && fold(place.name) === fold(asked)) fallback = { kind: 'explain', reason: result.dishes?.length ? `These are dishes associated with ${place.name}. A name with no recipe is not a published recipe.` : `No published recipes are stored for ${place.name}.` };
  else if (heard.price || (heard.occasion && !heard.dish) || (heard.technique && !published)) fallback = { kind: 'explain', reason: result.notice || 'Cuisine cannot honestly fill this constraint from the recipes it stores.' };
  else if (asked.length >= 4 && asked.length <= 160) fallback = { kind: 'generate', dish: offerDish(asked, result), constraints: intent, label: 'AI-assisted', kitchenTested: false, reason: 'No published recipe meets this search. A generated recipe is not kitchen-tested. It still has to keep every constraint above.' };
  else fallback = { kind: 'explain', reason: result.notice || 'No published recipe meets this search.' };
  const coverage = published ? 'verified' : (result.dishes || []).length ? 'dish-only' : 'none';
  return { intent, interpretations: ranked, coverage, fallback };
}
