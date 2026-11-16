import { dishDestination } from '../../shared/dish-suggestions';
import type { Recipe } from '@/lib/chefApi';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';

// One entry in worldwide dish search: a canonical dish, a regional version of one, or a recipe with no dish yet.
export type DishHit = {
  kind: 'dish' | 'variation' | 'recipe' | 'city' | 'country';
  id: string;
  dishId: string;
  name: string;
  countries: string[];
  countryCodes: string[];
  aliases: string[];
  image: string;
  imageCredit: string;
  imageSource?: string;
  imageLabel?: string;
  recipeId: string;
  recipeCount: number;
  minutes: number | null;
  recipeSource: string;
  variantCount?: number;
  category?: string;
  summary?: string;
  ingredients: { name: string; amount: string; unit: string }[];
  servings: number | null;
};

export type DishSearch = {
  query: string;
  corrected: string;
  didYouMean: string;
  place: { code: string; name: string } | null;
  meal: string;
  mealUnrecorded: number;
  results: DishHit[];
  regional: DishHit[];
  related: DishHit[];
  total: number;
  categories?: { id: string; label: string; count: number }[];
  nextCursor: string | null;
  tookMs: number;
};

export type DishPage = {
  imageLabel?: string;
  id: string;
  name: string;
  aliases: string[];
  countries: { code: string; name: string }[];
  regional: { code: string; name: string; recipeIds: string[]; recipeTitle: string }[];
  image: string;
  imageCredit: string;
  description: string;
  source: string;
  license: string;
  recipes: (Recipe & { sourceLabel: string })[];
  related: DishHit[];
};

const recent = new Map<string, { result: DishSearch; expires: number }>();

// Suggestions for the dropdown. Answers are kept briefly so backspacing is instant.
export async function suggestDishes(q: string, signal?: AbortSignal): Promise<DishSearch> {
  const key = q.trim().toLowerCase();
  const hit = recent.get(key);
  if (hit && hit.expires > Date.now()) return hit.result;
  if (hit) recent.delete(key);
  const result = await requestJson<DishSearch>(`${getApiUrl()}/api/search/suggest?q=${encodeURIComponent(q.trim())}&limit=8`, { signal }, 'Could not search dishes.', 8000);
  recent.set(key, { result, expires: Date.now() + 15000 });
  if (recent.size > 200) recent.delete(recent.keys().next().value as string);
  return result;
}

// The full, paginated results.
export function searchDishes(q: string, cursor = '', signal?: AbortSignal, kind = '') {
  const page = cursor ? `&cursor=${encodeURIComponent(cursor)}` : '';
  const category = kind ? `&kind=${encodeURIComponent(kind)}` : '';
  return requestJson<DishSearch>(`${getApiUrl()}/api/search/dishes?q=${encodeURIComponent(q.trim())}&limit=20${page}${category}`, { signal }, 'Could not search dishes.', 12000);
}

// A cold server can take a while to answer the first request, so the dish page waits longer and retries once.
export async function loadDish(id: string) {
  const url = `${getApiUrl()}/api/dishes/${encodeURIComponent(id)}`;
  try {
    return (await requestJson<{ dish: DishPage }>(url, {}, 'Could not load this dish.', 30000)).dish;
  } catch (first) {
    if ((first as { status?: number }).status === 404) throw first;
    return (await requestJson<{ dish: DishPage }>(url, {}, 'Could not load this dish.', 30000)).dish;
  }
}

// Where a hit opens: a dish page when it is a canonical dish, otherwise its recipe.
export function hitHref(hit: DishHit, query = '') {
  return dishDestination(hit, query);
}
