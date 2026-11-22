import { krogerClientToken, krogerLocationsNear, krogerProductQuote } from './kroger-checkout.js';

const CHECKED = ['Kroger', 'Walmart', 'Publix', 'ALDI', 'Target', 'Costco'];

export async function buildPriceCoverage({ zip, items = [], clientId = '', clientSecret = '', fetcher = fetch } = {}) {
  const unavailable = [...CHECKED];
  const places = [];
  const quotes = [];
  const checkedAt = new Date().toISOString();
  if (!/^\d{5}$/.test(String(zip || '')) || !clientId || !clientSecret) {
    return { places, quotes, unavailable, checkedAt, priced: false };
  }
  try {
    const token = await krogerClientToken({ clientId, clientSecret, fetcher });
    const stores = await krogerLocationsNear(String(zip), token, fetcher);
    if (stores.length) {
      unavailable.splice(unavailable.indexOf('Kroger'), 1);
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
    }
  } catch {
    // A failed lookup stays in the unavailable list. It is not a price.
  }
  return { places, quotes, unavailable, checkedAt, priced: quotes.length > 0 };
}
