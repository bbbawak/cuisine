// Keeps recipe search on the same computer as the page, then on the written catalog if the API cannot be reached.

export function preferredApiOrigin(pageHost, configured) {
  const fallback = String(configured || '').replace(/\/$/, '');
  if (!fallback) return '';
  let url;
  try { url = new URL(fallback); } catch { return fallback; }
  const page = String(pageHost || '');
  const loopback = (host) => host === 'localhost' || host === '127.0.0.1';
  if (loopback(page) && loopback(url.hostname)) url.hostname = page;
  return url.origin;
}

export function apiOriginFallbacks(pageHost, configured) {
  const primary = preferredApiOrigin(pageHost, configured);
  const origins = [];
  const add = (origin) => { if (origin && !origins.includes(origin)) origins.push(origin); };
  add(primary);
  try {
    const url = new URL(primary);
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
      const other = new URL(primary);
      other.hostname = url.hostname === 'localhost' ? '127.0.0.1' : 'localhost';
      add(other.origin);
    }
  } catch { /* The configured address is used as given. */ }
  // On a deployed host, always try the page origin too — a local EXPO_PUBLIC_API_URL baked into the web build must not strand Explore.
  const host = String(pageHost || '').trim();
  if (host && host !== 'localhost' && host !== '127.0.0.1') {
    add(`https://${host}`);
  }
  return origins;
}

export function catalogFromWritten(recipes, options, page = 0, limit = 12, searchCatalog) {
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 12));
  const safePage = Math.max(0, Number(page) || 0);
  const result = searchCatalog(recipes, options);
  const offset = safePage * safeLimit;
  return {
    ...result,
    version: 2,
    recipes: result.recipes.slice(offset, offset + safeLimit),
    hasMore: offset + safeLimit < result.total,
    nextCursor: null,
    communityUnavailable: false,
    writtenCatalog: true,
  };
}
