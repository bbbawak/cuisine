import assert from 'node:assert/strict';
import {createDurableReelMetadataPolicy} from '../durable-reel-metadata.js';
import express from 'express';
import {mountDurableReelRoutes} from '../durable-reel-routes.js';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {createDurableReelQueue} from '../durable-reel-queue.js';
import {createDurableSupabaseStorage,durableReelStorageSettings} from '../durable-reel-supabase.js';
import {processOneDurableReel} from '../durable-reel-worker.js';

const env={DATABASE_URL:'postgresql://worker:fixture@db.ebvxalfksspuclrfstmh.supabase.co:5432/postgres',
  CUISINE_STAGING:'1',CUISINE_DURABLE_REEL_STORAGE:'1',CUISINE_DURABLE_REEL_BUCKET:'chloe-reels-staging-fixture1',CUISINE_DURABLE_REEL_STORAGE_SECRET:'sb_secret_fixture'};
const id='10400000-0000-4000-8000-000000000001';
const raw='raw/'+id+'.mp4';
const version=bytes=>'"'+createHash('sha256').update(bytes).digest('hex')+'"';
function provider(){
  const settings=durableReelStorageSettings(env),bucket=settings.bucket,origin=settings.origin;
  const files=new Map(),calls=[];
  const flags={public:false,wrongUrl:false,changedTag:false};
  const fetcher=async(input,init)=>{
    const url=new URL(input);assert.equal(url.origin,origin);assert.equal(init.redirect,'error');assert.equal(init.headers.apikey,'sb_secret_fixture');
    calls.push({path:url.pathname,method:init.method||'GET',headers:init.headers});
    let k;
    if(url.pathname==='/storage/v1/bucket/'+bucket)return Response.json({id:bucket,public:flags.public,file_size_limit:6291456,allowed_mime_types:['video/mp4','video/quicktime','video/webm']});
    if(url.pathname.startsWith('/storage/v1/object/upload/sign/'+bucket+'/')){
      assert.equal(init.headers['x-upsert'],'false');
      const key=url.pathname.split('/'+bucket+'/')[1];
      return Response.json({url:flags.wrongUrl?'https://other.invalid/not-the-object':'/object/upload/sign/'+bucket+'/'+key+'?token=fixture'});
    }
    if(url.pathname.startsWith('/storage/v1/object/authenticated/'+bucket+'/')){
      k=url.pathname.split('/'+bucket+'/')[1];const data=files.get(k);if(!data)return new Response(null,{status:404});
      const tag=flags.changedTag?'"wrong"':version(data);
      const match=/^bytes=(\d+)-(\d*)$/.exec(init.headers.Range||'');
      const start=match?Number(match[1]):0,end=match&&match[2]?Math.min(Number(match[2]),data.length-1):data.length-1;
      if(start>=data.length||end<start)return new Response(null,{status:416});
      const slice=data.subarray(start,end+1);
      return new Response(init.method==='HEAD'?null:slice,{status:match?206:200,headers:{etag:tag,'content-type':'video/mp4','content-length':String(slice.length),...(match?{'content-range':'bytes '+start+'-'+end+'/'+data.length}:{})}});
    }
    if(url.pathname.startsWith('/storage/v1/object/'+bucket+'/')){
      k=url.pathname.split('/'+bucket+'/')[1];assert.equal(init.method,'POST');assert.equal(init.headers['x-upsert'],'false');assert.equal(init.headers['If-None-Match'],'*');
      if(files.has(k))return new Response(null,{status:409});
      files.set(k,Buffer.from(init.body));return new Response(null,{status:201});
    }
    throw Error('unexpected request');
  };
  return {flags,calls,files,storage:createDurableSupabaseStorage({env,fetcher})};
}
function executable(name){
  for(const p of ['/usr/bin/'+name,'/opt/homebrew/bin/'+name,'/usr/local/bin/'+name]){
    if(spawnSync(p,['-version'],{stdio:'ignore'}).status===0)return p;
  }
  return null;
}
describe('Durable Supabase production adapter and worker',function(){
 this.timeout(30000);
 it('requires matching target, dedicated capped private storage, and exact signed object',async()=>{
  assert.equal(durableReelStorageSettings({...env,CUISINE_DURABLE_REEL_STORAGE:'0'}),null);
  assert.equal(durableReelStorageSettings({...env,CUISINE_DURABLE_REEL_BUCKET:'recipe-photos'}),null);
  assert.equal(durableReelStorageSettings({...env,DATABASE_URL:'postgresql://x:y@db.krmxdqohgonudtllgzfm.supabase.co/postgres'}),null);
  const {storage,flags,calls}=provider();
  flags.public=true;await assert.rejects(storage.signUpload(raw,{type:'video/mp4',bytes:96,upsert:false}));assert.equal(calls.length,1);
  flags.public=false;flags.wrongUrl=true;
  await assert.rejects(storage.signUpload(raw,{type:'video/mp4',bytes:96,upsert:false}));
  flags.wrongUrl=false;
  assert.ok((await storage.signUpload(raw,{type:'video/mp4',bytes:96,upsert:false})).includes('/'+raw+'?token='));
  await assert.rejects(storage.signUpload('raw/../bad.mp4',{type:'video/mp4',bytes:96,upsert:false}));
 });
 it('rejects a changed ETag even if the provider ignores the conditional request',async()=>{
  const {storage,files,flags}=provider();const clip=Buffer.alloc(96,1);files.set(raw,clip);flags.changedTag=true;
  await assert.rejects(storage.readSource(raw,{ifMatch:version(clip),maxBytes:clip.length}));
 });
 it('real FFmpeg + durable database + provider protocol fixture: signed upload to processed rendition',async function(){
  const ffmpeg=executable('ffmpeg'),ffprobe=executable('ffprobe');if(!ffmpeg||!ffprobe)this.skip();
  const temp=await mkdtemp(join(tmpdir(),'chloe-durable-fixture-'));const db=new PGlite();let server;
  try{
   const source=join(temp,'sample.mp4');
   const generated=spawnSync(ffmpeg,['-nostdin','-v','error','-f','lavfi','-i','color=c=orange:s=96x96:r=15','-t','1','-threads','1','-c:v','libx264','-pix_fmt','yuv420p',source],{stdio:'ignore'});
   assert.equal(generated.status,0);
   const bytes=await readFile(source);
   await db.exec(await readFile(new URL('../../supabase/migrations/20261222035900_durable_reel_media.sql',import.meta.url),'utf8'));
   await db.exec(await readFile(new URL('../../supabase/migrations/20261222055400_durable_reel_metadata.sql',import.meta.url),'utf8'));
   const {storage,files}=provider();const app=express();app.use(express.json());let wakes=0;
   app.use((req,_res,next)=>{const token=req.get('authorization');req.actor=token==='Bearer fixture-owner'?{id:'test-owner',name:'Fixture Cook',username:'fixture-cook'}:token==='Bearer fixture-other'?{id:'other-account',name:'Other Cook',username:'other-cook'}:null;next();});
   assert.equal(mountDurableReelRoutes(app,{enabled:true,getDatabase:()=>db,storage,metadataPolicy:createDurableReelMetadataPolicy({resolveRecipe:async()=>null}),wakeWorker:async()=>{wakes++;}}),true);
   server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
   const base='http://127.0.0.1:'+server.address().port+'/api/reels';
   const request=(path,actor,body)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(actor?{authorization:'Bearer fixture-'+actor}:{}),'Content-Type':'application/json'},...(body!==undefined?{body:JSON.stringify(body)}:{})});
   assert.equal((await request('/uploads',null,{type:'video/mp4',bytes:bytes.length,personId:'test-owner'})).status,401);
   assert.equal((await request('/uploads','other',{type:'video/mp4',bytes:bytes.length,personId:'test-owner'})).status,400);
   const issued=await request('/uploads','owner',{type:'video/mp4',bytes:bytes.length});
   assert.equal(issued.status,201);
   const ticket=await issued.json();
   const uploadedKey='raw/'+ticket.id+'.mp4';assert.ok(ticket.uploadUrl.includes(uploadedKey));
   files.set(uploadedKey,bytes); // synthetic browser PUT to the fixture; no external upload
   assert.equal((await request('/uploads/'+ticket.id+'/complete','other',{})).status,404);
   const completed=await request('/uploads/'+ticket.id+'/complete','owner',{});
   assert.equal(completed.status,202);assert.equal((await completed.json()).status,'queued');assert.equal(wakes,1);
   assert.equal((await request('/uploads/'+ticket.id,'other')).status,404);assert.equal(wakes,1);
   assert.equal((await (await request('/uploads/'+ticket.id,'owner')).json()).state,'queued');assert.equal(wakes,2);
   const separateWorker=createDurableReelQueue(db);
   const result=await processOneDurableReel({queue:separateWorker,storage,ffmpeg,ffprobe});
   assert.deepEqual(result,{status:'ready'});
   const {rows:[saved]}=await db.query('select state,rendition_key,rendition_version from cuisine_reel_media.upload where id=$1',[ticket.id]);
   assert.equal(saved.state,'ready');assert.ok(saved.rendition_key.startsWith('rendition/'+ticket.id+'/'));
   assert.equal(version(files.get(saved.rendition_key)),saved.rendition_version);
   assert.equal((await (await request('/uploads/'+ticket.id,'owner')).json()).state,'ready');assert.equal(wakes,2);
   assert.equal((await request('/uploads/'+ticket.id+'/preview','other')).status,404);
   const preview=await request('/uploads/'+ticket.id+'/preview','owner');assert.equal(preview.status,200);assert.deepEqual(Buffer.from(await preview.arrayBuffer()),files.get(saved.rendition_key));
   const pending=await request('/publications','owner',{uploadId:ticket.id,rightsConfirmed:true,publicVisibilityConfirmed:true,metadata:{text:'Rice dinner',meal:'dinner',cuisine:'Ghanaian',minutes:30}});
   assert.equal(pending.status,202);assert.equal((await pending.json()).status,'pending');
   assert.deepEqual((await (await request('',null)).json()).reels,[]);
   assert.equal((await db.query('select count(*)::int n from cuisine_reel_media.visible_publication')).rows[0].n,0);
   const listing=(await db.query('select id from cuisine_reel_media.publication')).rows[0].id;
   assert.equal((await request('/'+listing+'/playback','other')).status,404);
   await db.query("update cuisine_reel_media.publication set moderation='approved' where id=$1",[listing]);
   const shown=await (await request('','other')).json();
   assert.equal(shown.reels.length,1);assert.equal(shown.reels[0].id,listing);
   const read=await fetch(base+'/'+listing+'/playback',{headers:{authorization:'Bearer fixture-other',Range:'bytes=0-31'}});
   assert.equal(read.status,206);assert.deepEqual(Buffer.from(await read.arrayBuffer()),files.get(saved.rendition_key).subarray(0,32));
   const full=await request('/'+listing+'/playback','other');
   assert.equal(full.status,200);assert.deepEqual(Buffer.from(await full.arrayBuffer()),files.get(saved.rendition_key));
   const revoke=async actor=>fetch(base+'/publications/'+listing,{method:'DELETE',headers:{authorization:'Bearer fixture-'+actor}});
   assert.equal((await revoke('other')).status,404);
   assert.equal((await revoke('owner')).status,200);
   assert.deepEqual((await (await request('','other')).json()).reels,[]);
   assert.equal((await request('/'+listing+'/playback','other')).status,404);
   console.log(JSON.stringify({scenario:'synthetic durable public reel full chain',sourceBytes:bytes.length,renditionBytes:files.get(saved.rendition_key).length,issue:201,complete:202,worker:result.status,privateOther:404,consent:202,pendingOther:404,approvedViewerList:1,range:206,full:200,otherWithdraw:404,ownerWithdraw:200,withdrawnViewerList:0,withdrawnPlayback:404,provider:'in-memory Supabase protocol fixture',database:'disposable PGlite'}));
   assert.deepEqual(await processOneDurableReel({queue:separateWorker,storage,ffmpeg,ffprobe}),{status:'idle'});
  }finally{if(server)await new Promise(resolve=>server.close(resolve));await db.close();await rm(temp,{recursive:true,force:true});}
 });
});
