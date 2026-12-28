import express from 'express';
import { validMealMeSignature } from './mealme-orders.js';

/** Signed-in order routes. `getLedger` runs per request because the database opens lazily. */
export function orderRoutes({ getLedger, consume }) {
  const router = express.Router();
  const handle = (name, limit, work) => async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    try {
      const actorId = req.actor?.id || '';
      if (!actorId) return res.status(401).json({ error: 'Sign in to use orders.' });
      const ledger = await getLedger();
      if (!await consume(`orders:${name}:${actorId}`, limit, 3600)) return res.status(429).json({ error: 'Please wait before trying again.' });
      return res.json(await work(ledger, actorId, req));
    } catch (error) {
      // Only the ledger's own refusals carry `extra`; anything else stays out of the reply.
      if (error?.extra) return res.status(error.status).json({ ...error.extra, error: error.message });
      console.warn('order request failed:', error?.code || error?.name);
      return res.status(503).json({ error: 'I couldn’t reach the order service. Check this order before trying again.' });
    }
  };
  router.get('/', handle('list', 240, async (ledger, who) => ({ orders: await ledger.list(who), orderingEnabled: ledger.canSubmit() })));
  router.post('/', handle('create', 20, async (ledger, who, req) => ({ order: await ledger.create(who, req.body || {}) })));
  router.get('/:id', handle('read', 240, async (ledger, who, req) => ({ order: await ledger.read(who, req.params.id) })));
  for (const [name, limit] of Object.entries({ requote: 20, review: 60, approve: 30, submit: 30, refresh: 120, cancel: 30, support: 20 })) {
    router.post(`/:id/${name}`, handle(name, limit, async (ledger, who, req) => ({ order: await ledger[name](who, req.params.id, req.body || {}) })));
  }
  return router;
}

/** Mount before the JSON parser: the signature covers the exact bytes that were sent. */
export function orderWebhook({ getLedger, secret, now = Date.now }) {
  return [express.raw({ type: () => true, limit: '256kb' }), async (req, res) => {
    if (!secret()) return res.status(503).json({ error: 'Order updates are not connected.' });
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!validMealMeSignature({ body, signature: req.headers['mealme-signature'], secret: secret(), now: now() })) return res.status(400).json({ error: 'Invalid signature.' });
    let event;
    try { event = JSON.parse(body.toString('utf8')); } catch { return res.status(400).json({ error: 'Invalid event.' }); }
    // The provider lists the fields but not whether they sit under "data", so both layouts are read.
    const data = event?.data && typeof event.data === 'object' ? event.data : event;
    if (typeof event?.id !== 'string' || !event.id || typeof data.orderId !== 'string') return res.status(202).json({ ignored: true });
    try { return res.json(await (await getLedger()).event({ id: event.id, orderId: data.orderId, quoteId: data.quoteId })); }
    catch (error) { console.warn('order event not saved:', error?.code || error?.name); return res.status(503).json({ error: 'Try again.' }); }
  }];
}
