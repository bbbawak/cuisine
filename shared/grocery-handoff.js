// One grocery handoff. A store offers Review cart, a shopping list, or a copy.
// A mode appears only when that connection is configured. Unconnected partners stay out of the shopper list.

const STORES = [
  { id: 'kroger', name: 'Kroger', browse: 'https://www.kroger.com/', direct: 'review-cart' },
  { id: 'instacart', name: 'Instacart', browse: 'https://www.instacart.com/', direct: 'shopping-list' },
  { id: 'publix', name: 'Publix', browse: 'https://www.publix.com/shop-online', listVia: 'instacart' },
  { id: 'walmart', name: 'Walmart', browse: 'https://www.walmart.com/cp/food/976759' },
  { id: 'aldi', name: 'ALDI', browse: 'https://www.aldi.us/store/aldi/pages/grocery-delivery' },
  { id: 'target', name: 'Target', browse: 'https://www.target.com/c/grocery/-/N-5xt1a' },
  { id: 'costco', name: 'Costco', browse: 'https://www.costco.com/grocery-household.html' },
  { id: 'doordash', name: 'DoorDash', browse: 'https://www.doordash.com/p/grocery-delivery/', copyNote: 'Copy the list, open DoorDash, and paste it into Ask where that field is available.' },
  { id: 'ubereats', name: 'Uber Eats', browse: 'https://www.ubereats.com/near-me/grocery' },
];

export function groceryStoreId(value) {
  const key = String(value || '').toLowerCase().replace(/[^a-z]/g, '');
  return STORES.some((store) => store.id === key) ? key : '';
}

function copyDetail(store) {
  return store.copyNote || `Copy this list and add it at ${store.name}.`;
}

/** @returns {{id: string, name: string, mode: 'review-cart' | 'shopping-list' | 'copy-list', label: string, detail: string, browse: string} | null} */
export function resolveGroceryHandoff(storeId, { kroger = false, instacart = false } = {}) {
  const store = STORES.find((item) => item.id === groceryStoreId(storeId));
  if (!store) return null;
  const browse = store.browse;
  if (store.direct === 'review-cart' && kroger) {
    return {
      id: store.id, name: store.name, mode: 'review-cart', label: 'Review cart', browse,
      detail: 'Review cart opens Kroger sign-in. You approve products before they are added to the cart. Paying and placing the order still happen in Kroger — Cuisine never claims an order is placed.',
    };
  }
  if ((store.direct === 'shopping-list' || store.listVia === 'instacart') && instacart) {
    const atStore = store.id === 'publix' ? ' You can choose Publix on that list.' : '';
    return {
      id: store.id, name: store.name, mode: 'shopping-list', label: 'Open shopping list', browse,
      detail: `This sends the measured list to Instacart. You review the products there before checkout.${atStore}`,
    };
  }
  return { id: store.id, name: store.name, mode: 'copy-list', label: 'Copy list', browse, detail: copyDetail(store) };
}

export function groceryHandoffCatalog(flags = {}) {
  return STORES.map((store) => resolveGroceryHandoff(store.id, flags));
}
