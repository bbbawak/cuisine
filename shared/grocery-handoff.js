// One grocery handoff. A store offers Review cart, a shopping list, or a copy.
// A mode appears only when that connection is configured. Unconnected partners stay out of the shopper list.

const STORES = [
  { id: 'kroger', name: 'Kroger', browse: 'https://www.kroger.com/', direct: 'review-cart' },
  { id: 'instacart', name: 'Instacart', browse: 'https://www.instacart.com/', direct: 'shopping-list' },
  { id: 'publix', name: 'Publix', browse: 'https://www.publix.com/shop-online', listVia: 'instacart' },
  { id: 'walmart', name: 'Walmart', browse: 'https://www.walmart.com/cp/food/976759', listVia: 'instacart' },
  { id: 'aldi', name: 'ALDI', browse: 'https://www.aldi.us/store/aldi/pages/grocery-delivery', listVia: 'instacart' },
  { id: 'target', name: 'Target', browse: 'https://www.target.com/c/grocery/-/N-5xt1a', listVia: 'instacart' },
  { id: 'costco', name: 'Costco', browse: 'https://www.costco.com/grocery-household.html', listVia: 'instacart' },
  { id: 'samsclub', name: "Sam's Club", browse: 'https://www.samsclub.com/', listVia: 'instacart' },
  { id: 'wegmans', name: 'Wegmans', browse: 'https://www.wegmans.com/', listVia: 'instacart' },
  { id: 'safeway', name: 'Safeway', browse: 'https://www.safeway.com/', listVia: 'instacart' },
  { id: 'albertsons', name: 'Albertsons', browse: 'https://www.albertsons.com/', listVia: 'instacart' },
  { id: 'heb', name: 'H-E-B', browse: 'https://www.heb.com/', listVia: 'instacart' },
  { id: 'sprouts', name: 'Sprouts', browse: 'https://www.sprouts.com/', listVia: 'instacart' },
  { id: 'wholefoods', name: 'Whole Foods', browse: 'https://www.wholefoodsmarket.com/', listVia: 'instacart' },
  { id: 'doordash', name: 'DoorDash', browse: 'https://www.doordash.com/p/grocery-delivery/', copyNote: 'Copy the list, open DoorDash, and paste it into Ask where that field is available. Cuisine does not place or pay the order.' },
  { id: 'ubereats', name: 'Uber Eats', browse: 'https://www.ubereats.com/near-me/grocery' },
];

export function groceryStoreId(value) {
  const key = String(value || '').toLowerCase().replace(/[^a-z]/g, '');
  return STORES.some((store) => store.id === key) ? key : '';
}

function copyDetail(store) {
  return store.copyNote || `Copy this list and add it at ${store.name}. Cuisine cannot place or pay a ${store.name} order.`;
}

/** @returns {{id: string, name: string, mode: 'review-cart' | 'shopping-list' | 'copy-list', label: string, detail: string, browse: string} | null} */
export function resolveGroceryHandoff(storeId, { kroger = false, instacart = false, nearby = [] } = {}) {
  const store = STORES.find((item) => item.id === groceryStoreId(storeId));
  if (!store) return null;
  const browse = store.browse;
  if (store.direct === 'review-cart' && kroger) {
    return {
      id: store.id, name: store.name, mode: 'review-cart', label: 'Review cart', browse,
      detail: 'Review cart opens Kroger sign-in, matches this list to your store, and waits for you to confirm the products. Kroger then opens your cart. Cuisine never claims an order is placed.',
    };
  }
  if ((store.direct === 'shopping-list' || (store.listVia === 'instacart' && nearby.includes(store.id))) && instacart) {
    const atStore = store.id === 'instacart' ? '' : ` You can choose ${store.name} if it serves your delivery address.`;
    return {
      id: store.id, name: store.name, mode: 'shopping-list', label: 'Open shopping list', browse,
      detail: `This sends the measured list to Instacart. You review the products and pay there. Cuisine does not place the order.${atStore}`,
    };
  }
  return { id: store.id, name: store.name, mode: 'copy-list', label: 'Copy list', browse, detail: copyDetail(store) };
}

export function groceryHandoffCatalog(flags = {}) {
  return STORES.map((store) => resolveGroceryHandoff(store.id, flags));
}
