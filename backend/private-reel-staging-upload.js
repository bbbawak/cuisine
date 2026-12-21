import { randomUUID } from 'node:crypto';
import { privateMediaSettings } from './private-reel-staging-storage.js';

export const DIRECT_VIDEO_BYTES = 6 * 1024 * 1024;
export const UPLOAD_TICKET_TTL_MS = 15 * 60 * 1000;
// If-Match requires a quoted strong entity tag, not an assumed version.
export const strongVideoVersion = (tag) => typeof tag === 'string' && /^"[\x21\x23-\x7e]{1,180}"$/.test(tag);
const TYPES = Object.freeze({ 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' });
const issue = (status, message) => Object.assign(new Error(message), { status });
const missing = () => issue(404, 'That upload is not available.');
const unavailable = () => issue(503, 'Private video uploads are unavailable.');
const ticketId = /^[a-f0-9]{32}$/;
const privateName = /^raw-[a-f0-9]{32}\.(mp4|mov|webm)$/;
const renditionName = /^rendition-[a-f0-9]{32}-[a-f0-9]{32}\.mp4$/;
const actorId = (actor) => {
  // Only a server-verified req.actor belongs here, never a value from req.body.
  if (typeof actor?.id !== 'string' || !actor.id.trim() || actor.id.length > 160) {
    throw issue(401, 'Sign in to upload a video.');
  }
  return actor.id;
};

export function supabaseDirectVideoStorage({ settings = privateMediaSettings(), fetcher = fetch } = {}) {
  if (!settings) return null;
  const { origin, bucket, secret } = settings;
  const auth = secret.startsWith('sb_secret_') ? { apikey: secret } : { apikey: secret, Authorization: `Bearer ${secret}` };
  const base = `${origin}/storage/v1`;
  const signedPath = (key) => `/object/upload/sign/${bucket}/${key}`;
  const call = async (url, init = {}) => {
    try {
      return await fetcher(url, { ...init, headers: { ...auth, ...init.headers }, redirect: 'error', signal: AbortSignal.timeout(8000) });
    } catch { throw unavailable(); }
  };
  async function privateCappedBucket(contentType) {
    const r = await call(`${base}/bucket/${bucket}`);
    if (!r.ok) { await r.body?.cancel().catch(() => {}); throw unavailable(); }
    const data = await r.json().catch(() => null);
    // This limit is enforced by Storage even when a signed URL holder ignores
    // the application’s declared byte count. Require a dedicated capped bucket.
    return data?.id === bucket && data.public === false && Number.isSafeInteger(Number(data.file_size_limit)) &&
      data.file_size_limit > 0 && data.file_size_limit <= DIRECT_VIDEO_BYTES &&
      Array.isArray(data.allowed_mime_types) && data.allowed_mime_types.includes(contentType) &&
      data.allowed_mime_types.every((type) => Object.hasOwn(TYPES, type)) ? data.file_size_limit : 0;
  }
  return {
    async sign(key, { type, bytes }) {
      if (!privateName.test(key)) throw unavailable();
      const cap = await privateCappedBucket(type);
      if (cap === 0 || bytes > cap) throw unavailable();
      const path = signedPath(key);
      const r = await call(base + path, { method: 'POST', headers: { 'x-upsert': 'false', 'Content-Type': 'application/json' }, body: '{}' });
      if (!r.ok) { await r.body?.cancel().catch(() => {}); throw unavailable(); }
      const payload = await r.json().catch(() => null);
      let url;
      try {
        const value = payload?.url;
        if (typeof value !== 'string') throw Error();
        url = new URL(value.startsWith('/object/') ? base + value : value, origin);
      } catch { throw unavailable(); }
      if (url.origin !== origin || url.pathname !== '/storage/v1' + path || url.username || url.password ||
          url.hash || Array.from(url.searchParams.keys()).join(',') !== 'token' || !url.searchParams.get('token')) throw unavailable();
      return url.toString();
    },
    async putRaw(key,{type,body}) {
      if(!privateName.test(key)||!Buffer.isBuffer(body)||body.length<16||body.length>await privateCappedBucket(type))throw unavailable();
      const result=await call(base+'/object/'+bucket+'/'+key,{method:'POST',headers:{
        'Content-Type':type,'Cache-Control':'no-cache','x-upsert':'false',
      },body});
      await result.body?.cancel().catch(()=>{});
      if(!result.ok)throw unavailable();
    },
    async inspect(key, { type } = {}) {
      if ((!privateName.test(key) && !renditionName.test(key)) || !(await privateCappedBucket(type))) throw unavailable();
      const r = await call(`${base}/object/authenticated/${bucket}/${key}`, { method: 'HEAD' });
      if ([400, 404].includes(r.status)) return null;
      if (r.status !== 200) throw unavailable();
      const length = r.headers.get('content-length') || '';
      const encoding = r.headers.get('content-encoding');
      if (!/^[0-9]{1,8}$/.test(length) || (encoding && encoding !== 'identity')) return null;
      return { bytes: Number(length), type: r.headers.get('content-type')?.toLowerCase(), version: r.headers.get('etag') || '' };
    },
  };
}

export function createDirectVideoUploads({ ledger, storage, now = Date.now, createId = () => randomUUID().replaceAll('-', '') } = {}) {
  if (!ledger || !storage) return null;
  return {
    async issue(actor, input = {}) {
      const ownerId = actorId(actor);
      const { bytes, type } = input;
      if (!Number.isSafeInteger(bytes) || bytes < 16 || bytes > DIRECT_VIDEO_BYTES ||
          typeof type !== 'string' || !Object.hasOwn(TYPES, type)) {
        throw issue(400, 'Choose an MP4, MOV, or WebM video up to 6 MB.');
      }
      const id = createId();
      if (!ticketId.test(id)) throw unavailable();
      const key = `raw-${id}.${TYPES[type]}`;
      const expiresAt = now() + UPLOAD_TICKET_TTL_MS;
      // A durable owner-scoped reservation must happen before signing.
      if (!await ledger.reserve({ id, ownerId, key, type, bytes, expiresAt })) {
        throw issue(429, 'Finish existing uploads before starting another.');
      }
      try {
        const uploadUrl = await storage.sign(key, { type, bytes });
        return { id, uploadUrl, method: 'PUT', contentType: type, expiresAt };
      } catch { await ledger.cancel({ id, ownerId }).catch(() => {}); throw unavailable(); }
    },
    async complete(actor, id) {
      const ownerId = actorId(actor);
      if (typeof id !== 'string' || !ticketId.test(id)) throw missing();
      const row = await ledger.findOwned({ id, ownerId });
      if (!row || row.archived || row.ownerId !== ownerId || row.id !== id) throw missing();
      if (['queued', 'processing', 'ready', 'failed'].includes(row.status)) return { id, status: row.status };
      if (row.status !== 'pending' || now() >= row.expiresAt) throw missing();
      const object = await storage.inspect(row.key, { type: row.type });
      if (!object || object.bytes !== row.bytes || object.type !== row.type ||
          !strongVideoVersion(object.version)) {
        throw issue(409, 'The uploaded file does not match this ticket.');
      }
      // Atomic compare-and-transition; one queue job per ticket. Head metadata
      // is not proof of media format. A worker must verify bytes, decode the
      // content, and store a separate accepted rendition before publication.
      if (!await ledger.enqueueVerified({ id, ownerId, key: row.key, bytes: row.bytes, type: row.type, version: object.version, now: now() })) throw missing();
      return { id, status: 'queued' };
    },
  };
}
