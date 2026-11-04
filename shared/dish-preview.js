import { searchSuggestions } from './search-suggestions.js';
// Immediate preview from the curated dish list while the catalog search answers.
// It uses the same dish records the database indexes. It does not invent dishes.
import { nearSpelling, foldSearch } from './catalog-search.js';
import { cuisinePlace, dishRecords, matchCountry } from './world.js';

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
const MEALS = new Set(['breakfast', 'lunch', 'dinner']);

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 0; i < a.length; i += 1) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j += 1) next.push(Math.min(next[j] + 1, row[j + 1] + 1, row[j] + (a[i] === b[j] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
}

function forms(token) {
  return [token, ...(FAMILY[token] || [])];
}

function wordScore(token, word, prefix) {
  if (forms(token).some((form) => form === word)) return 0;
  if (prefix && token.length >= 2 && token.length <= 3 && forms(token).some((form) => word.startsWith(form) && word.length > form.length)) return 2;
  if (token.length >= 4 && forms(token).some((form) => form.length >= 4 && (nearSpelling(form, word) || distance(form, word) <= (form.length >= 7 ? 2 : 1) && Math.abs(form.length - word.length) <= 2))) return 1;
  return 100;
}

function scoreDish(tokens, dish, prefix) {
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
        const next = wordScore(token, word, prefix);
        if (next < hit) { hit = next; at = index; }
      });
      if (hit === 100) { ok = false; break; }
      used.add(at);
      cost = Math.max(cost, hit);
    }
    if (!ok) continue;
    const extra = words.length > tokens.length ? 4 : 0;
    const score = cost === 0 && extra === 0 ? 0 : cost === 1 ? 1 : 4 + extra + cost;
    if (score < best) { best = score; label = name; }
  }
  if (best === 100 && tokens.length === 1) {
    const kind = (dish.kinds || []).some((item) => forms(tokens[0]).some((form) => foldSearch(item).includes(form)));
    if (kind) best = 7;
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

export function previewDishes(query, limit = 8) {
  const asked = String(query || '').trim().slice(0, 120);
  const mealWord = foldSearch(asked).split(' ').find((word) => MEALS.has(word)) || '';
  const place = matchCountry(asked) || cuisinePlace(asked) || matchCountry(foldSearch(asked).split(' ').find((word) => matchCountry(word) || cuisinePlace(word)) || '');
  const tokens = foldSearch(asked).split(' ').filter((word) => word && word !== mealWord && !(place && (matchCountry(word) || cuisinePlace(word))));
  const dishes = dishRecords();
  if (!asked) return { suggestions: [], related: [], corrected: '', total: 0, mealNote: '' };
  if (place && !tokens.length) {
    const rows = dishes.filter((dish) => (dish.countryCodes || []).includes(place.code));
    const tagged = mealWord ? rows.filter((dish) => (dish.meals || []).includes(mealWord)) : rows;
    const used = tagged.length ? tagged : rows;
    const suggestions = used.slice(0, limit).map((dish) => ({
      id: dish.id, label: dish.name, kind: 'dish', aliases: dish.aliases || [], recipeId: dish.recipeId || '', available: Boolean(dish.recipeId), score: 2, cuisines: dish.countries || [], minutes: null, image: dish.image || '', ingredients: [], servings: null,
    }));
    return { suggestions, related: [], corrected: '', total: used.length, mealNote: mealWord && !tagged.length ? `No ${place.name} dish is recorded as ${mealWord}.` : '' };
  }
  if (!tokens.length) return { suggestions: [], related: [], corrected: '', total: 0, mealNote: '' };
  const prefix = tokens.length === 1 && tokens[0].length <= 3;
  const ranked = [];
  let corrected = '';
  for (const dish of dishes) {
    const scored = scoreDish(tokens, dish, prefix);
    if (scored.score >= 100) continue;
    if (scored.score <= 1 && foldSearch(scored.label) !== tokens.join(' ')) corrected = corrected || scored.label;
    ranked.push({
      id: dish.id, label: scored.label, kind: 'dish', aliases: dish.aliases || [], recipeId: dish.recipeId || '', available: Boolean(dish.recipeId), score: scored.score, cuisines: dish.countries || [], minutes: null, image: dish.image || '', ingredients: [], servings: null, related: dish.related || [],
    });
  }
  ranked.sort((a, b) => a.score - b.score || Number(b.available) - Number(a.available) || a.label.localeCompare(b.label));
  const exact = ranked.filter((item) => item.score <= 1);
  const broad = tokens.length === 1 && exact.length === 0;
  const selected = (broad ? diversify(ranked, limit) : ranked.slice(0, limit)).map(({ related, ...item }) => item);
  const suggestions = selected.length ? selected : searchSuggestions(asked, [], limit).filter(item => item.kind === 'dish' || item.kind === 'recipe').map(item => ({...item, score:8, minutes:null, image:'', ingredients:[], servings:null}));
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
  if (exact.length) corrected = foldSearch(asked) === foldSearch(exact[0].label) ? '' : exact[0].label;
  return { suggestions, related, corrected, total: ranked.length, mealNote: '' };
}
