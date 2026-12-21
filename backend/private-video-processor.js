import { randomUUID } from 'node:crypto';
import { DIRECT_VIDEO_BYTES } from './private-video-upload.js';

const table = 'cuisine_runtime.private_video_upload';
const ATTEMPTS = 4;
const code = /^[a-f0-9]{32}$/;
const rawKey = /^raw-([a-f0-9]{32})\.(mp4|mov|webm)$/;
const failures = new Set(['source-changed', 'rendition-invalid', 'processing-failed']);
const retryMs = (n) => [30000, 120000, 600000, 1800000][Math.min(3, n - 1)];
const resultKey = (job) => `rendition-${job.id}-${job.leaseId}.mp4`;
const readable = (value) => typeof value === 'string' && value.length > 0 && value.length <= 200 && !/[\x00-\x1f\x7f]/.test(value);

export function createPrivateVideoWorkerQueue(db, {
  now = Date.now,
  leaseMs = 120000,
  createLease = () => randomUUID().replaceAll('-', ''),
  owners = null,
} = {}) {
  if (!Number.isSafeInteger(leaseMs) || leaseMs < 1000 || leaseMs > 600000) throw Error('Invalid media lease duration.');
  const guard = `id=$1 and owner_id=$2 and object_key=$3 and object_version=$4
    and status='processing' and archived_at is null and lease_id=$5 and lease_until>$6`;
  const params = (job) => [job.id, job.ownerId, job.key, job.version, job.leaseId, now()];
  return {
    async claim() {
      const id = createLease();
      if (!code.test(id)) throw Error('Invalid media lease.');
      return db.transaction(async (tx) => {
        const at = now();
        await tx.query(`with abandoned as (select id from ${table}
          where status='processing' and archived_at is null and lease_until <= $1 and attempts >= $2
            and ($3::text[] is null or owner_id=any($3::text[]))
          order by lease_until limit 25 for update skip locked)
          update ${table} u set status='failed', lease_id=null, lease_until=null, failure_code='processing-failed'
          from abandoned a where u.id=a.id`, [at, ATTEMPTS, owners]);
        const { rows: [row] } = await tx.query(`with eligible as (
          select id from ${table} where archived_at is null and attempts < $4 and
            ((status='queued' and retry_at <= $1) or (status='processing' and lease_until <= $1))
            and ($5::text[] is null or owner_id=any($5::text[]))
          order by queued_at, id limit 1 for update skip locked
        )
        update ${table} u set status='processing', attempts=attempts+1, lease_id=$2, lease_until=$3, failure_code=null
        from eligible e where u.id=e.id
        returning u.id,u.owner_id,u.object_key,u.object_version,u.content_type,u.bytes,u.attempts,u.lease_id,u.lease_until`, [at, id, at + leaseMs, ATTEMPTS, owners]);
        return row ? { id: row.id, ownerId: row.owner_id, key: row.object_key, version: row.object_version,
          type: row.content_type, bytes: row.bytes, attempts: row.attempts, leaseId: row.lease_id, leaseUntil: Number(row.lease_until) } : null;
      });
    },
    async renew(job) {
      const p = params(job);
      const r = await db.query(`update ${table} set lease_until=$7 where ${guard} returning id`, [...p, p[5] + leaseMs]);
      return r.rows.length === 1;
    },
    async fail(job, reason, terminal = false) {
      const p = params(job);
      const next = terminal || job.attempts >= ATTEMPTS ? 'failed' : 'queued';
      const r = await db.query(`update ${table} set status=$7, lease_id=null, lease_until=null, failure_code=$8, retry_at=$9
        where ${guard} and attempts=$10 returning id`, [...p, next,
        failures.has(reason) ? reason : 'processing-failed', p[5] + retryMs(job.attempts), job.attempts]);
      return r.rows.length === 1 ? next : 'lease-lost';
    },
    async finish(job, rendition) {
      if (!code.test(job.id) || !code.test(job.leaseId) || rendition?.key !== resultKey(job) ||
          !readable(rendition.version)) return false;
      const path = `/api/media/videos/${rendition.key}`;
      return db.transaction(async (tx) => {
        const p = params(job);
        const found = await tx.query(`select id from ${table} where ${guard} for update`, p);
        if (found.rows.length !== 1) return false;
        // Called with the existing DB adapter, which maps this established table into cuisine_runtime.
        const registered = await tx.query(`insert into cuisine_media_uploads(path,owner_id) values($1,$2)
          on conflict do nothing returning path`, [path, job.ownerId]);
        if (registered.rows.length !== 1) return false;
        const changed = await tx.query(`update ${table} set status='ready',lease_id=null,lease_until=null,
          rendition_path=$7,rendition_version=$8 where ${guard} returning id`, [...p, path, rendition.version]);
        if (changed.rows.length !== 1) throw Error('Media completion lost its lease.');
        return true;
      });
    },
  };
}

// Execute only under an explicitly wired worker. The injected processor must
// conditionally fetch the expected immutable source version, verify container,
// decode and duration, and upload the result to the exact attempt key with no
// overwrite. This boundary checks its report and re-reads provider metadata.
export function createPrivateVideoProcessor({ queue, storage, processor } = {}) {
  if (!queue || !storage || !processor) return null;
  return {
    async once() {
      const job = await queue.claim();
      if (!job) return { status: 'idle' };
      const stop = (reason, terminal = false) => queue.fail(job, reason, terminal).then(status => ({ status }));
      try {
        if (!code.test(job.id) || !code.test(job.leaseId) || rawKey.exec(job.key)?.[1] !== job.id ||
          !readable(job.version) || !job.ownerId || !Number.isInteger(job.bytes)) return stop('source-changed', true);
        const source = await storage.inspect(job.key, { type: job.type });
        if (!source || source.version !== job.version || source.bytes !== job.bytes || source.type !== job.type) {
          return stop('source-changed', true);
        }
        const key = resultKey(job);
        const out = await processor.render({
          source: { key: job.key, ifMatch: job.version, type: job.type, bytes: job.bytes },
          destination: { key, contentType: 'video/mp4', upsert: false },
          renew: () => queue.renew(job),
        });
        if (out?.key !== key || out?.sourceVersion !== job.version || out?.sourceValidated !== true ||
            !Number.isFinite(out.duration) || out.duration < 0.4 || out.duration > 180 ||
            !Number.isSafeInteger(out.bytes) || out.bytes < 16 || out.bytes > DIRECT_VIDEO_BYTES ||
            !readable(out.version) || out.type !== 'video/mp4') return stop('rendition-invalid', true);
        const actual = await storage.inspect(key, { type: 'video/mp4' });
        if (!actual || actual.bytes !== out.bytes || actual.type !== out.type || actual.version !== out.version) {
          return stop('rendition-invalid', true);
        }
        return { status: await queue.finish(job, { key, version: out.version }) ? 'ready' : 'lease-lost' };
      } catch {
        return stop('processing-failed');
      }
    },
  };
}
