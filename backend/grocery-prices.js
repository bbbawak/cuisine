import { krogerClientToken, krogerLocationsNear, krogerProductQuote } from './kroger-checkout.js';

const UNSUPPORTED = ['Walmart', 'Publix', 'ALDI', 'Target', 'Costco'];

/**
 * Live location prices. Dollar amounts appear only from retailer responses.
 * - notConnected: adapter keys missing (never attempted)
 * - unavailable: attempted and the retailer did not return usable prices/locations
 * - unsupported: no Cuisine adapter (honest gap, not a failed lookup)
 */
export async function buildPriceCoverage({ zip, items = [], clientId = '', clientSecret = '', fetcher = fetch } = {}) {
  const places = [];
  const quotes = [];
  const unavailable = [];
  const notConnected = [];
  const unsupported = [...UNSUPPORTED];
  const checkedAt = new Date().toISOString();
  const connected = { kroger: Boolean(String(clientId || '').trim() && String(clientSecret || '').trim()) };

  if (!/^\d{5}$/.test(String(zip || ''))) {
    return {
      places, quotes, unavailable, notConnected: connected.kroger ? [] : ['Kroger'],
      unsupported, connected, checkedAt, priced: false,
    };
  }

  if (!connected.kroger) {
    notConnected.push('Kroger');
    return { places, quotes, unavailable, notConnected, unsupported, connected, checkedAt, priced: false };
  }

  try {
    const token = await krogerClientToken({ clientId, clientSecret, fetcher });
    const stores = await krogerLocationsNear(String(zip), token, fetcher);
    if (!stores.length) {
      unavailable.push('Kroger');
      return { places, quotes, unavailable, notConnected, unsupported, connected, checkedAt, priced: false };
    }
    for (const store of stores) places.push({ retailer: 'Kroger', id: store.id, name: store.name, label: store.label });
    const names = [...new Set(items.map((item) => String(item || '').trim()).filter((item) => item.length >= 2 && item.length <= 40))].slice(0, 6);
    for (const name of names) {
      const quote = await krogerProductQuote(name, stores[0].id, token, fetcher);
      if (!quote) continue;
      quotes.push({
        retailer: 'Kroger',
        store: stores[0].label || stores[0].name,
        item: quote.item,
        product: quote.product,
        amount: quote.amount,
        kind: quote.kind,
        size: quote.size,
        checkedAt,
      });
    }
    if (names.length && !quotes.length) unavailable.push('Kroger');
  } catch {
    unavailable.push('Kroger');
  }

  return { places, quotes, unavailable, notConnected, unsupported, connected, checkedAt, priced: quotes.length > 0 };
}
