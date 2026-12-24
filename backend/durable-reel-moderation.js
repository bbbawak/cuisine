import {createHash} from 'node:crypto';
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const MAX=6291456;
const hash=value=>createHash('sha256').update(value).digest('hex');
const pending="select id,upload_id,owner_id,rendition_version,metadata,created_at from cuisine_reel_media.publication where id=$1 and moderation='pending' and withdrawn_at is null";
const fingerprint=row=>hash(JSON.stringify([row.id,row.upload_id,row.owner_id,row.rendition_version,row.metadata]));

export function createReelModerationOperator({db,readClip,now=Date.now}={}){
 if(typeof db?.query!=='function'||typeof readClip!=='function')throw Error('Configure the restricted moderator and private preview reader.');
 const get=async id=>{if(!UUID.test(id||''))throw Error('Invalid reel ID.');return (await db.query(pending,[id])).rows[0]||null;};
 return {
  async list(limit=25){
   if(!Number.isSafeInteger(limit)||limit<1||limit>50)throw Error('Use a review batch of 1–50.');
   return (await db.query("select id,upload_id,owner_id,metadata,created_at from cuisine_reel_media.publication where moderation='pending' and withdrawn_at is null order by created_at,id limit $1",[limit])).rows;
  },
  async review(id){
   const row=await get(id);if(!row)throw Error('No pending reel with that ID.');
   const bytes=await readClip(row);
   if(!Buffer.isBuffer(bytes)||bytes.length<16||bytes.length>MAX)throw Error('Private preview could not be verified.');
   const latest=await get(id);
   if(!latest||fingerprint(row)!==fingerprint(latest))throw Error('The reel changed during review.');
   return {bytes,metadata:row.metadata,receipt:{id,version:row.rendition_version,fingerprint:fingerprint(row),clipSha256:hash(bytes),reviewedAt:now()}};
  },
  async decide({id,decision,receipt,reviewedByHuman}={}){
   if(reviewedByHuman!==true||!['approved','rejected'].includes(decision)||!receipt||receipt.id!==id||
      !/^[a-f0-9]{64}$/.test(receipt.clipSha256||'')||!Number.isSafeInteger(receipt.reviewedAt)||
      receipt.reviewedAt>now()||now()-receipt.reviewedAt>3600000)throw Error('Review the clip and explicitly confirm the decision within one hour.');
   const row=await get(id);
   if(!row||row.rendition_version!==receipt.version||fingerprint(row)!==receipt.fingerprint)throw Error('The pending reel changed; review it again.');
   const {rows}=await db.query("update cuisine_reel_media.publication set moderation=$2 where id=$1 and moderation='pending' and withdrawn_at is null and rendition_version=$3 and metadata=$4::jsonb and owner_id=$5 and upload_id=$6 returning id,moderation",[id,decision,row.rendition_version,JSON.stringify(row.metadata),row.owner_id,row.upload_id]);
   if(rows.length!==1)throw Error('The reel changed; review it again.');
   return {id:rows[0].id,status:rows[0].moderation};
  }
 };
}
