import { foldSearch, nearSpelling, parseSearchIntent } from './catalog-search.js';
import { exactDishes } from './dish-identity.js';
import { interpretCookingRequest } from './cooking-intent.js';
import { matchFamily } from './dish-families.js';
import { shouldWriteGeneratedDish } from './generate-dish.js';
import { cuisinePlace, matchCountry } from './world.js';
import { askedWords } from './dish-recipe-plan.js';

// Presentation shared by every predictive dish-search entry point.
export function dishSuggestionRows(data, limit = 10) {
  if (!data) return [];
  const [lead, ...rest] = data.results || [];
  const ordered = [...(lead ? [lead] : []), ...(data.regional || []), ...rest, ...(data.related || []).slice(0, 3)];
  const seen = new Set();
  return ordered.filter(hit => hit?.id && !seen.has(hit.id) && seen.add(hit.id)).slice(0, Math.min(10, Math.max(1, limit)));
}

export function allDishesHref(query) {
  // The server corrects spelling again; retaining the original query preserves country and meal intent.
  return `/home/dishes?q=${encodeURIComponent(String(query || '').trim())}`;
}

// Zero matches do not get a "view all" link. That page would only repeat the empty catalog.
export function viewAllDishesLabel(total) {
  const count = Number(total) || 0;
  if (count < 1) return '';
  return `View all ${count} matching ${count === 1 ? 'dish' : 'dishes'}`;
}

export function dishSearchCountry(query) {
  return String(query || '').split(/\s+/).map(word => matchCountry(word) || cuisinePlace(word)).find(place => place?.code)?.code || '';
}

export function dishDestination(hit, query = '') {
  const country = dishSearchCountry(query);
  const specific = hit.dishId && askedWords(query, hit.name).length > 0;
  if (specific) {
    const params = new URLSearchParams();
    if (country && (hit.countryCodes || []).includes(country)) params.set('country', country);
    params.set('q', String(query || '').trim());
    return `/home/dish/${encodeURIComponent(hit.dishId)}?${params.toString()}`;
  }
  if (country && hit.dishId && (hit.countryCodes || []).includes(country)) {
    return `/home/dish/${encodeURIComponent(hit.dishId)}?country=${encodeURIComponent(country)}`;
  }
  if(hit.recipeId && (hit.kind==='recipe'||hit.kind==='variation'||(hit.countryCodes||[]).length===1))return `/home/recipe/${encodeURIComponent(hit.recipeId)}`;
  if (hit.dishId) return `/home/dish/${encodeURIComponent(hit.dishId)}${hit.kind === 'variation' && hit.countryCodes?.[0] ? `?country=${encodeURIComponent(hit.countryCodes[0])}` : ''}`;
  if (!hit.recipeId && hit.name) return `/home/preparing?q=${encodeURIComponent(hit.name)}`;
  if (!hit.recipeId) return `/explore?q=${encodeURIComponent(hit.name || '')}&mode=all`;
  return `/home/recipe/${encodeURIComponent(hit.recipeId)}`;
}

// A food the stored catalog does not have is still a result. OpenAI writes it after the cook opens the search.
export function unstoredDishSuggestion(query, data, loading = false) {
  const name = String(query || '').trim();
  if (loading || !data || !name) return null;
  const intent=parseSearchIntent({q:name});
  const cooking = interpretCookingRequest(query);
  if (intent.meal || intent.time || intent.diet || intent.diets?.length || intent.unsupportedConstraints?.length
    || cooking.required.length || cooking.excluded.length || cooking.servings || cooking.technique
    || cooking.price || cooking.occasion || cooking.intent !== 'find_or_create_recipe') return null;
  const place = matchCountry(name) || (!/\s/.test(name) && cuisinePlace(name));
  // "Show me Cameroonian dishes" or "Italian food" asks to browse a place. It is not a dish to write.
  if (data.place?.code && (/^(?:show|find|give|list|browse|suggest|recommend|what|any|some)\b/i.test(name) || /\b(?:dishes|recipes|foods?|meals?|cuisine|cooking)\s*$/i.test(name))) return null;
  if (place || matchFamily(name) || !shouldWriteGeneratedDish(name, { place: Boolean(place) })) return null;
  const asked = foldSearch(name);
  const stored = [...(data.results || []), ...(data.regional || []), ...(data.related || [])];
  const exact = stored.some((item) => foldSearch(item.name) === asked || (item.aliases || []).some((alias) => foldSearch(alias) === asked));
  if (exact) return null;
  const head = asked.slice(0, 4);
  // "Ramen burrito" is a different dish that contains the word. It does not stand in for the dish that was typed.
  const named = stored.flatMap((item) => [item.name, ...(item.aliases || [])]).map((item) => foldSearch(item)).filter((item) => !(item !== asked && item.split(' ').includes(asked)));
  const words = asked.split(' ').filter((word) => word.length >= 4);
  if ((head.length >= 4 && named.some((item) => item.startsWith(head) || item.split(' ').some((part) => part.startsWith(head)))) || words.some((word) => named.some((item) => nearSpelling(word, item) || item.startsWith(word)))) return null;
  const heard = interpretCookingRequest(name);
  if (heard.dish && exactDishes(heard.dish).length) return null;
  return {
    kind: 'dish', id: `ask:${name.toLowerCase()}`, dishId: '', name,
    countries: [], countryCodes: [], aliases: [], image: '', imageCredit: '',
    recipeId: '', recipeCount: 0, minutes: null, recipeSource: 'AI-assisted',
    ingredients: [], servings: null,
  };
}

export function submittedDishHit(query, data, rows = []) {
  if (!data || foldSearch(data.query) !== foldSearch(query)) return null;
  const intent=parseSearchIntent({q:query});
  const cooking = interpretCookingRequest(query);
  if (intent.meal || intent.time || intent.diet || intent.diets?.length || intent.unsupportedConstraints?.length
    || cooking.required.length || cooking.excluded.length || cooking.servings || cooking.technique
    || cooking.price || cooking.occasion || cooking.intent !== 'find_or_create_recipe') return null;
  const compact = value => foldSearch(value).replace(/ /g, '');
  const asked = compact(query);
  const exact = rows.find(hit => compact(hit.name) === asked || (hit.aliases || []).some(alias => compact(alias) === asked));
  if (exact) return exact;
  const corrected = compact(data.didYouMean || '');
  if (!corrected) return null;
  // "cameroon jellof" keeps Cameroon: a corrected name with a place becomes a filtered search, not the generic dish.
  if (data.place) return null;
  return rows.find(hit => compact(hit.name) === corrected && (!data.place || hit.countryCodes?.includes(data.place.code))) || null;
}
