import { parseNeed } from '../shared/grocery-compare.js';
import { splitGroceryQuantity } from '../shared/grocery-package-cost.js';
import { offerMatchesNeed } from '../shared/grocery-compare.js';
import { matchRetailerName } from '../shared/grocery-retailers.js';

const SEARCH = 'https://backflipp.wishabi.com/flipp/items/search';

export function adClipping(raw) {
  const url = String(raw?.clean_image_url || raw?.clipping_image_url || raw?.cutout_image_url || raw?.image_url || '').replace(/^http:\/\//i, 'https://');
  return /^https:\/\/f\.wishabi\.net\/page_items\//.test(url) ? url : '';
}

function priceOf(value) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 && amount <= 500 ? amount : null;
}

export function normalizeFlippItem(raw, need, now = new Date(), { online = false } = {}) {
  if (!raw) return null;
  const ecommerce = raw.item_type === 'ecom';
  if (ecommerce && !online) return null;
  const product = String(raw.name || '').trim();
  const merchant = String(raw.merchant_name || '').trim();
  const advertisedPrice = priceOf(raw.current_price);
  if (!product || !merchant || !advertisedPrice) return null;
  if (!offerMatchesNeed(need, product)) return null;
  const post = String(raw.post_price_text || '').toLowerCase();
  const story = String(raw.sale_story || '').toLowerCase();
  const conditional = /\b(with card|loyalty|digital coupon|clip|member|mvp|buy (?:\d+|two|three)|must buy|\d+ for)\b/.test(`${post} ${story}`);
  const perPound = /\blb\b/.test(post);
  const size = product.match(/(\d+(?:\.\d+)?)\s*(lb|lbs|oz|ounces|ct|count)\b/i);
  const retailer = matchRetailerName(merchant);
  const validTo = String(raw.valid_to || '');
  const end = Date.parse(validTo);
  const expired = Number.isFinite(end) && end < (now instanceof Date ? now.getTime() : Date.parse(now));
  const id = raw.flyer_item_id || raw.id;
  const image = adClipping(raw);
  return {
    retailer: retailer?.name || merchant,
    retailerId: retailer?.id || '',
    store: merchant,
    product,
    advertisedPrice,
    checkoutPrice: conditional ? null : advertisedPrice,
    conditional,
    condition: conditional ? String(raw.post_price_text || raw.sale_story || 'card or coupon') : '',
    dealNote: [raw.sale_story, raw.post_price_text].map((part) => String(part || '').trim()).filter(Boolean).join('; ').slice(0, 80),
    priceUnit: perPound ? 'lb' : '',
    packageAmount: size ? Number(size[1]) : null,
    packageUnit: size ? (size[2].toLowerCase().startsWith('lb') ? 'lb' : size[2].toLowerCase().startsWith('oz') ? 'oz' : 'ct') : '',
    membership: retailer?.membership === true,
    channel: ecommerce ? 'online' : 'advertised',
    stockVerified: false,
    label: ecommerce ? 'Online advertised price · not an in-store shelf price' : 'Advertised deal · stock unverified',
    validFrom: String(raw.valid_from || ''),
    validTo,
    expired,
    image,
    flyerItemId: id ? String(id) : '',
    link: image || (id ? `https://flipp.com/item/${id}` : 'https://flipp.com/'),
    source: 'flipp',
    checkedAt: (now instanceof Date ? now : new Date(now)).toISOString(),
    potentialCoupon: 0,
    couponVerified: false,
  };
}

export async function flippFlyerOffers({ zip, items = [], fetcher = fetch, now = new Date(), online = false } = {}) {
  const offers = [];
  const errors = [];
  const names = [...new Set(items.map((item) => {
    const measured = splitGroceryQuantity(item);
    return measured.amount ? measured.name : parseNeed(item).name;
  }).filter(Boolean))].slice(0, 8);
  await Promise.all(names.map(async (need) => {
    const url = `${SEARCH}?locale=en-us&postal_code=${encodeURIComponent(zip)}&q=${encodeURIComponent(need)}`;
    try {
      const response = await fetcher(url, { headers: { 'User-Agent': 'Cuisine/1.0 (grocery flyer check)' }, signal: AbortSignal.timeout(8000) });
      if (!response?.ok) {
        errors.push(need);
        return;
      }
      const data = await response.json();
      for (const raw of (data.items || []).slice(0, 16)) {
        const offer = normalizeFlippItem(raw, need, now, { online });
        if (offer) offers.push({ ...offer, searchZip: zip, locationVerified: false });
      }
    } catch {
      errors.push(need);
    }
  }));
  return { offers, errors, source: 'flipp', checkedAt: (now instanceof Date ? now : new Date()).toISOString() };
}
