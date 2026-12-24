import { groceryQuantityError, readAmount } from './grocery-merge.js';
import { splitGroceryQuantity } from './grocery-package-cost.js';

// A comma within an explicit leading decimal measurement is not an item
// separator (1,5 lb rice). All other commas and newlines still separate items.
function splitMarketQuery(value) {
  return value.split(/\n+/).flatMap(line => {
    const out = [];
    let start = 0;
    for (let index = 0; index < line.length; index++) {
      if (line[index] !== ",") continue;
      const left = line.slice(start, index).trim();
      const right = line.slice(index + 1);
      // Only the first numeric token may contain a decimal comma, and it
      // must precede a recognized unit + food in the candidate item.
      if (/^\d+$/.test(left) && /^\d+\s*[a-z]+\s+/i.test(right)) {
        const next = right.split(",")[0];
        if (splitGroceryQuantity(left + "," + next).amount) continue;
      }
      out.push(line.slice(start, index)); start = index + 1;
    }
    out.push(line.slice(start));
    return out;
  });
}

// Preserve measured needs when asking the existing price-comparison API.
// Never assume an unmeasured item is one package.
export function marketSearchItems(query, rows = []) {
  if (!String(query || '').trim()) {
    const invalid = rows.find(row => row && !row.done && String(row.amount || '').trim() && groceryQuantityError(row.amount));
    if (invalid) return { items: [], error: 'Review the quantity for ' + String(invalid.name || 'this item') + ' before comparing prices.' };
  }
  const source = String(query || '').trim()
    ? splitMarketQuery(String(query))
    : rows.filter(row => row && !row.done).map(row => {
      const amount = String(row.amount || '').trim();
      const name = String(row.name || '').trim();
      if (!name) return '';
      // A bare number is an explicit count, not a weight.
      const parsed = readAmount(amount);
      return amount ? `${parsed.amount !== null && !parsed.unit ? amount + ' ct' : amount} ${name}` : name;
    });
  const seen = new Set();
  const ingredientNames = new Set();
  const items = [];
  for (const row of source) {
    const line = String(row || '').trim().replace(/\s+/g, ' ');
    if (!line || seen.has(line.toLowerCase())) continue;
    seen.add(line.toLowerCase());
    const name = splitGroceryQuantity(line).name.toLowerCase();
    if (ingredientNames.has(name)) return { items: [], error: 'Combine quantities for the same ingredient before comparing prices.' };
    ingredientNames.add(name);
    items.push(line);
  }
  // The live Kroger adapter checks at most 12 items per request.
  // Do not silently claim coverage for the remaining basket.
  if (items.length > 12) return { items: [], error: 'Compare up to 12 distinct items at a time. Your full grocery list stays saved separately.' };
  if (items.some(item => item.length < 2 || item.length > 80)) return { items: [], error: 'Use item names with quantities, each between 2 and 80 characters.' };
  return { items, error: '' };
}

export function marketSearchPath(zip, items, channel = 'pickup') {
  const params = new URLSearchParams({ zip, channel: channel === 'delivery' || channel === 'in-store' ? channel : 'pickup' });
  for (const item of items) params.append('item', item);
  return '/api/shopping/prices?' + params.toString();
}

// Keep URLs from optional retailer offers on https; no provider URL is trusted as executable.
export function marketHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export function marketMoney(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

// Maps is a user-operated navigation fallback; it never needs a Places key.
export function marketMapsUrl(kind, query = '', area = '', placeId = '') {
  const name = kind === 'grocery' ? 'grocery stores' : String(query).trim() || 'restaurants';
  const location = String(area).trim() || 'near me';
  const params = new URLSearchParams({ api: '1', query: [name, location].join(' ') });
  if (kind === 'restaurant' && /^[a-z0-9_-]{1,250}$/i.test(placeId)) params.set('query_place_id', placeId);
  return 'https://www.google.com/maps/search/?' + params.toString();
}
