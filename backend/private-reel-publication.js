// Isolated store for staging rehearsal. Intentionally not mounted in feed,
// playback, boot or any runtime. No storage URLs are exposed to viewers.
const schema = 'cuisine_reel_rehearsal';
const approval = schema + '.private_reel_public_consent';
const clip = schema + '.private_video_upload';
const listing = schema + '.private_reel_publication';
const visible = schema + '.visible_private_reel_publication';
const valid = id => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);

// Keep the legacy JSON feed unchanged. Its writer cannot participate in a
// PostgreSQL transaction, and its public flag must never grant storage access.
export const privateReelPublicationSchema = `
create table ${listing} (
  id text primary key check (id ~ '^[a-f0-9]{32}$'),
  approval_id text not null unique references ${approval}(id),
  created_at bigint not null
);
create view ${visible} as
select p.id, c.owner_id, p.created_at, v.rendition_path, v.rendition_version
from ${listing} p
join ${approval} c on c.id=p.approval_id
join ${clip} v on v.id=c.upload_id and v.owner_id=c.owner_id
  and v.rendition_path=c.rendition_path and v.rendition_version=c.rendition_version
join cuisine_reel_rehearsal.rendition_registration m on m.path=v.rendition_path and m.owner_id=v.owner_id
where c.status='consent-recorded' and c.audience='public'
  and c.rights_confirmed and c.public_visibility_confirmed
  and v.status='ready' and v.archived_at is null;
revoke all on ${listing}, ${visible} from public;
`;

export function createPrivateReelPublicationStore(db, { verifyBeforePublicWrite, now=Date.now }={}) {
  if (typeof verifyBeforePublicWrite !== 'function') throw new TypeError('Verified publication preflight is required');
  return {
    async publish(actor, { id, approvalId }={}) {
      if (!actor?.id || !valid(id) || !valid(approvalId)) return null;
      const proof = await verifyBeforePublicWrite(actor, approvalId);
      if (!proof || proof.ownerId!==actor.id || proof.approvalId!==approvalId || proof.audience!=='public') return null;
      return db.transaction(async tx => {
        // Match the consent writer's lock order: ticket, media, then consent.
        // Independent archive and withdrawal writers lock these same rows.
        const {rows:[ticket]} = await tx.query(`select v.id from ${clip} v
          join ${approval} c on c.upload_id=v.id
          where c.id=$1 and v.owner_id=$2 and v.rendition_path=$3 and v.rendition_version=$4
          and v.status='ready' and v.archived_at is null for update of v`,
          [approvalId,actor.id,proof.path,proof.version]);
        if (!ticket) return null;
        const {rows:[registered]} = await tx.query('select path from cuisine_reel_rehearsal.rendition_registration where path=$1 and owner_id=$2 for share',[proof.path,actor.id]);
        if (!registered) return null;
        const {rows:[live]} = await tx.query(`select id from ${approval} where id=$1 and owner_id=$2 and upload_id=$3
          and rendition_path=$4 and rendition_version=$5 and audience='public' and rights_confirmed
          and public_visibility_confirmed and status='consent-recorded' for update`,
          [approvalId,actor.id,ticket.id,proof.path,proof.version]);
        if (!live) return null;
        await tx.query(`insert into ${listing}(id,approval_id,created_at) values($1,$2,$3) on conflict do nothing`,[id,approvalId,now()]);
        const {rows:[result]} = await tx.query(`select id from ${listing} where id=$1 and approval_id=$2`,[id,approvalId]);
        return result || null;
      });
    },
    // Internal only: do not serialize the returned object to a viewer.
    async resolvePlayback(id) {
      if (!valid(id)) return null;
      const {rows:[result]} = await db.query(`select rendition_path as path,rendition_version as version from ${visible} where id=$1`,[id]);
      return result || null;
    },
    async getVisible(id) {
      if (!valid(id)) return null;
      const { rows:[result] } = await db.query(`select id,created_at from ${visible} where id=$1`,[id]);
      return result || null;
    },
  };
}
