// Store discovery only. No quotes, inventory prices, orders or provider writes.
const endpoint = 'https://api.mealme.ai/search/store/v3';
const v2Account = 'https://api.mealme.ai/api/v2/account';
const v2Search = 'https://api.mealme.ai/api/v2/restaurants/search';
const maxBytes = 512 * 1024;
const response = (status, body) => ({ status, body });
const unavailable = () => response(503, { status: 'unavailable' });
const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const coord = (value, max) => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= max;

export async function boundedJson(res) {
  if (!res.ok || !/^application\/(?:[\w.+-]+\+)?json\b/i.test(res.headers.get('content-type') || '') ||
      Number(res.headers.get('content-length')) > maxBytes || !res.body) {
    void res.body?.cancel().catch(() => {});
    throw new Error('Provider response rejected');
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let json = '', bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(json + decoder.decode());
      bytes += value.byteLength;
      if (bytes > maxBytes) throw new Error('Provider response exceeded limit');
      json += decoder.decode(value, { stream: true });
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}

function selectStores(payload, type, key) {
  if (!Array.isArray(payload?.stores)) throw new Error('Provider response missing stores');
  const safe = (value, limit) => {
    const result = text(value, limit);
    return result.includes(key) || /[\x00-\x1f\x7f]/.test(result) ? '' : result;
  };
  const stores = [];
  const seen = new Set();
  for (const store of payload.stores) {
    const id = typeof store?._id === 'string' && store._id.length <= 350 ? safe(store._id, 350) : '';
    const name = safe(store?.name, 140);
    if (!id || !name || store?.type !== type || seen.has(id)) continue;
    seen.add(id);
    stores.push({
      id, name, type,
      city: safe(store.address?.city, 80),
      region: safe(store.address?.state, 40),
      open: typeof store.is_open === 'boolean' ? store.is_open : null,
      ...(typeof store.orderable === 'boolean' ? { orderable: store.orderable } : {}),
    });
    if (stores.length >= 20) break;
  }
  if (payload.stores.length && !stores.length) throw new Error('Provider stores failed validation');
  return stores;
}

// v2 is an explicit opt-in. Use area-level input only, and never fall back to
// another provider endpoint if account mode or response is uncertain.
export function isFreeAccount(value, depth = 0) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || depth > 4) return false;
  if (Object.hasOwn(value, 'apiCallsFree')) return value.apiCallsFree === true;
  return Object.values(value).some((item) => isFreeAccount(item, depth + 1));
}

// v2 returns a one-line address ("800 Glenwood Ave SE, Atlanta, GA, 30316"); keep only city and state.
function cityFromLine(line) {
  if (typeof line !== 'string') return undefined;
  const parts = line.split(',').map((part) => part.trim()).filter(Boolean);
  const at = parts.findIndex((part, i) => i > 0 && /^[A-Z]{2}$/.test(part));
  return at > 0 ? { city: parts[at - 1], state: parts[at] } : undefined;
}

async function searchV2({ fetcher, key, signal, zipCode, query, type, fulfillment }) {
  const options = {
    method: 'GET', headers: { accept: 'application/json', Authorization: 'Bearer ' + key },
    redirect: 'error', signal,
  };
  const account = await boundedJson(await fetcher(v2Account, options));
  if (!isFreeAccount(account?.data)) return response(503, { status: 'free_usage_not_confirmed' });
  const url = new URL(v2Search);
  url.search = new URLSearchParams({
    address: zipCode, query: query.trim(), merchantType: type,
    fulfillment, limit: '8',
  });
  const data = (await boundedJson(await fetcher(url, options)))?.data;
  if (!Array.isArray(data?.restaurants)) return unavailable();
  if (!data.restaurants.length && data.unavailableSources?.length) return unavailable();
  const stores = data.restaurants.map((store) => ({
    _id: store?.id, name: store?.name, type,
    address: typeof store?.address === 'object' ? store.address : cityFromLine(store?.address),
    is_open: store?.isOpen, orderable: store?.orderable,
  }));
  const eligible = (store) => store.orderable === true && store.open !== false ? 1 : 0;
  const displayed = selectStores({ stores }, type, key).sort((a,b) => eligible(b) - eligible(a));
  return response(200, { status: 'ok', source: 'mealme', stores: displayed, ...(coord(data.location?.latitude, 90) && coord(data.location?.longitude, 180) ? { location: { latitude: data.location.latitude, longitude: data.location.longitude } } : {}) });
}

export function createMealMeDiscovery({
  env = process.env, fetcher = globalThis.fetch, consumeLimit, timeoutMs,
} = {}) {
  return async ({ actorId, body } = {}) => {
    if (!actorId) return response(401, { status: 'sign_in_required' });
    if (env.MEALME_DISCOVERY_ENABLED !== '1') return response(503, { status: 'disabled' });
    const key = env.MEALME_API_KEY?.trim();
    if (!key || /[\x00-\x20\x7f]/.test(key)) return response(503, { status: 'unconfigured' });
    const version = env.MEALME_DISCOVERY_API || 'v3';
    if (!['v2', 'v3'].includes(version)) return response(503, { status: 'unconfigured' });
    const { latitude, longitude, zipCode, type, query = '', fulfillment = 'delivery' } = body || {};
    const validLocation = version === 'v2'
      ? typeof zipCode === 'string' && /^[0-9]{5}$/.test(zipCode)
      : coord(latitude, 90) && coord(longitude, 180);
    if (!validLocation || !['pickup', 'delivery'].includes(fulfillment) || !['grocery', 'restaurant'].includes(type) ||
        typeof query !== 'string' || query.length > 80 || /[\x00-\x1f\x7f]/.test(query)) {
      return response(400, { status: 'invalid_search' });
    }
    try {
      if (typeof consumeLimit !== 'function') return unavailable();
      if (!await consumeLimit('mealme-discovery:user:' + actorId, 6, 3600) ||
          !await consumeLimit('mealme-discovery:total', 30, 3600)) {
        return response(429, { status: 'rate_limited' });
      }
      const signal = AbortSignal.timeout(timeoutMs ?? (version === 'v2' ? 30_000 : 4_000));
      if (version === 'v2') return await searchV2({ fetcher, key, signal, zipCode, query, type, fulfillment });
      const url = new URL(endpoint);
      // Neighborhood precision only; never forward a street address or caller identity.
      url.search = new URLSearchParams({
        query: query.trim(), latitude: latitude.toFixed(2), longitude: longitude.toFixed(2),
        store_type: type, pickup: String(fulfillment === 'pickup'), fetch_quotes: 'false', maximum_miles: '5',
        projections: '_id,name,address,type,is_open', use_new_db: 'true', page: '0',
      });
      const upstream = await fetcher(url, {
        method: 'GET', headers: { accept: 'application/json', 'Id-Token': key }, redirect: 'error', signal,
      });
      return response(200, { status: 'ok', source: 'mealme', stores: selectStores(await boundedJson(upstream), type, key) });
    } catch {
      // Do not log or forward credentials, coordinates, provider bodies or exception messages.
      return unavailable();
    }
  };
}
