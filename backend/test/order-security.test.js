import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { orderRoutes, orderWebhook } from '../order-routes.js';
import { approvedOrder, cartOf, fakeStore, ledgerFor, requestKey, tempDatabase } from './order-fixture.js';
import { startApi } from './live-server.js';

const SECRET = 'whsec_test_only';

describe('order security on the real API', function () {
  this.timeout(120000);
  let api, first, second;
  before(async () => { api = await startApi({ MEALME_WEBHOOK_SECRET: SECRET }); first = await api.signUp(); second = await api.signUp(); });
  after(async () => { await api?.stop(); });

  it('needs a real session for every order route', async () => {
    for (const [method, route] of [['GET', '/api/orders'], ['POST', '/api/orders'], ['GET', '/api/orders/abc'], ['POST', '/api/orders/abc/submit'], ['POST', '/api/orders/abc/cancel']]) {
      for (const token of ['', 'made-up-token']) assert.equal((await api.call(method, route, { token, body: method === 'POST' ? {} : undefined })).status, 401, method + route);
    }
  });

  it('keeps one account’s orders and shared lists away from another', async () => {
    const made = await api.call('POST', '/api/orders', { token: first.token, body: { cart: cartOf({ rice: 1 }), requestKey: requestKey() } });
    assert.equal(made.status, 503, 'no store is connected, so there is no price');
    const mine = (await api.call('GET', '/api/orders', { token: first.token })).body;
    assert.equal(mine.orders.length, 1);
    assert.equal(mine.orders[0].state, 'DRAFT');
    assert.equal(mine.orderingEnabled, false);
    const id = mine.orders[0].id;
    assert.deepEqual((await api.call('GET', '/api/orders', { token: second.token })).body.orders, []);
    assert.equal((await api.call('GET', '/api/orders/' + id, { token: second.token })).status, 404);
    for (const act of ['review', 'approve', 'submit', 'refresh', 'cancel', 'support', 'requote']) {
      assert.equal((await api.call('POST', '/api/orders/' + id + '/' + act, { token: second.token, body: { confirmed: true, approved: true } })).status, 404, act);
    }
    // Claiming to be the other person in the request changes nothing.
    assert.equal((await api.call('POST', '/api/orders/' + id + '/cancel', { token: second.token, body: { confirmed: true, personId: first.id } })).status, 403);
    assert.equal((await api.call('POST', '/api/orders/' + id + '/submit', { token: first.token, body: {} })).status, 409);
    const list = await api.call('POST', '/api/shopping/shared', { token: first.token, body: { title: 'Private', items: [{ id: 'a', name: 'Rice', amount: '1', done: false }] } });
    assert.equal(list.status, 201);
    assert.deepEqual((await api.call('GET', '/api/shopping/shared', { token: second.token })).body.lists, []);
    assert.equal((await api.call('PUT', '/api/shopping/shared/' + list.body.list.id, { token: second.token, body: { revision: 1, items: [] } })).status, 404);
  });

  it('stops a session after sign-out', async () => {
    const guest = await api.signUp();
    assert.equal((await api.call('GET', '/api/orders', { token: guest.token })).status, 200);
    await api.call('POST', '/api/accounts/logout', { token: guest.token, body: {} });
    assert.equal((await api.call('GET', '/api/orders', { token: guest.token })).status, 401);
  });

  it('treats hostile input as text and answers without a stack trace', async () => {
    for (const bad of ["x' or '1'='1", '../../etc/passwd', '<script>alert(1)</script>', 'order:%']) {
      const out = await api.call('GET', '/api/orders/' + encodeURIComponent(bad), { token: first.token });
      assert.equal(out.status, 404, bad);
      assert.doesNotMatch(JSON.stringify(out.body), /at .*\.js|select |cuisine_/i);
    }
    for (const body of [{}, { cart: { items: 'x' } }, { cart: { items: [null] }, requestKey: requestKey() }, { cart: cartOf({ a: 1 }), requestKey: { $ne: '' } }]) {
      assert.ok([400, 503].includes((await api.call('POST', '/api/orders', { token: first.token, body })).status));
    }
    const broken = await fetch(api.base + '/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + first.token }, body: '{bad' });
    assert.equal(broken.status, 400);
    assert.doesNotMatch(await broken.text(), /node_modules|at .*\.js:\d/);
  });

  it('refuses unsigned and altered webhooks, and asks for a resend while orders are not connected', async () => {
    const event = { id: 'evt', orderId: 'x' }, signed = fakeStore().sign(event, SECRET);
    const post = (body, headers) => api.call('POST', '/api/webhooks/mealme', { body, headers });
    assert.equal((await post(signed.body, {})).status, 400);
    assert.equal((await post(signed.body + ' ', signed.headers)).status, 400);
    assert.equal((await post(signed.body, fakeStore().sign(event, 'wrong').headers)).status, 400);
    assert.equal((await post(signed.body, fakeStore().sign(event, SECRET, Date.now() - 600_000).headers)).status, 400);
    assert.equal((await post(signed.body, signed.headers)).status, 503);
  });

  it('limits repeated requests and keeps secrets out of its log', async () => {
    const hog = await api.signUp(), statuses = [];
    for (let i = 0; i < 24; i += 1) statuses.push((await api.call('POST', '/api/orders', { token: hog.token, body: {} })).status);
    assert.ok(statuses.includes(429));
    assert.ok(![first.token, second.token, SECRET, 'kitchen-test-123', '4045550100'].some((secret) => api.log().includes(secret)));
  });
});

describe('an order over HTTP with a made-up store', function () {
  this.timeout(60000);
  let temp, server, base, store, setup;
  before(async () => {
    temp = await tempDatabase(); store = fakeStore(); setup = ledgerFor(temp.db, { store });
    const app = express(), getLedger = async () => setup.ledger;
    app.post('/hook', ...orderWebhook({ getLedger, secret: () => SECRET }));
    app.use(express.json());
    app.use((req, res, next) => { req.actor = req.headers['x-who'] ? { id: req.headers['x-who'] } : null; next(); });
    app.use('/orders', orderRoutes({ getLedger, consume: async () => true }));
    server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
    base = 'http://127.0.0.1:' + server.address().port;
  });
  after(async () => { await new Promise((resolve) => server.close(resolve)); await temp.close(); });
  const call = async (path, body, who = 'ana') => { const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-who': who }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, body: await r.json() }; };

  it('goes from price to approval to confirmation, then takes a signed cancellation once', async () => {
    const { order } = (await call('/orders', { cart: cartOf({ rice: 1 }), requestKey: requestKey() })).body;
    const shown = (await call('/orders/' + order.id + '/review', {})).body.order;
    assert.equal((await call('/orders/' + order.id + '/submit', {})).status, 409);
    assert.equal((await call('/orders/' + order.id + '/approve', { approval: shown.approval, maxTotalCents: shown.quote.totalCents, approved: true })).status, 200);
    assert.equal((await call('/orders/' + order.id + '/submit', {})).body.order.state, 'CONFIRMED');
    const [placed] = store.orders.values();
    Object.assign(placed, { status: 'canceled', refundedCents: 300 });
    const signed = store.sign({ id: 'evt-http', type: 'order.canceled', data: { orderId: placed.id, quoteId: placed.quoteId } }, SECRET);
    const hook = async () => (await fetch(base + '/hook', { method: 'POST', ...signed })).json();
    assert.deepEqual(await hook(), { matched: true });
    assert.deepEqual(await hook(), { duplicate: true });
    const after = (await call('/orders/' + order.id)).body.order;
    assert.equal(after.state, 'CANCELLED');
    assert.equal(after.refundedCents, 300);
    assert.equal(setup.payments.total('refund'), 300);
  });

  it('never returns the owner, the saved keys or an internal error', async () => {
    const order = await approvedOrder(setup.ledger, 'ana', cartOf({ rice: 1 }));
    const seen = (await call('/orders/' + order.id)).body.order;
    for (const name of ['owner', 'submitKey', 'cartHash', 'revision', 'approved']) assert.equal(seen[name], undefined, name);
    const down = ledgerFor(temp.db, { store }).ledger;
    setup.ledger.read = async () => { throw new Error('secret-detail at db.js:1'); };
    const out = await call('/orders/' + order.id);
    setup.ledger.read = down.read;
    assert.equal(out.status, 503);
    assert.doesNotMatch(JSON.stringify(out.body), /secret-detail/);
  });
});
