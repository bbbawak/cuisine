// ZIP grocery comparison. A dollar amount is spoken only when that quote carries it.
// An online price never wins a local pickup or delivery ranking.

import { matchRetailerName, retailerById } from './grocery-retailers.js';

export const PRODUCT_LINKS = {
  'cranberry-cocktail': {
    kroger: 'https://www.kroger.com/p/ocean-spray-original-cranberry-juice-cocktail/0003120020007',
    walmart: 'https://www.walmart.com/ip/Ocean-Spray-Cranberry-Juice-Cocktail-64-fl-oz-Bottle/12166385',
    publix: 'https://delivery.publix.com/store/publix/products/34470-ocean-spray-juice-cocktail-cranberry-0-5-gal',
    target: 'https://www.target.com/p/-/A-12935714',
  },
  '100-cranberry': {
    aldi: 'https://www.aldi.us/store/aldi/products/20452535-nature-s-nectar-100-cranberry-juice-64-fl-oz',
  },
};

const FINDERS = {
  sams: 'https://www.samsclub.com/club-finder',
  'food-lion': 'https://stores.foodlion.com/',
  lidl: 'https://www.lidl.com/stores',
  ingles: 'https://www.ingles-markets.com/store-locations',
  costco: 'https://www.costco.com/warehouse-locations',
  'whole-foods': 'https://www.wholefoodsmarket.com/stores',
};

export function shoppingZip(value) {
  return String(value || '').match(/\b(\d{5})\b/)?.[1] || '';
}

export function resolveShoppingZip({ request = '', active = '', saved = '' } = {}) {
  return shoppingZip(request) || shoppingZip(active) || shoppingZip(saved) || '';
}

export function juiceVariant(text) {
  const value = String(text || '').toLowerCase();
  if (/100\s*%|100 percent/.test(value) && /cranberry/.test(value)) return '100-cranberry';
  if (/cranberry/.test(value) && /cocktail/.test(value)) return 'cranberry-cocktail';
  if (/cranberry juice/.test(value)) return 'cranberry-broad';
  return '';
}

function money(cents) {
  return `$${(Number(cents) / 100).toFixed(2)}`;
}

function retailerId(name) {
  return matchRetailerName(name)?.id || String(name || '').toLowerCase().replace(/[^a-z]/g, '');
}

export function productLink(retailer, variant) {
  const id = retailerId(retailer);
  return PRODUCT_LINKS[variant]?.[id] || FINDERS[id] || retailerById(id)?.finder || retailerById(id)?.search || '';
}

function serves(quote, zip) {
  const quoted = shoppingZip(quote.zip);
  return !quoted || quoted === zip;
}

function variantOf(quote) {
  return quote.variant || juiceVariant(`${quote.product || ''} ${quote.query || ''}`);
}

/**
 * Rank one product for one ZIP and one fulfillment method.
 * Local quotes from another ZIP, including a Publix page for 27587, are dropped.
 */
export function compareZipPrices({ zip, fulfillment = 'pickup', query = '', quotes = [] } = {}) {
  const asked = juiceVariant(query);
  const exactVariant = asked === 'cranberry-broad' ? 'cranberry-cocktail' : asked;
  const local = [];
  const online = [];
  const alternatives = [];
  const links = [];
  const failed = [];
  for (const quote of quotes) {
    const id = retailerId(quote.retailer);
    const kind = variantOf(quote);
    const row = {
      ...quote,
      retailerId: id,
      url: quote.url || productLink(quote.retailer, kind && kind !== 'cranberry-broad' ? kind : (exactVariant || 'cranberry-cocktail')),
    };
    if (quote.evidence === 'failed') {
      failed.push(row);
      continue;
    }
    if (!serves(row, zip)) continue;
    const method = row.fulfillment || (row.evidence === 'online' ? 'online' : 'pickup');
    if (row.evidence === 'local' && method !== fulfillment) continue;
    const alternative = row.match === 'alternative' || (exactVariant === '100-cranberry' && kind === 'cranberry-cocktail') || (exactVariant === 'cranberry-cocktail' && kind === '100-cranberry');
    if (alternative) {
      alternatives.push(row);
      continue;
    }
    const cents = Number.isInteger(row.regularCents) ? row.regularCents : row.priceCents;
    if (row.evidence === 'local' && Number.isInteger(cents)) local.push({ ...row, rankCents: cents });
    else if (row.evidence === 'online' && Number.isInteger(row.priceCents)) online.push(row);
    else links.push(row);
  }
  local.sort((a, b) => a.rankCents - b.rankCents);
  return { zip, fulfillment, query, variant: exactVariant || asked, local, online, alternatives, links, failed };
}

export function singleItemSpeech({ item, zip, stores = [], quotes = [] } = {}) {
  const named = stores.filter(Boolean);
  const hits = named.map((store) => {
    const quote = quotes.find((row) => new RegExp(`^${store}$`, 'i').test(row.retailer || row.store || '') && Number.isInteger(row.priceCents));
    const page = quotes.find((row) => new RegExp(`^${store}$`, 'i').test(row.retailer || row.store || '') && row.url);
    if (!quote && page?.url) return `${store}'s product page is ${page.url}, and it did not include a price I can verify, so I won’t guess one`;
    if (!quote) return `${store} has no current price I can verify, so I won’t guess one`;
    const amount = `$${(quote.priceCents / 100).toFixed(2)}`;
    const where = quote.url ? ` Listed at ${quote.url}.` : '';
    return `${store} shows ${amount} for ${quote.product || item}.${where}`;
  });
  const found = quotes.some((row) => Number.isInteger(row.priceCents));
  const spoken = hits.map((line) => (line.endsWith('.') ? line : `${line}.`)).join(' ');
  return [
    `I checked ${item} near ${zip}${named.length ? ` at ${named.join(' and ')}` : ''}.`,
    spoken,
    found ? 'A web listing is not a live cart price.' : '',
    'A price check does not change your grocery list, a cart, or an order.',
  ].filter(Boolean).join(' ');
}

export function itemCompareSpeech({ item, zip, channel = 'pickup', ranked, checkedAt = '' } = {}) {
  const base = zipCompareSpeech(ranked);
  const rows = [...(ranked?.local || []), ...(ranked?.online || [])];
  const product = rows.find((row) => row.product && !new RegExp(`^${item}$`, 'i').test(row.product))?.product || item;
  const links = rows.filter((row) => row.url).map((row) => `${row.retailer} ${row.url}`);
  const shelf = channel === 'in-store'
    ? 'A national product page is not the shelf price at a branch, so I am not using it as the walk-in price.'
    : `I checked national product pages for ${channel}. That is not a branch shelf price.`;
  const stamp = checkedAt ? `Checked ${String(checkedAt).replace(/\.\d{3}Z$/, 'Z')}.` : '';
  return [base, product ? `Product: ${product}.` : '', links.length ? `Sources: ${links.join(' ')}` : '', stamp, shelf]
    .filter(Boolean).join(' ');
}

export function zipCompareSpeech(ranked) {
  if (!ranked) return '';
  const local = ranked.local || [];
  const online = ranked.online || [];
  const sentences = [];
  if (local.length === 1) {
    const row = local[0];
    const size = /64/.test(String(row.size || '')) ? 'the 64-ounce bottle' : (row.size || 'it');
    sentences.push(`${row.store || row.retailer} lists ${size} at ${money(row.rankCents)}.`);
  } else if (local.length > 1) {
    const best = local[0];
    sentences.push(`The lowest verified ${ranked.fulfillment} price I found is ${money(best.rankCents)} at ${best.store || best.retailer}.`);
  }
  if (online.length) {
    const bits = online.slice(0, 3).map((row) => `${row.retailer} shows ${money(row.priceCents)} online`);
    const joined = bits.length === 1 ? bits[0] : `${bits.slice(0, -1).join(' and ')} and ${bits[bits.length - 1]}`;
    const which = online.length === 1 ? 'that price' : (online.length === 2 ? 'those two' : 'those prices');
    sentences.push(`${joined}. I couldn’t verify ${which} for ${ranked.fulfillment} near you.`);
  }
  if (!local.length && !online.length) sentences.push('I don’t have a verified local price for that product, so I won’t guess one.');
  return sentences.join(' ');
}

export function promoSpeech(quote) {
  if (!quote || !Number.isInteger(quote.promoCents)) return '';
  const regular = Number.isInteger(quote.regularCents) ? ` The regular price remains ${money(quote.regularCents)}.` : '';
  return `That ${money(quote.promoCents)} price was advertised, and the deal terms are unverified.${regular}`;
}

export function basketSpeech({ store, complete = false, subtotalCents = null, missing = [], feeCents = null } = {}) {
  const amount = Number.isInteger(subtotalCents) ? `${money(subtotalCents)} before fees` : 'no verified subtotal';
  const gap = missing.length ? ` Missing: ${missing.join(', ')}.` : '';
  const fee = Number.isInteger(feeCents) ? ` Verified fees ${money(feeCents)}.` : ' Fees were not verified.';
  return `${complete ? 'Complete basket' : 'Partial subtotal'} at ${store}: ${amount}.${gap}${fee}`.replace(/\s+/g, ' ').trim();
}

export function evidenceLabel(quote) {
  if (quote?.evidence === 'online') return 'Online price · local price unverified';
  if (quote?.evidence === 'local') return `${quote.fulfillment || 'pickup'} price`;
  if (quote?.evidence === 'failed') return 'Lookup failed';
  return 'Shopping link';
}
