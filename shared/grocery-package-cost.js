import { readAmount, readQuantityPrefix } from './grocery-merge.js';

const GRAMS = { g: 1, gram: 1, grams: 1, kg: 1000, oz: 28.349523125, ounce: 28.349523125, ounces: 28.349523125, lb: 453.59237, lbs: 453.59237, pound: 453.59237, pounds: 453.59237 };
const US_TEASPOON_ML = 4.92892159375;
const VOLUME = {
  ml: 1, l: 1000, tsp: US_TEASPOON_ML, teaspoons: US_TEASPOON_ML, teaspoon: US_TEASPOON_ML,
  tbsp: 3 * US_TEASPOON_ML, tablespoon: 3 * US_TEASPOON_ML, tablespoons: 3 * US_TEASPOON_ML,
  'fl oz': 6 * US_TEASPOON_ML, cup: 48 * US_TEASPOON_ML, cups: 48 * US_TEASPOON_ML,
};

function measurement(text) {
  const parsed = readAmount(text);
  const count = parsed.amount;
  const unit = parsed.unit;
  if (count === null || count <= 0) return null;
  if (/^(?:pieces?|pcs?|each|ct|counts?)$/.test(unit)) return { family: 'count', amount: count };
  if (Object.prototype.hasOwnProperty.call(GRAMS, unit)) return { family: 'mass', amount: count * GRAMS[unit] };
  if (Object.prototype.hasOwnProperty.call(VOLUME, unit)) return { family: 'volume', amount: count * VOLUME[unit] };
  return null;
}

export function splitGroceryQuantity(line) {
  const parsed = readQuantityPrefix(line);
  const parts = parsed.remainder.match(/^(fl\s+oz|[a-z]+)\s+(.+)$/i);
  const amount = parts ? parsed.quantity + ' ' + parts[1] : '';
  return parsed.amount !== null && parts && measurement(amount)
    ? { name: parts[2], amount }
    : { name: parsed.text, amount: '' };
}

function packageMeasurement(size, family) {
  const multi = String(size || '').match(/^(\d+)\s*ct\s*\/\s*(.+)$/i);
  if (!multi) return measurement(size);
  if (family === 'count') return measurement(multi[1] + ' ct');
  const perItem = measurement(multi[2]);
  if (!perItem || perItem.family === 'count' || Number(multi[1]) < 1) return null;
  return { ...perItem, amount: Number(multi[1]) * perItem.amount };
}

export function purchaseCost(needed, size, regular) {
  const demand = measurement(needed);
  const pack = packageMeasurement(size, demand?.family);
  if (!demand || !pack || pack.family !== demand.family || !Number.isFinite(regular) || regular <= 0) return null;
  const packages = Math.ceil(demand.amount / pack.amount - 1e-9);
  if (packages < 1 || packages > 100) return null;
  const perUnit = pack.family === 'count' ? 1 : 1000;
  const unit = pack.family === 'count' ? 'each' : pack.family === 'mass' ? 'kg' : 'L';
  return { packages, total: Math.round(packages * regular * 100) / 100, unitCost: Math.round(regular / pack.amount * perUnit * 100) / 100, unit };
}

export function packageSurplus(needed, size, packages) {
  const demand = measurement(needed);
  const pack = packageMeasurement(size, demand?.family);
  if (!demand || !pack || demand.family !== pack.family || !Number.isInteger(packages) || packages < 1) return null;
  const amount = Math.max(0, Math.round(pack.amount * packages - demand.amount));
  return amount ? { amount, unit: pack.family === 'count' ? 'pieces' : pack.family === 'mass' ? 'g' : 'ml' } : null;
}

export function summarizeGroceryBaskets(requests, quotes) {
  if (!requests.some(item => item.amount)) return [];
  const byStore = new Map();
  for (const quote of quotes) {
    const lines = byStore.get(quote.storeId) || [];
    lines.push(quote);
    byStore.set(quote.storeId, lines);
  }
  return [...byStore].map(([storeId, lines]) => {
    const missing = requests.filter(item => !lines.some(line => line.item === item.name && line.purchase)).map(item => item.name);
    const subtotal = Math.round(lines.reduce((sum, line) => sum + (line.purchase?.total || 0), 0) * 100) / 100;
    return { storeId, store: lines[0].store, complete: !missing.length, missing, subtotal };
  }).sort((a, b) => Number(b.complete) - Number(a.complete) || a.subtotal - b.subtotal);
}
