// Official store lists. A ZIP becomes a city, then a store page has to confirm the address.
import { gunzipSync } from 'node:zlib';

const AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';
const pages = new Map();

function slug(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function read(url, fetcher) {
  if (pages.has(url)) return pages.get(url);
  const pending = (async () => {
    const response = await fetcher(url, {
      headers: { 'User-Agent': AGENT, Accept: 'text/html,application/xml,application/json,*/*' },
      signal: AbortSignal.timeout(12000),
    });
    if (!response?.ok) return '';
    if (typeof response.arrayBuffer === 'function') {
      const buffer = Buffer.from(await response.arrayBuffer());
      return buffer[0] === 0x1f && buffer[1] === 0x8b ? gunzipSync(buffer).toString('utf8') : buffer.toString('utf8');
    }
    return typeof response.text === 'function' ? response.text() : '';
  })().catch(() => '');
  pages.set(url, pending);
  return pending;
}

async function placeFor(zip, fetcher) {
  const body = await read(`https://api.zippopotam.us/us/${zip}`, fetcher);
  try {
    const place = JSON.parse(body).places?.[0];
    if (!place) return null;
    return {
      city: place['place name'],
      state: place['state abbreviation'],
      lat: Number(place.latitude),
      lng: Number(place.longitude),
    };
  } catch {
    return null;
  }
}

function walmartAddress(html, url) {
  const street = html.match(/"addressLineOne":"([^"]+)"/)?.[1] || '';
  const city = html.match(/"city":"([^"]+)"/)?.[1] || '';
  const state = html.match(/"state":"([A-Z]{2})"/)?.[1] || '';
  const postalCode = html.match(/"postalCode":"(\d{5})"/)?.[1] || '';
  const id = url.match(/\/store\/(\d+)/)?.[1] || '';
  if (!postalCode || !street) return null;
  return {
    retailer: 'Walmart',
    id,
    name: `Walmart Supercenter #${id}`,
    street,
    city,
    state,
    postalCode,
    url,
  };
}

async function walmartBranches(zip, place, fetcher) {
  const citySlug = slug(place.city);
  const stateSlug = place.state.toLowerCase();
  const lists = await Promise.all([
    read('https://www.walmart.com/sitemap_store_main_supercenter.xml.gz', fetcher),
    read('https://www.walmart.com/sitemap_store_main_neighborhood.xml.gz', fetcher),
  ]);
  const urls = [...lists.join('\n').matchAll(/https:\/\/www\.walmart\.com\/store\/[^<\s]+/g)]
    .map((match) => match[0])
    .filter((url) => url.includes(`-${citySlug}-${stateSlug}`))
    .slice(0, 8);
  const opened = (await Promise.all(urls.map(async (url) => walmartAddress(await read(url, fetcher), url)))).filter(Boolean);
  const matched = opened.filter((store) => store.postalCode === zip);
  return matched.length ? matched : opened.slice(0, 2).map((store) => ({ ...store, zipMatch: false }));
}

function milesBetween(from, to) {
  if (!Number.isFinite(from?.lat) || !Number.isFinite(from?.lng) || !Number.isFinite(to?.lat) || !Number.isFinite(to?.lng)) return null;
  const radius = 3958.8;
  const turn = Math.PI / 180;
  const dLat = (to.lat - from.lat) * turn;
  const dLng = (to.lng - from.lng) * turn;
  const step = Math.sin(dLat / 2) ** 2 + Math.cos(from.lat * turn) * Math.cos(to.lat * turn) * Math.sin(dLng / 2) ** 2;
  return 2 * radius * Math.asin(Math.min(1, Math.sqrt(step)));
}

function mapKroger(stores, pages, place) {
  return stores.filter((store) => String(store.brand || '').toUpperCase() === 'KROGER').map((store) => {
    const address = store.locale?.address || {};
    const street = (address.addressLines || []).filter(Boolean).join(', ');
    const city = address.cityTown || place.city;
    const state = address.stateProvince || address.state || place.state;
    const postalCode = String(address.postalCode || '').match(/\d{5}/)?.[0] || '';
    const division = store.loyaltyDivisionNumber || store.managementDivisionNumber || '';
    const number = store.storeNumber || '';
    const id = division && number ? `${division}/${number}` : String(number || '');
    const geo = store.locale?.location || {};
    const url = pages.find((page) => id && page.replace(/\/$/, '').endsWith(`/${id}`))
      || `https://www.kroger.com/atlas/v1/stores/v2/locator?filter.query=${encodeURIComponent(place.city || '')}&projections=full`;
    const miles = milesBetween(place, { lat: Number(geo.lat), lng: Number(geo.lng) });
    return {
      retailer: 'Kroger', id, name: address.name ? `Kroger ${address.name}` : 'Kroger',
      street, city, state, postalCode, url, streetSource: street ? 'kroger-locator' : '',
      miles: Number.isFinite(miles) ? Math.round(miles * 10) / 10 : null,
    };
  }).filter((store) => store.street);
}

async function krogerBranches(zip, place, fetcher) {
  const body = await read(`https://www.kroger.com/atlas/v1/stores/v2/locator?filter.query=${zip}&projections=full`, fetcher);
  let stores = [];
  try { stores = JSON.parse(body).data?.stores || []; } catch { stores = []; }
  const list = await read('https://www.kroger.com/storelocator-sitemap.xml', fetcher);
  const pages = [...list.matchAll(/https:\/\/www\.kroger\.com\/stores\/grocery\/[^<\s]+/g)].map((match) => match[0]);
  const mapped = mapKroger(stores, pages, place);
  const matched = mapped.filter((store) => store.postalCode === zip);
  if (matched.length) return matched;
  const cityQuery = encodeURIComponent([place.city, place.state].filter(Boolean).join(', '));
  const cityBody = cityQuery ? await read(`https://www.kroger.com/atlas/v1/stores/v2/locator?filter.query=${cityQuery}&projections=full`, fetcher) : '';
  let cityStores = [];
  try { cityStores = JSON.parse(cityBody).data?.stores || []; } catch { cityStores = []; }
  const nearby = mapKroger(cityStores, pages, place)
    .sort((a, b) => (a.miles ?? 999) - (b.miles ?? 999))
    .slice(0, 2)
    .map((store) => ({ ...store, zipMatch: false }));
  if (nearby.length) return nearby;
  return mapped.slice(0, 2).map((store) => ({ ...store, zipMatch: false }));
}

async function publixBranches(zip, place, fetcher) {
  if (!Number.isFinite(place?.lat) || !Number.isFinite(place?.lng)) return [];
  const url = `https://services.publix.com/storelocator/api/v1/stores?latitude=${place.lat}&longitude=${place.lng}&radius=15`;
  const body = await read(url, fetcher);
  let stores = [];
  try { stores = JSON.parse(body).stores || []; } catch { stores = []; }
  return stores.slice(0, 2).map((store) => {
    const address = store.address || {};
    const postalCode = String(address.zip || '').match(/\d{5}/)?.[0] || '';
    return {
      retailer: 'Publix',
      id: String(store.storeNumber || ''),
      name: store.name ? `Publix ${store.name}` : 'Publix',
      street: address.streetAddress || '',
      city: address.city || '',
      state: address.state || place.state,
      postalCode,
      url,
      miles: Number.isFinite(Number(store.distance)) ? Math.round(Number(store.distance) * 10) / 10 : null,
      zipMatch: postalCode === zip,
      streetSource: 'publix-locator',
    };
  }).filter((store) => store.street);
}

export async function resolveBranches(zip, retailers = [], fetcher = fetch) {
  if (!/^\d{5}$/.test(String(zip || ''))) return [];
  const place = await placeFor(zip, fetcher);
  if (!place) return [];
  const wanted = (retailers || []).map((name) => String(name || '').toLowerCase());
  const want = (name) => !wanted.length || wanted.includes(name.toLowerCase());
  const [walmart, kroger, publix] = await Promise.all([
    want('walmart') ? walmartBranches(zip, place, fetcher) : [],
    want('kroger') ? krogerBranches(zip, place, fetcher) : [],
    want('publix') ? publixBranches(zip, place, fetcher) : [],
  ]);
  return [...walmart, ...kroger, ...publix];
}

export function branchLead(branches, channel = 'pickup') {
  if (!branches?.length) return '';
  const lines = branches.map((store) => {
    const where = [store.name, store.street, store.city, store.state, store.postalCode].filter(Boolean).join(', ');
    const street = store.street
      ? (store.streetSource === 'kroger-locator' ? ' Street from Kroger’s store locator.' : (store.streetSource === 'publix-locator' ? ' Street from Publix’s store locator.' : ''))
      : ' The store page did not include a street address.';
    const near = store.zipMatch === false && Number.isFinite(store.miles) ? ` ${store.miles.toFixed(1)} miles from the ZIP center. Not inside this ZIP.` : '';
    return `${where}.${street}${near} ${store.url}`.replace(/\s+/g, ' ').trim();
  });
  const confirmed = branches.some((store) => store.postalCode) && branches.every((store) => !store.postalCode || store.zipMatch !== false);
  const walmartMatched = branches.some((store) => store.retailer === 'Walmart' && store.street && store.zipMatch !== false);
  const krogerMatched = branches.some((store) => store.streetSource === 'kroger-locator' && store.zipMatch !== false);
  const located = walmartMatched && krogerMatched
    ? 'The Walmart page and Kroger’s locator both match this ZIP.'
    : (walmartMatched ? 'The Walmart store page matches this ZIP.' : (krogerMatched ? 'Kroger’s locator matches this ZIP.' : ''));
  const scope = located
    || (confirmed
      ? 'A store page confirmed the Walmart postal code.'
      : 'The store pages I opened did not confirm this ZIP.');
  const shelf = channel === 'in-store' ? 'I will not use a national product page as the shelf price.' : '';
  return `${lines.join(' ')} ${scope} ${shelf}`.replace(/\s+/g, ' ').trim();
}

export async function branchShelfNote(branches, sources, fetcher = fetch) {
  const notes = [];
  for (const source of sources || []) {
    const retailer = /walmart/i.test(`${source.retailer || ''} ${source.url || ''}`) ? 'Walmart'
      : (/kroger/i.test(`${source.retailer || ''} ${source.url || ''}`) ? 'Kroger' : '');
    const branch = (branches || []).find((store) => store.retailer === retailer && store.zipMatch !== false && store.street);
    const productUrl = String(source.url || '').split('?')[0];
    if (!branch || !productUrl) continue;
    const url = retailer === 'Walmart' && branch.id ? `${productUrl}?storeId=${branch.id}` : productUrl;
    const html = await read(url, fetcher);
    if (!html) {
      notes.push(`The ${branch.name} product page did not open, so the shelf price is unknown. ${url}`);
      continue;
    }
    const productId = productUrl.match(/\/(\d+)$/)?.[1] || '';
    const selected = Boolean(branch.street) && html.includes(branch.street);
    notes.push(selected
      ? `Opened product ${productId} for ${branch.name}. The page names the branch but does not add a separate shelf price.`
      : `Opened product ${productId} at ${url} for ${branch.name}, ${branch.street}. The page does not show a shelf price for that branch.`);
  }
  return notes.join(' ');
}
