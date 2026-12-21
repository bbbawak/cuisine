import { publicGroceryPrices } from './grocery-public-prices.js';
import { buildPriceCoverage } from './grocery-prices.js';
import { flippFlyerOffers } from './flipp-flyers.js';
import { compareDeals, composeGrocerySpeech } from '../shared/grocery-compare.js';
import { compareZipPrices, itemCompareSpeech, juiceVariant, productLink, promoSpeech, singleItemSpeech, zipCompareSpeech } from '../shared/grocery-zip-compare.js';
import { webStorePrices } from './web-prices.js';

export async function buildGroceryComparison({
  zip,
  items = [],
  constraints = {},
  clientId = '',
  clientSecret = '',
  fetcher = fetch,
  now = new Date(),
  zipSource = '',
  offerRemember = false,
} = {}) {
  const requested = (constraints.retailers || []).map((store) => String(store || '').trim()).filter(Boolean);
  const krogerSelected = !requested.length || requested.some(store => /^kroger$/i.test(store));
  const validZip = /^\d{5}$/.test(String(zip || ''));
  const publicItem = String(items[0] || '');
  const publicRetailers = requested.length ? requested : ['Kroger', 'Walmart'];
  const [coverage, flyers, publicRows] = await Promise.all([
    krogerSelected ? buildPriceCoverage({ zip, items, clientId, clientSecret, fetcher })
      : Promise.resolve({ places: [], quotes: [], baskets: [], checkedAt: now.toISOString(), priced: false }),
    validZip ? flippFlyerOffers({ zip, items: items.slice(0, 8), fetcher, now, online: requested.length > 0 }).catch(() => ({ offers: [], errors: items, source: 'flipp' }))
      : Promise.resolve({ offers: [], errors: [] }),
    validZip && items.length === 1
      ? publicGroceryPrices({ zip, item: publicItem, retailers: publicRetailers, fetcher }).catch(() => [])
      : Promise.resolve([]),
  ]);
  const comparison = compareDeals({ items, offers: flyers.offers, constraints, now });
  comparison.requested = requested;
  comparison.item = String(items[0] || '').replace(/^\d+(?:\.\d+)?\s*(?:lb|lbs|oz|ct)\s+/i, '').trim();
  comparison.flyerErrors = flyers.errors || [];
  comparison.checkedAt = coverage.checkedAt;
  const cents = (value) => {
    const amount = Number(value);
    return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) : null;
  };
  const query = String(items[0] || '');
  const variant = juiceVariant(query);
  const channel = constraints.channel || 'pickup';
  const channelCoverage = channel === 'pickup' ? coverage : { ...coverage, quotes: [], baskets: [], priced: false };
  const ranked = items.length === 1 ? compareZipPrices({
    zip,
    fulfillment: channel,
    query,
    quotes: [
      ...(channelCoverage.quotes || []).map((quote) => ({
        retailer: 'Kroger',
        store: quote.store,
        zip,
        fulfillment: constraints.channel === 'delivery' ? 'delivery' : 'pickup',
        product: quote.product || quote.item || query,
        size: quote.size || '',
        regularCents: cents(quote.regular || quote.amount),
        priceCents: cents(quote.regular || quote.amount),
        promoCents: cents(quote.advertisedPromo),
        promoTerms: quote.advertisedPromo ? 'unverified' : '',
        evidence: 'local',
        url: quote.url || productLink('Kroger', variant === 'cranberry-broad' ? 'cranberry-cocktail' : variant),
      })),
      ...publicRows,
      ...(comparison.advertised || []).filter(offer => !offer.conditional && !offer.expired
        && (!requested.length || requested.includes(offer.retailer))
        && !publicRows.some(row => row.retailer === offer.retailer && row.evidence === 'online')).map((offer) => ({
        retailer: offer.retailer,
        store: offer.store,
        product: offer.product,
        priceCents: cents(offer.checkoutPrice ?? offer.advertisedPrice),
        evidence: 'online',
        fulfillment: 'online',
        url: offer.link || productLink(offer.retailer, variant === 'cranberry-broad' ? 'cranberry-cocktail' : variant),
      })),
    ],
  }) : null;
  comparison.publicSources = publicRows;
  const offer = comparison.advertised?.find(row => row.conditional && /\b(?:buy (?:2|two)|2 for)\b/i.test(row.dealNote)
    && (!requested.length || requested.includes(row.retailer)));
  const local = ranked?.local.find(row => !offer || row.retailer === offer.retailer);
  comparison.quantityOffer = { offer, regular: local ? local.rankCents / 100 : null };
  const rankedSpeech = ranked ? zipCompareSpeech(ranked) : '';
  const promo = ranked?.local?.find((quote) => quote.promoTerms === 'unverified' && Number.isInteger(quote.promoCents));
  const storePriced = (store) => publicRows.some((row) => new RegExp(`^${store}$`, 'i').test(row?.retailer || '') && Number.isInteger(row?.priceCents));
  const everyStorePriced = requested.length > 0 && requested.every(storePriced);
  let webQuotes = [];
  if (validZip && items.length === 1 && requested.length && !everyStorePriced) {
    webQuotes = await webStorePrices({ item: query, stores: requested.filter((store) => !storePriced(store)), zip, fetcher }).catch(() => []);
  }
  const namedItem = items.length === 1 && requested.length;
  const rankedPrice = Boolean(ranked?.online?.length || ranked?.local?.length);
  const speech = !validZip
    ? 'What ZIP code should I use to check nearby grocery stores and deals?'
    : namedItem && rankedPrice
      ? itemCompareSpeech({ item: query, zip, channel, ranked, checkedAt: coverage.checkedAt })
      : namedItem && !everyStorePriced
      ? singleItemSpeech({
        item: query,
        zip,
        stores: requested,
        quotes: [
          ...publicRows.filter((row) => Number.isInteger(row?.priceCents) || row?.url),
          ...webQuotes,
          ...(coverage.quotes || []).filter((quote) => Number(quote.amount) > 0).map((quote) => ({
            retailer: 'Kroger',
            product: quote.product || query,
            priceCents: Math.round(Number(quote.amount) * 100),
            url: quote.url || '',
          })),
        ],
      })
      : [rankedSpeech && ranked?.online.length
        ? rankedSpeech
        : composeGrocerySpeech({ zip, coverage: channelCoverage, comparison, zipSource, offerRemember }),
      offer ? `${offer.retailer} advertises ${offer.product}: ${offer.dealNote}. I left the offer out of the total until its terms are confirmed.` : (promo ? promoSpeech(promo) : ''),
      ranked?.links.length ? `I found product pages from ${ranked.links.map(row => row.retailer).join(' and ')}. Use the links to select your store and check ${channel}.` : '']
        .filter(Boolean).join(' ');
  return { coverage: channelCoverage, comparison, speech, writes: [] };
}
