import { resolveBranches } from './store-resolve.js';
import { adClipping, flippFlyerOffers } from './flipp-flyers.js';
import { chooseCoupon, couponQuantityLabel, couponSummary, quantityFromTerms } from '../shared/coupon-terms.js';

function officialUrls(item, branches) {
  const query = encodeURIComponent(item || '');
  return [
    'https://www.kroger.com/savings/weeklyad',
    `https://www.kroger.com/savings/cl/coupons/?query=${query}`,
    ...branches.map((branch) => branch?.url).filter((url) => /^https:\/\/www\.kroger\.com\//.test(String(url || ''))),
  ].slice(0, 4);
}

function offersFromPages(pages, item, retailer) {
  const word = String(item || '').replace(/[^a-z]/gi, '');
  if (word.length < 3) return [];
  const found = [];
  for (const page of pages) {
    const text = String(page.text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const hit = text.match(new RegExp(`.{0,160}\\b${word}\\b.{0,160}`, 'i'));
    if (!hit) continue;
    const window = hit[0];
    const minQuantity = quantityFromTerms({ dealNote: window });
    const dates = [...window.matchAll(/\b(20\d\d-\d\d-\d\d)\b/g)].map((match) => match[1]);
    if (!minQuantity || dates.length < 2) continue;
    found.push({
      retailer,
      product: window.trim().slice(0, 120),
      dealNote: window.trim().slice(0, 160),
      link: page.url,
      validFrom: dates[0],
      validTo: dates[1],
      minQuantity,
      size: (window.match(/\b\d+(?:\.\d+)?\s*(?:lb|oz|ct)\b/i) || [])[0] || '',
      loyalty: /\b(?:clip|digital coupon|with card|loyalty)\b/i.test(window) ? 'clip or loyalty required' : '',
      source: 'official-page',
    });
  }
  return found;
}

export async function lookupRetailerCoupons({ zip, item, stores = [], fetcher = fetch, searchFood } = {}) {
  const retailer = stores[0] || 'Kroger';
  const branches = retailer ? await resolveBranches(zip, [retailer], fetcher).catch(() => []) : [];
  const checked = [];
  const pages = [];
  for (const url of officialUrls(item, branches)) {
    try {
      const response = await fetcher(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(8000),
      });
      const text = response?.ok ? await response.text() : '';
      checked.push({ url, source: 'official-page', status: response?.status || 0 });
      if (text) pages.push({ url, text: text.slice(0, 200000) });
    } catch {
      checked.push({ url, source: 'official-page', status: 0 });
    }
  }
  const flyers = await flippFlyerOffers({ zip, items: item ? [item] : [], fetcher }).catch(() => ({ offers: [] }));
  checked.push({
    url: `https://backflipp.wishabi.com/flipp/items/search?locale=en-us&postal_code=${encodeURIComponent(zip || '')}&q=${encodeURIComponent(item || '')}`,
    source: 'flyer-search',
    status: Array.isArray(flyers.offers) ? 200 : 0,
  });
  const web = searchFood ? await searchFood({ query: item, zip, stores, purpose: 'coupon' }).catch(() => null) : null;
  for (const source of web?.sources || []) {
    if (/kroger\.com\/(?:savings|weekly|coupons)/i.test(source.url || '')) {
      checked.push({ url: source.url, source: 'web-citation', status: 0 });
    }
  }
  const flyerOffers = (flyers.offers || []).filter((offer) => new RegExp(retailer, 'i').test(offer.retailer || offer.store || '')).map((offer) => ({
    ...offer,
    minQuantity: quantityFromTerms(offer) || null,
  }));
  await Promise.all(flyerOffers.slice(0, 4).map(async (offer) => {
    if (!offer.flyerItemId) return;
    try {
      const response = await fetcher(`https://backflipp.wishabi.com/flipp/items/${offer.flyerItemId}`, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(8000),
      });
      const item = response?.ok ? (await response.json())?.item : null;
      const image = adClipping(item);
      if (image) {
        offer.image = image;
        offer.link = image;
      }
      const detail = String(item?.description || '').replace(/\s+/g, ' ').trim();
      if (detail) offer.size = detail.slice(0, 80);
    } catch { /* the search result still names the product */ }
  }));
  const choice = chooseCoupon([...offersFromPages(pages, item, retailer), ...flyerOffers], { item, retailer });
  const branch = branches[0] || null;
  return {
    zip,
    item,
    retailer,
    branch: branch ? {
      name: branch.name, street: branch.street, city: branch.city, postalCode: branch.postalCode, url: branch.url, miles: branch.miles,
    } : null,
    checked,
    checkedAt: new Date().toISOString(),
    offers: choice.offers,
    offer: choice.offer,
    verified: choice.verified,
    ambiguous: choice.ambiguous,
    web,
  };
}

export function couponSpeech(found, timeZone = 'America/New_York') {
  const item = found?.item || 'that item';
  const retailer = found?.retailer || 'the store';
  const zip = found?.zip || '';
  const row = found?.verified ? found.offer : found?.offers?.[0];
  if (found?.verified && found.offer) {
    return `${couponSummary(found.offer, timeZone)}. ${couponQuantityLabel(found.offer)}. The source is on the card. I have not changed a basket.`;
  }
  if (row) {
    return `${couponSummary(row, timeZone)}. ${couponQuantityLabel(row)}. I don’t see a separate buy-two coupon for ${item} at ${retailer}.`;
  }
  return `I couldn’t find a current ${item} coupon at ${retailer} for ZIP ${zip}. The card lists the pages I checked. Send the coupon text or a screenshot if you have a different one.`;
}
