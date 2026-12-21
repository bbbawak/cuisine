// A web listing is a source with a price. A missing listing is not a guessed price.

function dollars(text) {
  const match = String(text || '').match(/\$\s*(\d{1,3}(?:\.\d{2})?)/);
  if (!match) return null;
  const cents = Math.round(Number(match[1]) * 100);
  return cents >= 50 && cents <= 8000 ? cents : null;
}

function mentions(text, words) {
  const blob = String(text || '').toLowerCase();
  return words.every((word) => blob.includes(word));
}

export function quotesFromWebResults(results, { item, stores }) {
  const words = String(item || '').toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2 && !['the', 'and', 'near', 'ounces', 'ounce'].includes(word));
  const size = String(item || '').match(/\b(\d{2,3})\b/)?.[1] || '';
  const quotes = [];
  for (const result of results || []) {
    const blob = `${result.title || ''} ${result.content || result.snippet || ''}`;
    if (words.length && !mentions(blob, words.filter((word) => !/^\d+$/.test(word)))) continue;
    if (size && !blob.includes(size)) continue;
    const store = (stores || []).find((name) => blob.toLowerCase().includes(String(name).toLowerCase()));
    const cents = dollars(blob);
    if (!store || !cents || !result.url) continue;
    if (quotes.some((quote) => quote.retailer === store)) continue;
    quotes.push({
      retailer: store,
      product: item,
      priceCents: cents,
      evidence: 'online',
      url: result.url,
    });
  }
  return quotes;
}

export async function webStorePrices({ item, stores, zip, fetcher = fetch } = {}) {
  const key = process.env.TAVILY_API_KEY || '';
  if (!key || !item || !(stores || []).length) return [];
  const query = `${item} price ${stores.join(' ')} ${zip || ''}`.replace(/\s+/g, ' ').trim();
  const response = await fetcher('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ query, search_depth: 'advanced', max_results: 8, include_answer: false }),
  });
  if (!response.ok) return [];
  const body = await response.json();
  return quotesFromWebResults(body.results, { item, stores });
}
