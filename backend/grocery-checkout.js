import { readAmount } from '../shared/grocery-merge.js';

const UNITS = new Map([
  ['', 'each'], ['each', 'each'], ['piece', 'each'], ['package', 'package'],
  ['g', 'g'], ['kg', 'kg'], ['oz', 'oz'], ['lb', 'lb'],
  ['ml', 'ml'], ['l', 'l'], ['cup', 'cup'], ['tbsp', 'tablespoon'], ['tsp', 'teaspoon'],
]);
const failure = (status, message) => Object.assign(new Error(message), { status });

export async function nearbyInstacartStores(zip, { apiKey, development = false, fetcher = fetch } = {}) {
  if (!apiKey || !/^\d{5}$/.test(zip)) return [];
  const host = development ? 'connect.dev.instacart.tools' : 'connect.instacart.com';
  const response = await fetcher(`https://${host}/idp/v1/retailers?postal_code=${zip}&country_code=US`, {
    headers: { Authorization: `Bearer ${apiKey}` }, redirect: 'error', signal: AbortSignal.timeout(4500),
  });
  if (!response.ok) return [];
  const { retailers } = await response.json();
  return Array.isArray(retailers) ? retailers.flatMap(store => [store?.retailer_key, store?.name])
    .filter(value => typeof value === 'string').map(value => value.toLowerCase().replace(/[^a-z]/g, '')) : [];
}

export async function createInstacartList(items, { apiKey, development = false, title, fetcher = fetch } = {}) {
  if (!apiKey?.trim()) throw failure(503, 'List transfer to Instacart is unavailable. You can still browse stores below.');
  if (!Array.isArray(items) || items.length < 1 || items.length > 100) {
    throw failure(400, 'Choose between 1 and 100 groceries to send to Instacart.');
  }
  const lineItems = items.map((item) => {
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    const written = typeof item?.amount === 'string' ? item.amount.trim() : '';
    if (!name || name.length > 160 || written.length > 80) {
      throw failure(400, 'Check the grocery names and quantities before transferring the list.');
    }
    const { amount, unit } = readAmount(written);
    const supportedUnit = UNITS.get(unit);
    return {
      name,
      ...(written ? { display_text: `${name} · ${written}` } : {}),
      ...(amount > 0 && supportedUnit ? { line_item_measurements: [{ quantity: amount, unit: supportedUnit }] } : {}),
    };
  });
  const host = development ? 'connect.dev.instacart.tools' : 'connect.instacart.com';
  const response = await fetcher(`https://${host}/idp/v1/products/products_link`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: (typeof title === 'string' ? title.trim().slice(0, 100) : '') || 'Cuisine groceries',
      link_type: 'shopping_list',
      expires_in: 1,
      line_items: lineItems,
      landing_page_configuration: { enable_pantry_items: true },
    }),
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
  const result = await response.json().catch(() => null);
  let url;
  try { url = new URL(result?.products_link_url); } catch { /* invalid provider response */ }
  const allowed = url?.protocol === 'https:' && !url.username && !url.password && !url.port
    && (url.hostname === 'instacart.com' || url.hostname.endsWith('.instacart.com')
      || (development && (url.hostname === 'instacart.tools' || url.hostname.endsWith('.instacart.tools'))));
  if (!response.ok || !allowed) throw failure(502, 'Instacart couldn’t prepare your list. Try again or browse a store.');
  return { url: url.href };
}
