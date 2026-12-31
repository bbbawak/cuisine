import { createHmac, timingSafeEqual } from 'node:crypto';

// MealMe v2 order endpoints, from https://platform.mealme.ai/openapi-v2.json. There is no sandbox: "place" buys food.
const BASE = 'https://api.mealme.ai/api/v2';
const text = (value, max) => typeof value === 'string' ? value.slice(0, max) : '';
const cents = (value) => Number.isSafeInteger(value) && value >= 0 ? value : null;
const STATES = ['placing', 'submitted', 'confirmed', 'failed', 'reconciliation_required', 'canceled'];
const link = (value) => /^https:\/\/[^\s"'<>]{1,600}$/.test(value || '') ? value : '';

export class ProviderError extends Error {
  constructor(code, uncertain, status = 0) { super(code); this.code = code; this.uncertain = uncertain; this.status = status; }
}

function readOrder(data) {
  if (!data?.id || !STATES.includes(data.status) || cents(data.totalCents) === null) throw new ProviderError('invalid_response', true);
  const seen = data.tracking && typeof data.tracking === 'object' ? data.tracking : null;
  return {
    id: text(String(data.id), 120), quoteId: text(data.quoteId, 120), status: data.status, totalCents: data.totalCents,
    trackingUrl: link(data.trackingUrl), receiptUrl: link(data.receiptUrl), refundedCents: cents(data.refundedCents) || 0,
    refundStatus: text(data.refundStatus, 40),
    tracking: seen && {
      label: text(seen.label, 120), status: text(seen.status, 60), etaStart: text(seen.etaStart, 40),
      etaEnd: text(seen.etaEnd, 40), updatedAt: text(seen.updatedAt, 40), attention: text(seen.attention?.code, 60),
    },
  };
}

export function createMealMeOrders({ apiKey, fetcher = globalThis.fetch, timeoutMs = 60_000 }) {
  const call = async (path, { method = 'GET', body, key, buys = false } = {}) => {
    let response;
    try {
      response = await fetcher(BASE + path, {
        method, redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch { throw new ProviderError('no_response', buys); }
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const code = text(payload?.error?.code, 80) || 'request_failed';
      // These mean another order may exist under this key, or that the answer was lost.
      const uncertain = payload?.error?.outcomeUncertain === true
        || (buys && (response.status >= 500 || ['order_pending', 'idempotency_conflict', 'request_failed'].includes(code)));
      throw new ProviderError(code, uncertain, response.status);
    }
    if (!payload?.data) throw new ProviderError('invalid_response', buys);
    return payload.data;
  };
  return {
    place: async ({ quoteId, maxTotalCents, key }) => readOrder(await call('/orders', { method: 'POST', key, buys: true, body: { quoteId, confirmRealOrder: true, maxTotalCents } })),
    /** Null means "not visible yet", which is not proof that no order exists. */
    findByKey: async (key) => {
      try { return readOrder(await call('/orders/by-key', { key })); } catch (error) { if (error.status === 404) return null; throw error; }
    },
    read: async (id) => readOrder(await call(`/orders/${encodeURIComponent(id)}`)),
    /** This records a request for a person to review. It does not cancel or refund anything. */
    askSupport: async (id, { kind, message, key }) => { await call(`/orders/${encodeURIComponent(id)}/support`, { method: 'POST', key, body: { kind, message } }); },
  };
}

/** MealMe-Signature: t=<seconds>,v1=<HMAC-SHA256 of "t.body">. Anything older than five minutes is refused. */
export function validMealMeSignature({ body, signature, secret, now = Date.now() }) {
  const match = /^t=(\d{10}),v1=([a-f0-9]{64})$/.exec(String(signature || ''));
  if (!match || !secret || Math.abs(now / 1000 - Number(match[1])) > 300) return false;
  const expected = createHmac('sha256', secret).update(`${match[1]}.`).update(body).digest();
  return timingSafeEqual(expected, Buffer.from(match[2], 'hex'));
}
