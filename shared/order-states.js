// One order's life. The server enforces these moves; screens only read them.
export const ORDER_STATES = ['DRAFT', 'QUOTE_READY', 'AWAITING_APPROVAL', 'APPROVED', 'SUBMITTING', 'CONFIRMED', 'FAILED', 'CANCEL_PENDING', 'CANCELLED', 'RECONCILIATION_REQUIRED'];

const MOVES = {
  DRAFT: ['QUOTE_READY', 'CANCELLED'],
  // A new quote always goes back to be shown again.
  QUOTE_READY: ['AWAITING_APPROVAL', 'CANCELLED'],
  AWAITING_APPROVAL: ['QUOTE_READY', 'APPROVED', 'CANCELLED'],
  APPROVED: ['QUOTE_READY', 'SUBMITTING', 'CANCELLED'],
  // Back to approval only when the payment was declined, so nothing reached the store.
  SUBMITTING: ['CONFIRMED', 'FAILED', 'RECONCILIATION_REQUIRED', 'AWAITING_APPROVAL', 'CANCELLED'],
  RECONCILIATION_REQUIRED: ['CONFIRMED', 'FAILED', 'CANCELLED'],
  CONFIRMED: ['CANCEL_PENDING', 'CANCELLED'],
  CANCEL_PENDING: ['CANCELLED', 'CONFIRMED'],
  FAILED: [],
  CANCELLED: [],
};

export const canMove = (from, to) => Boolean(MOVES[from]?.includes(to));
export const orderIsOver = (state) => state === 'FAILED' || state === 'CANCELLED';

const money = (cents) => `$${(Number(cents) / 100).toFixed(2)}`;

/** What Chloe may say about an order: only what the saved record shows. */
export function orderStatusLine(order) {
  if (!order) return '';
  const where = order.merchant ? ` from ${order.merchant}` : '';
  switch (order.state) {
    case 'DRAFT': return `Your order${where} is a draft. It has no final price and nothing was sent.`;
    case 'QUOTE_READY':
    case 'AWAITING_APPROVAL': return `Your order${where} is priced at ${money(order.quote.totalCents)} and is waiting for your approval. ${order.reason || 'Nothing was sent.'}`;
    case 'APPROVED': return `You approved ${money(order.quote.totalCents)}${where}, but the order hasn’t been sent.`;
    case 'SUBMITTING': return `Your order${where} is being sent. I don’t have a confirmation yet.`;
    case 'RECONCILIATION_REQUIRED': return `I don’t know yet whether your order${where} went through. I’m checking the original request and won’t send it again.`;
    case 'FAILED': return `Your order${where} was not placed.${order.reason ? ` ${order.reason}` : ''}`;
    case 'CANCEL_PENDING': return `I asked for your order${where} to be cancelled. The cancellation isn’t confirmed, so it may still arrive.`;
    case 'CANCELLED': return `Your order${where} is cancelled.${order.refundedCents ? ` The store refunded ${money(order.refundedCents)}.` : ''}`;
    case 'CONFIRMED': {
      const tracking = order.tracking || {};
      const late = tracking.attention ? ' The courier update is overdue, so it may be late.' : '';
      const step = tracking.label || tracking.status;
      return `Your order${where} is confirmed.${step ? ` Latest update: ${step}.` : ' There is no delivery update yet.'}${late}`;
    }
    default: return '';
  }
}

/** Chloe's answer to "where is my order?" from the saved orders. Asking never cancels, refunds or places anything. */
export function orderReply(orders, message = '') {
  const placed = (orders || []).filter((order) => !['DRAFT', 'QUOTE_READY', 'AWAITING_APPROVAL', 'APPROVED'].includes(order.state));
  const latest = placed.find((order) => !orderIsOver(order.state)) || placed[0] || orders?.[0];
  if (!latest) return 'Cuisine hasn’t placed any orders for you, and ordering is turned off here, so there’s nothing to track, fix or cancel, and Cuisine hasn’t charged you. If you checked out with a store or a delivery app, that order is in their app.';
  const change = /\b(?:cancel|refund)\b/i.test(message) && !orderIsOver(latest.state) && latest.state !== 'CANCEL_PENDING';
  return orderStatusLine(latest) + (change ? ' I haven’t changed or cancelled it.' : '');
}
