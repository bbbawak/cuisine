// Grocery price talk. A dollar amount is allowed only when a retailer response put it in `quotes`.

import { couponSummary } from './coupon-terms.js';

const STORES = [
  ['walmart', 'Walmart'],
  ['kroger', 'Kroger'],
  ['publix', 'Publix'],
  ['aldi', 'ALDI'],
  ['target', 'Target'],
  ['costco', 'Costco'],
  ['sams', "Sam's Club"],
];

function fold(value) {
  return String(value || '').toLowerCase().replace(/[\u2019']/g, "'").replace(/[^\p{L}\p{N}' $]/gu, ' ').replace(/\s+/g, ' ').trim();
}

export function validZip(value) {
  return /^\d{5}$/.test(String(value || ''));
}

export function askedForZip(text) {
  return /\bzip code\b/i.test(String(text || ''));
}

/** Explicit permission to keep a ZIP on this device for later grocery price checks. */
export function zipRememberAsk(zip) {
  if (!validZip(zip)) {
    return "What ZIP code or address should I shop near? I'll use a ZIP for pickup and in-store prices. I only report a price when a store sends it.";
  }
  return `Want me to remember ZIP ${zip} on this device for grocery prices? Say yes or no — I will not keep it without your say-so.`;
}

export function zipRememberIntent(message, { awaitingRemember = false } = {}) {
  const text = fold(message);
  if (!text) return null;
  if (/\b(?:forget|clear|remove|delete)\b.{0,20}\b(?:zip|postal)\b/.test(text)
    || /\b(?:don'?t|do not) remember (?:my )?(?:zip|postal)\b/.test(text)) {
    return { kind: 'forget' };
  }
  if (!awaitingRemember) return null;
  if (/^(?:yes|yeah|yep|yup|sure|ok|okay|please|go ahead|remember (?:it|that|my zip|the zip))\b/.test(text)
    || /^remember (?:it|that|my zip|the zip)\b/.test(text)) {
    return { kind: 'remember-yes' };
  }
  if (/^(?:no|nope|nah|not now|don'?t|do not|skip)\b/.test(text)) {
    return { kind: 'remember-no' };
  }
  return null;
}

function dealShape(text) {
  const walkIn = /\b(?:in[- ]store|at the register|if i walk in|walk in)\b/.test(text);
  const channel = walkIn ? 'in-store' : /\bdelivery\b/.test(text) ? 'delivery' : 'pickup';
  const stops = /\b(?:two stores|second stop|more than one stop)\b/.test(text) ? 2 : 1;
  const clearZip = /\btry (?:another|a different) zip\b/.test(text);
  return { channel, coupons: 'separate', stops, clearZip };
}

export function groceryPriceIngredient(message) {
  const value = String(message || '').trim().replace(/[.!?]+$/, '');
  const couponItem = value.match(/^(?:check|find)\s+(.+?)\s+and\s+(?:if there are\s+)?(?:any\s+)?(?:coupons|deals)$/i)?.[1];
  const dealt = value.match(/\b(?:deals?(?:\s+and\s+coupons?)?|coupons?)\s+(?:for|on)\s+(.+?)(?:\s+(?:in|at|from|near|around)\b|$)/i)?.[1];
  const searched = value.match(/\b(?:search|find|check|compare)\s+(?:the\s+)?prices?\s+(?:of|for)\s+(.+?)(?:\s+(?:in|at|from|near|around)\b|$)/i)?.[1];
  const costs = value.match(/^what (?:do|does) (.+?) cost\b/i)?.[1];
  const name = couponItem || dealt || searched || costs || value.match(/(?:^|\b)(?:price (?:of|for|check for)|how much (?:is|are|does|do)|check (?:the )?price (?:of|for)|cheapest)\s+(.+?)(?:\s+(?:cost|near|in|at|for pickup|for delivery)\b.*)?$/i)?.[1];
  const food = String(name || '').replace(/\s+(?:in|at|from|near|around)\b.*$/i, '').trim();
  // “How much do I need?” and “How much does it take?” are amounts or time, not prices.
  if (/^(?:i|we|you|it|this|that|they|he|she)\b|\b(?:need|take|takes|make|use|left|serve|feed)$/i.test(food)) return '';
  return food && food.length <= 70 && !/\b(?:my|what|these|those|groceries|list|store|everything|prices|price|zipcode|zip|kroger|publix|walmart|aldi|target|costco)\b/i.test(food) ? food : '';
}

export function groceryPriceFoods(message) {
  const food = groceryPriceIngredient(message);
  if (!food) return [];
  return food.split(/\s*,\s*|\s+and\s+/i).map((item) => item.trim()).filter((item) => item && !/^(?:kroger|publix|walmart|aldi|target|costco)$/i.test(item)).slice(0, 6);
}

export function groceryPriceIntent(message, { awaitingZip = false, preferredZip = '', sessionZip = '', dealActive = false, rememberedStores = [], rememberedItem = '', rememberedChannel = 'pickup', awaitingItems = false } = {}) {
  const text = fold(message);
  if (!text) return null;
  const spokenZip = text.match(/\b(\d{5})\b/)?.[1] || '';
  const shape = dealShape(text);
  if (/^(?:(?:my )?zip(?: code)?(?: is)? )?\d{5}(?: (?:for )?(?:pickup|delivery|in store|in person))?$/.test(text)) {
    if (!/\b(?:pickup|delivery|in store|in person)\b/.test(text) && ['pickup','delivery','in-store'].includes(rememberedChannel)) shape.channel = rememberedChannel;
    if (/\bin person\b/.test(text)) shape.channel = 'in-store';
    return awaitingZip ? { kind: 'zip', zip: spokenZip, stores: rememberedStores, ...(rememberedItem ? { item: rememberedItem } : {}), zipSource: 'spoken', ...shape, clearZip: false } : null;
  }
  if (awaitingItems && !spokenZip && validZip(sessionZip || preferredZip) && /^[\p{L}\d][\p{L}\d,' -]{1,80}$/u.test(text)
    && !/\b(?:yes|no|cancel|stop|wait|change|how|what|where|when|why|who|please|can|could|would|should|compare|check|find|order|buy|send|tell|email|phone|address|street|zip|i|we|my|our)\b/i.test(text)) {
    const foods = String(message).trim().replace(/[.!?]+$/,'').split(/\s*,\s*|\s+and\s+/i).map(item=>item.trim()).filter(Boolean).slice(0,6);
    if (foods.length && foods.every(item=>/\p{L}/u.test(item))) return {kind:'compare',zip:sessionZip || preferredZip, stores:rememberedStores, item:foods.join(' and '),items:foods,zipSource:sessionZip?'session':'saved',...shape,channel:['pickup','delivery','in-store'].includes(rememberedChannel)?rememberedChannel:'pickup',clearZip:false};
  }
  if (awaitingZip && !spokenZip && /\d{1,6}\s+\p{L}/u.test(text) && /\b(?:st|street|ave|avenue|rd|road|dr|drive|blvd|lane|ln|way)\b/.test(text)) {
    return { kind: 'need-zip', zip: '', stores: [], zipSource: '', addressHeld: true, ...shape, clearZip: false };
  }
  const stores = STORES.filter(([id]) => (id === 'sams' ? /\bsam'?s(?: club)?\b/.test(text) : new RegExp(`\\b${id}\\b`).test(text))).map(([, name]) => name);
  const nearby = /\b(?:closest|nearest|near me|nearby)\b/.test(text) && /\b(?:store|grocery|kroger|walmart|publix|aldi|target|costco)\b/.test(text);
  if (nearby && !/\b(?:price|prices|cheaper|cheapest|compare|cost|costs|deal|deals|coupon|coupons)\b/.test(text) && !groceryPriceIngredient(message)) {
    const saved = validZip(preferredZip) ? String(preferredZip) : '';
    const session = validZip(sessionZip) ? String(sessionZip) : '';
    const zip = spokenZip || session || saved;
    return {
      kind: zip ? 'places' : 'need-zip',
      zip,
      stores,
      zipSource: spokenZip ? 'spoken' : (session ? 'session' : (saved ? 'saved' : '')),
      item: '',
      ...shape,
      clearZip: false,
    };
  }
  const compare = nearby || /\b(?:cheapest (?:place|groceries|store|basket|total)|compare (?:the )?(?:prices|stores|grocery)|grocery prices|price check|lowest (?:price|total)|which store (?:is |has |sells |carries |near )|find the cheapest|find cheaper|save money|price the (?:whole )?list|one stop|no (?:digital )?coupons|don'?t use (?:digital )?coupons|pickup only|two stores|in[- ]store|at the register|if i walk in|walk in)\b/.test(text);
  const pricingShortage = /\b(?:price|cost|cheapest|compare)\b/.test(text) && /\b(?:missing|shortages)\b/.test(text);
  const explicitRetry = /\b(?:already asked for the prices|(?:present|pretend) me the prices|just check the (?:website|site))\b/.test(text);
  const websiteRetry = explicitRetry || (dealActive && /\b(?:(?:check|search|look on|try) (?:the |their |its )?(?:(?:kroger|walmart|publix|aldi|target|costco) )?(?:website|site)(?:s)?|(?:show|give|tell|read|present|pretend)(?: me)? (?:the|those) prices|check (?:the )?prices again)\b/.test(text));
  const goingThere = /\bi(?:'| a)?m going there\b/.test(text);
  const named = stores.length > 0 && /\b(?:price|prices|cheaper|cheapest|compare|cost|costs|search|deal|deals|coupon|coupons)\b/.test(text);
  const yesRetry = /^(?:yes|yeah|yep|sure)$/.test(text) && dealActive;
  const retry = websiteRetry || yesRetry || (/\bjust find the prices\b/.test(text) && (dealActive || Boolean(rememberedItem) || stores.length > 0 || Boolean(groceryPriceIngredient(message))));
  const budget = /\bgrocer/.test(text) && /\b(?:have|under|budget|spend|bill|only)\b/.test(text) && /\b\d{2,4}\b/.test(text);
  const follow = /\b(?:only (?:kroger|publix|walmart|aldi)|try (?:another|a different) zip|worth (?:going to |a )?two stores)\b/.test(text);
  const dealItem = text.match(/\b(?:deal|deals|coupon|coupons) (?:for|on) ([a-z][a-z' ]{1,40})$/)?.[1]
    ?.replace(/\s+(?:at|from|near|in|around)\s+(?:kroger|walmart|publix|aldi|target|costco|sams|sam's(?: club)?)\b.*$/i, '')
    ?.replace(/\b(?:please|today|tonight)\b/g, '').trim() || '';
  const comparedItem = text.match(/\bcompare\s+(.+?)\s+(?:at|from|near|between)\b/)?.[1]?.replace(/,\s*/g, ' ').trim() || '';
  if (!compare && !retry && !dealItem && !pricingShortage && !named && !budget && !groceryPriceIngredient(message) && !(goingThere && (dealActive || awaitingZip || validZip(preferredZip) || validZip(sessionZip) || spokenZip)) && !(follow && (dealActive || awaitingZip || validZip(preferredZip) || validZip(sessionZip) || spokenZip))) return null;
  if (goingThere) shape.channel = 'in-store';
  if (shape.clearZip) {
    return { kind: 'need-zip', zip: '', stores, zipSource: '', ...shape };
  }
  const saved = validZip(preferredZip) ? String(preferredZip) : '';
  const session = validZip(sessionZip) ? String(sessionZip) : '';
  const zip = spokenZip || session || saved;
  const channelFollow = /\b(?:in[- ]store|at the register|if i walk in|walk in|for pickup|for delivery)\b/.test(text) && !groceryPriceIngredient(message);
  const carry = retry || channelFollow;
  if (carry && !/\b(?:pickup|delivery|in store|in person|walk in|at the register)\b/.test(text) && ['pickup','delivery','in-store'].includes(rememberedChannel)) shape.channel = rememberedChannel;
  const askedStores = stores.length
    ? stores
    : (carry ? (rememberedStores.length ? rememberedStores : (retry ? ['Kroger', 'Publix', 'Walmart', 'Target'] : [])) : []);
  return {
    kind: zip ? 'compare' : 'need-zip',
    zip,
    stores: askedStores,
    zipSource: spokenZip ? 'spoken' : (session ? 'session' : (saved ? 'saved' : '')),
    item: dealItem || groceryPriceIngredient(message) || comparedItem || (carry ? rememberedItem : ''),
    ...shape,
    clearZip: false,
  };
}

// The price endpoint quotes items, not a full basket. Use the current preview,
// or unchecked items from Chloe’s saved list when the preview has been closed.
export function groceryPriceItems(preview, savedList) {
  const names = preview?.missing || (savedList?.items || []).filter(item => !item.done).map(item => [item.amount, item.name?.trim()].filter(Boolean).join(' '));
  return [...new Set(names.map(name => String(name || '').trim()).filter(Boolean))].slice(0, 24);
}

function money(amount) {
  return `$${Number(amount).toFixed(2)}`;
}

function checkedStamp(coverage) {
  const raw = coverage?.checkedAt || coverage?.quotes?.find((quote) => quote?.checkedAt)?.checkedAt;
  const at = Date.parse(raw || '');
  if (!Number.isFinite(at)) return '';
  try {
    return new Date(at).toISOString().replace(/\.\d{3}Z$/, 'Z');
  } catch {
    return '';
  }
}

/**
 * @param {{
 *   zip?: string,
 *   coverage?: {
 *     places?: { label?: string, name?: string }[],
 *     quotes?: { store?: string, item?: string, amount?: number, size?: string, kind?: string, checkedAt?: string }[],
 *     baskets?: { complete: boolean, store: string, subtotal: number, missing: string[] }[],
 *     unavailable?: string[],
 *     notConnected?: string[],
 *     incomplete?: string[],
 *     unsupported?: string[],
 *     connected?: { kroger?: boolean },
 *     checkedAt?: string,
 *   },
 *   zipSource?: string,
 *   offerRemember?: boolean,
 *   heardPrice?: boolean,
 * }} [options]
 */
export function groceryPriceSpeech({ zip, coverage, zipSource = '', offerRemember = false, heardPrice = false } = {}) {
  if (!validZip(zip)) {
    return "What ZIP code or address should I shop near? I'll use a ZIP for pickup and in-store prices. I only report a price when a store sends it.";
  }
  const places = Array.isArray(coverage?.places) ? coverage.places : [];
  const quotes = (Array.isArray(coverage?.quotes) ? coverage.quotes : []).filter((quote) => Number.isFinite(Number(quote?.amount)) && Number(quote.amount) > 0);
  const unavailable = Array.isArray(coverage?.unavailable) ? coverage.unavailable.filter(Boolean) : [];
  const notConnected = Array.isArray(coverage?.notConnected) ? coverage.notConnected.filter(Boolean) : [];
  const incomplete = Array.isArray(coverage?.incomplete) ? coverage.incomplete.filter(Boolean) : [];
  const unsupported = Array.isArray(coverage?.unsupported) ? coverage.unsupported.filter(Boolean) : [];
  const stamp = checkedStamp(coverage);
  const sentences = [zipSource === 'saved'
    ? `I'll use your saved ZIP ${zip}.`
    : `Thanks. I'll use ZIP ${zip}.`];
  if (stamp) sentences.push(`Price check time: ${stamp}.`);
  if (incomplete.length) {
    sentences.push(`${incomplete.join(', ')} has a saved client id, but the client secret is missing, so I cannot check live prices or open a cart. I will not guess a price or claim an order.`);
  }
  if (notConnected.length) {
    sentences.push(`${notConnected.join(', ')} ${notConnected.length === 1 ? 'is' : 'are'} not connected on this Cuisine server, so I cannot check ${notConnected.length === 1 ? 'its' : 'their'} live prices.`);
  }
  if (places.length) {
    const names = places.slice(0, 4).map((place) => place.label || place.name).filter(Boolean);
    sentences.push(names.length === 1
      ? `Kroger returned one store serving that ZIP: ${names[0]}.`
      : `Kroger returned ${places.length} stores serving that ZIP, including ${names.join('; ')}.`);
  }
  if (quotes.length) {
    sentences.push(quotes.slice(0, 8).map((quote) => {
      const regular = Number(quote.regular);
      const hasRegular = Number.isFinite(regular) && regular > 0;
      const promo = quote.kind === 'promo';
      const label = [quote.store, quote.item, quote.size].filter(Boolean).join(', ');
      if (!promo) return `${label}, ${money(quote.amount)}`;
      const advertised = `${money(quote.amount)} advertised, terms unverified`;
      return hasRegular ? `${label}, ${money(regular)} regular; ${advertised}` : `${label}, ${advertised}`;
    }).join('. ') + '.');
    const baskets = coverage?.baskets || [];
    const best = baskets.find(basket => basket.complete);
    if (best) {
      sentences.push(`Lowest complete regular-price estimate; stock and fulfillment unverified: ${money(best.subtotal)} at ${best.store}. Taxes, fulfillment fees, and unverified promotions are excluded.`);
    } else if (baskets.some(basket => basket.subtotal > 0)) {
      const partial = baskets.find(basket => basket.subtotal > 0);
      if (partial) sentences.push(`Partial subtotal ${money(partial.subtotal)} at ${partial.store}. Couldn’t verify ${partial.missing.join(', ')}.`);
    }
    if (!best) sentences.push('That is only the items and the store that sent a price. It is not a full basket, and it does not include pickup, delivery, tax, or a fee the store did not send.');
  } else if (places.length) {
    sentences.push('Those Kroger stores did not return item prices, so I will not pick a cheapest total.');
  }
  if (unavailable.length) {
    sentences.push(`${unavailable.join(', ')} did not return a usable live price for this check. I will not guess ${unavailable.length === 1 ? 'that total' : 'those totals'}.`);
  }
  if (unsupported.length) {
    sentences.push(`I do not have a live price connection for ${unsupported.join(', ')}.`);
  }
  if (!heardPrice && !places.length && !quotes.length && !unavailable.length && !notConnected.length && !incomplete.length) {
    sentences.push('No connected store returned a location or a price for that ZIP.');
  }
  sentences.push('I can still make the grocery list from the recipe and leave out what My Kitchen already confirms.');
  // Ask once after a freshly spoken ZIP. Saved/session ZIPs were already decided.
  if (offerRemember && zipSource === 'spoken') sentences.push(zipRememberAsk(zip));
  return sentences.join(' ');
}

/** @param {string} message @param {{ lookupPurpose?: string } | null} [lastTurn] */
export function couponFollowUp(message, lastTurn = null) {
  const text = fold(message);
  if (!text) return null;
  const asking = /\b(?:coupons?|weekly ads?)\b/.test(text) && !/\b(?:no coupons|don'?t use coupons|skip the coupon)\b/.test(text);
  if (asking) return 'coupon-ask';
  if (lastTurn?.lookupPurpose === 'coupon' && /^(?:(?:my )?zip(?: code)?(?: is)? )?\d{5}$/.test(text)) return 'coupon-zip';
  return null;
}

export function buyTwoQuestion(message) {
  return /\bbuy[- ]two (?:deal|offer)\b.*\b(?:one|1)\b/i.test(String(message || ''));
}

export function buyTwoReply(result, item = '') {
  const offer = result?.offer;
  const named = item || result?.item || offer?.product || 'that item';
  const regular = Number.isFinite(result?.regular) && result.regular > 0 ? result.regular : null;
  const one = regular
    ? ` The store listed one at $${regular.toFixed(2)} before tax.`
    : '';
  if (!offer) {
    const seen = (result?.sightings || []).find((row) => row?.product);
    if (seen) {
      return `${couponSummary(seen)}. That ad does not require two, so one package of ${named} can use the listed price. I don’t see a separate buy-two coupon.`;
    }
    return `I couldn’t verify whether one package of ${named} qualifies for a buy-two discount. The card shows what I checked. Send the coupon text or a screenshot and I can read its quantity rule.`;
  }
  const min = Number(offer.minQuantity) >= 1
    ? Number(offer.minQuantity)
    : Number(String(offer.dealNote || '').match(/\b(?:must buy|minimum purchase of)\s+(\d+)\b/i)?.[1] || 0);
  if (!min) return `${offer.retailer} advertises ${offer.product}: ${offer.dealNote}. The ad doesn’t say whether one qualifies.${one}`;
  if (min >= 2) {
    const single = regular ? ` One would stay at $${regular.toFixed(2)} before tax.` : one;
    const branch = offer.branchUnverified ? ' Availability at your branch is still unverified.' : '';
    return `${offer.retailer} advertises ${offer.product}: ${offer.dealNote}. Buying one does not meet that quantity, so the discount won’t apply to one.${single}${branch}`;
  }
  const unit = Number(offer.unitPrice) > 0 ? offer.unitPrice : regular;
  const pay = unit ? ` One would be $${Number(unit).toFixed(2)} before tax.` : '';
  return `${offer.retailer} advertises ${offer.product}: ${offer.dealNote}. Those terms allow the discount on a single unit.${pay}`;
}
