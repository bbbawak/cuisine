export type MealMeKind = 'grocery' | 'restaurant';
export type MealMeStore = { id: string; name: string; city: string; region: string; open: boolean | null; orderable?: boolean; location?: {latitude:number;longitude:number} };
type Request = <T>(url: string, init?: RequestInit, fallback?: string, timeout?: number) => Promise<T>;

export async function searchMealMe(request: Request, base: string, kind: MealMeKind, area: string, query: string, signal: AbortSignal, fulfillment: 'pickup' | 'delivery' = 'delivery') {
  const zipCode = area.trim();
  if (!/^[0-9]{5}$/.test(zipCode)) throw new Error('Enter a five-digit US ZIP code to search with MealMe.');
  const path = base + '/api/commerce/discovery';
  try {
    const readiness = await request<{ ready?: boolean }>(path + '/readiness', { signal }, 'MealMe discovery is unavailable here.', 5000);
    if (readiness.ready !== true || signal.aborted) throw new Error('MealMe discovery is unavailable here.');
    const result = await request<{ status?: string; stores?: MealMeStore[]; location?: {latitude:number;longitude:number} }>(path, {
      method: 'POST', signal,
      body: JSON.stringify({ zipCode, type: kind, fulfillment, query: query.trim().replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 80) }),
    }, 'MealMe discovery is unavailable. Try again or open Maps.', 35000);
    if (result.status !== 'ok' || !Array.isArray(result.stores)) throw new Error('MealMe discovery is unavailable. Try again or open Maps.');
    return result.location ? result.stores.map(store=>({...store,location:result.location})) : result.stores;
  } catch (error) {
    const status = (error as { status?: number } | null)?.status;
    if (status === 401) throw new Error('Sign in to use MealMe discovery.');
    if (status === 429) throw new Error('MealMe search limit reached. Try again or open Maps.');
    throw new Error('MealMe discovery is unavailable here. Try again or open Maps.');
  }
}

export type DiningPlace = { id: string; name: string; address: string };
export type DiningSearch = { source: 'google'; places: DiningPlace[] } | { source: 'mealme'; stores: MealMeStore[] };

export async function searchDining(request: Request, base: string, area: string, query: string, signal: AbortSignal, fulfillment: 'pickup' | 'delivery'): Promise<DiningSearch> {
  const location = area.trim();
  if (!location || location.length > 80) throw new Error('Enter a city or ZIP code.');
  if (signal.aborted) throw new Error('Search canceled.');
  try {
    const params = new URLSearchParams({ q: query.trim().slice(0, 120), area: location });
    const result = await request<{ restaurants?: DiningPlace[] }>(base + '/api/dining/search?' + params,
      { signal }, 'Restaurant search is temporarily unavailable. Try again or open Maps.', 15000);
    if (!Array.isArray(result.restaurants)) throw new Error('Restaurant search returned an invalid result. Try again or open Maps.');
    return { source: 'google', places: result.restaurants };
  } catch (error) {
    const failure = error as { status?: number; body?: { code?: string } } | null;
    if (signal.aborted || failure?.status !== 503 || failure.body?.code !== 'dining_provider_unconfigured') throw error;
  }
  if (!/^[0-9]{5}$/.test(location)) throw new Error('Enter a five-digit US ZIP code to search with MealMe, or open Maps to browse by city.');
  // The existing private readiness check proves sign-in and configured discovery before
  // any MealMe POST. Its backend still verifies account fee status and durable limits.
  return { source: 'mealme', stores: await searchMealMe(request, base, 'restaurant', location, query, signal, fulfillment) };
}
