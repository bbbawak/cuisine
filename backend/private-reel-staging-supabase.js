import { privateMediaSettings } from './private-reel-staging-storage.js';
import { DIRECT_VIDEO_BYTES, strongVideoVersion as strong } from './private-reel-staging-upload.js';

const raw = /^raw-[a-f0-9]{32}\.(mp4|mov|webm)$/;
const rendition = /^rendition-[a-f0-9]{32}-[a-f0-9]{32}\.mp4$/;
const TYPES = Object.freeze({ mp4:'video/mp4', mov:'video/quicktime', webm:'video/webm' });
const ACCEPTED = Object.values(TYPES);
const unavailable = () => new Error('Private video storage could not confirm the requested object.');
const validBytes = (n) => Number.isSafeInteger(n) && n >= 16 && n <= DIRECT_VIDEO_BYTES;

function disallowTransferTransform(res) {
  const enc = res.headers.get('content-encoding');
  if (enc && enc.toLowerCase() !== 'identity') throw unavailable();
}

function metadata(res, type) {
  disallowTransferTransform(res);
  const size = res.headers.get('content-length') || '';
  const actual = (res.headers.get('content-type') || '').trim().toLowerCase();
  const version = res.headers.get('etag');
  if (!/^[0-9]{1,8}$/.test(size) || !validBytes(Number(size)) || actual !== type || !strong(version)) throw unavailable();
  return { bytes:Number(size), type, version };
}

function bound(signal, action) {
  if (signal.aborted) return Promise.reject(unavailable());
  return new Promise((resolve,reject)=>{
    const abort=()=>reject(unavailable());
    signal.addEventListener('abort',abort,{once:true});
    Promise.resolve().then(action).then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
  });
}

function discard(response) {
  if (response?.body && !response.body.locked) void response.body.cancel().catch(()=>{});
}

async function readSmallJSON(response, signal) {
  const reader = response.body?.getReader();
  if (!reader) throw unavailable();
  let bytes = 0;
  const parts = [];
  try {
    while (true) {
      const { done, value } = await bound(signal,()=>reader.read());
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 32 * 1024) throw unavailable();
      parts.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(parts).toString('utf8'));
  } catch { throw unavailable(); }
  finally { void reader.cancel().catch(()=>{}); }
}

async function verifyStoredBytes(response, expected, signal) {
  const reader = response.body?.getReader();
  if (!reader) throw unavailable();
  let offset = 0;
  try {
    while (true) {
      const { value, done } = await bound(signal,()=>reader.read());
      if (done) break;
      const end = offset + value.byteLength;
      if (end > expected.byteLength ||
          !Buffer.from(value.buffer,value.byteOffset,value.byteLength).equals(expected.subarray(offset,end))) throw unavailable();
      offset = end;
    }
    if (offset !== expected.length) throw unavailable();
  } finally { void reader.cancel().catch(()=>{}); }
}

// Optional, intentionally unwired port. Identity/project come from pinned backend
// configuration and object keys come from the upload ledger/worker, never a URL
// or credentials supplied by a browser.
export function createSupabasePrivateVideoWorkerStorage({ env = process.env, fetcher = fetch } = {}) {
  const settings = privateMediaSettings(env);
  if (!settings || env.CUISINE_STAGING!=='1' || env.VERCEL_ENV!=='preview' || env.VERCEL || !/^chloe-stage-clip-[a-f0-9]{12}$/.test(settings.bucket) || settings.origin!=='https://ebvxalfksspuclrfstmh.supabase.co') return null;
  const { origin,bucket,secret } = settings;
  const headers = secret.startsWith('sb_secret_') ? { apikey:secret } : { apikey:secret, Authorization:`Bearer ${secret}` };
  const base = `${origin}/storage/v1`;
  const operation = (caller,ms) => caller ? AbortSignal.any([caller,AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms);
  const objectUrl = (key) => `${base}/object/authenticated/${bucket}/${key}`;

  async function request(url, signal, init = {}) {
    let pending;
    try {
      return await bound(signal,()=>{
        pending=Promise.resolve(fetcher(url,{...init,redirect:'error',signal,
          headers:{ ...headers, 'Accept-Encoding':'identity', ...init.headers }}));
        return pending;
      });
    } catch {
      if (pending) void pending.then(discard,()=>{});
      throw unavailable();
    }
  }

  async function checkBucket(type, signal, bytes = 0) {
    const verified = await request(`${base}/bucket/${bucket}`,signal);
    if (verified.status !== 200) { discard(verified); throw unavailable(); }
    const info = await readSmallJSON(verified,signal);
    if (info?.id !== bucket || info.public !== false || !validBytes(Number(info.file_size_limit)) ||
        info.file_size_limit < bytes || !Array.isArray(info.allowed_mime_types) ||
        !info.allowed_mime_types.includes(type) || !info.allowed_mime_types.every(t=>ACCEPTED.includes(t))) throw unavailable();
  }

  async function head(key,type,signal,tag) {
    const response=await request(objectUrl(key),signal,{method:'HEAD',headers:tag?{'If-Match':tag}:{}});
    try {
      if (response.status===404) return null;
      if (response.status!==200) throw unavailable();
      const result=metadata(response,type);
      if(tag&&result.version!==tag)throw unavailable();
      return result;
    } finally { discard(response); }
  }

  async function get(key, type, bytes, tag, signal) {
    const response=await request(objectUrl(key),signal,{method:'GET',headers:{'If-Match':tag}});
    try {
      if (response.status!==200 || !response.body) throw unavailable();
      const result=metadata(response,type);
      if(result.version!==tag || result.bytes!==bytes)throw unavailable();
      return { ...result, body:response.body };
    } catch { discard(response); throw unavailable(); }
  }

  return {
    async inspect(key,{type,signal:caller}={}) {
      const known = raw.exec(key) || rendition.test(key);
      const expected = known&&TYPES[String(key).split('.').at(-1)];
      if(!expected || type!==expected)throw unavailable();
      const signal=operation(caller,15000);
      await checkBucket(expected,signal);
      return head(key,expected,signal);
    },
    async readSource(key,{ifMatch,maxBytes,signal:caller}={}) {
      const match=raw.exec(key);
      if(!match||!strong(ifMatch)||!validBytes(maxBytes))throw unavailable();
      const type=TYPES[match[1]];
      const signal=operation(caller,45000);
      await checkBucket(type,signal,maxBytes);
      // No body is returned until the provider confirms the exact strong ETag
      // and expected byte count, even if a server ignored the request header.
      return get(key,type,maxBytes,ifMatch,signal);
    },
    async putRendition(key,{content,contentType,ifNoneMatch,signal:caller}={}) {
      if(!rendition.test(key)||!Buffer.isBuffer(content)||!validBytes(content.length)||
        contentType!=='video/mp4'||ifNoneMatch!=='*')throw unavailable();
      const signal=operation(caller,45000);
      await checkBucket(contentType,signal,content.length);
      const created=await request(`${base}/object/${bucket}/${key}`,signal,{
        method:'POST',headers:{'Content-Type':contentType,'Content-Length':String(content.length),'x-upsert':'false','If-None-Match':'*'},body:content,
      });
      const responseVersion=created.headers.get('etag');
      discard(created);
      // Storage's create-only semantics are the x-upsert:false contract; public
      // objects, unauthorized calls, duplicate paths and ambiguous writes fail.
      if(![200,201].includes(created.status)||(responseVersion!==null&&!strong(responseVersion)))throw unavailable();
      const saved=await head(key,contentType,signal,responseVersion);
      if(!saved||saved.bytes!==content.length)throw unavailable();
      const read=await get(key,contentType,content.length,saved.version,signal);
      // Some upload responses provide object metadata but no version. Either
      // way, require a versioned byte-for-byte readback before registration.
      await verifyStoredBytes(read,content,signal);
      return { version:saved.version };
    },
  };
}
