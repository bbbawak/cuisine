import { privateVideoStagingConfig } from './private-reel-staging-config.js';
import { isManagedPrivateRenditionPath, verifiedRenditionForPublication } from './private-video-rendition-policy.js';
import { strongVideoVersion } from './private-reel-staging-upload.js';

const r = 'cuisine_reel_rehearsal.private_reel_public_consent';
const uploads = 'cuisine_reel_rehearsal.private_video_upload';
const validRef = (value) => typeof value==='string' && /^[a-f0-9]{32}$/.test(value);
const bad = (status,message) => Object.assign(new Error(message),{status});
const hidden = () => bad(404,'This reel is not available for public review.');
const signedIn = (actor) => {
  if(typeof actor?.id !== 'string'||!actor.id.trim()||actor.id.length>160)throw bad(401,'Sign in to manage this reel.');
  return actor.id;
};

export const privateReelPublicConsentSchema = `
create table if not exists cuisine_reel_rehearsal.private_reel_public_consent (
  id text primary key check(id ~ '^[a-f0-9]{32}$'),
  upload_id text not null unique references cuisine_reel_rehearsal.private_video_upload(id),
  owner_id text not null,
  rendition_path text not null unique,
  rendition_version text not null,
  audience text not null check(audience='public'),
  rights_confirmed boolean not null check(rights_confirmed),
  public_visibility_confirmed boolean not null check(public_visibility_confirmed),
  status text not null default 'consent-recorded' check(status in ('consent-recorded','withdrawn')),
  created_at bigint not null,
  withdrawn_at bigint,
  check ((status='withdrawn') = (withdrawn_at is not null))
);
revoke all on cuisine_reel_rehearsal.private_reel_public_consent from public;
`;

// Disabled schema/adapter only. A consent row cannot create a Community post.
export function createPrivateReelPublicConsentStore(db,{now=Date.now}={}) {
  return {
    async record({id,ownerId,path,version}) {
      if(!validRef(id)||!isManagedPrivateRenditionPath(path)||!strongVideoVersion(version))return null;
      return db.transaction(async(tx)=>{
        // Archive uses the same ticket row lock. Recheck the exact owner, asset
        // and version in this transaction after the provider verification.
        const {rows:[clip]}=await tx.query(`select id from ${uploads}
          where owner_id=$1 and rendition_path=$2 and rendition_version=$3
          and status='ready' and archived_at is null for update`,[ownerId,path,version]);
        if(!clip)return null;
        const {rows:[registration]}=await tx.query(
          'select path from cuisine_reel_rehearsal.rendition_registration where path=$1 and owner_id=$2 for share',[path,ownerId]);
        if(!registration)return null;
        await tx.query(`insert into ${r}
          (id,upload_id,owner_id,rendition_path,rendition_version,audience,rights_confirmed,public_visibility_confirmed,created_at)
          values($1,$2,$3,$4,$5,'public',true,true,$6) on conflict do nothing`,[id,clip.id,ownerId,path,version,now()]);
        // Reusing another account's ID, the same ID for a different asset, or
        // an existing approval after withdrawal is never a success.
        const {rows:[approval]}=await tx.query(`select id,status from ${r}
          where id=$1 and upload_id=$2 and owner_id=$3 and rendition_path=$4 and rendition_version=$5`,[id,clip.id,ownerId,path,version]);
        return approval?.status==='consent-recorded' ? approval : null;
      });
    },
    async withdraw({id,ownerId}) {
      if(!validRef(id))return null;
      const {rows:[approval]}=await db.query(`update ${r}
        set status='withdrawn',withdrawn_at=coalesce(withdrawn_at,$3) where id=$1 and owner_id=$2 returning id,status`,[id,ownerId,now()]);
      return approval||null;
    },
    async readActive({id,ownerId}) {
      if(!validRef(id))return null;
      const {rows:[approval]}=await db.query(`select id,rendition_path,rendition_version from ${r}
        where id=$1 and owner_id=$2 and status='consent-recorded'`,[id,ownerId]);
      return approval ? {id:approval.id,path:approval.rendition_path,version:approval.rendition_version} : null;
    },
  };
}

// Future publisher can consume this consent only when deliberately configured
// for production with a production media ledger and private storage port.
// No routes, runtime mount, schema bootstrap, or publication are wired here.
export function createPrivateReelConsentService({env=process.env,store,ledger,ownsMedia,storage}={}) {
  const config=privateVideoStagingConfig(env);
  if(!config || env.VERCEL_ENV!=='preview'||env.CUISINE_STAGING_REEL_PLAYBACK_ENABLED!=='1'||
     !store||!ledger||!ownsMedia||!storage)return null;
  const actorIdFor = actor => {
    const id=signedIn(actor);
    if(!config.owners.includes(id)) throw hidden();
    return id;
  };
  const verify=(actorId,path)=>verifiedRenditionForPublication({actorId,path,ledger,ownsMedia,storage});
  return {
    async request(actor,input) {
      const actorId=actorIdFor(actor);
      const data=input&&typeof input==='object'&&!Array.isArray(input)?input:{};
      if(Object.keys(data).some(k=>!['approvalId','renditionPath','audience','confirmPublicVisibility','rightsConfirmed'].includes(k))||
        !validRef(data.approvalId)||!isManagedPrivateRenditionPath(data.renditionPath)||data.audience!=='public'||
        data.confirmPublicVisibility!==true||data.rightsConfirmed!==true)throw bad(400,'Confirm public visibility and video rights to continue.');
      const {approvalId,renditionPath}=data;
      const verified=await verify(actorId,renditionPath);
      if(!verified)throw hidden();
      const result=await store.record({ id:approvalId,ownerId:actorId,path:verified.path,version:verified.version });
      if(!result)throw hidden();
      return { ...result,published:false };
    },
    async withdraw(actor,id) {
      const result=await store.withdraw({id,ownerId:actorIdFor(actor)});
      if(!result)throw hidden();
      // This future consent withdrawal is not a public-post delete.
      return { ...result,published:false };
    },
    async verifyBeforePublicWrite(actor,id) {
      const actorId=actorIdFor(actor);
      const first=await store.readActive({id,ownerId:actorId});
      if(!first)return null;
      const checked=await verify(actorId,first.path);
      if(!checked || checked.version!==first.version)return null;
      const latest=await store.readActive({id,ownerId:actorId});
      if(!latest || latest.path!==checked.path || latest.version!==checked.version)return null;
      // A future real post must lock and reread this consent and the ready
      // rendition in the same durable transaction as feed publication.
      return { approvalId:id,ownerId:actorId,path:checked.path,version:checked.version,audience:'public' };
    },
  };
}
