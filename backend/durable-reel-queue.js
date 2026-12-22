import { randomUUID } from 'node:crypto';

// Production database port. No runtime mount or startup is implied.
// The storage adapter must verify source length, media type and version before queueing.
const relation = 'cuisine_reel_media.upload';
const claimable = "archived_at is null and attempts < 4 and ((state='queued' and retry_at <= now()) or (state='processing' and lease_until <= now()))";
const version = value => typeof value === 'string' && value.length>0&&value.length<=200&&!/[\r\n]/.test(value)&&!/^W\//i.test(value);
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);

export function createDurableReelQueue(db) {
  if (typeof db?.query !== 'function') throw new TypeError('Durable database is required');
  async function one(sql,params) { return (await db.query(sql,params)).rows[0] || null; }
  return {
    async reserve({id,ownerId,key,type,bytes,ttlSeconds=600}) {
      if (!uuid(id)||typeof ownerId!=='string'||!ownerId.trim()||ownerId.length>160||!Number.isInteger(bytes)||
          bytes<16||bytes>6291456||!Number.isInteger(ttlSeconds)||ttlSeconds<30||ttlSeconds>600||
          typeof key!=='string'||key!==`raw/${id}.${({ 'video/mp4':'mp4','video/quicktime':'mov','video/webm':'webm' })[type] || ''}`||
          !['video/mp4','video/quicktime','video/webm'].includes(type)||typeof db.transaction!=='function')return null;
      return db.transaction(async tx=>{
        await tx.query("select pg_advisory_xact_lock(hashtextextended($1,0))",['chloe-reel-upload:'+ownerId]);
        const {rows:[count]}=await tx.query(`select count(*) filter(where created_at>now()-interval '1 hour') as hourly,
          count(*) filter(where archived_at is null and (state in ('queued','processing') or (state='reserved' and expires_at>now()))) as active
          from ${relation} where owner_id=$1`,[ownerId]);
        if(Number(count.hourly)>=12||Number(count.active)>=4)return null;
        const {rows:[row]}=await tx.query(`insert into ${relation}(id,owner_id,source_key,source_type,source_bytes,expires_at)
          values($1,$2,$3,$4,$5,now()+$6*interval '1 second') on conflict do nothing returning id,expires_at`,[id,ownerId,key,type,bytes,ttlSeconds]);
        return row||null;
      });
    },
    async findReserved({id,ownerId}) {
      if (!uuid(id)||!ownerId)return null;
      return one(`select source_key,source_type,source_bytes from ${relation}
         where id=$1 and owner_id=$2 and state='reserved' and expires_at>now() and archived_at is null`,[id,ownerId]);
    },
    async cancelReserved({id,ownerId}) {
      if (!uuid(id)||!ownerId)return null;
      return one(`update ${relation} set state='canceled'
          where id=$1 and owner_id=$2 and state='reserved' returning id`,[id,ownerId]);
    },
    async queue({id,ownerId,bytes,type,verifiedVersion}) {
      if (!uuid(id)||!ownerId||!Number.isInteger(bytes)||!version(verifiedVersion)) return null;
      return one(`update ${relation} set state='queued',source_version=$5,retry_at=now()
         where id=$1 and owner_id=$2 and source_bytes=$3 and source_type=$4 and archived_at is null
           and state='reserved' and expires_at>now() returning id,state`,[id,ownerId,bytes,type,verifiedVersion]);
    },
    async claim(leaseSeconds=120) {
      if (!Number.isInteger(leaseSeconds)||leaseSeconds<15||leaseSeconds>300) throw new RangeError('Invalid media lease duration');
      return one(`with candidate as (
         select id from ${relation} where ${claimable} order by retry_at,created_at,id for update skip locked limit 1
       ) update ${relation} u set state='processing',attempts=u.attempts+1,lease_id=$1,lease_until=now()+$2*interval '1 second'
         from candidate c where u.id=c.id returning u.id,u.source_key,u.source_type,u.source_bytes,u.source_version,u.lease_id,u.attempts`,
        [randomUUID(),leaseSeconds]);
    },
    async leaseCurrent({id,leaseId}) {
      if (!uuid(id)||!uuid(leaseId))return false;
      return !!await one(`select id from ${relation} where id=$1 and lease_id=$2 and state='processing' and lease_until>now() and archived_at is null`,[id,leaseId]);
    },
    async complete({id,leaseId,key,verifiedVersion}) {
      if (!uuid(id)||!uuid(leaseId)||!version(verifiedVersion)||key!==`rendition/${id}/${leaseId}.mp4`) return null;
      return one(`update ${relation} set state='ready',lease_id=null,lease_until=null,rendition_key=$3,rendition_version=$4
         where id=$1 and lease_id=$2 and state='processing' and lease_until>now() and archived_at is null returning id,state`,
        [id,leaseId,key,verifiedVersion]);
    },
    async fail({id,leaseId,canRetry}) {
      if (!uuid(id)||!uuid(leaseId)) return null;
      return one(`update ${relation}
         set state=case when $3 and attempts<4 then 'queued' else 'failed' end,lease_id=null,lease_until=null,
          retry_at=now()+interval '1 minute'*attempts
         where id=$1 and lease_id=$2 and state='processing' and lease_until>now() and archived_at is null returning id,state`,
        [id,leaseId,canRetry===true]);
    },
    async retireExhausted() {
      const r=await db.query(`update ${relation} set state='failed',lease_id=null,lease_until=null
          where state='processing' and lease_until<=now() and attempts>=4`,[]);
      return r.rowCount ?? r.affectedRows ?? 0;
    },
  };
}
