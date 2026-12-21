import { juiceVariant, PRODUCT_LINKS } from '../shared/grocery-zip-compare.js';
import { matchRetailerName } from '../shared/grocery-retailers.js';

const domains = { kroger: 'kroger.com', walmart: 'walmart.com' };
const pageSize = /\b(\d+(?:\.\d+)?)\s*(?:fl\.?\s*)?(?:oz\b|(?:fluid )?ounces?\b)/i;
const pack = /\b(?:[2-9]|[1-9]\d+)\s*[- ]?(?:pack|pk)\b/i;

function productPage(url, domain) {
  try {
    const parsed = new URL(url);
    const hostAllowed = parsed.hostname === domain || parsed.hostname === `www.${domain}`;
    return parsed.protocol === 'https:' && hostAllowed
      && (domain === 'kroger.com' ? parsed.pathname.startsWith('/p/') : parsed.pathname.startsWith('/ip/'));
  } catch {
    return false;
  }
}

function objects(value) {
  if (Array.isArray(value)) return value.flatMap(objects);
  if (!value || typeof value !== 'object') return [];
  return [value, ...objects(value['@graph'])];
}

export function readPublicProduct(html, { url, domain, retailer, item }) {
  const requestedSize = item.match(pageSize)?.[1];
  const variant = juiceVariant(item);
  const wanted = item.toLowerCase().replace(pageSize, '').match(/[a-z]+/g) || [];
  for (const script of html.matchAll(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try { data = JSON.parse(script[1]); } catch { continue; }
    for (const product of objects(data)) {
      if (product['@type'] !== 'Product' || typeof product.name !== 'string') continue;
      const title = product.name;
      const productText = title + ' ' + (product.size || '');
      const candidate = juiceVariant(productText);
      if (variant === 'cranberry-broad' && candidate !== 'cranberry-cocktail') continue;
      if (variant && variant !== 'cranberry-broad' && candidate !== variant) continue;
      if (variant && /\b(?:zero|diet|light|calcium|white cranberry)\b/i.test(title)) continue;
      if (requestedSize && (Number(productText.match(pageSize)?.[1]) !== Number(requestedSize) || pack.test(title))) continue;
      const titleWords = title.toLowerCase().match(/[a-z]+/g) || [];
      if (wanted.some(word => !titleWords.includes(word))) continue;
      const offers = Array.isArray(product.offers) ? product.offers : [product.offers];
      const offer = offers.find(row => row?.['@type'] === 'Offer' && row.priceCurrency === 'USD'
        && /(?:^|\/)InStock$/i.test(row.availability || '') && Number(row.price) > 0
        && (!row.priceValidUntil || Date.parse(row.priceValidUntil) >= Date.now())
        && (!row.url || productPage(row.url, domain))
        && (domain !== 'walmart.com' || /^(?:walmart|walmart\.com)$/i.test(row.seller?.name || '')));
      if (!offer) continue;
      return { retailer, store: retailer, product: title, size: productText.match(pageSize)?.[0] || '',
        priceCents: Math.round(Number(offer.price) * 100), evidence: 'online',
        fulfillment: 'online', url, checkedAt: new Date().toISOString() };
    }
  }
  const hero = html.match(/itemProp=["']price["'][^>]*>\s*(?:Now\s*)?\$(\d{1,3}\.\d{2})/i);
  const pageTitle = html.match(/<title>([^<]{0,180})<\/title>/i)?.[1]?.replace(/\s+/g, ' ').trim() || '';
  const cents = hero ? Math.round(Number(hero[1]) * 100) : 0;
  if (cents >= 50 && cents <= 8000 && pageTitle) {
    const candidate = juiceVariant(pageTitle);
    const titleSize = pageTitle.match(pageSize)?.[1];
    const titleWords = pageTitle.toLowerCase().match(/[a-z]+/g) || [];
    const sameSize = !requestedSize || Number(titleSize) === Number(requestedSize);
    const sameKind = !variant || (variant === 'cranberry-broad' ? candidate === 'cranberry-cocktail' : candidate === variant);
    const sameWords = wanted.every((word) => titleWords.includes(word));
    if (sameSize && sameKind && sameWords && !/\b(?:zero|diet|light|calcium|white cranberry)\b/i.test(pageTitle) && !pack.test(pageTitle)) {
      return { retailer, store: retailer, product: pageTitle, size: pageTitle.match(pageSize)?.[0] || '',
        priceCents: cents, evidence: 'online', fulfillment: 'online', url, checkedAt: new Date().toISOString() };
    }
  }
  return null;
}

export async function publicGroceryPrices({ zip, item, retailers, fetcher = fetch, searchKey = process.env.TAVILY_API_KEY }) {
  const wanted = juiceVariant(item);
  const variant = wanted === 'cranberry-broad' ? 'cranberry-cocktail' : wanted;
  const rows = await Promise.all(retailers.map(async retailer => {
    const id = matchRetailerName(retailer)?.id;
    const domain = domains[id];
    if (!domain) return null;
    const known = PRODUCT_LINKS[variant]?.[id];
    let found = [];
    if (searchKey && !known) {
      const response = await fetcher('https://api.tavily.com/search', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
        headers: { Authorization: `Bearer ${searchKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: `${item} ${retailer} ZIP ${zip}`, include_domains: [domain], search_depth: 'advanced', max_results: 4 }),
      }).catch(() => null);
      if (response?.ok) {
        const data = await response.json().catch(() => null);
        if (Array.isArray(data?.results)) found = data.results;
      }
    }
    const urls = [...new Set([known, ...found.map(row => row.url)].filter(url => productPage(url, domain)))].slice(0, 3);
    for (const url of urls) {
      try {
        const response = await fetcher(url, {
          redirect: 'follow',
          signal: AbortSignal.timeout(8000),
          headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/html' },
        });
        if (!response?.ok) continue;
        const quote = readPublicProduct(await response.text(), { url, domain, retailer, item });
        if (quote) return quote;
      } catch {
        // A blocked or incomplete public listing cannot establish a price.
      }
    }
    return urls.length ? { retailer, store: retailer, product: item, evidence: 'link', fulfillment: 'online', url: urls[0] } : null;
  }));
  return rows.filter(Boolean);
}
