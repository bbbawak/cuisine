import assert from 'node:assert/strict';
import express from 'express';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createDurableReelPublication,createDurableReelPlayback} from '../durable-reel-publication.js';
import {createDurableSupabaseStorage} from '../durable-reel-supabase.js';
const clip='10400000-0000-4000-8000-000000000001',listing='20400000-0000-4000-8000-000000000002',lease='30400000-0000-4000-8000-000000000003',owner={id:'synthetic-owner'};
const key='rendition/'+clip+'/'+lease+'.mp4',version='"fixture-v1"',data=Buffer.alloc(96,7);
const env={DATABASE_URL:'postgresql://worker:fixture@db.ebvxalfksspuclrfstmh.supabase.co/postgres',CUISINE_STAGING:'1',CUISINE_DURABLE_REEL_STORAGE:'1',CUISINE_DURABLE_REEL_BUCKET:'chloe-reels-staging-fixture1',CUISINE_DURABLE_REEL_STORAGE_SECRET:'sb_secret_fixture'};
function fixture(){
 const flags={afterResponse:null,changed:false};
 const storage=createDurableSupabaseStorage({env,fetcher:async(input,init)=>{
   assert.equal(new URL(input).origin,'https://ebvxalfksspuclrfstmh.supabase.co');
   if(input.endsWith('/bucket/'+env.CUISINE_DURABLE_REEL_BUCKET))return Response.json({id:env.CUISINE_DURABLE_REEL_BUCKET,public:false,file_size_limit:6291456,allowed_mime_types:['video/mp4']});
   assert.ok(input.endsWith('/'+key));
   const range=init.headers.Range;const body=range?data.subarray(0,16):data;
   const res=new Response(init.method==='HEAD'?null:body,{status:range?206:200,headers:{etag:flags.changed?'"changed"':version,'content-length':String(body.length),'content-type':'video/mp4',...(range?{'content-range':'bytes 0-15/96'}:{})}});
   if(init.method==='GET'&&flags.afterResponse)await flags.afterResponse();
   return res;
 }});
 return {storage,flags};
}
describe('Durable publication and private range delivery',function(){
 this.timeout(30000);
 let db,server;
 afterEach(async()=>{if(server){await new Promise(resolve=>server.close(resolve));server=null;}if(db){await db.close();db=null;}});
 it('rejects unconfirmed rights, requires approval, permits a verified range, withdraws public visibility',async()=>{
   db=new PGlite();await db.exec(await readFile(new URL('../../supabase/migrations/20261222035900_durable_reel_media.sql',import.meta.url),'utf8'));
   await db.query("insert into cuisine_reel_media.upload(id,owner_id,source_key,source_type,source_bytes,expires_at,source_version,state,rendition_key,rendition_version) values($1,$2,$3,'video/mp4',96,now()+interval '10 minutes','source','ready',$4,$5)",[clip,owner.id,'raw/'+clip+'.mp4',key,version]);
   const {storage,flags}=fixture();
   const publication=createDurableReelPublication({db,storage,newId:()=>listing});
   const input={uploadId:clip,rightsConfirmed:true,publicVisibilityConfirmed:true};
   await assert.rejects(publication.requestPublication(owner,{...input,rightsConfirmed:false}),{status:400});
   await assert.rejects(publication.requestPublication({id:'other'},input),{status:404});
   assert.deepEqual(await publication.requestPublication(owner,input),{id:listing,status:'pending'});
   assert.deepEqual(await publication.requestPublication(owner,input),{id:listing,status:'pending'});
   assert.deepEqual(await publication.listVisible(),[]);
   const app=express();const playback=createDurableReelPlayback({publication,storage});app.get('/api/reels/:id/playback',playback);
   server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
   const url='http://127.0.0.1:'+server.address().port+'/api/reels/'+listing+'/playback';
   assert.equal((await fetch(url)).status,404);
   // Independent moderator fixture: the owner-facing API cannot approve.
   await db.query("update cuisine_reel_media.publication set moderation='approved' where id=$1",[listing]);
   const list=await publication.listVisible();assert.equal(list.length,1);assert.ok(!JSON.stringify(list).includes(key));
   const response=await fetch(url,{headers:{Range:'bytes=0-15'}});
   assert.equal(response.status,206);assert.equal(response.headers.get('content-range'),'bytes 0-15/96');
   assert.deepEqual(Buffer.from(await response.arrayBuffer()),data.subarray(0,16));
   assert.equal((await fetch(url,{method:'HEAD'})).status,200);
   flags.changed=true;assert.equal((await fetch(url)).status,503);flags.changed=false;
   await assert.rejects(publication.withdraw({id:'other'},listing),{status:404});
   flags.afterResponse=()=>publication.withdraw(owner,listing);
   assert.equal((await fetch(url,{headers:{Range:'bytes=0-15'}})).status,404);
   assert.equal((await fetch(url)).status,404);assert.deepEqual(await publication.listVisible(),[]);
   await assert.rejects(publication.requestPublication(owner,input),{status:409});
 });
});
