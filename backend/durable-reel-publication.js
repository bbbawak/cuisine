import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {strongVideoVersion as strong} from './private-reel-staging-upload.js';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const rendition=/^rendition\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.mp4$/;
const statusError=(status,message)=>Object.assign(Error(message),{status});
const owner=actor=>{if(typeof actor?.id!=='string'||!actor.id.trim()||actor.id.length>160)throw statusError(401,'Sign in to manage your reels.');return actor.id;};
const notFound=()=>statusError(404,'That reel is not available.');

export function durablePost(row){
 const m=row.metadata;return {id:row.id,authorId:row.owner_id,createdAt:row.created_at,playbackPath:'/api/reels/'+row.id+'/playback',video:{url:'/api/reels/'+row.id+'/playback'},text:m.text,authorName:m.authorName,username:m.username,recipeId:m.recipeId,recipeRevision:m.recipeRevision,recipeTitle:m.recipeTitle,meal:m.meal,meals:m.meals,cuisine:m.cuisine,minutes:m.minutes,audience:'public',kind:'meal',photos:[],friend:false,likes:0,liked:false,comments:[],durable:true};
}

export function createDurableReelPublication({db,storage,metadataPolicy,newId=randomUUID}={}){
 if(typeof db?.query!=='function'||typeof db?.transaction!=='function'||typeof storage?.inspect!=='function'||typeof metadataPolicy?.prepare!=='function'||typeof metadataPolicy?.stillVisible!=='function')throw TypeError('Configure durable reel media.');
 return {
   async ownerStatus(actor,id){
     const who=owner(actor);if(!uuid.test(id))throw notFound();
     const {rows:[row]}=await db.query("select id,case when state='reserved' and expires_at<=now() then 'expired' else state end as state from cuisine_reel_media.upload where id=$1 and owner_id=$2 and archived_at is null",[id,who]);
     if(!row)throw notFound();return row;
   },
   async requestPublication(actor,input){
     const who=owner(actor);
     if(!input||Object.keys(input).some(k=>!['uploadId','rightsConfirmed','publicVisibilityConfirmed','metadata'].includes(k))||
       typeof input.uploadId!=='string'||!uuid.test(input.uploadId)||input.rightsConfirmed!==true||input.publicVisibilityConfirmed!==true)
       throw statusError(400,'Confirm your rights and public sharing before publishing.');
     const metadata=await metadataPolicy.prepare(actor,input.metadata);
     const {rows:[preflight]}=await db.query("select rendition_key,rendition_version from cuisine_reel_media.upload where id=$1 and owner_id=$2 and state='ready' and archived_at is null",[input.uploadId,who]);
     if(!preflight||!rendition.test(preflight.rendition_key)||!strong(preflight.rendition_version))throw notFound();
     const actual=await storage.inspect(preflight.rendition_key,{type:'video/mp4'});
     if(actual?.type!=='video/mp4'||actual.version!==preflight.rendition_version)throw statusError(409,'This video needs to be processed again.');
     const id=newId();
     return db.transaction(async tx=>{
       const {rows:[clip]}=await tx.query("select id from cuisine_reel_media.upload where id=$1 and owner_id=$2 and state='ready' and archived_at is null and rendition_key=$3 and rendition_version=$4",[input.uploadId,who,preflight.rendition_key,preflight.rendition_version]);
       if(!clip)throw notFound();
       await tx.query("insert into cuisine_reel_media.publication(id,upload_id,owner_id,rendition_version,rights_confirmed,public_visibility_confirmed,metadata) values($1,$2,$3,$4,true,true,$5::jsonb) on conflict do nothing",[id,input.uploadId,who,preflight.rendition_version,JSON.stringify(metadata)]);
       const {rows:[listing]}=await tx.query("select id,moderation as status,withdrawn_at from cuisine_reel_media.publication where upload_id=$1 and owner_id=$2 and rendition_version=$3 and metadata=$4::jsonb",[input.uploadId,who,preflight.rendition_version,JSON.stringify(metadata)]);
       if(!listing||listing.withdrawn_at)throw statusError(409,'This reel is withdrawn or unavailable.');
       return {id:listing.id,status:listing.status};
     });
   },
   async withdraw(actor,id){
     const who=owner(actor);if(!uuid.test(id))throw notFound();
     const {rows:[row]}=await db.query("update cuisine_reel_media.publication set withdrawn_at=coalesce(withdrawn_at,now()) where id=$1 and owner_id=$2 returning id",[id,who]);
     if(!row)throw notFound();
     return {id:row.id,status:'withdrawn'};
   },
   async listVisible({viewerId='',limit=20}={}){
     const size=Number.isInteger(limit)?Math.max(1,Math.min(100,limit)):20;
     const {rows}=await db.query("select v.id,v.owner_id,v.created_at,v.metadata from cuisine_reel_media.visible_publication v where not exists(select 1 from cuisine_reel_media.reel_report r where r.publication_id=v.id and r.reporter_id=$1) order by v.created_at desc,v.id desc limit $2",[viewerId,size]);
     const visible=[];
     for(let start=0;start<rows.length;start+=10){
       const batch=rows.slice(start,start+10);const checks=await Promise.all(batch.map(row=>metadataPolicy.stillVisible(row.metadata,row.owner_id)));
       visible.push(...batch.filter((_row,i)=>checks[i]).map(durablePost));
     }
     return visible;
   },
   async resolveOwnedPlayback(actor,id){
     const who=owner(actor);if(typeof id!=='string'||!uuid.test(id))return null;
     const {rows:[row]}=await db.query("select rendition_key as key,rendition_version as version from cuisine_reel_media.upload where id=$1 and owner_id=$2 and state='ready' and archived_at is null",[id,who]);
     return row&&rendition.test(row.key)&&strong(row.version)?{key:row.key,version:row.version}:null;
   },
   async getVisible(id,viewerId=''){
     if(typeof id!=='string'||!uuid.test(id))return null;
     const {rows:[row]}=await db.query("select v.id,v.owner_id,v.created_at,v.metadata from cuisine_reel_media.visible_publication v where v.id=$1 and not exists(select 1 from cuisine_reel_media.reel_report r where r.publication_id=v.id and r.reporter_id=$2)",[id,viewerId]);
     return row&&await metadataPolicy.stillVisible(row.metadata,row.owner_id)?durablePost(row):null;
   },
   async report(actor,id){
     const who=owner(actor);if(!uuid.test(id))throw notFound();
     const {rows:[row]}=await db.query("select id,owner_id,metadata from cuisine_reel_media.visible_publication where id=$1",[id]);
     if(!row||!await metadataPolicy.stillVisible(row.metadata,row.owner_id))throw notFound();
     await db.query("insert into cuisine_reel_media.reel_report(publication_id,reporter_id) values($1,$2) on conflict do nothing",[id,who]);
     return {id,status:'reported'};
   },
   async ownerPublicationStatus(actor,id){
     const who=owner(actor);if(!uuid.test(id))throw notFound();
     const {rows:[row]}=await db.query("select id,case when withdrawn_at is not null then 'withdrawn' else moderation end as status from cuisine_reel_media.publication where id=$1 and owner_id=$2",[id,who]);
     if(!row)throw notFound();return row;
   },
   async resolvePlayback(id,viewerId=''){
     if(typeof id!=='string'||!uuid.test(id))return null;
     const {rows:[row]}=await db.query("select v.rendition_key as key,v.rendition_version as version,v.owner_id,v.metadata from cuisine_reel_media.visible_publication v where v.id=$1 and not exists(select 1 from cuisine_reel_media.reel_report r where r.publication_id=v.id and r.reporter_id=$2)",[id,viewerId]);
     return row&&rendition.test(row.key)&&strong(row.version)&&await metadataPolicy.stillVisible(row.metadata,row.owner_id)?{key:row.key,version:row.version}:null;
   },
 };
}

// Requires the caller's public/review mount to enforce deployment readiness.
// Re-check the consent view after provider response and before every range.
// No auth token, bucket name, raw key, or signed URL returned to viewers.
export function createDurableReelPlayback({publication,storage}={}){
 if(typeof publication?.resolvePlayback!=='function'||typeof storage?.readRendition!=='function')throw TypeError('Durable playback is not configured.');
 return async(req,res)=>{
   res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
   const deny=()=>res.status(404).json({error:'That video is not available.'});
   const id=req.params?.id;
   if(!['GET','HEAD'].includes(req.method)||typeof id!=='string'||!uuid.test(id))return deny();
   const range=req.get('range');
   if(range&&!/^bytes=(?:[0-9]{1,16}-[0-9]{0,16}|-[0-9]{1,16})$/.test(range))return res.status(416).end();
   let upstream;
   try{
     const target=await publication.resolvePlayback(id);
     if(!target)return deny();
     upstream=await storage.readRendition(target.key,{method:req.method,...(range?{range}:{}),ifMatch:target.version});
     if(!upstream)return deny();
     const current=await publication.resolvePlayback(id);
     if(current?.key!==target.key||current?.version!==target.version){await upstream.body?.cancel().catch(()=>{});return deny();}
     if(upstream.status===416)return res.status(416).end();
     if(![200,206].includes(upstream.status)||upstream.headers.get('etag')!==target.version)throw Error('Version changed');
     res.status(upstream.status);
     res.set({'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':upstream.headers.get('content-length')});
     if(upstream.status===206)res.set('Content-Range',upstream.headers.get('content-range'));
     if(req.method==='HEAD')return res.end();
     await pipeline(Readable.fromWeb(upstream.body),res);
   }catch{
     if(upstream?.body&&!upstream.body.locked)await upstream.body.cancel().catch(()=>{});
     if(res.headersSent)res.destroy();
     else res.status(503).json({error:'Video storage is temporarily unavailable.'});
   }
 };
}
