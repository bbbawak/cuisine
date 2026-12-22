import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {strongVideoVersion as strong} from './private-reel-staging-upload.js';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const rendition=/^rendition\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.mp4$/;
const statusError=(status,message)=>Object.assign(Error(message),{status});
const owner=actor=>{if(typeof actor?.id!=='string'||!actor.id.trim()||actor.id.length>160)throw statusError(401,'Sign in to manage your reels.');return actor.id;};
const notFound=()=>statusError(404,'That reel is not available.');

export function createDurableReelPublication({db,storage,newId=randomUUID}={}){
 if(typeof db?.query!=='function'||typeof db?.transaction!=='function'||typeof storage?.inspect!=='function')throw TypeError('Configure durable reel media.');
 return {
   async ownerStatus(actor,id){
     const who=owner(actor);if(!uuid.test(id))throw notFound();
     const {rows:[row]}=await db.query("select id,case when state='reserved' and expires_at<=now() then 'expired' else state end as state from cuisine_reel_media.upload where id=$1 and owner_id=$2 and archived_at is null",[id,who]);
     if(!row)throw notFound();return row;
   },
   async requestPublication(actor,input){
     const who=owner(actor);
     if(!input||Object.keys(input).some(k=>!['uploadId','rightsConfirmed','publicVisibilityConfirmed'].includes(k))||
       typeof input.uploadId!=='string'||!uuid.test(input.uploadId)||input.rightsConfirmed!==true||input.publicVisibilityConfirmed!==true)
       throw statusError(400,'Confirm your rights and public sharing before publishing.');
     const {rows:[preflight]}=await db.query("select rendition_key,rendition_version from cuisine_reel_media.upload where id=$1 and owner_id=$2 and state='ready' and archived_at is null",[input.uploadId,who]);
     if(!preflight||!rendition.test(preflight.rendition_key)||!strong(preflight.rendition_version))throw notFound();
     const actual=await storage.inspect(preflight.rendition_key,{type:'video/mp4'});
     if(actual?.type!=='video/mp4'||actual.version!==preflight.rendition_version)throw statusError(409,'This video needs to be processed again.');
     const id=newId();
     return db.transaction(async tx=>{
       const {rows:[clip]}=await tx.query("select id from cuisine_reel_media.upload where id=$1 and owner_id=$2 and state='ready' and archived_at is null and rendition_key=$3 and rendition_version=$4",[input.uploadId,who,preflight.rendition_key,preflight.rendition_version]);
       if(!clip)throw notFound();
       await tx.query("insert into cuisine_reel_media.publication(id,upload_id,owner_id,rendition_version,rights_confirmed,public_visibility_confirmed) values($1,$2,$3,$4,true,true) on conflict do nothing",[id,input.uploadId,who,preflight.rendition_version]);
       const {rows:[listing]}=await tx.query("select id,moderation as status,withdrawn_at from cuisine_reel_media.publication where upload_id=$1 and owner_id=$2 and rendition_version=$3",[input.uploadId,who,preflight.rendition_version]);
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
   async listVisible(){
     const {rows}=await db.query("select id,created_at from cuisine_reel_media.visible_publication order by created_at desc,id desc limit 20",[]);
     return rows.map(row=>({id:row.id,createdAt:row.created_at,playbackPath:'/api/reels/'+row.id+'/playback'}));
   },
   async resolvePlayback(id){
     if(typeof id!=='string'||!uuid.test(id))return null;
     const {rows:[row]}=await db.query("select rendition_key as key,rendition_version as version from cuisine_reel_media.visible_publication where id=$1",[id]);
     return row&&rendition.test(row.key)&&strong(row.version)?row:null;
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
