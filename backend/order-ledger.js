import { createHash, randomUUID } from 'node:crypto';
import { canMove, orderIsOver } from '../shared/order-states.js';

const hash = (value) => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');
const refuse = (status, error, extra = {}) => Object.assign(new Error(error), { status, extra });
const FEES = ['subtotalCents', 'deliveryFeeCents', 'serviceFeeCents', 'taxCents', 'tipCents', 'totalCents'];
const STUCK_MS = 3 * 60_000;
const MAX_CENTS = 35000;

// The exact thing a shopper approves. Any change to it makes a different fingerprint, so an old approval stops working.
const approvalOf = (order) => hash([order.id, order.merchant, order.items, order.fulfillment, order.deliverTo, order.quote.id, FEES.map((name) => order.quote[name]), order.quote.expiresAt]);

const changesBetween = (before, after) => before
  ? FEES.filter((name) => before[name] !== after[name]).map((name) => ({ field: name, before: before[name], after: after[name] })) : [];

/**
 * Saved orders. Each change is one compare-and-swap on the stored row, so two clicks, two servers or a restart cannot
 * send an order twice. `provider` places orders and `payments` charges the shopper; without both, nothing is submitted.
 */
export function createOrderLedger({ db, quote, provider = null, payments = null, enabled = false, now = Date.now }) {
  const stamp = () => new Date(now()).toISOString();
  const keyOf = (id) => `order:${id}`;
  const get = async (id) => /^[a-f0-9]{64}$/.test(String(id)) ? db.document(keyOf(id)) : null;
  const insert = async (key, payload) => (await db.query('insert into cuisine_documents(key,payload) values($1,$2::jsonb) on conflict(key) do nothing returning key', [key, JSON.stringify(payload)])).rows.length > 0;

  const write = async (order, patch, event) => {
    const next = { ...order, ...patch, revision: order.revision + 1, updatedAt: stamp() };
    if (next.state !== order.state && !canMove(order.state, next.state)) throw refuse(409, `An order can’t go from ${order.state} to ${next.state}.`);
    next.history = [...order.history, { at: next.updatedAt, state: next.state, event }].slice(-60);
    const saved = (await db.query("update cuisine_documents set payload=$2::jsonb where key=$1 and (payload->>'revision')::int=$3 returning payload", [keyOf(order.id), JSON.stringify(next), order.revision])).rows[0]?.payload;
    if (!saved) throw refuse(409, 'This order changed in another window. Open it again.', { conflict: true });
    return saved;
  };
  const owned = async (actorId, id) => {
    if (!actorId) throw refuse(401, 'Sign in to use orders.');
    const order = await get(id);
    // The same answer for "not yours" and "not real", so ids cannot be tested.
    if (!order || order.owner !== actorId) throw refuse(404, 'That order was not found.');
    return order;
  };
  const present = (order) => ({
    id: order.id, state: order.state, merchant: order.merchant, items: order.items, fulfillment: order.fulfillment, deliverTo: order.deliverTo,
    quote: order.quote, changes: order.changes || [], reason: order.reason || '',
    payment: order.payment ? { status: order.payment.status, summary: order.payment.summary || '', refundedCents: order.payment.refundedCents || 0 } : null,
    tracking: order.tracking || null, trackingUrl: order.trackingUrl || '', receiptUrl: order.receiptUrl || '', refundedCents: order.refundedCents || 0,
    history: order.history, createdAt: order.createdAt, updatedAt: order.updatedAt,
    ...(order.state === 'AWAITING_APPROVAL' ? { approval: approvalOf(order) } : {}),
  });

  const price = async (order, cart) => {
    const result = await quote({ actorId: order.owner, body: cart });
    if (result?.status !== 200) throw refuse(result?.status || 503, result?.body?.error || 'The store did not return a price.');
    const body = result.body;
    if (body.orderPlacementEnabled !== false || !body.quoteId || !(Date.parse(body.expiresAt) > now())
      || !Number.isSafeInteger(body.totalCents) || body.totalCents <= 0 || body.totalCents > MAX_CENTS) throw refuse(503, 'The store’s price could not be verified.');
    const next = { id: body.quoteId, currency: 'USD', expiresAt: body.expiresAt, ...Object.fromEntries(FEES.map((name) => [name, body[name] ?? null])) };
    return write(order, { state: 'QUOTE_READY', merchant: body.provenance?.merchant || order.merchant, quote: next, changes: changesBetween(order.quote, next), approved: null, reason: '' }, order.quote ? 'priced again' : 'priced');
  };

  // Customer money follows the store's answer: taken once confirmed, let go when nothing was bought, refunded when the store refunds.
  // A failed payment call is left for the next refresh, which repeats it with the same key.
  const settle = async (order) => {
    if (!order.payment || !payments) return order;
    let current = order;
    const held = ['authorized', 'unknown'].includes(order.payment.status);
    const action = held && order.state === 'CONFIRMED' ? 'capture' : held && orderIsOver(order.state) ? 'release' : '';
    if (action) {
      try { await payments[action]({ paymentId: order.payment.id, authorizeKey: order.payment.key, amountCents: order.quote.totalCents, key: `${action}:${order.payment.key}` }); }
      catch { return order; }
      current = await write(order, { payment: { ...order.payment, status: `${action}d` } }, `payment ${action}d`);
    }
    const due = (current.refundedCents || 0) - (current.payment.refundedCents || 0);
    if (current.payment.status === 'captured' && due > 0) {
      try { await payments.refund({ paymentId: current.payment.id, amountCents: due, key: `refund:${current.id}:${current.refundedCents}` }); }
      catch { return current; }
      current = await write(current, { payment: { ...current.payment, refundedCents: current.refundedCents } }, 'refund sent to the shopper');
    }
    return current;
  };

  const applyProvider = async (order, seen, event) => {
    if ((order.providerId && seen.id !== order.providerId) || (seen.quoteId && seen.quoteId !== order.quote.id)) throw refuse(409, 'The store returned a different order.');
    let state = { confirmed: 'CONFIRMED', failed: 'FAILED', canceled: 'CANCELLED' }[seen.status] || (order.state === 'SUBMITTING' ? 'RECONCILIATION_REQUIRED' : order.state);
    if (order.state === 'CANCEL_PENDING' && state === 'CONFIRMED') state = 'CANCEL_PENDING';
    // A late or repeated message can't reopen a finished order.
    if (state !== order.state && !canMove(order.state, state)) state = order.state;
    // Updates can arrive out of order. Keep the newest tracking and never lower a refund total.
    const older = Date.parse(seen.tracking?.updatedAt) < Date.parse(order.tracking?.updatedAt);
    const patch = {
      state, providerId: seen.id, tracking: (!older && seen.tracking) || order.tracking || null,
      trackingUrl: seen.trackingUrl || order.trackingUrl || '', receiptUrl: seen.receiptUrl || order.receiptUrl || '',
      // A shopper can never be refunded more than they were charged.
      refundedCents: Math.min(order.quote.totalCents, Math.max(order.refundedCents || 0, seen.refundedCents)),
      reason: state === 'FAILED' ? 'The store did not accept it.' : order.reason || '',
    };
    const keep = (value) => JSON.stringify(value ? Object.entries(value).sort() : value ?? null);
    const same = Object.entries(patch).every(([name, value]) => name === 'tracking' ? keep(order[name]) === keep(value) : order[name] === value);
    return settle(same ? order : await write(order, patch, event));
  };

  // A server that stopped mid-order leaves SUBMITTING behind. After a few minutes that is an unknown result, not a retry.
  const wake = async (order) => {
    if (order.state !== 'SUBMITTING' || now() - Date.parse(order.updatedAt) <= STUCK_MS) return order;
    // No recorded payment means the store was never called.
    try {
      return await write(order, order.payment?.status === 'authorized' ? { state: 'RECONCILIATION_REQUIRED' }
        : { state: 'FAILED', reason: 'It stopped before it was sent to the store.', payment: { id: null, key: `authorize:${order.submitKey}`, status: 'unknown' } }, 'no answer was recorded');
    } catch (error) { if (error.extra?.conflict) return get(order.id); throw error; }
  };

  const refreshed = async (saved) => {
    const order = await wake(saved);
    if (provider && order.state === 'RECONCILIATION_REQUIRED') {
      const seen = order.providerId ? await provider.read(order.providerId) : await provider.findByKey(order.submitKey);
      return seen ? applyProvider(order, seen, 'found the original order') : order;
    }
    if (provider && order.providerId && order.state !== 'SUBMITTING') return applyProvider(order, await provider.read(order.providerId), 'store update');
    return settle(order);
  };

  return {
    canSubmit: () => Boolean(enabled && provider && payments),

    /** The same request key returns the same order, so a repeated tap makes one. */
    async create(actorId, { cart, itemNames = {}, requestKey }) {
      if (!actorId) throw refuse(401, 'Sign in to use orders.');
      if (typeof requestKey !== 'string' || !/^[-\w]{16,100}$/.test(requestKey) || !Array.isArray(cart?.items) || !cart.items.length || cart.items.length > 30) throw refuse(400, 'Review your cart and try again.');
      const id = hash([actorId, requestKey]);
      const prior = await get(id);
      if (prior && prior.cartHash !== hash(cart)) throw refuse(409, 'That request was already used for a different cart.');
      if (prior && prior.state !== 'DRAFT') return present(prior);
      const address = cart.address || {};
      const order = prior || {
        id, owner: actorId, state: 'DRAFT', revision: 1, cartHash: hash(cart), merchant: '', quote: null, fulfillment: cart.fulfillment === 'delivery' ? 'delivery' : 'pickup',
        items: cart.items.map((item) => ({ id: item?.id, quantity: item?.quantity, optionIds: item?.optionIds || [], name: String(itemNames?.[item?.id] || '').slice(0, 160) })),
        // Enough to check where it goes. The recipient's name and phone go to the store and are not kept here.
        deliverTo: cart.fulfillment === 'delivery' ? [address.line1, address.city, `${address.state || ''} ${address.postalCode || ''}`.trim()].filter(Boolean).join(', ').slice(0, 320) : 'Pickup',
        createdAt: stamp(), updatedAt: stamp(), history: [{ at: stamp(), state: 'DRAFT', event: 'created' }],
      };
      if (!prior && !await insert(keyOf(id), order)) throw refuse(409, 'This order is already being prepared.');
      return present(await price(order, cart));
    },

    async requote(actorId, id, { cart }) {
      const order = await owned(actorId, id);
      if (order.cartHash !== hash(cart || null)) throw refuse(409, 'The cart changed. Start a new order for it.');
      if (!['QUOTE_READY', 'AWAITING_APPROVAL', 'APPROVED'].includes(order.state)) throw refuse(409, 'This order can’t be priced again.');
      return present(await price(order, cart));
    },

    /** Shows the final summary and returns the fingerprint that an approval must repeat. */
    async review(actorId, id) {
      const order = await owned(actorId, id);
      if (order.state === 'AWAITING_APPROVAL') return present(order);
      if (order.state !== 'QUOTE_READY') throw refuse(409, 'There is no new price to review.');
      if (Date.parse(order.quote.expiresAt) <= now()) throw refuse(409, 'That price expired. Get a new one first.', { expired: true });
      return present(await write(order, { state: 'AWAITING_APPROVAL' }, 'summary shown'));
    },

    async approve(actorId, id, { approval, maxTotalCents, approved }) {
      const order = await owned(actorId, id);
      if (order.state === 'APPROVED' && order.approved?.approval === approval) return present(order);
      if (order.state !== 'AWAITING_APPROVAL') throw refuse(409, 'Review the current price before approving.');
      if (Date.parse(order.quote.expiresAt) <= now()) throw refuse(409, 'That price expired. Get a new one first.', { expired: true });
      if (approved !== true || approval !== approvalOf(order) || maxTotalCents !== order.quote.totalCents) throw refuse(409, 'The approval doesn’t match this order. Review it again.');
      return present(await write(order, { state: 'APPROVED', approved: { at: stamp(), approval, maxTotalCents }, submitKey: randomUUID(), reason: '' }, 'approved by the shopper'));
    },

    async submit(actorId, id) {
      let order = await owned(actorId, id);
      if (['SUBMITTING', 'CONFIRMED', 'RECONCILIATION_REQUIRED'].includes(order.state)) return present(order);
      if (order.state !== 'APPROVED') throw refuse(409, 'This order has not been approved.');
      if (!enabled || !provider || !payments) throw refuse(503, 'Ordering is turned off, so nothing was sent.', { orderingOff: true });
      if (Date.parse(order.quote.expiresAt) <= now()) throw refuse(409, 'That price expired. Get a new one and approve it.', { expired: true });
      if (order.approved.approval !== approvalOf(order)) throw refuse(409, 'The order changed after you approved it. Review it again.');
      // Only one caller can win this write, so only one request can reach the payment and the store.
      order = await write(order, { state: 'SUBMITTING' }, 'sending');
      const key = `authorize:${order.submitKey}`;
      let payment;
      try {
        payment = await payments.authorize({ actorId, orderId: order.id, amountCents: order.quote.totalCents, key });
        if (!payment?.id) throw new Error('payment_unverified');
      } catch (error) {
        // Nothing went to the store. A declined card can try again after a new approval; any other hold is released.
        if (error?.declined) return present(await write(order, { state: 'AWAITING_APPROVAL', approved: null, reason: 'Your payment was declined. Nothing was ordered.' }, 'payment declined'));
        return present(await settle(await write(order, { state: 'FAILED', reason: 'The payment could not be confirmed, so it was not sent to the store.', payment: { id: null, key, status: 'unknown' } }, 'payment unknown')));
      }
      order = await write(order, { payment: { id: String(payment.id), key, status: 'authorized', summary: String(payment.summary || '').slice(0, 60), refundedCents: 0 } }, 'payment authorized');
      let seen;
      try {
        seen = await provider.place({ quoteId: order.quote.id, maxTotalCents: order.approved.maxTotalCents, key: order.submitKey });
      } catch (error) {
        // Only a clear refusal counts as "not placed". Every other failure may have bought the food.
        return present(await settle(await write(order, error.uncertain === false
          ? { state: 'FAILED', reason: 'The store did not accept it.' } : { state: 'RECONCILIATION_REQUIRED' }, error.uncertain === false ? `store refused: ${error.code}` : 'the store did not answer')));
      }
      return present(await applyProvider(order, seen, 'store answered'));
    },

    async read(actorId, id) { return present(await wake(await owned(actorId, id))); },
    async refresh(actorId, id) { return present(await refreshed(await owned(actorId, id))); },
    async list(actorId) {
      if (!actorId) throw refuse(401, 'Sign in to use orders.');
      const rows = (await db.query("select payload from cuisine_documents where key like 'order:%' and payload->>'owner'=$1 order by payload->>'createdAt' desc limit 50", [actorId])).rows;
      return Promise.all(rows.map(async (row) => present(await wake(row.payload))));
    },

    async cancel(actorId, id, { confirmed }) {
      const order = await owned(actorId, id);
      if (confirmed !== true) throw refuse(400, 'Confirm that you want to cancel.');
      if (['CANCELLED', 'CANCEL_PENDING'].includes(order.state)) return present(order);
      if (['DRAFT', 'QUOTE_READY', 'AWAITING_APPROVAL', 'APPROVED'].includes(order.state)) return present(await write(order, { state: 'CANCELLED' }, 'cancelled before sending'));
      if (order.state !== 'CONFIRMED' || !provider) throw refuse(409, 'This order can’t be cancelled right now.');
      if (/^(?:delivered|completed?)$/i.test(order.tracking?.status || '')) throw refuse(409, 'This order was already delivered. You can report a problem instead.');
      await provider.askSupport(order.providerId, { kind: 'cancellation', message: 'The customer asks to cancel this order.', key: `cancel:${order.id}` });
      return present(await write(order, { state: 'CANCEL_PENDING' }, 'cancellation requested'));
    },

    async support(actorId, id, { kind, message }) {
      const order = await owned(actorId, id);
      const words = String(message || '').trim().slice(0, 1000);
      if (!['refund', 'delivery_issue', 'other'].includes(kind) || words.length < 5) throw refuse(400, 'Say what went wrong.');
      if (!order.providerId || !provider) throw refuse(409, 'There is no placed order to report.');
      await provider.askSupport(order.providerId, { kind, message: words, key: `support:${order.id}:${hash([kind, words]).slice(0, 24)}` });
      return present(await write(order, {}, `${kind.replace('_', ' ')} reported`));
    },

    /** Signed messages only say that something changed. The store's current record decides what is true. */
    async event({ id, orderId, quoteId }) {
      if (!provider) throw refuse(503, 'Orders are not connected.');
      const mark = `order-event:${hash(String(id))}`;
      if (!await insert(mark, { at: stamp() })) return { duplicate: true };
      try {
        const row = (await db.query("select payload from cuisine_documents where key like 'order:%' and (payload->>'providerId'=$1 or (payload->'quote'->>'id'=$2 and payload->>'state' in ('SUBMITTING','RECONCILIATION_REQUIRED'))) limit 1", [String(orderId), String(quoteId || '')])).rows[0];
        if (!row) return { matched: false };
        const seen = await provider.read(String(orderId));
        for (let attempt = 0; ; attempt += 1) {
          try { await applyProvider(await get(row.payload.id), seen, 'store update'); return { matched: true }; }
          catch (error) { if (!error.extra?.conflict || attempt >= 3) throw error; }
        }
      } catch (error) {
        await db.query('delete from cuisine_documents where key=$1', [mark]); // The sender will try again.
        throw error;
      }
    },
  };
}
