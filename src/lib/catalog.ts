import type { buildSearchPlan } from '../../shared/search-plan';
import type { Recipe } from '@/lib/chefApi';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';
import { publishedCatalog } from '../../shared/catalog-model';

// Compatibility with the separate library API: discovery includes every public
// creator recipe, even before the unified server endpoint has been rolled out.
async function completeCollection(url: string): Promise<{total?:number;named?:number;unrecorded?:any[];relatedDishes?:{name:string;countries?:string[];recipeId?:string}[];clarifications?:{name:string;label?:string;code?:string;kind?:string}[];geographic?:{kind?:string;name?:string;countryName?:string}|null;recipes: Recipe[]; includesCommunity?: boolean}> {
  const records = new Map<string, Recipe>();
  let cursor = ''; let includesCommunity = false;
  do {
    const pageUrl = new URL(url); if (cursor) pageUrl.searchParams.set('cursor', cursor);
    const page = await requestJson<{ recipes: Recipe[]; hasMore?: boolean; nextCursor?: string; includesCommunity?: boolean }>(pageUrl.toString());
    for (const recipe of page.recipes) records.set(recipe.id, recipe);
    includesCommunity = includesCommunity || Boolean(page.includesCommunity);
    const next = page.hasMore ? page.nextCursor || '' : '';
    if (next && next === cursor) throw new Error('The catalog did not advance to the next page.');
    cursor = next;
  } while (cursor);
  return { recipes: [...records.values()], includesCommunity };
}
export async function loadPublishedCatalog(): Promise<{ recipes: Recipe[]; communityUnavailable: boolean }> {
  const seed = await completeCollection(`${getApiUrl()}/api/recipes`);
  if (seed.includesCommunity) return { recipes: seed.recipes, communityUnavailable: false };
  const creators = await completeCollection(`${getApiUrl()}/api/library/recipes?scope=public`).catch(() => null);
  return { recipes: publishedCatalog(seed.recipes.filter((recipe) => recipe.source !== 'community'), creators?.recipes || seed.recipes.filter((recipe) => recipe.source === 'community').map((recipe) => ({ ...recipe, privacy: 'public' }))), communityUnavailable: creators === null };
}

import { searchCatalog, foldSearch } from '../../shared/catalog-search';
import { recipeMatchKind } from '../../shared/dish-identity.js';
import { namedCountry } from '../../shared/cuisine';
import { recipeCountry } from '../../shared/country-recipes';
import { apiOriginFallbacks, catalogFromWritten } from '../../shared/search-access';
import { recipes as writtenRecipes } from '../../backend/data.js';
import { cuisineDirectory, CuisineEntry } from '../../shared/catalog-model';
import { discoveryPicks } from '../../shared/discovery-picks';
import { writtenHomeMealCatalog } from '../../shared/home-curation';
type SearchOptions = { q?: string; country?: string; sort?: string; cuisine?: string; diet?: string; avoid?: string; creator?: string; ai?: string; tested?: string; time?: number; difficulty?: string; meal?: string; source?: string; ingredients?: string; equipment?: string; exclude?: string };
export async function searchPublishedCatalog(options: SearchOptions, page: number, seed = '', limit = 12, cursor = '', signal?:AbortSignal): Promise<{plan?:ReturnType<typeof buildSearchPlan>;total?:number;named?:number;unrecorded?:any[];relatedDishes?:{name:string;countries?:string[];recipeId?:string}[];clarifications?:{name:string;label?:string;code?:string;kind?:string}[];geographic?:{kind?:string;name?:string;countryName?:string}|null;recipes: Recipe[]; hasMore: boolean; suggestions: string[]; completions?: string[]; related?: Recipe[]; excluded?: Recipe[]; longer?: Recipe[]; dishes?: {name:string;summary?:string;recipeId?:string;countries?:string[];aliases?:string[];source?:string;meals?:string[]}[]; country?: {code:string;name:string}|null; communityUnavailable:boolean; nextCursor?:string|null; writtenCatalog?:boolean;regional?:import('./regional').RegionalView|null;corrected?:string;asked?:string;ignored?:string[];proposed?:{name:string;summary?:string;cuisine?:string}[];proposedPending?:boolean;versions?:{name:string;place:string;cuisine:string;summary?:string}[];adaptations?: Recipe[]; notice?: string; alternatives?: (Recipe & { constraintNote?: string })[]}> {
  const pageSize = seed ? 4 : limit;
  const query = new URLSearchParams(Object.entries(options).map(([key, value]) => [key, String(value || '')]));
  query.set('offset', String(page * pageSize)); query.set('limit', String(pageSize));
  if (cursor) query.set('cursor', cursor);
  if (seed) query.set('discover', seed);
  const pageHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const origins = apiOriginFallbacks(pageHost, getApiUrl());
  let lastError: Error | null = null;
  for (const origin of origins) {
    if (signal?.aborted) throw new Error('The search was cancelled.');
    const remote = await requestJson<any>(`${origin}/api/catalog/search?${query}`,{signal},'Could not search recipes.',45000).catch(error => {
      if (signal?.aborted) throw error;
      lastError = error instanceof Error ? error : new Error('Could not search recipes.');
      return null;
    });
    if (remote?.version === 2) return { ...remote, communityUnavailable: false, writtenCatalog: false } as { recipes: Recipe[]; hasMore: boolean; suggestions: string[]; completions?: string[]; related?: Recipe[]; excluded?: Recipe[]; dishes?: { name: string; recipeId?: string; countries?: string[]; aliases?: string[] }[]; country?: { code: string; name: string } | null; communityUnavailable: boolean; nextCursor?: string | null; writtenCatalog?: boolean; corrected?: string; asked?: string };
  }
  if (signal?.aborted) throw new Error('The search was cancelled.');
  // When the live service is unavailable, a filtered browse can still show
  // written matches. The caller identifies these as a limited result set.
  if (typeof window !== 'undefined') {
    const status = (lastError as (Error & { status?: number }) | null)?.status;
    if (!seed && !options.q?.trim() && !options.source && !options.creator
      && (options.meal || Number(options.time) > 0) && (!status || status >= 500)) {
      const fallback = catalogFromWritten(writtenRecipes, options, page, pageSize, searchCatalog);
      if (fallback.recipes.length) return fallback;
    }
    throw lastError || new Error('Could not search recipes.');
  }
  try {
    const catalog = await loadPublishedCatalog();
    const result = searchCatalog(catalog.recipes, options);
    return { ...result, recipes: seed ? discoveryPicks(result.recipes, { limit: 4, seed }) : result.recipes.slice(page * pageSize, (page + 1) * pageSize), hasMore: !seed && (page + 1) * pageSize < result.total, communityUnavailable: catalog.communityUnavailable, writtenCatalog: false };
  } catch (error) {
    if (signal?.aborted) throw error;
    const local = catalogFromWritten(writtenRecipes, options, page, pageSize, searchCatalog);
    return { ...local, recipes: seed ? discoveryPicks(local.recipes, { limit: 4, seed }) : local.recipes };
  }
}
const writtenById = new Map((writtenRecipes as Recipe[]).map((recipe) => [recipe.id, recipe]));

// Discover surfaces these explicitly as bundled recipes when live featured dishes time out.
export function writtenDiscoverPlace(cuisine: string): Recipe[] {
  return catalogFromWritten(writtenRecipes, { cuisine }, 0, 60, searchCatalog).recipes as Recipe[];
}

// Home can render a small, real editorial set while the live catalog is warming up.
export function writtenHomeMeals(meal: 'breakfast' | 'lunch' | 'dinner'): Recipe[] {
  return writtenHomeMealCatalog(writtenRecipes as Recipe[], meal);
}

export function writtenRecipeById(id: string): Recipe | null {
  const recipe = writtenById.get(id);
  return recipe && recipe.source !== 'community' && !recipe.ownerId ? recipe : null;
}

export function writtenRecipeFor(query: string) {
  const asked = query.trim();
  if (!asked) return null;
  const local = catalogFromWritten(writtenRecipes, { q: asked }, 0, 8, searchCatalog);
  const exact = local.recipes.filter((recipe: Recipe) => recipe.id && ['exact', 'alias', 'variant', 'regional'].includes(recipeMatchKind(asked, recipe)));
  if (exact.length === 1) return exact[0];
  const place = namedCountry(asked);
  if (!place || exact.length < 2) return null;
  const inPlace = exact.filter((recipe: Recipe) => recipeCountry(recipe) === place);
  return inPlace.length === 1 ? inPlace[0] : null;
}
export async function loadCuisinePage(q = '', kind = '', page = 0, limit = 12) {
  const query = new URLSearchParams({ q, kind, offset: String(page * limit), limit: String(limit) });
  const remote = await requestJson<any>(`${getApiUrl()}/api/catalog/cuisines?${query}`).catch(() => null);
  if (remote?.version === 2) return remote as { entries: CuisineEntry[]; hasMore: boolean; communityUnavailable: boolean };
  const catalog = await loadPublishedCatalog();
  const entries = cuisineDirectory(catalog.recipes).filter((entry) => (!kind || entry.kind === kind) && (!q.trim() || foldSearch(entry.name).includes(foldSearch(q))));
  return { entries: entries.slice(page * limit, (page + 1) * limit), hasMore: (page + 1) * limit < entries.length, communityUnavailable: catalog.communityUnavailable };
}

// A personal collection resolves its bookmarks, never the complete public catalog.
export async function loadSavedRecipes(ids: string[]) {
  const recipes: Recipe[]=[];let unavailable=false;
  for(let offset=0;offset<ids.length;offset+=200){const wave=await Promise.all(Array.from({length:4},(_,part)=>ids.slice(offset+part*50,offset+(part+1)*50)).filter(batch=>batch.length).map(batch=>requestJson<{recipes:Recipe[]}>(`${getApiUrl()}/api/catalog/resolve?ids=${encodeURIComponent(JSON.stringify(batch))}`).catch(()=>null)));for(const result of wave){if(result)recipes.push(...result.recipes);else unavailable=true;}}
  return {recipes,unavailable};
}
