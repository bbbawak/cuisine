export type MealMeKind = 'grocery' | 'restaurant';
export type MealMeStore = { id: string; name: string; city: string; region: string; open: boolean | null; location?: {latitude:number;longitude:number} };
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
    }, 'MealMe discovery is unavailable. Try the regular search above.', 35000);
    if (result.status !== 'ok' || !Array.isArray(result.stores)) throw new Error('MealMe discovery is unavailable. Try the regular search above.');
    return result.location ? result.stores.map(store=>({...store,location:result.location})) : result.stores;
  } catch (error) {
    const status = (error as { status?: number } | null)?.status;
    if (status === 401) throw new Error('Sign in to use MealMe discovery.');
    if (status === 429) throw new Error('MealMe search limit reached. Try the regular search above.');
    throw new Error('MealMe discovery is unavailable here. Try the regular search above.');
  }
}
