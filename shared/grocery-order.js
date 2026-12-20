import { foldText } from './search-text.js';
import { groceryStoreId, resolveGroceryHandoff } from './grocery-handoff.js';

/**
 * Place / pay / cart intents. Cuisine can prepare a Review cart or shopping list when
 * connected; it never places or pays for an order itself.
 */
/** @returns {{kind:string,store?:string,zip?:string,fulfillment?:string,item?:{name:string,amount:string}}|null} */
export function groceryOrderIntent(message) {
  const text = foldText(message);
  if (!text || /\b(?:do not|don t|never|cancel|stop)\b/.test(text)) return null;
  const zip = text.match(/\b\d{5}\b/)?.[0];
  const fulfillment = /\b(?:pickup|pick up)\b/.test(text) ? 'pickup' : /\b(?:delivery|deliver)\b/.test(text) ? 'delivery' : '';
  const store = groceryStoreId(text.match(/\b(kroger|instacart|walmart|publix|aldi|target|costco|doordash|uber eats)\b/)?.[1]);
  if (/\b(?:place|submit|complete|confirm)\b.{0,20}\b(?:the |my |this )?(?:order|purchase|checkout)\b/.test(text)
    || /\b(?:pay for|checkout|check out)\b/.test(text)) return { kind:'place-or-pay',store,zip,fulfillment };
  if (/\b(?:grocery stores|supermarkets|retailers|stores)\b/.test(text) && /\b(?:near|nearby|around|available|which|find|show|list)\b/.test(text) && !/\b(?:price|prices|cheapest|compare|cheaper|cost|budget)\b/.test(text)) return {kind:'nearby-retailers',zip};
  const match = text.match(/\b(?:add|put|send|move) (.+?) (?:to|on|in|into) (?:my |the )?(?:kroger|instacart)/);
  let item;
  if (match && !/^(?:them|it|this|that|the list|the items|the groceries|this list)$/.test(match[1])) {
    const measured = match[1].match(/^((?:\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:pounds?|lbs?|ounces?|oz|cups?|bottles?|bags?|cans?|kilograms?|grams?)) (?:of )?(.+)$/);
    item = measured ? {amount:measured[1],name:measured[2]} : {amount:'',name:match[1]};
  }
  if (store === 'instacart' && (match || /\b(?:open|review|prepare|shop|cart)\b/.test(text) || fulfillment)) return {kind:'store-handoff',store,zip,fulfillment,item};
  if (fulfillment && /\b(?:groceries|grocery|shopping list|cart|order)\b/.test(text)) return {kind:store==='kroger'?'prepare-cart':'store-handoff',store:store||'instacart',zip,fulfillment,item};
  if (store === 'kroger' && match) return {kind:item?'open-kroger-review':'prepare-cart',store,zip,fulfillment,item};
  if (/\b(?:add .{0,40} to (?:my |the )?(?:kroger )?cart|prepare (?:my |the )?cart|review (?:my |the )?(?:kroger )?cart)\b/.test(text)) return {kind:'prepare-cart',store,zip,fulfillment};
  return null;
}

export function shouldOpenKrogerReview(intent, { kroger = false } = {}) {
  return Boolean(kroger && intent && (intent.store === 'kroger' || !intent.store) && ['prepare-cart','open-kroger-review','place-or-pay'].includes(intent.kind));
}
export function krogerMatchedItemSpeech(quote) {
  const price = typeof quote?.amount === 'number' && Number.isFinite(quote.amount) ? ' at $'+quote.amount.toFixed(2) : '';
  return quote?.product ? 'Kroger returned '+quote.product+price+'. Review the selection and current price before adding.' : '';
}

/**
 * Honest speech for cart / order asks. Never claims an order was placed or paid.
 * @param {{
 *   intent?: { kind?: string, store?: string },
 *   kroger?: boolean,
 *   instacart?: boolean,
 *   listReady?: boolean,
 *   cartAdded?: boolean | null,
 *   nearby?: string[],
 * }} [options]
 */
export function groceryOrderSpeech({
  intent = null,
  kroger = false,
  instacart = false,
  listReady = false,
  cartAdded = null,
  nearby = [],
} = {}) {
  if (cartAdded === true) {
    return 'Kroger confirmed those selected items were added to your cart. Open your Kroger cart to review and pay — Cuisine does not place or pay for the order.';
  }
  if (cartAdded === false) {
    return 'Kroger did not confirm a cart update. Nothing was marked as ordered. Check your Kroger cart before trying again.';
  }

  const kind = intent?.kind || 'place-or-pay';
  const preferred = groceryStoreId(intent?.store || '') || (kroger ? 'kroger' : instacart ? 'instacart' : '');
  const handoff = preferred ? resolveGroceryHandoff(preferred, { kroger, instacart }) : null;

  if (kind === 'place-or-pay') {
    if (handoff?.mode === 'review-cart') {
      return listReady
        ? 'I can open Kroger Review cart for this list. You choose the products and approve the cart add. Cuisine never places or pays for the order — you pay in Kroger after the cart is confirmed.'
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
      ? 'Opening Kroger Review cart. Sign in, pick products, and approve the add. A successful cart add is not an order — you still review and pay in Kroger.'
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
