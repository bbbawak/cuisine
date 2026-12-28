import { createHmac, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../database.js';
import { createMealMeCheckoutPreview } from '../mealme-checkout-preview.js';
import { createMealMeOrders } from '../mealme-orders.js';
import { createOrderLedger } from '../order-ledger.js';

/** A real temporary database. */
export async function tempDatabase() {
  const directory = await mkdtemp(join(tmpdir(), 'cuisine-orders-'));
  const db = await openDatabase({ directory, importDirectory: directory });
  return { db, close: async () => { await db.close?.(); await rm(directory, { recursive: true, force: true }); } };
}

/**
 * A made-up MealMe that follows the published v2 contract: one order per idempotency key, quotes that expire, support
 * requests that cancel nothing. It answers through `fetch`, so the real quote and order code runs. No network is used.
 */
export function fakeStore({ now = Date.now, merchant = 'TEST Market', prices = {} } = {}) {
  const quotes = new Map(), byKey = new Map(), orders = new Map(), calls = [];
  const store = {
    calls, orders, fee: 499, taxRate: 0.08, quoteLife: 10 * 60_000, unavailable: new Set(), next: null, prices,
    placed: () => orders.size, count: (path) => calls.filter((call) => call.path === path).length,
    sign: (event, secret, at = now()) => {
      const body = JSON.stringify(event), t = Math.floor(at / 1000);
      return { body, headers: { 'mealme-signature': 't=' + t + ',v1=' + createHmac('sha256', secret).update(t + '.' + body).digest('hex') } };
    },
  };
  const send = (status, data) => new Response(JSON.stringify(status < 400 ? { data } : { error: data }), { status, headers: { 'content-type': 'application/json' } });
  store.fetch = async (url, options = {}) => {
    const path = new URL(url).pathname.replace('/api/v2', ''), key = options.headers?.['Idempotency-Key'];
    const body = options.body ? JSON.parse(options.body) : null;
    calls.push({ path, method: options.method, key, body });
    if (path === '/account') return send(200, { apiCallsFree: true });
    if (path === '/orders/quote') {
      const missing = body.items.find((item) => store.unavailable.has(item.id));
      if (missing) return send(409, { code: 'item_unavailable' });
      const subtotalCents = body.items.reduce((sum, item) => sum + (prices[item.id] ?? 1000) * item.quantity, 0);
      const deliveryFeeCents = body.fulfillmentType === 'delivery' ? store.fee : 0, taxCents = Math.round(subtotalCents * store.taxRate);
      const quoteId = randomUUID();
      const quote = { subtotalCents, deliveryFeeCents, serviceFeeCents: 0, taxCents, tipCents: body.tipCents, totalCents: subtotalCents + deliveryFeeCents + taxCents + body.tipCents, currency: 'USD', expiresAt: new Date(now() + store.quoteLife).toISOString() };
      quotes.set(quoteId, quote);
      return send(200, { quoteId, quote, expired: false, orderId: null, restaurantName: merchant, realOrder: true, checkoutUsageCredits: 1 });
    }
    if (path === '/orders') {
      if (byKey.has(key)) return send(200, byKey.get(key));
      const mode = store.next; store.next = null;
      if (mode === 'refuse') return send(409, { code: 'checkout_quote_changed' });
      const quote = quotes.get(body.quoteId);
      if (body.confirmRealOrder !== true || quote.totalCents > body.maxTotalCents) return send(400, { code: 'bad_request' });
      const id = randomUUID();
      const order = { id, quoteId: body.quoteId, status: mode === 'slow' ? 'placing' : 'confirmed', totalCents: quote.totalCents, refundedCents: 0, refundStatus: 'none', trackingUrl: 'https://example.test/track', tracking: { label: 'Order received', status: 'received', updatedAt: new Date(now()).toISOString() } };
      orders.set(id, order); byKey.set(key, order);
      if (mode === 'lost') throw new TypeError('connection reset'); // Bought, but the answer never arrived.
      if (mode === 'server-error') return send(502, { code: 'upstream' });
      return send(200, order);
    }
    if (path === '/orders/by-key') return byKey.has(key) && !store.hidden ? send(200, byKey.get(key)) : send(404, { code: 'not_found' });
    const [, , id, action] = path.split('/');
    if (action === 'support') return send(202, { status: 'received' });
    return orders.has(id) ? send(200, orders.get(id)) : send(404, { code: 'not_found' });
  };
  return store;
}

/** A made-up card processor. No provider is connected in the app. */
export function fakePayments() {
  const log = [], done = new Map();
  const act = (kind) => async (request) => {
    if (payments.next === 'decline' && kind === 'authorize') { payments.next = null; throw Object.assign(new Error('declined'), { declined: true }); }
    if (payments.next === 'lost ' + kind) { payments.next = null; throw new Error('timeout'); }
    if (done.has(request.key)) return done.get(request.key);
    log.push({ kind, amountCents: request.amountCents });
    const result = { id: request.paymentId || 'pay_' + log.length, summary: 'TEST card ending 0000' };
    done.set(request.key, result);
    return result;
  };
  const payments = { log, next: null, authorize: act('authorize'), capture: act('capture'), release: act('release'), refund: act('refund'),
    total: (kind) => log.filter((entry) => entry.kind === kind).reduce((sum, entry) => sum + entry.amountCents, 0) };
  return payments;
}

export const cartOf = (items, extra = {}) => ({
  restaurantId: 'test-store', fulfillment: 'delivery', tipCents: 0,
  recipient: { name: 'Test Person', phone: '4045550100' }, address: { line1: '1 Test Street', city: 'Atlanta', state: 'GA', postalCode: '30303' },
  items: Object.entries(items).map(([id, quantity]) => ({ id, quantity, optionIds: [] })), ...extra,
});

export function ledgerFor(db, { store, payments = fakePayments(), enabled = true, now = Date.now, provider } = {}) {
  const quote = createMealMeCheckoutPreview({ env: { MEALME_API_KEY: 'test-key', MEALME_CHECKOUT_PREVIEW_ENABLED: '1', MEALME_DISCOVERY_API: 'v2' }, fetcher: store.fetch, consumeLimit: async () => true });
  const ledger = createOrderLedger({ db, now, enabled, payments, quote: (request) => quote('quote', request),
    provider: provider === undefined ? createMealMeOrders({ apiKey: 'test-key', fetcher: store.fetch, timeoutMs: 500 }) : provider });
  return { ledger, payments, store };
}

let made = 0;
export const requestKey = () => 'test-request-' + String(made += 1).padStart(8, '0');

/** Runs the shopper's steps: price, summary, exact approval. */
export async function approvedOrder(ledger, who, cart, itemNames = {}) {
  const priced = await ledger.create(who, { cart, itemNames, requestKey: requestKey() });
  const shown = await ledger.review(who, priced.id);
  return ledger.approve(who, shown.id, { approval: shown.approval, maxTotalCents: shown.quote.totalCents, approved: true });
}
