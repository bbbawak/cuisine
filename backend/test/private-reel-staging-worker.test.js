import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import { PGlite } from '@electric-sql/pglite';
import { privateVideoLedgerSchema,createPrivateVideoLedger } from '../private-reel-staging-ledger.js';
import { createDirectVideoUploads } from '../private-reel-staging-upload.js';
import { processOneStagingReel } from '../private-reel-staging-worker.js';

describe('isolated staged reel upload worker',function(){
  this.timeout(20000);
  it('turns one verified upload from the allowed owner into a separately playable FFmpeg rendition',async function(){
    const find=exe=>spawnSync('which',[exe],{encoding:'utf8'}).stdout?.trim();
    const ffmpeg=find('ffmpeg'),ffprobe=find('ffprobe');
    if(!ffmpeg||!ffprobe)this.skip();
    const env={CUISINE_STAGING:'1',VERCEL_ENV:'preview',CUISINE_STAGING_VIDEO_ENABLED:'1',
      CUISINE_STAGING_REEL_PLAYBACK_ENABLED:'1',CUISINE_STAGING_REEL_WORKER_ENABLED:'1',CUISINE_STAGING_VIDEO_ACCOUNTS:'creator,viewer',
      DATABASE_URL:'postgres://fixture@db.ebvxalfksspuclrfstmh.supabase.co/postgres',CUISINE_PRIVATE_MEDIA_BUCKET:'chloe-stage-clip-123456abcdef',
      CUISINE_MEDIA_STORAGE_SECRET:'sb_secret_fixture',CUISINE_VIDEO_FFMPEG:ffmpeg,CUISINE_VIDEO_FFPROBE:ffprobe};
    const db=new PGlite(),dir=fs.mkdtempSync('/tmp/chloe-staged-worker-test-'),local=dir+'/source.mp4';
    try{
      assert.equal(spawnSync(ffmpeg,['-nostdin','-v','error','-f','lavfi','-i','color=c=green:s=320x240:r=12:d=1',
        '-c:v','libx264','-pix_fmt','yuv420p',local],{timeout:10000}).status,0);
      await db.exec(privateVideoLedgerSchema);
      await db.exec('create schema cuisine_runtime; create table cuisine_runtime.private_video_upload(id text primary key);');
      const payload=fs.readFileSync(local), rawVersion='"source-fixture"', stored=new Map();
      const storage={
        async sign(key){return 'https://fixture.invalid/'+key;},
        async inspect(key){return stored.get(key);},
        async readSource(key,{ifMatch,maxBytes}){
          const row=stored.get(key);assert.equal(row.version,ifMatch);assert.equal(row.bytes,maxBytes);
          return {version:row.version,bytes:row.bytes,body:Readable.from([row.body])};
        },
        async putRendition(key,{content,ifNoneMatch,contentType}){
          assert.equal(ifNoneMatch,'*');assert.equal(contentType,'video/mp4');assert(!stored.has(key));
          const body=Buffer.from(content),version='"processed-fixture"';
          stored.set(key,{body,bytes:body.length,type:'video/mp4',version});return {version};
        }
      };
      const ledger=createPrivateVideoLedger(db),uploads=createDirectVideoUploads({ledger,storage});
      const actor={id:'creator'}, ticket=await uploads.issue(actor,{bytes:payload.length,type:'video/mp4'});
      const key='raw-'+ticket.id+'.mp4';
      stored.set(key,{body:payload,bytes:payload.length,type:'video/mp4',version:rawVersion});
      await assert.rejects(uploads.complete({id:'viewer'},ticket.id),{status:404});
      assert.deepEqual(await uploads.complete(actor,ticket.id),{id:ticket.id,status:'queued'});
      const opts={env,db,storage,ownerId:'creator'};
      assert.deepEqual(await processOneStagingReel({...opts,env:{...env,VERCEL_ENV:'production'}}),{status:'disabled'});
      assert.deepEqual(await processOneStagingReel({...opts,ownerId:'viewer'}),{status:'idle'});
      const runs=await Promise.all([processOneStagingReel(opts),processOneStagingReel(opts)]);
      assert.deepEqual(runs.map(x=>x.status).sort(),['idle','ready']);
      const ready=await ledger.readyOwnedRendition({ownerId:'creator',id:ticket.id});
      assert(await ledger.ownsRendition(ready.path,'creator'));
      assert.equal(await ledger.ownsRendition(ready.path,'viewer'),false);
      assert(stored.get(ready.path.split('/').at(-1)).body.subarray(4,8).equals(Buffer.from('ftyp')));
      assert.deepEqual((await db.query('select * from cuisine_runtime.private_video_upload')).rows,[]);
    }finally{await db.close();fs.rmSync(dir,{recursive:true,force:true});}
  });
});
