import assert from 'node:assert/strict';
import { orderReply, ORDER_STATES, canMove } from '../../shared/order-states.js';
import { approvedOrder, cartOf, fakePayments, fakeStore, ledgerFor, requestKey, tempDatabase } from './order-fixture.js';

const SECRET = 'whsec_test_only';

describe('saved orders', function () {
  this.timeout(30000);
  let temp, clock, now, n = 0;
  before(async () => { temp = await tempDatabase(); });
  after(async () => { await temp.close(); });
  beforeEach(() => { clock = 0; now = () => Date.now() + clock; n += 1; });
  // Each test has its own shopper, so tests cannot see each other's orders.
  const setup = (options = {}) => { const store = fakeStore({ now }); return { ...ledgerFor(temp.db, { store, now, ...options }), who: 'shopper-' + n }; };
  const cart = cartOf({ rice: 2, beans: 1 });

  it('walks one order from draft to confirmed and charges exactly the approved total', async () => {
    const { ledger, store, payments, who } = setup();
    const priced = await ledger.create(who, { cart, itemNames: { rice: 'Rice' }, requestKey: requestKey() });
    assert.equal(priced.state, 'QUOTE_READY');
    assert.equal(store.count('/orders'), 0);
    const shown = await ledger.review(who, priced.id);
    assert.equal(shown.state, 'AWAITING_APPROVAL');
    assert.equal(shown.quote.totalCents, 3000 + 499 + 240);
    assert.equal(shown.deliverTo, '1 Test Street, Atlanta, GA 30303');
    assert.deepEqual(shown.items[0], { id: 'rice', quantity: 2, optionIds: [], name: 'Rice' });
    await ledger.approve(who, shown.id, { approval: shown.approval, maxTotalCents: 3739, approved: true });
    const done = await ledger.submit(who, shown.id);
    assert.equal(done.state, 'CONFIRMED');
    assert.equal(store.placed(), 1);
    assert.deepEqual(payments.log, [{ kind: 'authorize', amountCents: 3739 }, { kind: 'capture', amountCents: 3739 }]);
    assert.deepEqual([...new Set(done.history.map((entry) => entry.state))], ['DRAFT', 'QUOTE_READY', 'AWAITING_APPROVAL', 'APPROVED', 'SUBMITTING', 'CONFIRMED']);
  });

  it('keeps the recipient, phone and card out of the saved record', async () => {
    const { ledger, who } = setup();
    const order = await approvedOrder(ledger, who, cart);
    await ledger.submit(who, order.id);
    const saved = JSON.stringify(await temp.db.document('order:' + order.id));
    assert.ok(!/Test Person|4045550100|\b\d{13,19}\b|test-key/.test(saved));
  });

  it('never submits without an approval, a payment provider or the ordering switch', async () => {
    const { ledger, who, store } = setup();
    const priced = await ledger.create(who, { cart, requestKey: requestKey() });
    await assert.rejects(ledger.submit(who, priced.id), /not been approved/);
    for (const options of [{ payments: null }, { enabled: false }, { provider: null }]) {
      const off = ledgerFor(temp.db, { store, now, ...options });
      const order = await approvedOrder(off.ledger, who, cart);
      await assert.rejects(off.ledger.submit(who, order.id), (error) => error.status === 503 && error.extra.orderingOff);
      assert.equal(off.ledger.canSubmit(), false);
      assert.equal((await off.ledger.read(who, order.id)).state, 'APPROVED');
    }
    assert.equal(store.count('/orders'), 0);
  });

  it('refuses an approval for a different total, a different order or no yes', async () => {
    const { ledger, who } = setup();
    const a = await ledger.review(who, (await ledger.create(who, { cart, requestKey: requestKey() })).id);
    const b = await ledger.review(who, (await ledger.create(who, { cart, requestKey: requestKey() })).id);
    const good = { approval: a.approval, maxTotalCents: a.quote.totalCents, approved: true };
    for (const bad of [{ ...good, maxTotalCents: good.maxTotalCents + 1 }, { ...good, approval: b.approval }, { ...good, approved: 'yes' }, {}]) {
      await assert.rejects(ledger.approve(who, a.id, bad), /doesn’t match/);
    }
    assert.equal((await ledger.approve(who, a.id, good)).state, 'APPROVED');
  });

  it('asks again and lists what changed when the price moves', async () => {
    const { ledger, who, store } = setup();
    const order = await approvedOrder(ledger, who, cart);
    const old = (await temp.db.document('order:' + order.id)).approved.approval;
    store.fee = 899;
    const again = await ledger.requote(who, order.id, { cart });
    assert.equal(again.state, 'QUOTE_READY');
    assert.deepEqual(again.changes, [{ field: 'deliveryFeeCents', before: 499, after: 899 }, { field: 'totalCents', before: 3739, after: 4139 }]);
    await assert.rejects(ledger.submit(who, order.id), /not been approved/);
    const shown = await ledger.review(who, order.id);
    await assert.rejects(ledger.approve(who, order.id, { approval: old, maxTotalCents: 4139, approved: true }), /doesn’t match/);
    assert.notEqual(shown.approval, old);
    await assert.rejects(ledger.requote(who, order.id, { cart: cartOf({ rice: 9 }) }), /cart changed/);
  });

  it('refuses an expired price at approval and at submission', async () => {
    const { ledger, who, store } = setup();
    const approved = await approvedOrder(ledger, who, cart);
    const shown = await ledger.review(who, (await ledger.create(who, { cart, requestKey: requestKey() })).id);
    clock = 11 * 60_000;
    await assert.rejects(ledger.submit(who, approved.id), /expired/);
    await assert.rejects(ledger.approve(who, shown.id, { approval: shown.approval, maxTotalCents: shown.quote.totalCents, approved: true }), /expired/);
    assert.equal(store.count('/orders'), 0);
  });

  it('makes one order from repeated taps and simultaneous submissions', async () => {
    const { ledger, who, store, payments } = setup();
    const key = requestKey();
    const first = await ledger.create(who, { cart, requestKey: key });
    assert.equal((await ledger.create(who, { cart, requestKey: key })).id, first.id);
    await assert.rejects(ledger.create(who, { cart: cartOf({ rice: 3 }), requestKey: key }), /different cart/);
    const order = await approvedOrder(ledger, who, cart);
    const results = await Promise.allSettled(Array.from({ length: 12 }, () => ledger.submit(who, order.id)));
    assert.ok(results.some((result) => result.status === 'fulfilled'));
    await ledger.submit(who, order.id);
    assert.equal(store.count('/orders'), 1);
    assert.equal(payments.total('capture'), order.quote.totalCents);
    assert.equal((await ledger.read(who, order.id)).state, 'CONFIRMED');
  });

  it('keeps a lost answer as unknown, then finds the same order by its key', async () => {
    for (const mode of ['lost', 'server-error', 'slow']) {
      const { ledger, who, store, payments } = setup();
      const order = await approvedOrder(ledger, who, cart);
      store.next = mode; store.hidden = true;
      assert.equal((await ledger.submit(who, order.id)).state, 'RECONCILIATION_REQUIRED', mode);
      assert.equal((await ledger.submit(who, order.id)).state, 'RECONCILIATION_REQUIRED');
      if (mode !== 'slow') assert.equal((await ledger.refresh(who, order.id)).state, 'RECONCILIATION_REQUIRED', 'not visible is not proof');
      assert.equal(payments.total('capture') + payments.total('release'), 0);
      store.hidden = false;
      for (const saved of store.orders.values()) saved.status = 'confirmed';
      assert.equal((await ledger.refresh(who, order.id)).state, 'CONFIRMED');
      assert.equal(store.count('/orders'), 1, 'never sent again');
      assert.equal(payments.total('capture'), order.quote.totalCents);
    }
  });

  it('treats a server that stopped mid-order as unknown, or as not sent when the store was never called', async () => {
    const { ledger, who, store, payments } = setup();
    const stop = async (payment) => {
      const order = await approvedOrder(ledger, who, cart);
      const saved = await temp.db.document('order:' + order.id);
      await temp.db.saveDocument('order:' + order.id, { ...saved, state: 'SUBMITTING', payment });
      return order;
    };
    const paid = await stop({ id: 'pay_x', key: 'k', status: 'authorized' }), unpaid = await stop(null);
    assert.equal((await ledger.read(who, paid.id)).state, 'SUBMITTING');
    clock = 4 * 60_000;
    assert.equal((await ledger.read(who, paid.id)).state, 'RECONCILIATION_REQUIRED');
    assert.equal((await ledger.refresh(who, unpaid.id)).state, 'FAILED');
    assert.equal(payments.total('release'), unpaid.quote.totalCents);
    assert.equal(store.count('/orders'), 0);
  });

  it('sends nothing on a declined card, and needs a new approval to try again', async () => {
    const { ledger, who, store, payments } = setup();
    const order = await approvedOrder(ledger, who, cart);
    payments.next = 'decline';
    const declined = await ledger.submit(who, order.id);
    assert.equal(declined.state, 'AWAITING_APPROVAL');
    assert.match(declined.reason, /declined/);
    assert.equal(store.count('/orders'), 0);
    await assert.rejects(ledger.submit(who, order.id), /not been approved/);
    await ledger.approve(who, order.id, { approval: declined.approval, maxTotalCents: declined.quote.totalCents, approved: true });
    assert.equal((await ledger.submit(who, order.id)).state, 'CONFIRMED');
  });

  it('releases the hold when payment is unclear or the store refuses, and retries a failed release', async () => {
    const { ledger, who, store, payments } = setup();
    const unclear = await approvedOrder(ledger, who, cart);
    payments.next = 'lost authorize';
    assert.equal((await ledger.submit(who, unclear.id)).state, 'FAILED');
    assert.equal(store.count('/orders'), 0);
    assert.equal(payments.total('release'), unclear.quote.totalCents);
    const refused = await approvedOrder(ledger, who, cart);
    store.next = 'refuse';
    const real = payments.release; let failed = false;
    payments.release = async (request) => { if (!failed) { failed = true; throw new Error('down'); } return real(request); };
    const result = await ledger.submit(who, refused.id);
    assert.equal(result.state, 'FAILED');
    assert.equal(result.payment.status, 'authorized');
    assert.equal((await ledger.refresh(who, refused.id)).payment.status, 'released');
    assert.equal(payments.total('capture'), 0);
  });

  it('hides one shopper’s orders from everyone else', async () => {
    const { ledger, who } = setup();
    const order = await approvedOrder(ledger, who, cart);
    for (const name of ['read', 'refresh', 'review', 'approve', 'submit', 'cancel', 'support', 'requote']) {
      await assert.rejects(ledger[name]('someone-else', order.id, { cart, confirmed: true, kind: 'other', message: 'hello there' }), (error) => error.status === 404, name);
      await assert.rejects(ledger[name]('', order.id, {}), (error) => error.status === 401, name);
    }
    assert.deepEqual(await ledger.list('someone-else'), []);
    assert.equal((await ledger.list(who)).length, 1);
  });

  it('cancels a draft at once, but a placed order only when the store says so', async () => {
    const { ledger, who, store, payments } = setup();
    const draft = await ledger.create(who, { cart, requestKey: requestKey() });
    await assert.rejects(ledger.cancel(who, draft.id, {}), /Confirm/);
    assert.equal((await ledger.cancel(who, draft.id, { confirmed: true })).state, 'CANCELLED');
    const order = await approvedOrder(ledger, who, cart);
    const placed = await ledger.submit(who, order.id);
    assert.equal((await ledger.cancel(who, order.id, { confirmed: true })).state, 'CANCEL_PENDING');
    assert.equal((await ledger.cancel(who, order.id, { confirmed: true })).state, 'CANCEL_PENDING');
    assert.equal(store.calls.filter((call) => /support$/.test(call.path)).length, 1);
    assert.equal((await ledger.refresh(who, order.id)).state, 'CANCEL_PENDING');
    const saved = [...store.orders.values()][0];
    Object.assign(saved, { status: 'canceled', refundedCents: 2000, refundStatus: 'partially_refunded' });
    assert.equal((await ledger.refresh(who, order.id)).state, 'CANCELLED');
    await ledger.refresh(who, order.id);
    assert.equal(payments.total('refund'), 2000);
    saved.refundedCents = placed.quote.totalCents;
    await ledger.refresh(who, order.id);
    assert.equal(payments.total('refund'), placed.quote.totalCents, 'the rest is refunded once, never more than was charged');
  });

  it('applies each signed event once, ignores old news and lets a failed event be sent again', async () => {
    const { ledger, who, store, payments } = setup();
    const order = await approvedOrder(ledger, who, cart);
    await ledger.submit(who, order.id);
    const [saved] = store.orders.values();
    Object.assign(saved, { status: 'canceled', refundedCents: 500 });
    const event = { id: 'evt-refund-' + n, orderId: saved.id, quoteId: saved.quoteId };
    const real = store.fetch; let down = true;
    const flaky = ledgerFor(temp.db, { now, payments, store: { ...store, fetch: (...args) => down ? Promise.reject(new TypeError('down')) : real(...args) } }).ledger;
    await assert.rejects(flaky.event(event));
    down = false;
    assert.deepEqual(await flaky.event(event), { matched: true });
    assert.deepEqual(await ledger.event(event), { duplicate: true });
    assert.equal(payments.total('refund'), 500);
    saved.status = 'confirmed'; saved.refundedCents = 0;
    await ledger.event({ ...event, id: 'evt-late-' + n });
    const after = await ledger.read(who, order.id);
    assert.equal(after.state, 'CANCELLED', 'a late message does not reopen it');
    assert.equal(after.refundedCents, 500);
    assert.deepEqual(await ledger.event({ id: 'evt-other-' + n, orderId: 'unknown' }), { matched: false });
  });

  it('allows only the listed moves', () => {
    assert.equal(ORDER_STATES.length, 10);
    for (const from of ['FAILED', 'CANCELLED']) for (const to of ORDER_STATES) assert.equal(canMove(from, to), false);
    for (const from of ORDER_STATES.filter((state) => state !== 'APPROVED')) assert.equal(canMove(from, 'SUBMITTING'), false, from);
    assert.equal(canMove('RECONCILIATION_REQUIRED', 'APPROVED'), false);
  });

  it('tells the shopper only what the record shows', () => {
    const order = (state, extra) => ({ state, merchant: 'TEST Market', quote: { totalCents: 3739 }, ...extra });
    assert.match(orderReply([], 'where is my order'), /hasn’t placed any orders/);
    assert.match(orderReply([order('CONFIRMED')]), /confirmed\. There is no delivery update yet/);
    assert.match(orderReply([order('CONFIRMED', { tracking: { label: 'On the way', attention: 'courier_update_overdue' } })]), /On the way\. The courier update is overdue/);
    assert.match(orderReply([order('CONFIRMED')], 'cancel my order'), /haven’t changed or cancelled it/);
    assert.match(orderReply([order('RECONCILIATION_REQUIRED')]), /don’t know yet/);
    assert.match(orderReply([order('CANCEL_PENDING')]), /isn’t confirmed/);
    assert.match(orderReply([order('AWAITING_APPROVAL')]), /\$37\.39.*Nothing was sent/);
    for (const state of ORDER_STATES) assert.ok(orderReply([order(state)]).length > 20, state);
  });

  it('does not read a made-up webhook signature as real', async () => {
    const { validMealMeSignature } = await import('../mealme-orders.js');
    const { store } = setup();
    const signed = store.sign({ id: 'e' }, SECRET, now()), check = (body, signature, at = now()) => validMealMeSignature({ body: Buffer.from(body), signature, secret: SECRET, now: at });
    const signature = signed.headers['mealme-signature'];
    assert.equal(check(signed.body, signature), true);
    assert.equal(check(signed.body + ' ', signature), false);
    assert.equal(check(signed.body, signature, now() + 301_000), false);
    assert.equal(check(signed.body, signature.replace(/.$/, (c) => c === '0' ? '1' : '0')), false);
    assert.equal(check(signed.body, ''), false);
    assert.equal(validMealMeSignature({ body: Buffer.from(signed.body), signature, secret: '' }), false);
  });
});
