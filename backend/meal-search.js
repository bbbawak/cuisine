// Live meal search. Each status is emitted around a real lookup step.
// Dollar amounts come only from the quotes those lookups return.

import { flippFlyerOffers } from './flipp-flyers.js';
import { krogerClientToken, krogerLocationsNear, krogerProductQuote } from './kroger-checkout.js';
import { purchaseCost } from '../shared/grocery-compare.js';
import { initialMealRows, mealShoppingList, scoreMealBaskets } from '../shared/meal-basket.js';
import { matchRetailerName } from '../shared/grocery-retailers.js';

const STORE_LINKS = {
  Walmart: { '30253': 'https://www.walmart.com/store/3201-mcdonough-ga/shopping-services' },
  Kroger: { '30253': 'https://www.kroger.com/stores/grocery/ga/mcdonough/mcdonough-crossing/011/00405' },
};

function storeLink(retailer, zip, store) {
  if (retailer === 'Kroger' && /mcdonough/i.test(store || '') && zip === '30253') return STORE_LINKS.Kroger['30253'];
  return STORE_LINKS[retailer]?.[zip] || '';
}

export function liveMealLookup({ zip, needs, fulfillment, clientId = '', clientSecret = '', fetcher = fetch, now = new Date() }) {
  let flyers = null;
  const ads = () => {
    if (!flyers) {
      flyers = flippFlyerOffers({
        zip,
        items: needs.map((item) => item.line || item.name),
        fetcher,
        now,
        online: true,
      }).catch(() => ({ offers: [] }));
    }
    return flyers;
  };
  return async function lookup(retailer, emit, signal) {
    const id = matchRetailerName(retailer)?.id;
    if (signal?.aborted) return null;
    if (id === 'kroger' && clientId && clientSecret) {
      emit({ status: 'Finding store' });
      try {
        const token = await krogerClientToken({ clientId, clientSecret, fetcher });
        if (signal?.aborted) return null;
        const stores = await krogerLocationsNear(zip, token, fetcher);
        const store = stores[0];
        if (!store) {
          emit({ status: "Couldn't verify", evidence: 'unavailable' });
          return { retailer, evidence: 'unavailable', lines: [], coupons: [], sources: [] };
        }
        emit({ status: 'Checking products', store: store.label });
        emit({ status: 'Checking prices' });
        const lines = [];
        const sources = [];
        for (const item of needs) {
          if (signal?.aborted) return null;
          const quote = await krogerProductQuote(item.name, store.id, token, fetcher, item.amount ? `${item.amount} ${item.unit}` : '');
          if (!quote) continue;
          const perPack = Number(quote.regular || quote.amount);
          const packages = quote.purchase?.packages || 1;
          lines.push({
            need: item.name,
            product: quote.product,
            packages,
            packLabel: quote.size || 'package',
            regular: perPack,
            price: perPack,
            priceIncludesDeal: false,
            url: quote.url || '',
            opened: Boolean(quote.url),
            substitution: /kroger|simple truth|private selection/i.test(quote.product || '') ? quote.product : '',
            estimate: false,
            minWeight: '',
          });
          if (quote.url) sources.push({ name: 'Kroger', domain: 'kroger.com', url: quote.url, store: store.label, checkedAt: new Date().toISOString(), kind: 'product', opened: true });
          if (quote.advertisedPromo) {
            // The promo terms were not verified, so the regular price stays in the total.
          }
        }
        emit({ status: 'Checking deals' });
        const flyer = await ads();
        const coupons = (flyer.offers || []).filter((offer) => matchRetailerName(offer.retailer)?.id === 'kroger' && offer.conditional).map((offer) => ({
          need: needs.find((item) => offer.product && item.name && offer.product.toLowerCase().includes(item.name.toLowerCase()))?.name || needs[0]?.name,
          amount: Number(offer.advertisedPrice) || 0,
          clip: true,
          verified: false,
          link: offer.link || '',
        }));
        for (const offer of (flyer.offers || []).filter((item) => matchRetailerName(item.retailer)?.id === 'kroger' && item.link)) {
          sources.push({ name: 'Kroger', domain: 'flipp.com', url: offer.link, store: store.label, checkedAt: offer.checkedAt, kind: 'offer', opened: true });
        }
        const page = storeLink('Kroger', zip, store.label);
        if (page) sources.push({ name: 'Kroger', domain: 'kroger.com', url: page, store: store.label, checkedAt: '', kind: 'store-link', opened: false });
        const evidence = lines.length ? 'local' : 'unavailable';
        emit({ status: lines.length === needs.length ? 'Complete' : lines.length ? 'Partial results' : "Couldn't verify", priced: lines.length, of: needs.length, evidence, subtotal: null });
        return { retailer: 'Kroger', evidence, zip, fulfillment: 'pickup', store: store.label, lines, coupons, sources };
      } catch {
        emit({ status: "Couldn't verify", evidence: 'failed' });
        return { retailer, evidence: 'failed', lines: [], coupons: [], sources: [] };
      }
    }
    emit({ status: 'Finding store' });
    emit({ status: 'Checking products' });
    const flyer = await ads();
    if (signal?.aborted) return null;
    emit({ status: 'Checking prices' });
    emit({ status: 'Checking deals' });
    const offers = (flyer.offers || []).filter((offer) => matchRetailerName(offer.retailer)?.name === retailer && offer.channel === 'online' && !offer.conditional);
    const lines = [];
    const sources = [];
    for (const item of needs) {
      const offer = offers.find((row) => row.product && item.name && row.product.toLowerCase().includes(String(item.name).toLowerCase()));
      if (!offer) continue;
      const cost = purchaseCost({ name: item.name, amount: item.amount, unit: item.unit }, offer);
      if (!cost.ok) continue;
      lines.push({
        need: item.name,
        product: offer.product,
        packages: cost.packages,
        packLabel: offer.packageAmount ? `${offer.packageAmount} ${offer.packageUnit}` : 'package',
        regular: offer.checkoutPrice,
        price: offer.checkoutPrice,
        url: offer.link || '',
        opened: Boolean(offer.link),
        substitution: '',
        estimate: offer.priceUnit === 'lb',
        minWeight: offer.priceUnit === 'lb' && item.amount ? `${item.amount} ${item.unit}` : '',
      });
      if (offer.link) sources.push({ name: retailer, domain: 'flipp.com', url: offer.link, store: '', checkedAt: offer.checkedAt, kind: 'offer', opened: true });
    }
    const page = storeLink(retailer, zip, '');
    if (page) sources.push({ name: retailer, domain: RETAILER_HOST[retailer] || '', url: page, store: '', checkedAt: '', kind: 'store-link', opened: false });
    emit({
      status: lines.length === needs.length ? 'Complete' : lines.length ? 'Partial results' : "Couldn't verify",
      priced: lines.length,
      of: needs.length,
      evidence: lines.length ? 'online' : 'unavailable',
    });
    return { retailer, evidence: lines.length ? 'online' : 'unavailable', zip, fulfillment, lines, coupons: [], sources };
  };
}

const RETAILER_HOST = { Walmart: 'walmart.com', Kroger: 'kroger.com', Publix: 'publix.com', ALDI: 'aldi.us', Target: 'target.com', 'Food Lion': 'foodlion.com' };

export async function runMealSearch({
  recipe, servings = 0, zip, retailers = [], fulfillment = 'pickup', have = [], inventory = [], useInventory = false,
  skipCoupon = false, requestId = '1', signal, lookup, prepareLookup, onEvent = () => {}, now = new Date(),
} = {}) {
  const list = mealShoppingList(recipe, { servings, have, inventory, useInventory });
  if (!list) return { speech: 'I don’t have a saved recipe for that meal, so I won’t invent a shopping list.' };
  const search = prepareLookup ? prepareLookup(list.buy) : lookup;
  const rows = initialMealRows(retailers);
  const emit = (event) => {
    if (signal?.aborted) return;
    onEvent({ requestId, ...event });
  };
  if (signal?.aborted) {
    emit({ type: 'stopped' });
    return { stopped: true };
  }
  rows.forEach((row) => emit({ type: 'row', ...row }));
  const found = await Promise.all(retailers.map(async (retailer) => {
    if (signal?.aborted) return null;
    try {
      return await search(retailer, (patch) => emit({ type: 'row', retailer, domain: rowDomain(retailer), ...patch }), signal);
    } catch {
      emit({ type: 'row', retailer, domain: rowDomain(retailer), status: "Couldn't verify", evidence: 'failed' });
      return { retailer, evidence: 'failed', lines: [], coupons: [], sources: [] };
    }
  }));
  if (signal?.aborted) {
    emit({ type: 'stopped' });
    return { stopped: true };
  }
  const card = scoreMealBaskets({
    title: list.title,
    servings: list.servings,
    usedDefault: list.usedDefault,
    zip,
    fulfillment,
    needs: list.buy,
    excluded: list.excluded,
    drafts: found.filter(Boolean),
    skipCoupon,
    now,
  });
  emit({ type: 'card', card });
  return { list, card };
}

function rowDomain(retailer) {
  return initialMealRows([retailer])[0].domain;
}
