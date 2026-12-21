import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { PGlite } from '@electric-sql/pglite';
import { mountStagingReels } from '../private-reel-staging-routes.js';
import { privateVideoLedgerSchema } from '../private-reel-staging-ledger.js';
import { privateReelPublicConsentSchema } from '../private-reel-public-consent.js';
import { privateReelPublicationSchema } from '../private-reel-publication.js';

describe('mounted staging reel rehearsal',function(){
  it('publishes a rehearsal listing, plays it for a second synthetic account, and revokes it',async()=>{
    const env={CUISINE_STAGING:'1',VERCEL_ENV:'preview',CUISINE_STAGING_VIDEO_ENABLED:'1',
      CUISINE_STAGING_REEL_PLAYBACK_ENABLED:'1',CUISINE_STAGING_VIDEO_ACCOUNTS:'owner,viewer',
      DATABASE_URL:'postgres://fixture@db.ebvxalfksspuclrfstmh.supabase.co/postgres',
      CUISINE_PRIVATE_MEDIA_BUCKET:'fixture-private',CUISINE_MEDIA_STORAGE_SECRET:'sb_secret_fixture'};
    const app=express(),db=new PGlite();
    const id='a'.repeat(32),approvalId='b'.repeat(32),version='"ready"';
    const renditionPath='/api/media/videos/rendition-'+id+'-'+approvalId+'.mp4';
    await db.exec(privateVideoLedgerSchema);
    await db.exec('create schema cuisine_runtime; create table cuisine_runtime.private_video_upload(id text primary key); create table cuisine_runtime.cuisine_media_uploads(path text primary key,owner_id text not null);');
    await db.exec(privateReelPublicConsentSchema+privateReelPublicationSchema);
    await db.query('insert into cuisine_reel_rehearsal.private_video_upload_owner values($1)',['owner']);
    await db.query(`insert into cuisine_reel_rehearsal.private_video_upload
      (id,owner_id,object_key,content_type,bytes,created_at,expires_at,status,object_version,queued_at,rendition_path,rendition_version)
      values($1,'owner',$2,'video/mp4',32,1,1000,'ready','"input"',2,$3,$4)`,[id,'raw-'+id+'.mp4',renditionPath,version]);
    await db.query('insert into cuisine_runtime.cuisine_media_uploads values($1,$2)',[renditionPath,'owner']);
    let calls=0;
    const storage={read: async(key,{ifMatch})=>{
      calls++;assert.equal(ifMatch,version);assert.equal(key,renditionPath.split('/').at(-1));
      return new Response('abc',{status:206,headers:{etag:version,'content-range':'bytes 0-2/32',location:'https://provider.invalid/private'}});
    }};
    const metadata={inspect:async()=>({type:'video/mp4',version,bytes:32})};
    const options={getDatabase:()=>db,storage,metadata};
    for(const changes of [{VERCEL_ENV:'production'},{DATABASE_URL:'postgres://fixture@db.krmxdqohgonudtllgzfm.supabase.co/postgres'},{CUISINE_STAGING_REEL_PLAYBACK_ENABLED:'0'}]){
      assert.equal(mountStagingReels(app,{...options,env:{...env,...changes}}),false);
    }
    app.use(express.json(),(req,res,next)=>{req.actor={id:req.get('x-synthetic-fixture')};
      if(req.body) req.body.personId=req.actor.id;
      next();
    });
    assert.equal(mountStagingReels(app,{...options,env}),true);
    const server=app.listen(0,'127.0.0.1');await once(server,'listening');
    const request=(actor,path='',method='GET',body)=>fetch('http://127.0.0.1:'+server.address().port+'/api/staging/reels'+path,
      {method,headers:{'x-synthetic-fixture':actor,'content-type':'application/json',range:'bytes=0-2'},body:body&&JSON.stringify(body)});
    const input={approvalId,renditionPath,audience:'public',rightsConfirmed:true,confirmPublicVisibility:true};
    try {
      assert.equal((await request('viewer','/'+approvalId)).status,404);
      assert.equal((await request('owner','','POST',{...input,rightsConfirmed:false})).status,400);
      assert.equal((await request('viewer','','POST',input)).status,404);
      assert.equal((await request('owner','','POST',input)).status,404);
      await db.query('insert into cuisine_reel_rehearsal.rendition_registration values($1,$2)',[renditionPath,'owner']);
      assert.equal((await request('owner','','POST',input)).status,200);
      const listing=await (await request('viewer','/'+approvalId)).json();
      assert.deepEqual(listing,{id:approvalId,stagingOnly:true,playbackPath:'/api/staging/reels/'+approvalId+'/playback'});
      assert.equal((await request('unknown','/'+approvalId+'/playback')).status,404);
      const played=await request('viewer','/'+approvalId+'/playback');
      assert.equal(played.status,206);assert.equal(await played.text(),'abc');
      assert.equal(played.headers.get('location'),null);assert.equal(played.headers.get('cache-control'),'private, no-store');
      assert.equal((await request('viewer','/'+approvalId,'DELETE')).status,404);
      assert.equal((await request('owner','/'+approvalId,'DELETE')).status,204);
      assert.equal((await request('viewer','/'+approvalId)).status,404);
      assert.equal((await request('viewer','/'+approvalId+'/playback')).status,404);
      assert.equal(calls,1);
      assert.deepEqual((await db.query('select * from cuisine_runtime.private_video_upload')).rows,[]);
      assert.deepEqual((await db.query('select * from cuisine_runtime.cuisine_media_uploads')).rows,[{path:renditionPath,owner_id:'owner'}]);
    } finally { server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await db.close(); }
  });
});
