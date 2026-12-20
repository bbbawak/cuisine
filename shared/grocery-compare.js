import { purchaseCost as comparablePackageCost, splitGroceryQuantity } from './grocery-package-cost.js';
import { groceryPriceSpeech } from './grocery-prices.js';
import { georgiaAdRetailers, isGeorgiaZip, matchRetailerName } from './grocery-retailers.js';

function fold(value) {
  return String(value || '').toLowerCase().replace(/[’']/g, "'").replace(/[^\p{L}\p{N}' %]/gu, ' ').replace(/\s+/g, ' ').trim();
}

function money(amount) {
  return `$${Number(amount).toFixed(2)}`;
}

function unitName(unit) {
  if (unit === 'lb') return 'lb';
  if (unit === 'oz') return 'oz';
  if (unit === 'ct') return 'ct';
  return unit || '';
}

export function parseNeed(line) {
  const text = String(line || '').trim();
  const match = text.match(/^(\d+(?:\.\d+)?)\s*(lb|lbs|pounds?|oz|ounces?|ct|count)\s+(.+)$/i);
  if (!match) {
    const { name, amount } = splitGroceryQuantity(text);
    const metric = amount.match(/^(\d+(?:\.\d+)?)\s+(g|kg|ml|l)$/i);
    return metric ? { name, amount: Number(metric[1]), unit: metric[2].toLowerCase() } : { name: text, amount: null, unit: '' };
  }
  const raw = match[2].toLowerCase();
  const unit = raw.startsWith('lb') || raw.startsWith('pound') ? 'lb' : raw.startsWith('oz') || raw.startsWith('ounce') ? 'oz' : 'ct';
  return { name: match[3].trim(), amount: Number(match[1]), unit };
}

export function offerMatchesNeed(need, product) {
  const wanted = fold(need);
  const name = fold(product);
  if (!wanted || !name) return false;
  if (/\b(dog|cat|shampoo|detergent|candy|leggings|pantyhose)\b/.test(name)) return false;
  if (/\bbutter\b/.test(name) && !/\bbutter\b/.test(wanted)) return false;
  if (/\bwhole\b/.test(wanted) && /\b(butter|ground|chopped|paste)\b/.test(name)) return false;
  if (/\bground\b/.test(wanted) && !/\bground\b/.test(name)) return false;
  // Similar words on a flyer can describe a different product or a mixed ad tile.
  const forms = /\b(?:fried|crispy|breaded|dried|powder|flakes|soup|sauce|seasoning|sticks|pizza|snack|stuffed|pickled|sliced|shredded|grated)\b/g;
  const requestedForms = new Set(wanted.match(forms) || []);
  if (/\b(?:onions?|mozzarella|tomatoes?|potatoes?|peppers?)\b/.test(wanted) &&
      (name.match(forms) || []).some(form => !requestedForms.has(form))) return false;
  const tokens = wanted.split(' ').filter((token) => token.length > 2 && !['the', 'and', 'for', 'with'].includes(token));
  return tokens.length > 0 && tokens.every((token) => new RegExp(`\\b${token}\\b`).test(name));
}

export function purchaseCost(need, offer) {
  if (offer.expired) return { ok: false, reason: 'expired' };
  const checkout = Number(offer.checkoutPrice);
  const conditional = offer.conditional === true;
  if (conditional && !Number.isFinite(checkout)) {
    return { ok: false, reason: 'conditional', conditionalPrice: Number(offer.advertisedPrice) };
  }
  if (!Number.isFinite(checkout) || checkout <= 0) return { ok: false, reason: 'no-price' };
  if (need.amount && offer.packageAmount && offer.packageUnit && need.unit === offer.packageUnit) {
    const packages = Math.ceil(need.amount / offer.packageAmount - 1e-9);
    return { ok: true, packages, unitPrice: checkout / offer.packageAmount, total: round(packages * checkout) };
  }
  if (need.amount && offer.packageAmount && offer.packageUnit) {
    const converted = comparablePackageCost(`${need.amount} ${need.unit}`, `${offer.packageAmount} ${offer.packageUnit}`, checkout);
    if (converted) return { ok: true, packages: converted.packages, unitPrice: converted.unitCost, unit: converted.unit, total: converted.total };
  }
  if (need.amount && offer.priceUnit && need.unit === offer.priceUnit) {
    return { ok: true, packages: need.amount, unitPrice: checkout, total: round(need.amount * checkout) };
  }
  return { ok: false, reason: need.amount ? 'size-unknown' : 'quantity-unknown', packagePrice: checkout };
}

function round(value) {
  return Math.round(value * 100) / 100;
}

function verifiedLine(offer, channel) {
  return offer.stockVerified === true && offer.channel === channel && offer.label !== 'Advertised deal · stock unverified';
}

export function compareDeals({ items = [], offers = [], constraints = {}, now = new Date() } = {}) {
  const needs = items.map(parseNeed).filter((item) => item.name);
  const channel = constraints.channel || 'pickup';
  const stops = constraints.stops === 2 ? 2 : 1;
  const branch = fold(constraints.branch || '');
  const only = new Set((constraints.retailers || []).map((name) => String(name).toLowerCase()));
  const at = now instanceof Date ? now.getTime() : Date.parse(now);
  const current = offers.filter((offer) => {
    if (offer.expired || offer.stale) return false;
    const start = Date.parse(offer.validFrom || '');
    const end = Date.parse(offer.validTo || '');
    return (!Number.isFinite(start) || start <= at) && (!Number.isFinite(end) || end >= at);
  }).filter((offer) => !branch || fold(offer.store).includes(branch)).filter((offer) => {
    if (!only.size) return true;
    const retailer = matchRetailerName(offer.retailer);
    return [...only].some((name) => name === offer.retailer.toLowerCase() || retailer?.name.toLowerCase() === name || retailer?.id === name);
  });

  const matched = [];
  for (const need of needs) {
    for (const offer of current) {
      if (!offerMatchesNeed(need.name, offer.product)) continue;
      matched.push({ need, offer, cost: purchaseCost(need, offer) });
    }
  }

  const verified = matched.filter((line) => line.cost.ok && verifiedLine(line.offer, channel));
  const branchNames = [...new Set(verified.map((line) => line.offer.store || line.offer.retailer))];
  if (channel === 'in-store' && !branch && branchNames.length > 1) {
    return {
      channel, stops, winner: null, partials: [], split: null, advertised: [],
      ambiguous: branchNames, missing: needs.map((need) => need.name), writes: [],
    };
  }
  const byStore = new Map();
  for (const line of verified) {
    const key = line.offer.store || line.offer.retailer;
    if (!byStore.has(key)) byStore.set(key, { store: key, retailer: line.offer.retailer, lines: [], needs: new Set(), total: 0 });
    const basket = byStore.get(key);
    if (basket.needs.has(line.need.name)) continue;
    basket.needs.add(line.need.name);
    basket.lines.push(line);
    basket.total = round(basket.total + line.cost.total);
  }
  const baskets = [...byStore.values()];
  const complete = baskets.filter((basket) => needs.every((need) => basket.needs.has(need.name)))
    .sort((a, b) => a.total - b.total);
  const winner = complete[0] || null;
  const winnerCoupon = winner ? winner.lines.reduce((sum, line) => sum + (line.offer.couponVerified === true ? 0 : Number(line.offer.potentialCoupon) || 0), 0) : 0;
  const partials = baskets.filter((basket) => !complete.includes(basket)).map((basket) => ({
    store: basket.store,
    total: basket.total,
    missing: needs.filter((need) => !basket.needs.has(need.name)).map((need) => need.name),
  }));

  let split = null;
  if (needs.length > 1) {
    const picks = needs.map((need) => verified.filter((line) => line.need.name === need.name).sort((a, b) => a.cost.total - b.cost.total)[0] || null);
    if (picks.every(Boolean)) {
      const stores = new Set(picks.map((line) => line.offer.store || line.offer.retailer));
      const total = round(picks.reduce((sum, line) => sum + line.cost.total, 0));
      if (stores.size > 1) {
        split = {
          stops: stores.size,
          total,
          savings: winner ? round(winner.total - total) : null,
          stores: [...stores],
        };
      }
    }
  }

  const advertised = matched.filter((line) => !verifiedLine(line.offer, channel)).slice(0, 8).map((line) => ({
    retailer: line.offer.retailer,
    store: line.offer.store || line.offer.retailer,
    product: line.offer.product,
    checkoutPrice: Number.isFinite(Number(line.offer.checkoutPrice)) ? Number(line.offer.checkoutPrice) : null,
    advertisedPrice: Number.isFinite(Number(line.offer.advertisedPrice)) ? Number(line.offer.advertisedPrice) : null,
    conditional: line.offer.conditional === true,
    condition: line.offer.condition || '',
    dealNote: line.offer.dealNote || '',
    priceUnit: line.offer.priceUnit || '',
    packageAmount: line.offer.packageAmount || null,
    packageUnit: line.offer.packageUnit || '',
    membership: line.offer.membership === true,
    label: line.offer.label || 'Advertised deal · stock unverified',
    validTo: line.offer.validTo || '',
    link: line.offer.link || '',
    channel: line.offer.channel || 'advertised',
    stockVerified: line.offer.stockVerified === true,
    packages: line.cost.ok ? line.cost.packages : null,
    unitPrice: line.cost.ok ? line.cost.unitPrice : null,
    total: line.cost.ok ? line.cost.total : null,
    couponSavings: line.offer.couponVerified === true ? Number(line.offer.couponSavings) || 0 : 0,
    potentialCoupon: line.offer.couponVerified === true ? 0 : Number(line.offer.potentialCoupon) || 0,
  }));

  return {
    channel,
    stops,
    winner: winner ? { store: winner.store, retailer: winner.retailer, total: winner.total, count: winner.lines.length, potentialCoupon: round(winnerCoupon) } : null,
    partials,
    split,
    advertised,
    missing: needs.filter((need) => !matched.some((line) => line.need.name === need.name)).map((need) => need.name),
    writes: [],
  };
}

function advertisedLine(offer) {
  const price = offer.conditional ? offer.advertisedPrice : (offer.checkoutPrice ?? offer.advertisedPrice);
  if (!Number.isFinite(price)) return '';
  const bits = [`${offer.label}: ${offer.store}, ${offer.product}, ${money(price)}`];
  if (offer.priceUnit) bits.push(`per ${unitName(offer.priceUnit)}`);
  if (offer.packages && offer.total) bits.push(`${offer.packages} × package, ${money(offer.total)} for the amount needed`);
  if (offer.membership) bits.push('membership required, full package cost shown');
  if (offer.conditional) bits.push(`${offer.condition || 'card or coupon'}; not the pay-now price`);
  else if (offer.dealNote) bits.push(offer.dealNote);
  if (offer.potentialCoupon > 0) bits.push(`a coupon might save ${money(offer.potentialCoupon)} if you qualify and clip it`);
  if (offer.validTo) bits.push(`through ${offer.validTo.slice(0, 10)}`);
  return `${bits.join(', ')}.`;
}

export function groceryDealSpeech(comparison, { zip = '' } = {}) {
  if (!comparison) return '';
  const channel = comparison.channel || 'pickup';
  if (channel === 'in-store') {
    if ((comparison.ambiguous || []).length > 1) {
      return `Which store should I use for the in-store price, ${comparison.ambiguous.join(' or ')}? I won't use another branch, a pickup price, or a delivery price.`;
    }
    if (comparison.winner) {
      const coupon = comparison.winner.potentialCoupon > 0
        ? ` A coupon might change it if you qualify and clip it. I can't confirm whether it's clipped to your account.`
        : '';
      return `At ${comparison.winner.store}, in store, the verified total is ${money(comparison.winner.total)}.${coupon} Taxes and register fees are not included.`;
    }
    return `I couldn't verify the in-store price${zip ? ` near ${zip}` : ''}. A weekly ad, pickup price, or delivery price is not an in-store shelf price.`;
  }
  const stopLine = comparison.stops === 2 ? 'more than one stop' : 'one stop';
  const sentences = [
    `I'll compare ${channel} prices near ${zip || 'that ZIP'} for ${stopLine}. I'll use the price you can pay without an unconfirmed coupon.`,
  ];
  const shown = (comparison.advertised || []).map(advertisedLine).filter(Boolean).slice(0, 8);
  if (shown.length) sentences.push(`Here is what the stores list for ${comparison.item || 'those items'}. ${shown.join(' ')}`);
  if (comparison.winner) {
    sentences.push(`Of the nearby stores I could verify, ${comparison.winner.store} has the lowest ${channel} total for the full list: ${money(comparison.winner.total)}.`);
    if (comparison.winner.potentialCoupon > 0) sentences.push(`A digital coupon could bring it lower by ${money(comparison.winner.potentialCoupon)} if you qualify and clip it.`);
  } else if (!shown.length) {
    sentences.push(comparison.item
      ? `I do not have a verified ${channel} total for ${comparison.item}.`
      : `I do not have a verified ${channel} total for the full list.`);
  } else {
    sentences.push('Those are the listed prices and deals. I will not treat a card price or an unconfirmed coupon as the price you pay now.');
  }
  const coupon = (comparison.advertised || []).find((offer) => offer.potentialCoupon > 0);
  if (coupon) sentences.push('That coupon stays off the total until the store confirms you qualify and have clipped it.');
  if (comparison.split && comparison.split.savings > 0) {
    sentences.push(comparison.stops === 2
      ? `Two stops would be ${money(comparison.split.savings)} less on verified prices, at ${comparison.split.stores.join(' and ')}. That difference does not include tax or the extra stop.`
      : `A second stop could save ${money(comparison.split.savings)} on verified prices. You asked for one stop, so that split is not the recommendation.`);
  } else if (comparison.stops === 2) {
    sentences.push('I cannot tell whether a second stop is worth it, because I do not have verified prices at two stores.');
  }
  if ((comparison.partials || []).length) {
    const partial = comparison.partials[0];
    sentences.push(`${partial.store} has a partial verified subtotal of ${money(partial.total)}. Missing there: ${partial.missing.join(', ')}. A partial list cannot win.`);
  }
  if ((comparison.missing || []).length) sentences.push(`No usable offer for ${comparison.missing.join(', ')}.`);
  sentences.push('A price check does not change your grocery list, a cart, or an order.');
  return sentences.join(' ');
}

/**
 * @param {{ zip?: string, coverage?: object, comparison?: object, zipSource?: string, offerRemember?: boolean }} [options]
 */
export function composeGrocerySpeech({ zip, coverage, comparison, zipSource = '', offerRemember = false } = {}) {
  const named = new Set((comparison?.advertised || []).map((offer) => offer.retailer));
  const requested = new Set((comparison?.requested || []).map((name) => String(name).toLowerCase()));
  const unsupported = requested.size
    ? []
    : (coverage?.unsupported || []).filter((name) => !named.has(name));
  const found = new Set([
    ...(comparison?.advertised || []).map((offer) => String(offer.retailer || '').toLowerCase()),
    ...(coverage?.quotes || []).map((quote) => String(quote.retailer || 'kroger').toLowerCase()),
  ]);
  const missed = (comparison?.requested || []).filter((name) => !found.has(String(name).toLowerCase()));
  const gap = missed.length
    ? `${missed.join(', ')} did not return a price for ${comparison.item || 'that item'} near this ZIP, so I will not guess one.`
    : '';
  const inStore = comparison?.channel === 'in-store';
  const quoted = new Set((coverage?.quotes || [])
    .filter((quote) => Number.isFinite(Number(quote?.amount)) && Number(quote.amount) > 0)
    .map((quote) => fold(quote.item)));
  const spokenComparison = comparison && !inStore && quoted.size
    ? { ...comparison, missing: (comparison.missing || []).filter((name) => !quoted.has(fold(name))) }
    : comparison;
  const base = groceryPriceSpeech({
    zip,
    coverage: coverage ? { ...coverage, unsupported, quotes: inStore ? [] : coverage.quotes } : coverage,
    zipSource,
    offerRemember,
    heardPrice: (comparison?.advertised || []).some((offer) => Number(offer.checkoutPrice) > 0 || Number(offer.advertisedPrice) > 0),
  });
  const deal = groceryDealSpeech(spokenComparison, { zip });
  const georgia = !requested.size && isGeorgiaZip(zip)
    ? ` Weekly ad links for this Georgia ZIP, not prices: ${georgiaAdRetailers().map((store) => store.name).join(', ')}.`
    : '';
  const looked = [deal, gap, base].filter(Boolean).join(' ');
  return `${looked}${georgia}`;
}
