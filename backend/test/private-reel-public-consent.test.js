import express from 'express';
import { once } from 'node:events';
import { createStagingReelPlayback } from '../private-reel-staging-playback.js';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { createPrivateVideoLedger, privateVideoLedgerSchema } from '../private-video-ledger.js';
import { createPrivateReelPublicConsentStore, createPrivateReelConsentService, privateReelPublicConsentSchema } from '../private-reel-public-consent.js';
import { createPrivateReelPublicationStore, privateReelPublicationSchema } from '../private-reel-publication.js';
import { blockEphemeralMediaWrite } from '../hosted-media-policy.js';

const owner='creator-a', outsider='creator-b';
const clipId='a'.repeat(32), lease='b'.repeat(32), id='c'.repeat(32), otherId='d'.repeat(32);
const version='"verified-version"';
const path=`/api/media/videos/rendition-${clipId}-${lease}.mp4`;
const ready={type:'video/mp4',bytes:32,version};
const env={CUISINE_DURABLE_REEL_CONSENT_ENABLED:'1',VERCEL_ENV:'production',
  DATABASE_URL:'postgres://fixture@db.krmxdqohgonudtllgzfm.supabase.co/postgres'};
const approval={approvalId:id,renditionPath:path,audience:'public',rightsConfirmed:true,confirmPublicVisibility:true};

describe('unmounted public reel consent boundary',function(){
  this.timeout(12000);
  let db, ledger, repo, service, reads, observed;
  const rows=async()=> (await db.query('select id,owner_id,status from cuisine_runtime.private_reel_public_consent')).rows;
  const ownerCheck=async(path,actor)=>(await db.query('select path from cuisine_media_uploads where path=$1 and owner_id=$2',[path,actor])).rows.length===1;
  before(async()=>{
    db=new PGlite();await db.exec(privateVideoLedgerSchema+privateReelPublicConsentSchema);
    await db.exec('set search_path=cuisine_runtime,public; create table cuisine_media_uploads(path text primary key,owner_id text not null);');
    await db.exec(privateReelPublicationSchema);
  });
  after(async()=>db.close());
  beforeEach(async()=>{
    await db.exec('truncate cuisine_runtime.private_reel_publication,cuisine_runtime.private_reel_public_consent,cuisine_runtime.private_video_upload,cuisine_runtime.private_video_upload_owner,cuisine_media_uploads');
    await db.query('insert into cuisine_runtime.private_video_upload_owner values($1)',[owner]);
    await db.query(`insert into cuisine_runtime.private_video_upload
      (id,owner_id,object_key,content_type,bytes,created_at,expires_at,status,object_version,queued_at,rendition_path,rendition_version)
      values($1,$2,$3,'video/mp4',32,1,1000,'ready','"input"',2,$4,$5)`,[clipId,owner,`raw-${clipId}.mp4`,path,version]);
    await db.query('insert into cuisine_media_uploads values($1,$2)',[path,owner]);
    reads=0;observed={...ready};
    ledger=createPrivateVideoLedger(db);
    repo=createPrivateReelPublicConsentStore(db);
    service=createPrivateReelConsentService({env,store:repo,ledger,ownsMedia:ownerCheck,storage:{
      async inspect(key,options){reads++;assert.equal(key,path.split('/').at(-1));assert.equal(options.type,'video/mp4');return observed;},
    }});
  });
  it('does not activate by default or on Preview or a staging database',()=>{
    for(const flags of [{...env,CUISINE_DURABLE_REEL_CONSENT_ENABLED:'0'},{...env,VERCEL_ENV:'preview'},
      {...env,CUISINE_STAGING:'1'}, {...env,DATABASE_URL:'postgres://fixture@db.ebvxalfksspuclrfstmh.supabase.co/postgres'}]) {
      assert.equal(createPrivateReelConsentService({env:flags,store:repo,ledger,ownsMedia:ownerCheck,storage:{}}),null);
    }
    assert(blockEphemeralMediaWrite({serverless:true,method:'POST',path:'/api/feed',body:{audience:'public',video:{url:path}}}));
  });
  it('requires owner sign-in and literal public visibility and rights opt-ins without a client-supplied identity',async()=>{
    await assert.rejects(service.request(null,approval),{status:401});
    for(const request of [{...approval,audience:'private'},{...approval,rightsConfirmed:'true'},{...approval,confirmPublicVisibility:false},
      {...approval,ownerId:owner},{...approval,renditionPath:`/api/media/videos/raw-${clipId}.mp4`}]){
      await assert.rejects(service.request({id:owner},request),{status:400});
    }
    await assert.rejects(service.request({id:outsider},approval),{status:404});
    assert.equal(reads,0);
    assert.deepEqual(await rows(),[]);
  });
  it('records one idempotent consent and explicitly does not publish',async()=>{
    const first=await Promise.all([service.request({id:owner},approval),service.request({id:owner},approval)]);
    assert.deepEqual(first,[{id,status:'consent-recorded',published:false},{id,status:'consent-recorded',published:false}]);
    await assert.rejects(service.request({id:owner},{...approval,approvalId:otherId}),{status:404});
    assert.deepEqual(await rows(),[{id,owner_id:owner,status:'consent-recorded'}]);
    assert.deepEqual(await service.verifyBeforePublicWrite({id:owner},id),{approvalId:id,ownerId:owner,path,version,audience:'public'});
  });
  it('blocks changed or archived clips and checks the registration again inside the write',async()=>{
    observed.version='"other"';
    await assert.rejects(service.request({id:owner},approval),{status:404});
    observed={...ready};
    const race=createPrivateReelConsentService({env,ledger,ownsMedia:ownerCheck,storage:{inspect:async()=>observed},
      store:{...repo,record:async(args)=>{await ledger.archiveOwned({id:clipId,ownerId:owner});return repo.record(args);}}});
    await assert.rejects(race.request({id:owner},approval),{status:404});
    assert.deepEqual(await rows(),[]);
    await db.query('update cuisine_runtime.private_video_upload set archived_at=null where id=$1',[clipId]);
    const ownerRace=createPrivateReelConsentService({env,ledger,ownsMedia:ownerCheck,storage:{inspect:async()=>observed},
      store:{...repo,record:async(args)=>{await db.query('delete from cuisine_media_uploads where path=$1',[path]);return repo.record(args);}}});
    await assert.rejects(ownerRace.request({id:owner},approval),{status:404});
    assert.deepEqual(await rows(),[]);
  });
  it('lets only the owner withdraw and never revives withdrawn consent',async()=>{
    await service.request({id:owner},approval);
    await assert.rejects(service.withdraw({id:outsider},id),{status:404});
    assert.deepEqual(await service.withdraw({id:owner},id),{id,status:'withdrawn',published:false});
    assert.deepEqual(await service.withdraw({id:owner},id),{id,status:'withdrawn',published:false});
    assert.equal(await service.verifyBeforePublicWrite({id:owner},id),null);
    await assert.rejects(service.request({id:owner},approval),{status:404});
  });
  it('checks withdrawal and exact stored version again if a future publish preview races',async()=>{
    await service.request({id:owner},approval);
    observed.version='"replacement"';
    assert.equal(await service.verifyBeforePublicWrite({id:owner},id),null);
    const racing=createPrivateReelConsentService({env,ledger,ownsMedia:ownerCheck,store:repo,
      storage:{inspect:async()=>{await repo.withdraw({id,ownerId:owner});return ready;}}});
    assert.equal(await racing.verifyBeforePublicWrite({id:owner},id),null);
  });
  it('stores one listing from live consent, immediately excluding it on owner withdrawal',async()=>{
    const listings=createPrivateReelPublicationStore(db,{verifyBeforePublicWrite:service.verifyBeforePublicWrite});
    const request={id:otherId,approvalId:id};
    assert.equal(await listings.publish({id:owner},request),null);
    assert.equal(await listings.getVisible(otherId),null);
    await service.request({id:owner},approval);
    assert.equal(await listings.publish({id:outsider},request),null);
    assert.deepEqual(await listings.publish({id:owner},request),{id:otherId});
    assert.deepEqual(await listings.publish({id:owner},request),{id:otherId});
    assert.equal(await listings.publish({id:owner},{...request,id:lease}),null);
    assert.deepEqual(Object.keys(await listings.getVisible(otherId)).sort(),['created_at','id']);
    await assert.rejects(service.withdraw({id:outsider},id),{status:404});
    assert.ok(await listings.getVisible(otherId));
    await service.withdraw({id:owner},id);
    assert.equal(await listings.getVisible(otherId),null);
    assert.equal(await listings.publish({id:owner},request),null);
    assert.equal((await db.query('select id from cuisine_runtime.private_reel_publication')).rows.length,1);
  });
  it('rejects consent revoked after provider preflight and before the publication transaction',async()=>{
    await service.request({id:owner},approval);
    const listings=createPrivateReelPublicationStore(db,{verifyBeforePublicWrite:async(...args)=>{
      const proof=await service.verifyBeforePublicWrite(...args);
      await service.withdraw({id:owner},id);
      return proof;
    }});
    assert.equal(await listings.publish({id:owner},{id:otherId,approvalId:id}),null);
    assert.equal((await db.query('select id from cuisine_runtime.private_reel_publication')).rows.length,0);
  });
  it('excludes visible listings after archive, registration loss, or a rendition version change',async()=>{
    await service.request({id:owner},approval);
    const listings=createPrivateReelPublicationStore(db,{verifyBeforePublicWrite:service.verifyBeforePublicWrite});
    assert.deepEqual(await listings.publish({id:owner},{id:otherId,approvalId:id}),{id:otherId});
    await db.query('delete from cuisine_runtime.cuisine_media_uploads where path=$1',[path]);
    assert.equal(await listings.getVisible(otherId),null);
    await db.query('insert into cuisine_runtime.cuisine_media_uploads values($1,$2)',[path,owner]);
    await db.query('update cuisine_runtime.private_video_upload set rendition_version=$1 where id=$2',['"replacement"',clipId]);
    assert.equal(await listings.getVisible(otherId),null);
    await db.query('update cuisine_runtime.private_video_upload set rendition_version=$1 where id=$2',[version,clipId]);
    await ledger.archiveOwned({id:clipId,ownerId:owner});
    assert.equal(await listings.getVisible(otherId),null);
  });

  it('plays through a staged viewer HTTP endpoint and denies new ranges after owner withdrawal',async()=>{
    const listings=createPrivateReelPublicationStore(db,{verifyBeforePublicWrite:service.verifyBeforePublicWrite});
    const staging={CUISINE_STAGING:'1',VERCEL_ENV:'preview',CUISINE_STAGING_VIDEO_ENABLED:'1',
      CUISINE_STAGING_REEL_PLAYBACK_ENABLED:'1', CUISINE_STAGING_VIDEO_ACCOUNTS:owner+','+outsider,
      DATABASE_URL:'postgres://fixture@db.ebvxalfksspuclrfstmh.supabase.co/postgres',
      CUISINE_PRIVATE_MEDIA_BUCKET:'staging-fixture',CUISINE_MEDIA_STORAGE_SECRET:'sb_secret_fake'};
    let calls=0, replace=false, revokeOnRead=false;
    const storage={ async read(key,options) {
      calls++; assert.equal(key,path.split('/').at(-1)); assert.equal(options.ifMatch,version);
      if(revokeOnRead) await service.withdraw({id:owner},id);
      return new Response('abc',{status:206,headers:{etag:replace?'"replacement"':version,
        'content-range':'bytes 0-2/32','content-length':'3',location:'https://storage.invalid/?secret=fake'}});
    }};
    assert.equal(createStagingReelPlayback({env:{...staging,VERCEL_ENV:'production'},listings,storage}),null);
    const handler=createStagingReelPlayback({env:staging,listings,storage});
    const app=express();
    app.get('/test/:id',(req,res)=>{req.actor={id:req.get('x-fixture-actor')};return handler(req,res);});
    const server=app.listen(0,'127.0.0.1');await once(server,'listening');
    const read=(actor=outsider)=>fetch('http://127.0.0.1:'+server.address().port+'/test/'+otherId,
      {headers:{'x-fixture-actor':actor,range:'bytes=0-2'}});
    try {
      assert.equal((await read()).status,404);
      await service.request({id:owner},approval);
      assert.deepEqual(await listings.publish({id:owner},{id:otherId,approvalId:id}),{id:otherId});
      assert.equal((await read('unknown')).status,404);
      assert.equal(calls,0);
      const response=await read();
      assert.equal(response.status,206); assert.equal(await response.text(),'abc');
      assert.equal(response.headers.get('location'),null);
      assert.equal(response.headers.get('cache-control'),'private, no-store');
      replace=true;
      assert.equal((await read()).status,404);
      replace=false;revokeOnRead=true;
      assert.equal((await read()).status,404);
      assert.equal((await read()).status,404); assert.equal(calls,3);
    } finally { server.closeAllConnections();await new Promise(resolve=>server.close(resolve)); }
  });

});
