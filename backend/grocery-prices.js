import { splitGroceryQuantity, summarizeGroceryBaskets } from '../shared/grocery-package-cost.js';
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
  const incomplete = [];
  const unsupported = [...UNSUPPORTED];
  const checkedAt = new Date().toISOString();
  const id = String(clientId || '').trim();
  const secret = String(clientSecret || '').trim();
  const connected = { kroger: Boolean(id && secret) };

  if (id && !secret) incomplete.push('Kroger');

  if (!/^\d{5}$/.test(String(zip || ''))) {
    return {
      places, quotes, unavailable,
      notConnected: connected.kroger || incomplete.length ? [] : ['Kroger'],
      incomplete, unsupported, connected, checkedAt, priced: false,
    };
  }

  if (!connected.kroger) {
    if (!incomplete.length) notConnected.push('Kroger');
    return { places, quotes, unavailable, notConnected, incomplete, unsupported, connected, checkedAt, priced: false };
  }

  try {
    const token = await krogerClientToken({ clientId, clientSecret, fetcher });
    const stores = await krogerLocationsNear(String(zip), token, fetcher);
    if (!stores.length) {
      unavailable.push('Kroger');
      return { places, quotes, unavailable, notConnected, incomplete, unsupported, connected, checkedAt, priced: false };
    }
    for (const store of stores) places.push({ retailer: 'Kroger', id: store.id, name: store.name, label: store.label });
    const requests = [...new Set(items.map(item => String(item || '').trim()).filter(item => item.length >= 2 && item.length <= 80))].map(splitGroceryQuantity);
    const measured = requests.some(item => item.amount);
    const lookup = requests.slice(0, 12);
    const pricedStores = measured ? stores.slice(0, 2) : stores.slice(0, 1);
    for (const store of pricedStores) {
      for (let i = 0; i < lookup.length; i += 4) {
        const found = await Promise.all(lookup.slice(i, i + 4).map(({ name, amount }) =>
          krogerProductQuote(name, store.id, token, fetcher, amount).catch(() => null)));
        for (const quote of found) {
          if (quote) quotes.push({ ...quote, retailer: 'Kroger', storeId: store.id, store: store.label || store.name, checkedAt });
        }
      }
    }
    if (requests.length && !quotes.length) unavailable.push('Kroger');
    const baskets = summarizeGroceryBaskets(requests, quotes);
    return { places, quotes, baskets, unavailable, notConnected, incomplete, unsupported, connected, checkedAt, priced: quotes.length > 0 };
  } catch {
    unavailable.push('Kroger');
  }

  return { places, quotes, unavailable, notConnected, incomplete, unsupported, connected, checkedAt, priced: quotes.length > 0 };
}
