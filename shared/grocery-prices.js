// Grocery price talk. A dollar amount is allowed only when a retailer response put it in `quotes`.

const STORES = [
  ['walmart', 'Walmart'],
  ['kroger', 'Kroger'],
  ['publix', 'Publix'],
  ['aldi', 'ALDI'],
  ['target', 'Target'],
  ['costco', 'Costco'],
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
    return "What's your ZIP code? I'll check grocery prices around you. I only report a price when a store sends it.";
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

export function groceryPriceIntent(message, { awaitingZip = false, preferredZip = '', sessionZip = '' } = {}) {
  const text = fold(message);
  if (!text) return null;
  const spokenZip = text.match(/\b(\d{5})\b/)?.[1] || '';
  if (/^\d{5}$/.test(text)) {
    return awaitingZip ? { kind: 'zip', zip: text, stores: [], zipSource: 'spoken' } : null;
  }
  const stores = STORES.filter(([id]) => new RegExp(`\\b${id}\\b`).test(text)).map(([, name]) => name);
  const compare = /\b(?:cheapest groceries|cheapest (?:store|basket|total)|compare (?:the )?(?:prices|stores|grocery)|grocery prices|price check|lowest (?:price|total)|which store (?:is |has |sells |carries |near )|find the cheapest|find cheaper|save money)\b/.test(text);
  const named = stores.length > 0 && /\b(?:price|prices|cheaper|cheapest|compare|cost|costs)\b/.test(text);
  const budget = /\bgrocer/.test(text) && /\b(?:have|under|budget|spend|bill|only)\b/.test(text) && /\b\d{2,4}\b/.test(text);
  if (!compare && !named && !budget) return null;
  const saved = validZip(preferredZip) ? String(preferredZip) : '';
  const session = validZip(sessionZip) ? String(sessionZip) : '';
  const zip = spokenZip || saved || session;
  return {
    kind: zip ? 'compare' : 'need-zip',
    zip,
    stores,
    zipSource: spokenZip ? 'spoken' : (saved ? 'saved' : (session ? 'session' : '')),
  };
}

// The price endpoint quotes items, not a full basket. Use the current preview,
// or unchecked items from Chloe’s saved list when the preview has been closed.
export function groceryPriceItems(preview, savedList) {
  const names = preview?.missing || (savedList?.items || []).filter(item => !item.done).map(item => item.name);
  return [...new Set(names.map(name => String(name || '').trim()).filter(Boolean))].slice(0, 6);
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
 *     unavailable?: string[],
 *     notConnected?: string[],
 *     unsupported?: string[],
 *     connected?: { kroger?: boolean },
 *     checkedAt?: string,
 *   },
 *   zipSource?: string,
 *   offerRemember?: boolean,
 * }} [options]
 */
export function groceryPriceSpeech({ zip, coverage, zipSource = '', offerRemember = false } = {}) {
  if (!validZip(zip)) {
    return "What's your ZIP code? I'll check grocery prices around you. I only report a price when a store sends it.";
  }
  const places = Array.isArray(coverage?.places) ? coverage.places : [];
  const quotes = (Array.isArray(coverage?.quotes) ? coverage.quotes : []).filter((quote) => Number.isFinite(Number(quote?.amount)) && Number(quote.amount) > 0);
  const unavailable = Array.isArray(coverage?.unavailable) ? coverage.unavailable.filter(Boolean) : [];
  const notConnected = Array.isArray(coverage?.notConnected) ? coverage.notConnected.filter(Boolean) : [];
  const unsupported = Array.isArray(coverage?.unsupported) ? coverage.unsupported.filter(Boolean) : [];
  const stamp = checkedStamp(coverage);
  const sentences = [zipSource === 'saved'
    ? `I'll use your saved ZIP ${zip}.`
    : `Thanks. I'll use ZIP ${zip}.`];
  if (stamp) sentences.push(`Price check time: ${stamp}.`);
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
      const label = [quote.store, quote.item, money(quote.amount), quote.size].filter(Boolean).join(', ');
      return `${label}${quote.kind === 'promo' ? ' (promotional price)' : ''}`;
    }).join('. ') + '.');
    sentences.push('That is only the items and the store that sent a price. It is not a full basket, and it does not include pickup, delivery, tax, or a fee the store did not send.');
  } else if (places.length) {
    sentences.push('Those Kroger stores did not return item prices, so I will not pick a cheapest total.');
  }
  if (unavailable.length) {
    sentences.push(`${unavailable.join(', ')} did not return a usable live price for this check. I will not guess ${unavailable.length === 1 ? 'that total' : 'those totals'}.`);
  }
  if (unsupported.length) {
    sentences.push(`I do not have a live price connection for ${unsupported.join(', ')}.`);
  }
  if (!places.length && !quotes.length && !unavailable.length && !notConnected.length) {
    sentences.push('No connected store returned a location or a price for that ZIP.');
  }
  sentences.push('I can still make the grocery list from the recipe and leave out what My Kitchen already confirms.');
  // Ask once after a freshly spoken ZIP. Saved/session ZIPs were already decided.
  if (offerRemember && zipSource === 'spoken') sentences.push(zipRememberAsk(zip));
  return sentences.join(' ');
}
