import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { databaseTarget } from './database-target.js';

const STORAGE_PROJECT = Object.freeze({
  staging: 'ebvxalfksspuclrfstmh',
  production: 'krmxdqohgonudtllgzfm',
});
const TYPES = Object.freeze({ mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' });
const objectName = /^[a-z0-9-]{8,100}\.(mp4|mov|webm)$/;
const partial = /^bytes [0-9]+-[0-9]+\/[0-9]+$/;
const unsatisfied = /^bytes \*\/[0-9]+$/;

export function privateMediaSettings(env = process.env) {
  const target = databaseTarget(env.DATABASE_URL);
  const project = STORAGE_PROJECT[target];
  const bucket = String(env.CUISINE_PRIVATE_MEDIA_BUCKET || '').trim();
  const secret = String(env.CUISINE_MEDIA_STORAGE_SECRET || '').trim();
  if (!project || (env.CUISINE_STAGING === '1' && target !== 'staging') ||
      !/^[a-z0-9][a-z0-9-]{1,61}$/.test(bucket) || bucket === 'recipe-photos' ||
      !/^(?:sb_secret_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.test(secret)) return null;
  // The storage provider is derived from the database target, never a request parameter.
  return { origin: `https://${project}.supabase.co`, bucket, secret };
}

export function createPrivateMediaStorage({ settings = privateMediaSettings(), fetcher = fetch } = {}) {
  if (!settings) return null;
  const secret = settings.secret;
  // New opaque Supabase keys go only in apikey; a legacy service-role JWT also needs Authorization.
  const auth = secret.startsWith('sb_secret_') ? { apikey: secret } : { Authorization: `Bearer ${secret}`, apikey: secret };
  let bucketCheck;
  let checkedAt = 0;
  function isPrivateBucket() {
    if (bucketCheck && Date.now() - checkedAt < 60000) return bucketCheck;
    checkedAt = Date.now();
    const bucketUrl = `${settings.origin}/storage/v1/bucket/${settings.bucket}`;
    bucketCheck = fetcher(bucketUrl, { headers: auth, redirect: 'error', signal: AbortSignal.timeout(5000) })
      .then(async (res) => {
        if (!res.ok) { await res.body?.cancel().catch(() => {}); return false; }
        const bucket = await res.json();
        return bucket.id === settings.bucket && bucket.public === false;
      }).catch(() => false);
    return bucketCheck;
  }
  return {
    async read(key, { method, range, ifMatch } = {}) {
      if (!objectName.test(key) || !['GET', 'HEAD'].includes(method)) return null;
      if (!await isPrivateBucket()) throw Error('Private media object storage not verified.');
      const headers = { ...auth };
      if (range) headers.Range = range;
      if (ifMatch) headers['If-Match'] = ifMatch;
      const resource = `${settings.origin}/storage/v1/object/authenticated/${settings.bucket}/${key}`;
      return fetcher(resource, { method, headers, redirect: 'error', signal: AbortSignal.timeout(45000) });
    },
  };
}

// Mount only behind the Community ownership/audience middleware. Keeps the Storage
// credential and URL out of the client and streams ranges instead of buffering clips.
export function privateMediaRead(storage = createPrivateMediaStorage()) {
  return async function readStorage(req, res, next) {
    if (!storage || !['GET', 'HEAD'].includes(req.method)) return next();
    const key = req.path.replace(/^\//, '');
    const deny = () => res.status(404).json({ error: 'That video is not available.' });
    res.set('Cache-Control', 'private, no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    if (!objectName.test(key)) return deny();
    const range = req.get('range');
    if (range && !/^bytes=(?:[0-9]{1,16}-[0-9]{0,16}|-[0-9]{1,16})$/.test(range)) {
      return res.status(416).end();
    }
    let upstream;
    const expectedVersion = req.privateVideoExpectedVersion;
    try { upstream = await storage.read(key, { method: req.method, range, ...(expectedVersion ? { ifMatch:expectedVersion } : {}) }); }
    catch { return res.status(503).json({ error: 'Video storage is temporarily unavailable.' }); }
    if (!upstream) return deny();
    const changedVersion = [200,206].includes(upstream.status) && upstream.headers.get('etag') !== expectedVersion;
    if (expectedVersion && (upstream.status===412 || changedVersion)) {
      await upstream.body?.cancel().catch(()=>{});
      return deny();
    }
    if (upstream.status === 416) {
      await upstream.body?.cancel().catch(() => {});
      const size = upstream.headers.get('content-range') || '';
      if (unsatisfied.test(size)) res.set('Content-Range', size);
      return res.status(416).end();
    }
    if ([401, 403, 404].includes(upstream.status)) {
      await upstream.body?.cancel().catch(() => {});
      return deny();
    }
    const contentRange = upstream.headers.get('content-range') || '';
    if (![200, 206].includes(upstream.status) || (upstream.status === 206 && !partial.test(contentRange)) ||
        (req.method === 'GET' && !upstream.body)) {
      await upstream.body?.cancel().catch(() => {});
      return res.status(503).json({ error: 'Video storage is temporarily unavailable.' });
    }
    res.status(upstream.status);
    res.set('Content-Type', TYPES[key.split('.').at(-1)]);
    if (upstream.status === 206) res.set('Content-Range', contentRange);
    if (upstream.headers.get('accept-ranges') === 'bytes' || upstream.status === 206) res.set('Accept-Ranges', 'bytes');
    const length = upstream.headers.get('content-length') || '';
    if (/^[0-9]+$/.test(length) && !upstream.headers.has('content-encoding')) res.set('Content-Length', length);
    if (req.method === 'HEAD') return res.end();
    try { await pipeline(Readable.fromWeb(upstream.body), res); }
    catch { res.destroy(); }
  };
}
