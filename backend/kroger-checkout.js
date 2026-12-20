import { randomBytes, timingSafeEqual } from 'node:crypto';

const ROOT = 'https://api.kroger.com/v1';
const SCOPES = 'cart.basic:write product.compact';

export function krogerAuthorization({ clientId, redirectUri }) {
  const redirect = new URL(redirectUri);
  if (redirect.protocol !== 'https:' || redirect.username || redirect.password || redirect.hash || redirect.search) {
    throw new Error('Kroger requires a registered HTTPS callback.');
  }
  const state = randomBytes(32).toString('base64url');
  const query = new URLSearchParams({
    client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope: SCOPES, state,
  });
  return { url: `${ROOT}/connect/oauth2/authorize?${query}`, state };
}

export function validKrogerState(expected, received) {
  if (![expected, received].every(value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value))) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}

export async function exchangeKrogerCode(code, { clientId, clientSecret, redirectUri, fetcher = fetch }) {
  const response = await fetcher(`${ROOT}/connect/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri }),
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
  const result = response.ok ? await response.json() : null;
  if (!result?.access_token) throw new Error('Kroger sign-in could not be completed.');
  return result.access_token;
}

export async function krogerClientToken({ clientId, clientSecret, fetcher = fetch }) {
  if (!clientId || !clientSecret) throw new Error('Kroger is not connected.');
  const response = await fetcher(`${ROOT}/connect/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'product.compact' }),
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
  const result = response.ok ? await response.json() : null;
  if (!result?.access_token) throw new Error('Kroger did not authorize a price check.');
  return result.access_token;
}

export async function krogerLocationsNear(zip, accessToken, fetcher = fetch) {
  if (!/^\d{5}$/.test(zip || '')) throw new Error('Enter a five-digit ZIP code.');
  const query = new URLSearchParams({ 'filter.zipCode.near': zip, 'filter.limit': '8' });
  const response = await fetcher(`${ROOT}/locations?${query}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error('Kroger store search failed.');
  const result = await response.json();
  return (result.data || []).filter((store) => /^\d{1,12}$/.test(store.locationId || '') && store.name).slice(0, 8).map((store) => ({
    id: store.locationId,
    name: store.name,
    label: [store.name, store.address?.addressLine1, store.address?.city].filter(Boolean).join(' · '),
  }));
}

function quotedPrice(product) {
  const price = product?.items?.[0]?.price;
  const regular = Number(price?.regular);
  const promo = Number(price?.promo);
  const promoApplies = Number.isFinite(promo) && promo > 0 && (!Number.isFinite(regular) || promo < regular);
  const amount = promoApplies ? promo : regular;
  if (!Number.isFinite(amount) || amount <= 0 || amount > 500) return null;
  return { amount, kind: promoApplies ? 'promo' : 'regular', size: product.items?.[0]?.size || '' };
}

export async function findKrogerProducts(term, locationId, accessToken, fetcher = fetch) {
  if (typeof term !== 'string' || !term.trim() || term.length > 160 || !/^\d{1,12}$/.test(locationId || '')) {
    throw new Error('Choose a Kroger store and enter a product name.');
  }
  const query = new URLSearchParams({ 'filter.term': term.trim(), 'filter.locationId': locationId, 'filter.limit': '5' });
  const response = await fetcher(`${ROOT}/products?${query}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error('Could not look up products at this Kroger store.');
  const result = await response.json();
  return (result.data || []).filter(item => /^\d{8,14}$/.test(item.upc || '') && item.description).map(item => ({
    upc: item.upc,
    name: item.description,
    size: item.items?.[0]?.size || '',
    ...(quotedPrice(item) ? { price: quotedPrice(item) } : {}),
  }));
}

export async function krogerProductQuote(term, locationId, accessToken, fetcher = fetch) {
  if (typeof term !== 'string' || !term.trim() || term.length > 80 || !/^\d{1,12}$/.test(locationId || '')) return null;
  const query = new URLSearchParams({ 'filter.term': term.trim(), 'filter.locationId': locationId, 'filter.limit': '3' });
  const response = await fetcher(`${ROOT}/products?${query}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) return null;
  const result = await response.json();
  for (const product of result.data || []) {
    const price = quotedPrice(product);
    if (!price || !product.description) continue;
    return { item: term.trim(), product: product.description, ...price };
  }
  return null;
}

export async function addKrogerCart(items, accessToken, fetcher = fetch) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 50 || items.some(item =>
    !/^\d{8,14}$/.test(item?.upc || '') || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 50
  ) || new Set(items.map(item => item.upc)).size !== items.length) {
    throw new Error('Review the selected Kroger products and package quantities.');
  }
  const response = await fetcher(`${ROOT}/cart/add`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: items.map(({ upc, quantity }) => ({ upc, quantity })) }),
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error('Kroger did not confirm the cart update. Check your cart before trying again.');
}
