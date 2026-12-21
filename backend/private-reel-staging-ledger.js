// Staged migration/adapter only. No API or server startup currently initializes it.
export const privateVideoLedgerSchema = `
create schema if not exists cuisine_reel_rehearsal;
revoke all on schema cuisine_reel_rehearsal from public;
create table if not exists cuisine_reel_rehearsal.private_video_upload_owner (
  owner_id text primary key
);
create table if not exists cuisine_reel_rehearsal.private_video_upload (
  id text primary key check (id ~ '^[a-f0-9]{32}$'),
  owner_id text not null references cuisine_reel_rehearsal.private_video_upload_owner(owner_id),
  object_key text unique not null,
  content_type text not null check (content_type in ('video/mp4','video/quicktime','video/webm')),
  bytes integer not null check (bytes between 16 and 6291456),
  created_at bigint not null,
  expires_at bigint not null check (expires_at > created_at),
  status text not null default 'pending' check (status in ('pending','queued','processing','ready','failed','canceled')),
  object_version text,
  queued_at bigint,
  attempts integer not null default 0 check (attempts between 0 and 4),
  retry_at bigint not null default 0,
  lease_id text,
  lease_until bigint,
  rendition_path text,
  rendition_version text,
  failure_code text,
  archived_at bigint,
  check ((status in ('queued','processing','ready','failed')) = (object_version is not null and queued_at is not null)),
  check ((status = 'processing') = (lease_id is not null and lease_until is not null)),
  check ((status = 'ready') = (rendition_path is not null and rendition_version is not null))
);
create index if not exists private_video_upload_by_owner
  on cuisine_reel_rehearsal.private_video_upload(owner_id, created_at);
create index if not exists private_video_upload_queue
  on cuisine_reel_rehearsal.private_video_upload(retry_at, queued_at) where status = 'queued' and archived_at is null;
create index if not exists private_video_upload_expired_lease
  on cuisine_reel_rehearsal.private_video_upload(lease_until) where status = 'processing';
create table if not exists cuisine_reel_rehearsal.rendition_registration (
  path text primary key check (path ~ '^/api/media/videos/rendition-[a-f0-9]{32}-[a-f0-9]{32}[.]mp4$'),
  owner_id text not null references cuisine_reel_rehearsal.private_video_upload_owner(owner_id)
);
revoke all on cuisine_reel_rehearsal.rendition_registration from public;
revoke all on cuisine_reel_rehearsal.private_video_upload, cuisine_reel_rehearsal.private_video_upload_owner from public;
`;

const uploads = 'cuisine_reel_rehearsal.private_video_upload';
const owners = 'cuisine_reel_rehearsal.private_video_upload_owner';
const HOUR = 3600000;

export function createPrivateVideoLedger(db, { now = Date.now } = {}) {
  return {
    async reserve({ id, ownerId, key, type, bytes, expiresAt }) {
      const at = now();
      return db.transaction(async (tx) => {
        await tx.query(`insert into ${owners}(owner_id) values ($1) on conflict do nothing`, [ownerId]);
        await tx.query(`select owner_id from ${owners} where owner_id=$1 for update`, [ownerId]);
        const { rows: [counts] } = await tx.query(`select
          count(*) filter (where created_at > $2)::integer as hourly,
          count(*) filter (where archived_at is null and (status in ('queued','processing') or (status='pending' and expires_at > $3)))::integer as active
          from ${uploads} where owner_id=$1`, [ownerId, at - HOUR, at]);
        if (Number(counts.hourly) >= 12 || Number(counts.active) >= 4) return false;
        const result = await tx.query(`insert into ${uploads}
          (id,owner_id,object_key,content_type,bytes,created_at,expires_at) values ($1,$2,$3,$4,$5,$6,$7)
          on conflict do nothing returning id`, [id, ownerId, key, type, bytes, at, expiresAt]);
        return result.rows.length === 1;
      });
    },
    async cancel({ id, ownerId }) {
      await db.query(`update ${uploads} set status='canceled' where id=$1 and owner_id=$2 and status='pending'`, [id, ownerId]);
    },
    async findOwned({ id, ownerId }) {
      const { rows: [r] } = await db.query(`select * from ${uploads} where id=$1 and owner_id=$2`, [id, ownerId]);
      return r ? { id: r.id, ownerId: r.owner_id, key: r.object_key, type: r.content_type,
        bytes: r.bytes, expiresAt: Number(r.expires_at), status: r.status, archived: r.archived_at !== null } : null;
    },
    async composerSchemaReady() {
      // Fail with 503 on a legacy scoped ledger, never modify a running DB here.
      await db.query(`select archived_at,rendition_version from ${uploads} limit 0`);
      return true;
    },
    async archiveOwned({ id, ownerId }) {
      return db.transaction(async (tx) => {
        const { rows: [r] } = await tx.query(`select status,archived_at from ${uploads} where id=$1 and owner_id=$2 for update`, [id,ownerId]);
        if(!r)return 'missing';
        if(r.archived_at!==null)return 'archived';
        if(r.status==='processing')return 'processing';
        await tx.query(`update ${uploads} set archived_at=$3 where id=$1 and owner_id=$2`, [id,ownerId,now()]);
        return 'archived';
      });
    },
    async ownsRendition(path,ownerId) {
      const {rows:[row]}=await db.query(
        'select path from cuisine_reel_rehearsal.rendition_registration where path=$1 and owner_id=$2',[path,ownerId]);
      return Boolean(row);
    },
    async readyOwnedRendition({ ownerId, path, id }) {
      const { rows: [row] }=await db.query(`select id,owner_id,rendition_path,rendition_version from ${uploads}
        where owner_id=$1 and ($2::text is null or rendition_path=$2) and ($3::text is null or id=$3)
          and status='ready' and archived_at is null`, [ownerId,path||null,id||null]);
      return row ? {id:row.id,ownerId:row.owner_id,path:row.rendition_path,version:row.rendition_version}:null;
    },
    async enqueueVerified({ id, ownerId, key, bytes, type, version, now: at }) {
      return db.transaction(async (tx) => {
        const guard = `where id=$1 and owner_id=$2 and object_key=$3 and bytes=$4 and content_type=$5`;
        const fields = [id, ownerId, key, bytes, type, version];
        const changed = await tx.query(`update ${uploads} set status='queued', object_version=$6, queued_at=$7
          ${guard} and status='pending' and archived_at is null and expires_at>$7 returning id`, [...fields, at]);
        if (changed.rows.length === 1) return true;
        const found = await tx.query(`select id from ${uploads} ${guard} and status in ('queued','processing','ready','failed') and archived_at is null and object_version=$6`, fields);
        return found.rows.length === 1;
      });
    },
  };
}
