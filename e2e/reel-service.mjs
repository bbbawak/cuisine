// The real reel routes, queue, ffmpeg processor, publication rules and review step, on a temporary in-memory
// database and in-memory files. Only Supabase itself is replaced; its request and response shapes are kept.
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { createDurableReelMetadataPolicy } from '../backend/durable-reel-metadata.js';
import { createReelModerationOperator } from '../backend/durable-reel-moderation.js';
import { createDurableReelPublication } from '../backend/durable-reel-publication.js';
import { createDurableReelQueue } from '../backend/durable-reel-queue.js';
import { mountDurableReelRoutes } from '../backend/durable-reel-routes.js';
import { createDurableSupabaseStorage } from '../backend/durable-reel-supabase.js';
import { processOneDurableReel } from '../backend/durable-reel-worker.js';

const backend = createRequire(new URL('../backend/index.js', import.meta.url));
const { default: express } = await import(pathToFileURL(backend.resolve('express')).href);
const bucket = 'chloe-reels-staging-browsertest';
const types = ['video/mp4', 'video/quicktime', 'video/webm'];
const program = (name) => execFileSync('which', [name], { encoding: 'utf8' }).trim();

function localFiles() {
  const files = new Map();
  const tickets = new Map();
  const save = (key, type, body) => {
    if (files.has(key)) return null;
    const file = { type, body, etag: `"${createHash('sha256').update(body).digest('hex').slice(0, 32)}"` };
    files.set(key, file);
    return file;
  };
  const fetcher = async (address, init = {}) => {
    const url = new URL(address);
    const headers = new Headers(init.headers);
    const method = init.method || 'GET';
    const path = url.pathname.replace('/storage/v1', '');
    if (path === `/bucket/${bucket}`) return Response.json({ id: bucket, public: false, file_size_limit: 6291456, allowed_mime_types: types });
    if (method === 'POST' && path.startsWith(`/object/upload/sign/${bucket}/`)) {
      const token = randomUUID();
      tickets.set(token, path.slice(`/object/upload/sign/${bucket}/`.length));
      return Response.json({ url: `${path}?token=${token}` });
    }
    if (method === 'POST' && path.startsWith(`/object/${bucket}/`)) {
      const file = save(path.slice(`/object/${bucket}/`.length), headers.get('content-type'), Buffer.from(init.body));
      return file ? new Response('{}', { status: 200, headers: { etag: file.etag } }) : new Response(null, { status: 409 });
    }
    const file = files.get(path.replace(`/object/authenticated/${bucket}/`, ''));
    if (!file) return new Response(null, { status: 404 });
    if (headers.get('if-match') && headers.get('if-match') !== file.etag) return new Response(null, { status: 412 });
    const base = { etag: file.etag, 'content-type': file.type };
    const range = /^bytes=(\d*)-(\d*)$/.exec(headers.get('range') || '');
    if (range) {
      const size = file.body.length;
      const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
      const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
      if (start > end) return new Response(null, { status: 416 });
      const part = file.body.subarray(start, end + 1);
      return new Response(method === 'HEAD' ? null : part, { status: 206, headers: { ...base, 'content-length': String(part.length), 'content-range': `bytes ${start}-${end}/${size}` } });
    }
    return new Response(method === 'HEAD' ? null : file.body, { status: 200, headers: { ...base, 'content-length': String(file.body.length) } });
  };
  // A signed address works once, for the one file it was made for.
  const receive = (key, token, type, body) => {
    if (tickets.get(token) !== key) return 403;
    tickets.delete(token);
    return save(key, type, body) ? 200 : 409;
  };
  return { fetcher, receive };
}

export function mountConfiguredDurableReels(app, { resolveRecipe, resolveCreator } = {}) {
  const files = localFiles();
  const storage = createDurableSupabaseStorage({
    fetcher: files.fetcher,
    env: { DATABASE_URL: 'postgresql://test:test@db.ebvxalfksspuclrfstmh.supabase.co/postgres', CUISINE_STAGING: '1', CUISINE_DURABLE_REEL_STORAGE: '1', CUISINE_DURABLE_REEL_BUCKET: bucket, CUISINE_DURABLE_REEL_STORAGE_SECRET: 'sb_secret_browsertest' },
  });
  let opening;
  const getDatabase = () => (opening ||= (async () => {
    const { PGlite } = await import(pathToFileURL(backend.resolve('@electric-sql/pglite')).href);
    const db = new PGlite();
    for (const name of ['20261222035900_durable_reel_media', '20261222055400_durable_reel_metadata']) {
      await db.exec(await readFile(new URL(`../supabase/migrations/${name}.sql`, import.meta.url), 'utf8'));
    }
    return db;
  })());
  const metadataPolicy = createDurableReelMetadataPolicy({ resolveRecipe, resolveCreator });
  // Processing runs after the request, one clip at a time, as it does on the live site.
  let working = null;
  const wakeWorker = async () => {
    working ||= (async () => {
      const queue = createDurableReelQueue(await getDatabase());
      const result = await processOneDurableReel({ queue, storage, ffmpeg: program('ffmpeg'), ffprobe: program('ffprobe') });
      if (!['ready', 'idle'].includes(result.status)) console.error('Test reel processing ended as', result.status);
    })().catch((error) => console.error('Test reel processing failed:', error.message)).finally(() => { working = null; });
  };
  const mounted = mountDurableReelRoutes(app, { enabled: true, getDatabase, storage, metadataPolicy, wakeWorker });
  app.locals.durableReelPosts = async (viewerId) => createDurableReelPublication({ db: await getDatabase(), storage, metadataPolicy }).listVisible({ viewerId, limit: 100 });

  // Stands in for the storage address the browser uploads to.
  app.options('/e2e-storage/*', (_req, res) => res.set({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'PUT', 'Access-Control-Allow-Headers': 'content-type' }).sendStatus(204));
  app.put('/e2e-storage/*', express.raw({ type: types, limit: 6291456 }), (req, res) => {
    const key = req.params[0].replace(`storage/v1/object/upload/sign/${bucket}/`, '');
    res.set('Access-Control-Allow-Origin', '*').sendStatus(Buffer.isBuffer(req.body) ? files.receive(key, String(req.query.token), req.get('content-type'), req.body) : 400);
  });
  // The reviewer's step: open the clip, then approve or reject it with the same code the review command uses.
  app.post('/e2e-review', async (req, res) => {
    try {
      const db = await getDatabase();
      const operator = createReelModerationOperator({ db, readClip: async (row) => {
        const { rows: [clip] } = await db.query('select rendition_key,rendition_version from cuisine_reel_media.upload where id=$1', [row.upload_id]);
        return Buffer.from(await (await storage.readRendition(clip.rendition_key, { ifMatch: clip.rendition_version })).arrayBuffer());
      } });
      const [pending] = (await operator.list()).filter((row) => row.owner_id === String(req.query.owner));
      const { receipt } = await operator.review(pending?.id);
      res.json(await operator.decide({ id: pending.id, decision: String(req.query.decision), receipt, reviewedByHuman: true }));
    } catch (error) { res.status(409).json({ error: error.message }); }
  });
  return mounted;
}
