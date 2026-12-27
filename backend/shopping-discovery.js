// Instacart Developer Platform v1. Nearby retailer discovery is separate from
// item inventory, prices, delivery slots, and the shopping-list link API.
const fail = (status, message) => Object.assign(new Error(message), { status });
export async function nearbyInstacartRetailers({ postalCode, countryCode = 'US', apiKey, development = false, fetcher = fetch } = {}) {
  const country = String(countryCode).trim().toUpperCase();
  const postal = String(postalCode || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!(country === 'US' && /^\d{5}$/.test(postal) || country === 'CA' && /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(postal))) {
    throw fail(400, 'Enter a five-digit US ZIP code or a valid Canadian postal code.');
  }
  if (!apiKey?.trim()) throw fail(503, 'Nearby retailer discovery is not connected. You can still choose a store on Instacart.');
  const host = development ? 'connect.dev.instacart.tools' : 'connect.instacart.com';
  const query = new URLSearchParams({ postal_code: postal, country_code: country });
  let response;
  try {
    response = await fetcher(`https://${host}/idp/v1/retailers?${query}`, {
      headers: { Authorization: `Bearer ${apiKey.trim()}`, Accept: 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(10000),
    });
  } catch { throw fail(502, 'Could not reach Instacart. Try again shortly.'); }
  if (!response.ok) throw fail(response.status === 429 ? 429 : 502, 'Instacart could not return nearby retailers. You can choose a store on the shopping list instead.');
  const data = await response.json().catch(() => null);
  if (!Array.isArray(data?.retailers)) throw fail(502, 'Instacart returned an invalid retailer list.');
  const retailers = [];
  const seen = new Set();
  for (const row of data.retailers) {
    const key = typeof row?.retailer_key === 'string' ? row.retailer_key.trim() : '';
    const name = typeof row?.name === 'string' ? row.name.trim() : '';
    if (!/^[a-z0-9_-]{1,100}$/i.test(key) || !name || name.length > 160 || seen.has(key)) continue;
    seen.add(key);
    retailers.push({ key, name });
    if (retailers.length === 100) break;
  }
  return { postalCode: postal, countryCode: country, retailers, provider: 'instacart', checkedAt: new Date().toISOString() };
}

// Without an Instacart key, Kroger's own store locator still answers "which stores are near me?".
// It lists Kroger-family stores only, and says so.
export async function nearbyKrogerRetailers({ postalCode, clientId, clientSecret, token, locations }) {
  const postal = String(postalCode || '').trim();
  if (!/^\d{5}$/.test(postal)) throw fail(400, 'Enter a five-digit US ZIP code.');
  if (!clientId || !clientSecret) throw fail(503, 'Nearby retailer discovery is not connected. You can still choose a store on Instacart.');
  let stores;
  try { stores = await locations(postal, await token({ clientId, clientSecret })); }
  catch { throw fail(502, 'Kroger could not return nearby stores just now. Try again shortly.'); }
  return {
    postalCode: postal, countryCode: 'US', provider: 'kroger', checkedAt: new Date().toISOString(),
    retailers: stores.slice(0, 8).map((store) => ({ key: `kroger-${store.id}`, name: store.label || store.name })),
  };
}
