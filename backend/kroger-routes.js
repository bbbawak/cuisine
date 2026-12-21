import express from 'express';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { purchaseCost } from '../shared/grocery-package-cost.js';
import { addKrogerCart, exchangeKrogerCode, findKrogerProducts, krogerAuthorization, validKrogerState } from './kroger-checkout.js';

const PATH = '/api/shopping/kroger';
const MAX_AGE = 10 * 60;
const MAX_REVIEW_AGE = 60 * 60;
const cookieName = '__Secure-cuisine-kroger';
const cartUrl = 'https://www.kroger.com/cart';
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

export function krogerCallback(config = {}) {
  try {
    const callback = new URL(config.redirectUri);
    if (config.clientId?.trim() && config.clientSecret?.trim() && callback.protocol === 'https:' &&
        callback.pathname === `${PATH}/callback` && !callback.search && !callback.hash &&
        !callback.username && !callback.password) return callback;
  } catch { /* A missing or malformed URL disables the cart handoff. */ }
  return null;
}

function seal(data, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  return Buffer.concat([iv, cipher.update(JSON.stringify(data)), cipher.final(), cipher.getAuthTag()]).toString('base64url');
}

function unseal(value, key) {
  try {
    if (!value || value.length > 16000) return null;
    const bytes = Buffer.from(value, 'base64url');
    const cipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    cipher.setAuthTag(bytes.subarray(-16));
    const data = JSON.parse(Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()]));
    return Date.now() < data.expires ? data : null;
  } catch {
    return null;
  }
}

function page(res, title, content, status = 200) {
  return res.status(status).type('html').send(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)} | Cuisine</title><style>body{background:#faf7ef;color:#183b2d;font:16px system-ui;margin:0}main{max-width:42rem;margin:2rem auto;padding:0 1rem}form,fieldset{display:grid;gap:.75rem}fieldset{border:1px solid #c9d2c7;border-radius:.75rem;margin:0 0 .75rem;padding:1rem}legend{font-weight:700}button,input,select{font:inherit;padding:.65rem;border-radius:.5rem;max-width:100%;box-sizing:border-box}button{background:#183b2d;color:white;border:0;justify-self:start}a{color:inherit}</style><main><p>Cuisine · Kroger</p><h1>${escape(title)}</h1>${content}</main></html>`);
}

function suggestedPackages(amount, size) {
  const purchase = purchaseCost(amount, size, 1);
  return Number.isInteger(purchase?.packages) && purchase.packages >= 1 && purchase.packages <= 50 ? purchase.packages : 1;
}

const fields = (token) => `<input type="hidden" name="token" value="${escape(token)}">`;
const form = (action, body) => `<form method="post" action="${PATH}/${action}">${body}</form>`;

export function krogerRoutes({ getConfig, consume, fetcher = fetch }) {
  const router = express.Router();
  router.use(express.urlencoded({ extended: false, limit: '64kb', parameterLimit: 64 }));
  router.use((req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      // Same-origin POST forms need their Origin preserved for the check below.
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      'X-Content-Type-Options': 'nosniff',
    });
    const config = getConfig();
    const callback = krogerCallback(config);
    if (!callback) {
      return res.status(503).json({ error: 'Kroger cart setup is unavailable. You can still copy your grocery list.' });
    }
    // Some browsers omit Origin or send "null" on navigation POSTs. The three
    // review forms also require an authenticated session and its secret form token.
    const origin = req.get('origin');
    const reviewForm = ['/stores', '/products', '/add'].includes(req.path);
    const originUnavailable = !origin || origin === 'null';
    if (req.method === 'POST' && (req.get('sec-fetch-site') === 'cross-site' ||
        (origin !== callback.origin && !(reviewForm && originUnavailable)))) {
      return res.status(403).json({ error: 'Open Kroger cart setup from Cuisine.' });
    }
    const key = createHash('sha256').update('cuisine:kroger:session:').update(config.clientSecret).digest();
    const raw = (req.get('cookie') || '').split(';').map(cookie => cookie.trim()).find(cookie => cookie.startsWith(`${cookieName}=`));
    req.kroger = { config: { ...config, fetcher }, key, session: unseal(raw?.slice(cookieName.length + 1), key) };
    next();
  });

  const options = { path: PATH, httpOnly: true, secure: true, sameSite: 'lax', maxAge: MAX_AGE * 1000 };
  const handle = action => (req, res) => Promise.resolve().then(() => action(req, res)).catch(() =>
    page(res, 'Kroger couldn’t complete this step', 'Return to Cuisine to try again. If you already sent items, check your Kroger cart first.', 502));
  const expired = res => page(res, 'This shopping session expired', '<p>Open your saved list and choose Kroger to review it again.</p><a href="/cookbook/shopping">Return to Grocery Lists</a>', 400);
  const active = req => req.kroger.session?.status === 'review' ? req.kroger.session : null;

  router.post('/start', handle(async (req, res) => {
    const items = req.body?.items;
    if (!Array.isArray(items) || !items.length || items.length > 20 || items.some(item =>
      typeof item?.name !== 'string' || !item.name.trim() || item.name.length > 100 ||
      typeof item.amount !== 'string' || item.amount.length > 40)) {
      return res.status(400).json({ error: 'Choose up to 20 groceries with names and quantities to send to Kroger.' });
    }
    const bucket = createHash('sha256').update(req.ip || 'unknown').digest('hex');
    if (!await consume(`kroger-start:${bucket}`, 12, 600)) return res.status(429).json({ error: 'Try opening Kroger again in a few minutes.' });
    const { config, key } = req.kroger;
    const { url, state } = krogerAuthorization(config);
    const fulfillment = ['pickup', 'delivery'].includes(req.body?.fulfillment) ? req.body.fulfillment : '';
    const zip = /^\d{5}$/.test(req.body?.zip || '') ? req.body.zip : '';
    const session = { status: 'authorize', state, fulfillment, zip, expires: Date.now() + MAX_AGE * 1000, items: items.map(({ name, amount, packageSize }) => ({ name, amount, ...(typeof packageSize === 'string' && packageSize.length <= 40 ? { packageSize } : {}) })) };
    const sealed = seal(session, key);
    if (sealed.length > 3600) return res.status(400).json({ error: 'Choose fewer groceries and try again.' });
    res.cookie(cookieName, sealed, options).json({ url });
  }));

  router.get('/callback', handle(async (req, res) => {
    const { config, key, session } = req.kroger;
    const { code, state } = req.query;
    if (req.query.error === 'access_denied' && session?.status === 'authorize' && validKrogerState(session.state, state)) {
      res.clearCookie(cookieName, { path: PATH });
      return page(res, 'Kroger sign-in canceled', '<p>No groceries were sent to Kroger.</p><a href="/cookbook/shopping">Back to Grocery Lists</a>');
    }
    if (session?.status !== 'authorize' || !validKrogerState(session.state, state) ||
        typeof code !== 'string' || !code || code.length > 4096) return expired(res);
    if (!await consume(`kroger-code:${state}`, 1, MAX_AGE, session.expires)) return expired(res);
    const { accessToken, expiresIn } = await exchangeKrogerCode(code, config);
    // Keep the provider token and the grocery list in separate encrypted cookies to stay within browser cookie limits.
    const lifetime = Number(expiresIn);
    const reviewSeconds = Number.isFinite(lifetime) && lifetime > 0 ? Math.min(lifetime, MAX_REVIEW_AGE) : MAX_AGE;
    const reviewOptions = { ...options, maxAge: Math.floor(reviewSeconds * 1000) };
    const expires = Date.now() + reviewOptions.maxAge;
    const tokenCookie = seal({ accessToken, state, expires }, key);
    const reviewCookie = seal({ ...session, status: 'review', expires }, key);
    if (tokenCookie.length > 3600) throw new Error('Kroger token is too large for this browser session.');
    res.cookie(cookieName, reviewCookie, reviewOptions).cookie(`${cookieName}-token`, tokenCookie, reviewOptions);
    res.redirect(303, `${PATH}/review`);
  }));

  const sessionToken = req => {
    const raw = (req.get('cookie') || '').split(';').map(value => value.trim()).find(value => value.startsWith(`${cookieName}-token=`));
    const token = unseal(raw?.slice(cookieName.length + 7), req.kroger.key);
    return token?.state === req.kroger.session?.state ? token?.accessToken : null;
  };
  const authorizedForm = req => {
    const session = active(req);
    return session && validKrogerState(session.state, req.body?.token) && sessionToken(req) ? session : null;
  };

  const storeChoices = async (token, zip) => {
    const query = new URLSearchParams({ 'filter.zipCode.near': zip, 'filter.limit': '8' });
    const response = await fetcher(`https://api.kroger.com/v1/locations?${query}`, {
      headers: { Authorization: `Bearer ${token}` }, redirect: 'error', signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error('Kroger store search failed.');
    const { data } = await response.json();
    return (data || []).filter(store => /^\d{1,12}$/.test(store.locationId || '') && store.name);
  };
  const storePage = (res, session, stores) => {
    const choices = stores.map(store => `<option value="${escape(store.locationId)}">${escape([store.name, store.address?.addressLine1, store.address?.city].filter(Boolean).join(' · '))}</option>`).join('');
    const directions = stores.flatMap(({ name, address }) => {
      if (!address?.addressLine1 || !address.city) return [];
      const destination = [address.addressLine1, address.city, address.state, address.zipCode].filter(Boolean).join(', ');
      const apple = new URL('https://maps.apple.com/');
      apple.searchParams.set('daddr', destination);
      const google = new URL('https://www.google.com/maps/dir/');
      google.searchParams.set('api', '1');
      google.searchParams.set('destination', destination);
      return [`<li><strong>${escape(name)}</strong><br><a href="${escape(apple.href)}" target="_blank" rel="noopener noreferrer">${escape(destination)} · Apple Maps</a> · <a href="${escape(google.href)}" target="_blank" rel="noopener noreferrer">Google Maps</a></li>`];
    });
    return page(res, 'Choose a store', `${form('products', `${fields(session.state)}<label for="store">Store</label><select id="store" name="store">${choices}</select><button>Find products</button>`)}<p><a href="${PATH}/review?change=1">Use a different ZIP</a></p>${directions.length ? `<h2>Directions</h2><ul>${directions.join('')}</ul>` : ''}`);
  };
  const zipForm = (res, session) => page(res, 'Find your Kroger store', form('stores', `${fields(session.state)}<label for="zip">ZIP code</label><input id="zip" name="zip" inputmode="numeric" autocomplete="postal-code" required pattern="[0-9]{5}" value="${escape(session.zip || '')}"><button>Find stores</button>`));

  router.get('/review', handle(async (req, res) => {
    const session = active(req);
    if (!session || !sessionToken(req)) return expired(res);
    if (session.zip && req.query?.change !== '1') {
      if (!await consume(`kroger-stores:${session.state}`, 8, MAX_AGE, session.expires)) return page(res, 'Too many store searches', 'Return to Cuisine to restart your shopping session.', 429);
      try {
        const stores = await storeChoices(sessionToken(req), session.zip);
        if (stores.length) return storePage(res, session, stores);
      } catch { /* The ZIP form stays available when store search fails. */ }
    }
    return zipForm(res, session);
  }));

  router.post('/stores', handle(async (req, res) => {
    const session = authorizedForm(req);
    if (!session) return expired(res);
    if (!/^\d{5}$/.test(req.body.zip || '')) return page(res, 'Enter a five-digit ZIP code', `<a href="${PATH}/review?change=1">Back to store search</a>`, 400);
    if (!await consume(`kroger-stores:${session.state}`, 8, MAX_AGE, session.expires)) return page(res, 'Too many store searches', 'Return to Cuisine to restart your shopping session.', 429);
    const stores = await storeChoices(sessionToken(req), req.body.zip);
    if (!stores.length) return page(res, 'No stores found', `<a href="${PATH}/review?change=1">Try another ZIP code</a>`);
    return storePage(res, session, stores);
  }));

  router.post('/products', handle(async (req, res) => {
    const session = authorizedForm(req);
    if (!session) return expired(res);
    if (!/^\d{1,12}$/.test(req.body.store || '')) return expired(res);
    if (!await consume(`kroger-lookups:${session.state}`, 4, MAX_AGE, session.expires)) return page(res, 'Too many product searches', 'Return to Cuisine to restart your shopping session.', 429);
    const token = sessionToken(req);
    const matches = [];
    for (let i = 0; i < session.items.length; i += 5) {
      matches.push(...await Promise.all(session.items.slice(i, i + 5).map(item =>
        findKrogerProducts(item.name, req.body.store, token, fetcher, item.packageSize, session.fulfillment).catch(() => [])
      )));
    }
    const alternatives = await Promise.all(session.items.map(async (item, index) => {
      if (!item.packageSize || matches[index].length) return [];
      return findKrogerProducts(item.name, req.body.store, token, fetcher, '', session.fulfillment).catch(() => []);
    }));
    const offer = seal({ state: session.state, expires: session.expires, store: req.body.store, choices: matches.map(items => items.map(({ upc, price, size }) => [upc, price?.amount ?? null, size])) }, req.kroger.key);
    const choices = session.items.map((item, i) => {
      const alternativeNames = alternatives[i].map(product => [product.name, product.size].filter(Boolean).join(' · '));
      const alternativesNote = alternativeNames.length
        ? `<p>The requested package wasn’t found. Other search results to consider: ${escape(alternativeNames.join('; '))}. Return to your grocery list to choose a different package.</p>`
        : '';
      const labels = matches[i].map((product, index) => `<option value="${escape(product.upc)}"${index === 0 ? ' selected' : ''}>${escape([product.name, product.size, 'UPC ' + product.upc, product.price ? '$' + product.price.amount.toFixed(2) + (product.price.kind === 'promo' ? ' advertised promo · eligibility unverified' : '') : 'Price unavailable'].filter(Boolean).join(' · '))}</option>`).join('');
      const packages = matches[i][0] ? suggestedPackages(item.amount, matches[i][0].size) : 1;
      return `<fieldset><legend>${escape(item.name)}</legend><div>Recipe needs ${escape(item.amount || 'an amount to be confirmed')}</div>${labels ? `<label for="item${i}">Product</label><select id="item${i}" name="item${i}"><option value="">Skip this item</option>${labels}</select><label for="qty${i}">Packages</label><input id="qty${i}" name="qty${i}" type="number" min="1" max="50" step="1" value="${packages}" required>` : '<div>No eligible match was returned. The item may be unavailable, unmatched, or temporarily unable to be checked.</div>'}${alternativesNote}</fieldset>`;
    }).join('');
    const mode = session.fulfillment === 'pickup' ? 'pickup' : session.fulfillment === 'delivery' ? 'delivery' : 'pickup or delivery';
    return page(res, 'Review products and quantities', form('add', `<p>The closest Kroger match is selected. Change a product or skip it, then add the ones you want. Kroger will mark them for ${escape(mode)}. You still place and pay for the order in your Kroger cart.</p>${fields(session.state)}<input type="hidden" name="offer" value="${escape(offer)}">${choices}<button>Add selected items to Kroger cart</button>`));
  }));

  router.post('/add', handle(async (req, res) => {
    const session = authorizedForm(req);
    const offer = unseal(req.body?.offer, req.kroger.key);
    if (!session || offer?.state !== session.state) return expired(res);
    const items = new Map();
    if (!Array.isArray(offer.choices)) return expired(res);
    for (const [i, choices] of offer.choices.entries()) {
      const upc = req.body[`item${i}`];
      if (!upc) continue;
      const quantity = Number(req.body[`qty${i}`]);
      if (!choices.some(choice => choice[0] === upc) || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) return expired(res);
      items.set(upc, (items.get(upc) || 0) + quantity);
    }
    if (!items.size || [...items.values()].some(quantity => quantity > 50)) {
      return page(res, 'Review your selections', `Choose at least one product and up to 50 packages of each. <a href="${PATH}/review">Start product review</a>`, 400);
    }
    const token = sessionToken(req);
    for (const [i, choices] of offer.choices.entries()) {
      const upc = req.body[`item${i}`];
      if (!upc) continue;
      const item = session.items[i];
      const products = await findKrogerProducts(item.name, offer.store, token, fetcher, item.packageSize, session.fulfillment);
      const current = products.find(product => product.upc === upc);
      const [, price, size] = choices.find(choice => choice[0] === upc);
      if (!current || (current.price?.amount ?? null) !== price || current.size !== size) {
        return page(res, 'Review the updated basket', form('products', `${fields(session.state)}<input type="hidden" name="store" value="${escape(offer.store)}"><p>The price, package, or availability changed. Review the current options before adding anything.</p><button>Review updated products</button>`), 409);
      }
    }
    if (!await consume(`kroger-add:${session.state}`, 1, MAX_REVIEW_AGE, session.expires)) {
      return page(res, 'This request was already sent', `<a href="${cartUrl}">Check your Kroger cart</a>`, 409);
    }
    res.clearCookie(cookieName, { path: PATH }).clearCookie(`${cookieName}-token`, { path: PATH });
    const modality = session.fulfillment === 'pickup' ? 'PICKUP' : session.fulfillment === 'delivery' ? 'DELIVERY' : '';
    try {
      await addKrogerCart([...items].map(([upc, quantity]) => ({ upc, quantity })), token, fetcher, modality);
    } catch {
      return page(res, 'Cart update unconfirmed', `<p>Kroger did not confirm this request. Please check your Kroger cart first before adding these items again.</p><a href="${cartUrl}">Check your Kroger cart</a>`, 502);
    }
    // Cart add ≠ order. Only report success after Kroger accepts the cart write.
    // Kroger's cart.basic:write scope can add items; placing and paying stay on kroger.com.
    const mode = session.fulfillment === 'pickup' ? 'Pickup' : session.fulfillment === 'delivery' ? 'Delivery' : 'Pickup or Delivery';
    return page(res, 'Kroger confirmed your cart update', `<meta http-equiv="refresh" content="2;url=${cartUrl}"><p>Kroger accepted the selected items in your cart. Opening your Kroger cart so you can choose ${escape(mode)}, review the total, and place the order with Kroger. Cuisine does not place or pay for the order.</p><p><a href="${cartUrl}">Continue to Kroger checkout</a></p>`);
  }));

  return router;
}
