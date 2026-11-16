async function gateToken(password) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`cuisine-staging:${password}`));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// This gate runs only when a staging password is configured. Production does not set that variable, so it passes through.
export default async function middleware(request) {
  const password = process.env.CUISINE_STAGING_PASSWORD || '';
  if (!password) return;
  const url = new URL(request.url);
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  const expected = await gateToken(password);
  if (url.pathname === '/api/staging-gate' && request.method === 'POST') {
    const form = await request.formData();
    if (String(form.get('password') || '') !== password) {
      return new Response('That staging password is not right.', { status: 401, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
    }
    return new Response(null, { status: 302, headers: { location: '/', 'set-cookie': `cuisine_staging=${expected}; HttpOnly; Path=/; SameSite=Lax; Max-Age=43200${secure}`, 'cache-control': 'no-store' } });
  }
  const cookie = request.headers.get('cookie') || '';
  if (cookie.split(';').some((part) => part.trim() === `cuisine_staging=${expected}`)) return;
  if (url.pathname.startsWith('/api/')) {
    return new Response(JSON.stringify({ error: 'Staging sign-in required.' }), { status: 401, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }
  const page = `<!doctype html><html><head><meta charset="utf-8"><title>Cuisine staging</title></head><body><main><h1>Cuisine staging</h1><p>This site is not the public app. Enter the staging password to continue.</p><form method="post" action="/api/staging-gate"><label>Password <input name="password" type="password" autocomplete="current-password" required></label><button type="submit">Continue</button></form></main></body></html>`;
  return new Response(page, { status: 401, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
