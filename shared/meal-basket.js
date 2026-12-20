// Meal basket comparison. A dollar amount is spoken only when a store quote carries it.
// An online price never wins a local pickup or delivery ranking.

import { recipeForServings, sameFood, baseAmount, parseQuantity } from './pantry-match.js';

const SERVINGS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
const STORES = [
  ['walmart', 'Walmart'],
  ['kroger', 'Kroger'],
  ['publix', 'Publix'],
  ['aldi', 'ALDI'],
  ['target', 'Target'],
  ['food lion', 'Food Lion'],
  ["sam's", "Sam's Club"],
  ['sams', "Sam's Club"],
];

export const RETAILER_SITES = {
  Walmart: { domain: 'Walmart.com', shop: 'https://www.walmart.com/' },
  Kroger: { domain: 'Kroger.com', shop: 'https://www.kroger.com/' },
  Publix: { domain: 'Publix.com', shop: 'https://delivery.publix.com/' },
  ALDI: { domain: 'ALDI.us', shop: 'https://www.aldi.us/' },
  Target: { domain: 'Target.com', shop: 'https://www.target.com/' },
  'Food Lion': { domain: 'FoodLion.com', shop: 'https://stores.foodlion.com/' },
  "Sam's Club": { domain: 'SamsClub.com', shop: 'https://www.samsclub.com/club-finder' },
};

const ACTIVE = new Set(['Finding store', 'Checking products', 'Checking prices', 'Checking deals']);

function fold(value) {
  return String(value || '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
}

function money(amount) {
  return `$${Number(amount).toFixed(2)}`;
}

function round(value) {
  return Math.round(Number(value) * 100) / 100;
}

export function mealPhrase(title, dish) {
  const want = fold(dish).replace(/[^a-z0-9]+/g, ' ').trim();
  const have = fold(title).replace(/[^a-z0-9]+/g, ' ').trim();
  return Boolean(want && have && (have === want || have.includes(want)));
}

function namedStores(text) {
  const found = [];
  for (const [id, name] of STORES) {
    const pattern = id === "sam's" ? /\bsam'?s(?: club)?\b/ : new RegExp(`\\b${id}\\b`);
    if (pattern.test(text) && !found.includes(name)) found.push(name);
  }
  return found;
}

export function mealDealIntent(message, session = {}) {
  const text = fold(message);
  if (!text) return null;
  const meal = session.mealDeal || null;
  const spokenZip = text.match(/\b(\d{5})\b/)?.[1] || '';
  if (meal && /^(?:(?:my )?zip(?: code)?(?: is)?\s*)?\d{5}$/.test(text) && spokenZip) {
    return { kind: 'meal', ...meal, zip: spokenZip, reuseQuotes: false };
  }
  if (meal && /^(?:show me the website|show the website|view sources)\b/.test(text)) {
    return { kind: 'sources', meal };
  }
  if (meal && /\b(?:skip the coupon|without the coupon|what if i skip)\b/.test(text)) {
    return { kind: 'meal', ...meal, skipCoupon: true, reuseQuotes: true };
  }
  if (meal && /\bi already have\b/.test(text)) {
    const food = text.match(/\bi already have\s+([a-z][a-z' -]{1,40})/)?.[1]?.replace(/\b(?:please|enough)\b/g, '').trim();
    return food ? { kind: 'meal', ...meal, have: [...new Set([...(meal.have || []), food])], reuseQuotes: true } : null;
  }
  if (meal && /\btry\s+(\d{5})\b/.test(text)) {
    return { kind: 'meal', ...meal, zip: text.match(/\btry\s+(\d{5})\b/)[1], reuseQuotes: false };
  }
  if (meal && /\bcompare delivery\b/.test(text)) return { kind: 'meal', ...meal, fulfillment: 'delivery', reuseQuotes: false };
  if (meal && /\bcompare pickup\b/.test(text)) return { kind: 'meal', ...meal, fulfillment: 'pickup', reuseQuotes: false };
  if (/\bcoupons?\b/.test(text) && !/\b(?:make|cook)\b/.test(text)) return null;
  if (meal && /\b(?:sites you(?:'re| are) checking|show me the sites|which results are live)\b/.test(text)) {
    const extra = namedStores(text);
    return {
      kind: 'meal',
      ...meal,
      stores: extra.length ? [...new Set([...(meal.stores || []), ...extra])] : meal.stores,
      showSites: true,
      reuseQuotes: false,
    };
  }
  const dealAsk = /\b(?:deal|deals|coupon|coupons|cheapest|compare)\b/.test(text);
  const makeCook = /\b(?:make|cook)\b/.test(text);
  if (!dealAsk) return null;
  let servings = 0;
  let dish = '';
  if (makeCook) {
    const serving = text.match(/\bfor\s+(one|two|three|four|five|six|seven|eight|\d{1,2})\b/);
    servings = serving ? (SERVINGS[serving[1]] || Number(serving[1])) : 0;
    dish = text.match(/\b(?:make|cook)\s+([a-z][a-z' -]{2,60}?)\s+for\b/)?.[1]?.trim()
      || text.match(/\b(?:make|cook)\s+([a-z][a-z' -]{2,40})/)?.[1]?.trim()
      || '';
  } else {
    dish = text.match(/\bfor\s+([a-z][a-z' -]{2,40}?)(?:\s+(?:in|near)\s+\d{5}|\?|$)/)?.[1]
      ?.replace(/\b(?:pickup|delivery|tonight|today|please)\b/g, '').trim() || '';
    if (!dish || !namedStores(text).length || /\b(?:prices|stores|website|sites)\b/.test(dish)) return null;
  }
  if (!dish || servings > 24) return null;
  const stores = namedStores(text);
  const fulfillment = /\bdelivery\b/.test(text) ? 'delivery' : 'pickup';
  return {
    kind: 'meal',
    dish,
    servings: servings || 0,
    zip: spokenZip || meal?.zip || '',
    stores: stores.length ? stores : [],
    fulfillment,
    have: [],
    useInventory: /\bmy kitchen\b/.test(text),
    skipCoupon: /\b(?:no coupons|don't use coupons|skip the coupon)\b/.test(text),
    showSites: /\bwebsites?\b/.test(text),
    reuseQuotes: false,
  };
}

function heldEnough(row, item) {
  if (!row || row.uncertain) return false;
  const need = baseAmount(item.amount, item.unit, item.name);
  const have = baseAmount(row.amount, row.unit, row.name);
  if (!need || !have || need.family !== have.family) return false;
  return have.value + 1e-6 >= need.value;
}

export function mealShoppingList(recipe, { servings = 0, have = [], inventory = [], useInventory = false } = {}) {
  if (!recipe?.ingredients?.length) return null;
  const count = Number(servings) > 0 ? Number(servings) : Number(recipe.servings) || 1;
  const scaled = recipeForServings(recipe, count);
  const excluded = [];
  const buy = [];
  for (const item of scaled.ingredients || []) {
    if (item.optional) continue;
    if (/^water$/i.test(item.name || '')) {
      excluded.push({ name: item.name, because: 'tap water for cooking' });
      continue;
    }
    const said = have.find((name) => sameFood(name, item.name) || String(item.name || '').toLowerCase().includes(String(name || '').toLowerCase()));
    const stock = useInventory ? (inventory || []).find((row) => sameFood(row.name, item.name) && heldEnough(row, item)) : null;
    if (said || stock) {
      excluded.push({ name: item.name, because: said ? 'you said you have it' : 'confirmed in My Kitchen' });
    } else {
      const amount = parseQuantity(item.amount);
      buy.push({ name: item.name, amount: Number.isFinite(amount) ? amount : null, unit: item.unit || '', line: [item.amount, item.unit, item.name].filter(Boolean).join(' ') });
    }
  }
  return {
    title: recipe.title,
    recipeId: recipe.id || '',
    servings: scaled.servings,
    usedDefault: !(Number(servings) > 0),
    buy,
    excluded,
  };
}

export function initialMealRows(stores) {
  return stores.map((retailer) => ({
    retailer,
    domain: RETAILER_SITES[retailer]?.domain || retailer,
    status: 'Finding store',
    priced: null,
    of: null,
    subtotal: null,
    evidence: '',
    provisional: true,
  }));
}

export function reduceMealSearch(state, event) {
  if (!state || (event?.requestId && state.requestId && event.requestId !== state.requestId)) return state;
  if (event.type === 'row') {
    const rows = state.rows.some((row) => row.retailer === event.retailer)
      ? state.rows.map((row) => (row.retailer === event.retailer ? { ...row, ...event, provisional: ACTIVE.has(event.status) || state.running } : row))
      : [...state.rows, event];
    return { ...state, rows };
  }
  if (event.type === 'card') return { ...state, running: false, card: event.card, rows: event.card.rows || state.rows };
  if (event.type === 'stopped') return { ...state, running: false, stopped: true };
  return state;
}

function couponDecision(coupon, line, merchandise, now, skipCoupon) {
  if (!coupon) return null;
  const same = coupon.need === '*' || sameFood(coupon.need, line.need);
  if (!same) return null;
  if (coupon.verified !== true) return { applied: false, reason: 'eligibility unverified', show: true };
  const end = Date.parse(coupon.expires || '');
  if (Number.isFinite(end) && end < now.getTime()) return { applied: false, reason: 'expired', show: true };
  if (coupon.packLabel && line.packLabel && fold(coupon.packLabel) !== fold(line.packLabel)) return { applied: false, reason: 'wrong package size', show: true };
  if (coupon.minQty && line.packages < coupon.minQty) return { applied: false, reason: 'minimum quantity not met', show: true };
  if (coupon.minSpend && merchandise < coupon.minSpend) return { applied: false, reason: 'minimum spend not met', show: true };
  if (coupon.membership) return { applied: false, reason: 'membership required', show: true };
  if (line.priceIncludesDeal && coupon.alreadyInPrice) return { applied: false, reason: 'already in the item price', show: false };
  if (skipCoupon && coupon.clip) return { applied: false, reason: 'coupon skipped', show: true, amount: Number(coupon.amount) || 0, clip: true };
  return { applied: true, clip: coupon.clip === true, amount: round(coupon.amount), show: true };
}

export function scoreMealBaskets({
  title, servings, usedDefault = false, zip, fulfillment = 'pickup', needs = [], drafts = [], skipCoupon = false, excluded = [], now = new Date(),
} = {}) {
  const at = now instanceof Date ? now : new Date(now);
  const rows = drafts.map((draft) => {
    const wrongPlace = draft.evidence === 'local' && draft.zip && String(draft.zip) !== String(zip);
    const lines = wrongPlace ? [] : (draft.lines || []).filter((line) => Number.isFinite(Number(line.price)) && Number(line.price) > 0);
    const merchandise = round(lines.reduce((sum, line) => sum + Number(line.price) * (line.packages || 1), 0));
    const regular = round(lines.reduce((sum, line) => sum + Number(line.regular || line.price) * (line.packages || 1), 0));
    const offers = [];
    let clipSavings = 0;
    for (const line of lines) {
      for (const coupon of draft.coupons || []) {
        const decision = couponDecision(coupon, line, merchandise, at, skipCoupon);
        if (!decision?.show) continue;
        offers.push({ ...decision, need: line.need, retailer: draft.retailer, link: coupon.link || '', label: decision.applied && decision.clip ? 'with clipped coupon' : decision.reason });
        if (decision.applied) clipSavings += decision.amount;
      }
    }
    for (const coupon of (draft.coupons || []).filter((item) => item.need === '*')) {
      const decision = couponDecision(coupon, { need: '*', packages: 1, packLabel: '', priceIncludesDeal: false }, merchandise, at, skipCoupon);
      if (!decision?.show) continue;
      offers.push({ ...decision, need: 'basket', retailer: draft.retailer, link: coupon.link || '', label: decision.reason || 'with clipped coupon' });
      if (decision.applied) clipSavings += decision.amount;
    }
    clipSavings = round(Math.min(clipSavings, merchandise));
    const priced = new Set(lines.map((line) => line.need)).size;
    const complete = needs.length > 0 && needs.every((need) => lines.some((line) => sameFood(line.need, need.name)));
    const methodOk = (draft.fulfillment || fulfillment) === fulfillment;
    const local = draft.evidence === 'local' && !wrongPlace && methodOk && lines.length > 0;
    const evidence = local ? 'local' : (lines.length ? 'online' : (draft.evidence || 'unavailable'));
    return {
      retailer: draft.retailer,
      domain: RETAILER_SITES[draft.retailer]?.domain || draft.retailer,
      status: !lines.length ? "Couldn't verify" : (complete ? 'Complete' : 'Partial results'),
      store: draft.store || '',
      priced,
      of: needs.length,
      subtotal: lines.length ? merchandise : null,
      regular,
      automatic: round(Math.max(0, regular - merchandise)),
      withCoupon: clipSavings > 0 ? round(merchandise - clipSavings) : null,
      evidence: local ? 'local' : evidence,
      complete: complete && (local || evidence === 'online'),
      partial: lines.length > 0 && !complete,
      fees: Number.isFinite(Number(draft.fees)) ? Number(draft.fees) : null,
      items: lines,
      offers,
      sources: (draft.sources || []).filter((source) => source.opened || source.kind === 'store-link'),
      provisional: false,
    };
  });
  const local = rows.filter((row) => row.complete && row.evidence === 'local' && row.subtotal != null);
  const online = rows.filter((row) => row.complete && row.evidence === 'online' && row.subtotal != null);
  const pool = local.length ? local : [];
  const cheapest = (list, field) => [...list].sort((a, b) => (a[field] ?? a.subtotal) - (b[field] ?? b.subtotal))[0] || null;
  const plain = cheapest(pool, 'subtotal');
  const clipped = cheapest(pool.filter((row) => row.withCoupon != null).concat(pool.filter((row) => row.withCoupon == null)), 'withCoupon');
  let bothOutcomes = '';
  if (plain && clipped && plain.retailer !== clipped.retailer && clipped.withCoupon != null && clipped.withCoupon < plain.subtotal) {
    bothOutcomes = `${plain.retailer} is cheaper without a coupon. ${clipped.retailer} is cheaper if you clip the eligible offer.`;
  }
  const onlineWinner = !pool.length ? cheapest(online, 'subtotal') : null;
  const headlineKind = plain ? 'local' : (onlineWinner ? 'online' : (rows.some((row) => row.subtotal != null) ? 'partial' : 'none'));
  const card = {
    title, servings, usedDefault, zip, fulfillment, excluded, needs, rows, bothOutcomes, headlineKind,
    winner: plain ? { retailer: plain.retailer, subtotal: plain.subtotal, evidence: 'local' } : (onlineWinner ? { retailer: onlineWinner.retailer, subtotal: onlineWinner.subtotal, evidence: 'online' } : null),
  };
  card.speech = mealBasketSpeech(card);
  return card;
}

export function mealBasketSpeech(card) {
  if (!card) return '';
  const bits = [];
  if (card.usedDefault) bits.push(`I’m using the recipe default, ${card.servings} servings.`);
  if (card.excluded?.length) bits.push(`I left out ${card.excluded.map((item) => `${item.name} because ${item.because}`).join('; ')}.`);
  const winner = card.winner;
  const coupon = (card.rows || []).find((row) => winner && row.withCoupon != null && row.withCoupon < winner.subtotal);
  const lead = coupon && card.bothOutcomes ? coupon.retailer : winner?.retailer;
  const versus = (card.rows || []).filter((row) => row.retailer !== lead && row.subtotal != null)
    .map((row) => `${money(row.subtotal)} at ${row.retailer}`).join(' and ');
  const beside = versus ? `, versus ${versus}` : '';
  if (card.headlineKind === 'online' && winner) {
    bits.push(`${winner.retailer} came in lower online at ${money(winner.subtotal)}${beside}. I couldn’t verify local pickup prices.`);
  } else if (card.headlineKind === 'local' && winner && coupon && card.bothOutcomes) {
    bits.push(`${coupon.retailer} came in lower at ${money(coupon.withCoupon)} with the clipped coupon${beside}. ${winner.retailer} is cheaper without the coupon.`);
  } else if (card.headlineKind === 'local' && winner) {
    bits.push(`${winner.retailer} came in lower for ${card.fulfillment} at ${money(winner.subtotal)}${beside}.`);
    const missed = (card.rows || []).filter((row) => row.subtotal == null).map((row) => row.retailer);
    if (missed.length) bits.push(`${missed.join(' and ')} couldn’t be verified.`);
  } else if (card.rows?.some((row) => row.partial)) {
    const partial = card.rows.find((row) => row.partial && row.subtotal != null);
    if (partial) bits.push(`Partial subtotal ${money(partial.subtotal)} at ${partial.retailer}. ${partial.priced} of ${partial.of} ingredients are priced, so I won’t call it the cheapest ${card.fulfillment} total.`);
  } else bits.push(`I don’t have a verified ${card.fulfillment} total near ${card.zip}, so I won’t guess one.`);
  return bits.join(' ');
}

export function openingLine(intent) {
  const stores = intent.stores.length ? intent.stores.join(' and ') : 'the stores that serve that ZIP';
  const method = intent.fulfillment || 'pickup';
  return `I’ll check ${stores} for ${method} near ${intent.zip}.`;
}
