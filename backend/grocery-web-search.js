// Grocery and food web search. A citation is remembered. A price is not taken from the search summary.

const fold = (value) => String(value || '').replace(/\s+/g, ' ').trim();

export function grocerySearchQuery({ item = '', zip = '', stores = [], channel = 'pickup', purpose } = {}) {
  const where = purpose === 'coupon' ? 'current digital coupons weekly ad offer terms quantity expiration'
    : channel === 'in-store' ? 'in-store shelf price' : 'pickup price';
  return fold([item, ...(stores || []), zip ? `ZIP ${zip}` : '', where, 'official grocery page'].filter(Boolean).join(' ')).slice(0, 240);
}

export function readGrocerySearch(response, query) {
  const output = Array.isArray(response?.output) ? response.output : [];
  const searched = output.some((item) => item?.type === 'web_search_call' && item.status !== 'failed');
  const sources = [];
  const seen = new Set();
  for (const item of output) {
    if (item?.type !== 'message') continue;
    for (const part of item.content || []) {
      for (const note of part?.annotations || []) {
        const url = String(note?.url || '');
        if (note?.type !== 'url_citation' || !/^https:\/\//.test(url) || seen.has(url)) continue;
        const clean = new URL(url);
        for (const key of [...clean.searchParams.keys()]) if (key.startsWith('utm_')) clean.searchParams.delete(key);
        clean.hash = '';
        const cited = clean.toString();
        if (seen.has(cited)) continue;
        seen.add(cited);
        sources.push({
          title: fold(note.title).slice(0, 160),
          url: cited,
          scope: 'search-citation',
        });
      }
    }
  }
  return {
    provider: 'openai-web-search',
    query,
    searched,
    sources: sources.slice(0, 6),
    checkedAt: new Date().toISOString(),
    reason: searched
      ? (sources.length ? '' : 'Web search ran and did not cite a page.')
      : 'Web search did not run.',
  };
}

async function googleCustomSearch(query, fetcher) {
  const key = process.env.GOOGLE_SEARCH_API_KEY || process.env.GOOGLE_API_KEY || '';
  const cx = process.env.GOOGLE_SEARCH_CX || process.env.GOOGLE_CSE_ID || '';
  if (!key || !cx) return null;
  const url = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(key)}&cx=${encodeURIComponent(cx)}&q=${encodeURIComponent(query)}&num=5`;
  const response = await fetcher(url, { signal: AbortSignal.timeout(8000) });
  if (!response?.ok) return null;
  const body = await response.json();
  const sources = (body.items || []).filter((item) => /^https:\/\//.test(item.link || '')).slice(0, 6).map((item) => ({
    title: fold(item.title).slice(0, 160),
    url: item.link,
    scope: 'search-citation',
  }));
  return { provider: 'google-custom-search', query, searched: true, sources, checkedAt: new Date().toISOString(), reason: sources.length ? '' : 'Google Search returned no pages.' };
}

function sameProduct(source, item) {
  const blob = `${source?.title || ''} ${source?.url || ''}`.toLowerCase();
  const asked = String(item || '').toLowerCase();
  const hundred = /100\s*%|100 percent/.test(asked);
  const pageHundred = /100\s*%|100-cranberry|100 cranberry/.test(blob);
  if (hundred) return pageHundred;
  if (/cranberry/.test(asked) && pageHundred) return false;
  return true;
}

export async function searchGroceryWeb({ openai, item, zip, stores, channel, purpose, memory = [], fetcher = fetch } = {}) {
  const query = grocerySearchQuery({ item, zip, stores, channel, purpose });
  const prior = (memory || []).find((row) => row?.query === query && row?.sources?.length);
  if (prior) return { ...prior, remembered: true };
  const google = await googleCustomSearch(query, fetcher).catch(() => null);
  if (google) return { ...google, sources: google.sources.filter((source) => sameProduct(source, item)) };
  if (!openai?.responses?.create) {
    return { provider: 'none', query, searched: false, sources: [], checkedAt: new Date().toISOString(), reason: 'No Google Search key is configured, and web search is not available on this agent.' };
  }
  const input = `Search the public web for this grocery or food question. Cite the pages you open. Do not invent a price, a coupon, or a store address. Question: ${query}`;
  const request = (type) => openai.responses.create({
    model: process.env.CUISINE_WEB_SEARCH_MODEL || 'gpt-4.1-mini',
    tools: [{ type }],
    input,
  }, { timeout: 12000, maxRetries: 0 });
  try {
    const found = readGrocerySearch(await request('web_search'), query);
    return { ...found, sources: found.sources.filter((source) => sameProduct(source, item)) };
  } catch {
    try {
      const found = readGrocerySearch(await request('web_search_preview'), query);
      return { ...found, sources: found.sources.filter((source) => sameProduct(source, item)) };
    } catch (error) {
      return { provider: 'openai-web-search', query, searched: false, sources: [], checkedAt: new Date().toISOString(), reason: fold(error?.message).slice(0, 160) || 'Web search failed.' };
    }
  }
}

export function grocerySearchSpeech(result) {
  if (!result) return '';
  if (result.remembered) return `I reused the grocery web search saved in this conversation for “${result.query}”. A saved search is not a new shelf price.`;
  const cited = (result.sources || []).map((source) => `${source.title || 'Page'} ${source.url}`).join(' ');
  const lead = result.searched
    ? `Web search through ${result.provider} at ${result.checkedAt}. Query: ${result.query}.`
    : `Web search did not finish. ${result.reason || ''}`.trim();
  const pages = cited ? ` Cited: ${cited}.` : '';
  return `${lead}${pages} I will not use a search summary as a shelf price, a pickup total, or a coupon.`.replace(/\s+/g, ' ').trim();
}

export function rememberGrocerySearch(memory, result) {
  const searches = Array.isArray(memory) ? memory.filter((row) => row?.query && row.query !== result?.query) : [];
  if (result?.query) searches.unshift({ ...result, remembered: false });
  return searches.slice(0, 8);
}
