function fold(value) {
  return String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function mentions(offer, item) {
  const blob = fold(`${offer?.product || ''} ${offer?.dealNote || ''} ${offer?.condition || ''}`);
  const word = fold(item);
  return Boolean(word) && new RegExp(`\\b${word.replace(/[^a-z0-9 ]/g, '')}\\b`).test(blob);
}

export function quantityFromTerms(offer) {
  const stated = Number(offer?.minQuantity);
  if (stated >= 1) return stated;
  const note = `${offer?.dealNote || ''} ${offer?.condition || ''}`;
  const named = note.match(/\b(?:must buy|minimum(?: purchase)?(?: of)?|buy)\s+(\d+)\b/i);
  if (named) return Number(named[1]);
  const bundle = note.match(/\b([2-9]|[1-9]\d+)\s+for\s+\$/i);
  return bundle ? Number(bundle[1]) : 0;
}

export function couponPrice(offer) {
  const amount = Number(offer?.advertisedPrice);
  return Number.isFinite(amount) && amount > 0 ? `$${amount.toFixed(2)}` : '';
}

export function couponWhen(offer, timeZone = 'America/New_York') {
  const label = (value) => {
    const raw = String(value || '');
    const dateOnly = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnly) {
      return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}T12:00:00Z`));
    }
    const time = Date.parse(raw);
    if (!Number.isFinite(time)) return '';
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone }).format(new Date(time));
  };
  const from = label(offer?.validFrom);
  const to = label(offer?.validTo);
  if (from && to) return `${from}–${to}`;
  return to ? `through ${to}` : from;
}

export function couponQuantityLabel(offer) {
  const min = quantityFromTerms(offer);
  if (min >= 2) return `Buy ${min}`;
  if (min === 1) return 'One package qualifies';
  return 'No buy-two minimum on this ad';
}

export function couponSummary(offer, timeZone = 'America/New_York') {
  const price = couponPrice(offer);
  const note = String(offer?.dealNote || offer?.loyalty || '').replace(/[.;]+$/g, '').trim();
  const readable = note && note.length < 48 ? note.toLowerCase() : note;
  const when = couponWhen(offer, timeZone);
  const size = String(offer?.size || '').trim();
  const head = `${offer?.retailer || 'The store'} lists ${offer?.product || 'a matching item'}${size ? `, ${size}` : ''}${price ? ` at ${price}` : ''}`;
  return [head, readable, when].filter(Boolean).join(', ');
}

/**
 * A coupon is verified only when one current offer names the item, the retailer,
 * a source URL, a date range, and a quantity rule.
 */
export function chooseCoupon(offers, { item = '', retailer = '', now = Date.now() } = {}) {
  const wanted = fold(retailer);
  const current = (offers || []).filter((offer) => {
    if (!mentions(offer, item)) return false;
    if (wanted && fold(offer.retailer) !== wanted) return false;
    if (!/^https:\/\//.test(String(offer.link || offer.url || ''))) return false;
    const from = Date.parse(offer.validFrom || '');
    const to = Date.parse(offer.validTo || '');
    if (!Number.isFinite(from) || !Number.isFinite(to) || to < now || from > now) return false;
    return true;
  }).map((offer) => ({
    ...offer,
    link: offer.link || offer.url,
    minQuantity: quantityFromTerms(offer) || null,
  }));
  const ruled = current.filter((offer) => offer.minQuantity >= 1);
  if (ruled.length === 1) return { verified: true, ambiguous: false, offer: ruled[0], offers: current };
  return { verified: false, ambiguous: current.length > 0, offer: null, offers: current };
}
