export async function requestKrogerReview(items: { name: string; amount?: string }[], fulfillment?: 'pickup' | 'delivery', zip?: string) {
  const response = await fetch('/api/shopping/kroger/start', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: items.map(item => ({ ...item, amount: item.amount || '' })),
      fulfillment,
      ...(/^\d{5}$/.test(zip || '') ? { zip } : {}),
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Kroger cart setup could not start.');
  const next = new URL(result.url);
  if (next.origin !== 'https://api.kroger.com' || next.pathname !== '/v1/connect/oauth2/authorize') {
    throw new Error('Kroger sign-in could not start.');
  }
  return next.href;
}
