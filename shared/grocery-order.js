import { foldText } from './search-text.js';
import { groceryStoreId, resolveGroceryHandoff } from './grocery-handoff.js';

/**
 * Place / pay / cart intents. Cuisine can prepare a Review cart or shopping list when
 * connected; it never places or pays for an order itself.
 */
export function groceryOrderIntent(message) {
  const text = foldText(message);
  if (!text) return null;
  const fulfillment = /\b(?:pickup|pick up)\b/.test(text) ? 'pickup' : /\bdelivery\b/.test(text) ? 'delivery' : undefined;
  // Which retailers serve an area. Not a price comparison and never an order.
  if (/\b(?:grocery stores?|supermarkets?|retailers|stores?|grocer(?:y|s))\b/.test(text)
    && /\b(?:near|nearby|nearest|closest|around|available|which|find|show|list|where)\b/.test(text)
    && !/\b(?:add|put|save|order|cart|basket)\b|\b(?:grocery|shopping) lists?\b/.test(text)
    && !/\b(?:price|prices|cheapest|compare|cheaper|cost|budget)\b/.test(text)
    && !/\b(?:do not|don t|never|cancel|stop)\b/.test(text)) {
    return { kind: 'nearby-retailers', zip: text.match(/\b\d{5}\b/)?.[0] };
  }
  const packageRequest = text.match(/^(?:please )?add (?:one|1|a) (\d+|eight) (ounces?|oz|pounds?|lb|grams?|g) (?:package|bag|pack) of (.{1,100}?) to (?:my |the )?kroger cart\b/);
  if (packageRequest) {
    const [, count, unit, name] = packageRequest;
    const units = { ounce: 'oz', ounces: 'oz', pounds: 'lb', pound: 'lb', gram: 'g', grams: 'g' };
    const amount = (count === 'eight' ? '8' : count) + ' ' + (units[unit] || unit);
    return { kind: 'open-kroger-review', store: 'kroger', fulfillment,
      item: { name, amount, packageSize: amount }, zip: text.match(/\bzip(?: code)? (\d{5})\b/)?.[1] };
  }
  // Kroger cart + checkout handoff. Cuisine can add to cart after the cook approves products;
  // placing and paying for the order still happen on Kroger.
  if (/\bkroger\b/.test(text) && (
    /\b(?:open|start|continue|take me|check out|checkout|review|order|buy|shop|send)\b/.test(text)
    || /\badd .{0,40} (?:to )?(?:my |the )?cart\b/.test(text)
  ) && /\b(?:cart|checkout|check out|pickup|pick up|delivery|order|groceries|list|items)\b/.test(text)) {
    return { kind: 'open-kroger-review', store: 'kroger', fulfillment };
  }
  const namedStore = text.match(/\b(instacart|walmart|publix|aldi|target|costco|wegmans|safeway|albertsons|sprouts)\b/)?.[1]
    || (/\bh-?e-?b\b/.test(text) ? 'heb' : '')
    || (/\bwhole foods\b/.test(text) ? 'wholefoods' : '');
  if (namedStore && /\b(?:order|buy|shop|checkout|check out|cart|send)\b/.test(text)) {
    return { kind: 'store-handoff', store: groceryStoreId(namedStore), fulfillment };
  }
  if (/\b(?:order (?:these |the |my )?(?:groceries|list|items)|buy (?:these |the |my )?(?:groceries|list|items)|shop (?:these |the |my )?(?:groceries|list|items))\b/.test(text)
    && (!/\b(?:instacart|walmart|publix|aldi|target|costco)\b/.test(text) || /\bkroger\b/.test(text))) {
    return { kind: 'open-kroger-review', store: 'kroger', fulfillment };
  }
  // “I want grocery delivery” / “Grocery delivery from Walmart”: a handoff with the chosen
  // fulfillment. Payment wording falls through to place-or-pay below.
  if (fulfillment && /\b(?:groceries|grocery|shopping list|cart|order|instacart)\b/.test(text)
    && !/\b(?:pay|checkout|check out|place|submit|confirm|do not|don t|never|cancel|stop)\b/.test(text)) {
    const named = text.match(/\b(kroger|instacart|walmart|publix|aldi|target|costco|wegmans|safeway|albertsons|sprouts)\b/)?.[1] || 'instacart';
    const store = groceryStoreId(named);
    // “Add two pounds of chicken to my Instacart for pickup” names one item.
    const asked = text.match(/\b(?:put|add|send|move) (.{1,80}?) (?:to|on|in|into) (?:my |the )?(?:instacart|kroger|walmart|publix|aldi|target|costco|cart|grocery list|shopping list)\b/)?.[1] || '';
    const named_item = asked.replace(/^(?:a|an|one|two|three|four|five|six|\d+(?:\.\d+)?)\s+(?:(?:pounds?|lbs?|ounces?|oz|grams?|g|kilograms?|kg|bags?|packs?|packages?|cans?|bunch(?:es)?)\s+)?(?:of\s+)?/, '').trim();
    const amount = asked && named_item !== asked ? asked.slice(0, asked.length - named_item.length).replace(/\s+of\s*$/, '').trim() : '';
    return { kind: store === 'kroger' ? 'open-kroger-review' : 'store-handoff', store, fulfillment, zip: text.match(/\b\d{5}\b/)?.[0],
      ...(named_item ? { item: { name: named_item, amount } } : {}) };
  }
  if (/\b(?:place|submit|complete|confirm)\b.{0,20}\b(?:the |my |this )?(?:order|purchase|checkout)\b/.test(text)
    || /\b(?:pay for|checkout|check out)\b.{0,24}\b(?:it|this|that|the order|my order|the groceries|the cart)?\b/.test(text)
    || /^(?:can|could|will|would) you (?:pay(?: for (?:it|this|the order))?|place (?:the |my )?order|checkout)[?!.]*$/.test(text)) {
    return { kind: 'place-or-pay', store: /\bkroger\b/.test(text) ? 'kroger' : '', fulfillment };
  }
  if (/\b(?:review (?:my |the )?kroger cart|send (?:this |the )?list to kroger|add (?:them|it|this|that|the (?:list|items|groceries)) to (?:my |the )?kroger cart)\b/.test(text)) {
    return { kind: 'prepare-cart', store: 'kroger', fulfillment };
  }
  if (/\b(?:add (?:them|it|this|that|the (?:list|items|groceries)|.{1,40}) to (?:my |the )?cart|prepare (?:my |the )?cart|review (?:my |the )?cart)\b/.test(text)) {
    const store = text.match(/\b(kroger|instacart|walmart|publix|aldi|target|costco)\b/)?.[1] || '';
    return { kind: 'prepare-cart', store: groceryStoreId(store) || '', fulfillment };
  }
  return null;
}

/** True when Chloe should open the Kroger OAuth Review cart flow on web. */
export function shouldOpenKrogerReview(intent, { kroger = false } = {}) {
  if (!intent) return false;
  if (intent.kind === 'open-kroger-review') return true;
  if (intent.kind === 'prepare-cart' && intent.store === 'kroger') return true;
  if (intent.kind === 'place-or-pay' && (intent.store === 'kroger' || kroger)) return true;
  return false;
}

/**
 * Honest speech for cart / order asks. Never claims an order was placed or paid.
 * @param {{
 *   intent?: { kind?: string, store?: string },
 *   kroger?: boolean,
 *   instacart?: boolean,
 *   nearby?: string[],
 *   listReady?: boolean,
 *   cartAdded?: boolean | null,
 * }} [options]
 */
export function groceryOrderSpeech({
  intent = null,
  kroger = false,
  instacart = false,
  nearby = [],
  listReady = false,
  cartAdded = null,
} = {}) {
  if (cartAdded === true) {
    return 'Kroger confirmed those selected items were added to your cart. Open your Kroger cart to review and pay — Cuisine does not place or pay for the order.';
  }
  if (cartAdded === false) {
    return 'Kroger did not confirm a cart update. Nothing was marked as ordered. Check your Kroger cart before trying again.';
  }

  const kind = intent?.kind || 'place-or-pay';
  const preferred = groceryStoreId(intent?.store || '') || (kroger ? 'kroger' : instacart ? 'instacart' : '');
  const handoff = preferred ? resolveGroceryHandoff(preferred, { kroger, instacart, nearby }) : null;

  if (kind === 'store-handoff' && handoff) {
    if (handoff.mode === 'shopping-list') {
      return listReady
        ? `I’ll send this list to Instacart so you can choose ${handoff.name}. You review the products and pay there. Cuisine does not place or pay the order.`
        : `Save the grocery list first. Then I can send it to Instacart for ${handoff.name}. You still pay there.`;
    }
    return `${handoff.name} does not let Cuisine place an order. I can open ${handoff.name} and keep the list here for you to copy. Checkout and payment stay at ${handoff.name}.`;
  }

  if (kind === 'place-or-pay' || kind === 'open-kroger-review') {
    if (handoff?.mode === 'review-cart') {
      return listReady
        ? 'I can open Kroger Review cart for this list. Sign in, confirm the matched products, and Kroger adds them to your cart. Your Kroger cart opens next so you can choose pickup or delivery and pay — Cuisine never places or pays for the order.'
        : 'Save a measured grocery list first, then I can open Kroger Review cart. You still approve products before anything is added, and you pay in Kroger — Cuisine does not place the order.';
    }
    if (handoff?.mode === 'shopping-list') {
      return listReady
        ? 'I can send this list to Instacart for you to review. Checkout and payment stay in Instacart — I will not claim an order is placed until that store confirms it, and Cuisine cannot pay for you.'
        : 'Save a measured grocery list first, then I can prepare an Instacart shopping list. You review and pay there.';
    }
    if (!kroger && !instacart) {
      return 'Kroger cart setup and Instacart list transfer are not connected on this Cuisine server. I can still open your Cuisine grocery list so you can copy it. I will not claim an order was placed.';
    }
    return 'The store handles payment and order placement. I can open your Cuisine grocery list so you can review the cart path that store supports — I will not say an order is placed unless that store confirms it.';
  }

  if (handoff?.mode === 'review-cart') {
    return listReady
      ? 'Opening Kroger Review cart. Sign in, pick products, and approve the add. A successful cart add is not an order — you still choose pickup or delivery, review, and place the order at Kroger.'
      : 'Save the measured list first, then ask me to open Kroger Review cart.';
  }
  if (handoff?.mode === 'shopping-list') {
    return listReady
      ? 'I can prepare the Instacart shopping list next. You review products there before checkout.'
      : 'Save the measured list first, then I can prepare an Instacart shopping list.';
  }
  if (handoff?.mode === 'copy-list') {
    return `${handoff.name} is on Copy list only here — there is no connected cart API for it. Copy the Cuisine list and add it at ${handoff.name}. I will not claim items transferred or an order placed.`;
  }
  return 'Tell me which store you want, or open your Cuisine grocery list. I only use Review cart or a shopping list when that connection is configured.';
}

/** Speak a live Kroger product quote. Never invent a pickup price or a cart write. */
export function krogerMatchedItemSpeech(quote) {
  if (!quote || typeof quote.product !== 'string' || !quote.product.trim() || typeof quote.upc !== 'string' || !quote.upc.trim()) return '';
  const price = Number(quote.amount);
  const priced = Number.isFinite(price) && price > 0 ? `$${price.toFixed(2)} regular` : 'no price returned';
  const bits = [quote.store, quote.product, quote.size, `UPC ${quote.upc}`, priced].filter(Boolean);
  return `${bits.join(', ')}. That is one package. Kroger did not mark this as a separate pickup price, and stock is unverified. Sign in and approve this package before it is added. Cuisine does not place or pay the order.`;
}

export function grocerySideEffectSpeech(kind, { ok = false, detail = '' } = {}) {
  if (kind === 'list-save') {
    return ok
      ? (detail || 'I saved that measured grocery list in Cuisine.')
      : (detail || 'I could not save that grocery list. Nothing new was stored.');
  }
  if (kind === 'message') {
    return ok
      ? (detail || 'Cuisine confirmed that message was delivered.')
      : (detail || 'Cuisine could not confirm delivery. I will not say it was sent.');
  }
  if (kind === 'timer') {
    return ok
      ? (detail || 'The timer is set on your cook screen.')
      : (detail || 'I could not start that timer. Nothing was set.');
  }
  return ok ? (detail || 'Cuisine confirmed that change.') : (detail || 'Cuisine did not confirm that change.');
}
