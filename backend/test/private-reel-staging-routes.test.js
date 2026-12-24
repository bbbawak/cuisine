import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { processOneStagingReel } from '../private-reel-staging-worker.js';
import { createRequire } from 'node:module';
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
      CUISINE_STAGING_REEL_UPLOAD_ENABLED:'1',CUISINE_STAGING_REEL_WORKER_ENABLED:'1',
      CUISINE_VIDEO_FFMPEG:spawnSync('which',['ffmpeg'],{encoding:'utf8'}).stdout.trim(),
      CUISINE_VIDEO_FFPROBE:spawnSync('which',['ffprobe'],{encoding:'utf8'}).stdout.trim(),
      CUISINE_STAGING_REEL_PLAYBACK_ENABLED:'1',CUISINE_STAGING_VIDEO_ACCOUNTS:'owner,viewer',
      DATABASE_URL:'postgres://fixture@db.ebvxalfksspuclrfstmh.supabase.co/postgres',
      CUISINE_PRIVATE_MEDIA_BUCKET:'chloe-stage-clip-123abcdef456',CUISINE_MEDIA_STORAGE_SECRET:'sb_secret_fixture'};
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
    const fixtureFile=process.env.STAGING_REELS_BROWSER_CLIP;
    const browserClip=fixtureFile&&fs.readFileSync(fixtureFile);
    const stored=new Map();
    const metadata={
      inspect:async key=>stored.get(key)||{type:'video/mp4',version,bytes:32},
      putRaw:async(key,{type,body})=>{
        assert(!stored.has(key));stored.set(key,{type,bytes:body.length,body,version:'"raw-updated"'});
      },
      readSource:async(key,{ifMatch,maxBytes})=>{
        const o=stored.get(key);assert.equal(o.version,ifMatch);assert.equal(o.bytes,maxBytes);
        return {bytes:o.bytes,version:o.version,body:Readable.from([o.body])};
      },
      putRendition:async(key,{content,ifNoneMatch})=>{
        assert.equal(ifNoneMatch,'*');assert(!stored.has(key));
        const tag='"processed-browser"';
        stored.set(key,{type:'video/mp4',version:tag,body:content,bytes:content.length});return {version:tag};
      }
    };
    const storage={read: async(key,{ifMatch,range:optionsRange})=>{
      calls++;
      const storedClip=stored.get(key);
      if(storedClip&&!optionsRange){assert.equal(ifMatch,storedClip.version);
        return new Response(storedClip.body,{headers:{etag:storedClip.version,'content-length':String(storedClip.bytes)}});
      }
      assert.equal(ifMatch,version);assert.equal(key,renditionPath.split('/').at(-1));
      return new Response('abc',{status:206,headers:{etag:version,'content-range':'bytes 0-2/32',location:'https://provider.invalid/private'}});
    }};
    const options={getDatabase:()=>db,storage,metadata};
    for(const changes of [{VERCEL_ENV:'production'},{DATABASE_URL:'postgres://fixture@db.krmxdqohgonudtllgzfm.supabase.co/postgres'},{CUISINE_STAGING_REEL_UPLOAD_ENABLED:'1',CUISINE_STAGING_REEL_WORKER_ENABLED:'1',
      CUISINE_VIDEO_FFMPEG:spawnSync('which',['ffmpeg'],{encoding:'utf8'}).stdout.trim(),
      CUISINE_VIDEO_FFPROBE:spawnSync('which',['ffprobe'],{encoding:'utf8'}).stdout.trim(),
      CUISINE_STAGING_REEL_PLAYBACK_ENABLED:'0'}]){
      assert.equal(mountStagingReels(app,{...options,env:{...env,...changes}}),false);
    }
    app.use(express.json(),(req,res,next)=>{req.actor={id:req.get('x-synthetic-fixture')||req.get('authorization')?.replace(/^Bearer /,'')};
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
      if(process.env.STAGING_REELS_PLAYWRIGHT){
        const {chromium}=createRequire(import.meta.url)(process.env.STAGING_REELS_PLAYWRIGHT);
        const browser=await chromium.launch({executablePath:process.env.STAGING_REELS_CHROMIUM,args:['--disable-background-networking']});
        try{
          const origin='http://127.0.0.1:'+server.address().port, surface=origin+'/api/staging/reels-rehearsal';
          const mobile=async token=>{
            const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
            await page.addInitScript(({origin,token})=>localStorage.setItem('cuisine.api.session',JSON.stringify({origin,token})),{origin,token});
            await page.goto(surface);return page;
          };
          const creator=await mobile('owner'), viewer=await mobile('viewer');
          await creator.getByRole('button',{name:'Find my ready clips'}).tap();
          assert(browserClip);
          await creator.locator('#clipFile').setInputFiles({name:'fixture.mp4',mimeType:'video/mp4',buffer:browserClip});
          await creator.getByRole('button',{name:'Queue test clip'}).tap();
          await creator.getByRole('status').getByText('Test clip queued.').waitFor();
          assert.deepEqual(await processOneStagingReel({env,db,storage:metadata,ownerId:'owner'}),{status:'ready'});
          const {rows:[processed]}=await db.query(`select id from cuisine_reel_rehearsal.private_video_upload where status='ready' and id<>$1`,[id]);
          assert(processed?.id);
          await creator.getByRole('button',{name:'Find my ready clips'}).tap();
          await creator.locator('#clips').selectOption(processed.id);
          await creator.getByRole('button',{name:'Share in rehearsal'}).tap();
          await creator.getByRole('status').getByText('Confirm both permissions first.').waitFor();
          await creator.locator('#rights').check();await creator.locator('#visibility').check();
          await creator.getByRole('button',{name:'Share in rehearsal'}).tap();
          await creator.getByRole('status').getByText('Shared with authorized Preview testers only.').waitFor();
          const code=await creator.locator('#code').textContent();
          await viewer.getByLabel('Rehearsal code').fill(code);
          await viewer.getByRole('button',{name:'Load rehearsal clip'}).tap();
          await viewer.getByRole('status').getByText('Clip ready to play.').waitFor();
          let width=0;for(let n=0;n<30&&!width;n++){width=await viewer.locator('video').evaluate(video=>video.videoWidth);if(!width)await new Promise(r=>setTimeout(r,100));}
          assert.ok(width>0);
          assert.match(await viewer.locator('video').getAttribute('src'),/^blob:/);
          await creator.reload();await creator.getByRole('button',{name:'Find my ready clips'}).tap();
          await creator.getByRole('button',{name:'Withdraw rehearsal sharing'}).tap();
          await creator.getByRole('status').getByText('Rehearsal sharing withdrawn.').waitFor();
          await viewer.getByRole('button',{name:'Load rehearsal clip'}).tap();
          await viewer.getByRole('status').getByText('That rehearsal clip is unavailable.').waitFor();
          assert.equal(await viewer.locator('video').isVisible(),false);
        }finally{await browser.close();}
      }
      assert.deepEqual((await db.query('select * from cuisine_runtime.private_video_upload')).rows,[]);
      assert.deepEqual((await db.query('select * from cuisine_runtime.cuisine_media_uploads')).rows,[{path:renditionPath,owner_id:'owner'}]);
    } finally { server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await db.close(); }
  });
});
