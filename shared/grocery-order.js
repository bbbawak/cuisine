import { foldText } from './search-text.js';
import { groceryStoreId, resolveGroceryHandoff } from './grocery-handoff.js';

/**
 * Place / pay / cart intents. Cuisine can prepare a Review cart or shopping list when
 * connected; it never places or pays for an order itself.
 */
export function groceryOrderIntent(message) {
  const text = foldText(message);
  if (!text) return null;
  if (/\b(?:place|submit|complete|confirm)\b.{0,20}\b(?:the |my |this )?(?:order|purchase|checkout)\b/.test(text)
    || /\b(?:pay for|checkout|check out)\b.{0,24}\b(?:it|this|that|the order|my order|the groceries|the cart)?\b/.test(text)
    || /^(?:can|could|will|would) you (?:pay(?: for (?:it|this|the order))?|place (?:the |my )?order|checkout)[?!.]*$/.test(text)) {
    return { kind: 'place-or-pay' };
  }
  if (/\b(?:add (?:them|it|this|that|the (?:list|items|groceries)) to (?:my |the )?(?:kroger )?cart|review (?:my |the )?kroger cart|send (?:this |the )?list to kroger)\b/.test(text)) {
    return { kind: 'prepare-cart', store: 'kroger' };
  }
  if (/\b(?:add .{0,40} to (?:my |the )?cart|prepare (?:my |the )?cart|review (?:my |the )?cart)\b/.test(text)) {
    const store = text.match(/\b(kroger|instacart|walmart|publix|aldi|target|costco)\b/)?.[1] || '';
    return { kind: 'prepare-cart', store: groceryStoreId(store) || '' };
  }
  return null;
}

/**
 * Honest speech for cart / order asks. Never claims an order was placed or paid.
 * @param {{
 *   intent?: { kind?: string, store?: string },
 *   kroger?: boolean,
 *   instacart?: boolean,
 *   listReady?: boolean,
 *   cartAdded?: boolean | null,
 * }} [options]
 */
export function groceryOrderSpeech({
  intent = null,
  kroger = false,
  instacart = false,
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
