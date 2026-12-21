// Menu refusal is authoritative. When a menu omits the flag, only a store
// explicitly listed as checkout-capable can request a quote. Never place an order.
export function mealMeQuoteAvailability(menuOrderable, storeOrderable, storeOpen) {
  if (menuOrderable === false || storeOpen === false) return 'unavailable';
  if (menuOrderable === true) return 'confirmed';
  return menuOrderable === null && storeOrderable === true ? 'quote-to-confirm' : 'unavailable';
}
