import assert from 'node:assert/strict';
import express from 'express';
import { PGlite } from '@electric-sql/pglite';
import { privateVideoLedgerSchema } from '../private-video-ledger.js';
import { mountPrivateVideoStagingRoutes, privateVideoStagingConfig, privateVideoWorkerConfig } from '../private-video-staging.js';
import { runPrivateVideoStagingOnce } from '../private-video-worker-once.js';

const ref='ebvxalfksspuclrfstmh';
const env={DATABASE_URL:`postgres://api@db.${ref}.supabase.co/postgres`,CUISINE_STAGING:'1',
  CUISINE_STAGING_VIDEO_ENABLED:'1',CUISINE_STAGING_VIDEO_ACCOUNTS:'alice-test,bob-test',
  CUISINE_PRIVATE_MEDIA_BUCKET:'video-stage',CUISINE_MEDIA_STORAGE_SECRET:'sb_secret_fixture',
  CUISINE_STAGING_VIDEO_WORKER_ENABLED:'1',CUISINE_VIDEO_STAGING_WORKER_ROLE:'cuisine_video_fixture',
  CUISINE_VIDEO_STAGING_WORKER_DATABASE_URL:`postgres://cuisine_video_fixture:fixture@db.${ref}.supabase.co/postgres`,
  CUISINE_VIDEO_FFMPEG:'/fixture/ffmpeg',CUISINE_VIDEO_FFPROBE:'/fixture/ffprobe'};
const endpoint='/api/staging/private-video/tickets';

describe('isolated staging media entry points', function(){
  this.timeout(12000);
  let db;
  before(async()=>{
    db=new PGlite();
    await db.exec(privateVideoLedgerSchema);
    await db.exec('set search_path=cuisine_runtime,public; create table cuisine_media_uploads (path text primary key,owner_id text not null)');
  });
  after(async()=>db.close());
  beforeEach(async()=>{
    await db.exec('truncate cuisine_runtime.private_video_upload,cuisine_runtime.private_video_upload_owner,cuisine_media_uploads');
    db.ownsMedia=async(path,owner)=>(await db.query('select path from cuisine_media_uploads where path=$1 and owner_id=$2',[path,owner])).rows.length===1;
  });
  async function withServer(test, options={}){
    let signs=0, inspections=0;
    const app=express();app.use(express.json());
    app.use((req,_res,next)=>{const id=req.get('x-fixture-account');if(id){req.actor={id};if(req.body && req.body.personId===undefined)req.body.personId=id;}next();});
    const mounted=mountPrivateVideoStagingRoutes(app,{
      env, getDatabase:()=>db,
      uploadStorage:{async sign(key){signs++;return 'https://in-memory.invalid/'+key;},
        async inspect(){inspections++;return {type:'video/mp4', bytes:23,version:'"fixture-etag"'};}},
      ...options,
    });
    const server=await new Promise(resolve=>{const server=app.listen(0,'127.0.0.1',()=>resolve(server));});
    const request=async(url,{account,method='GET',payload}={})=>{
      const headers={...(account?{'x-fixture-account':account}:{}),...(payload?{'Content-Type':'application/json'}:{})};
      return fetch('http://127.0.0.1:'+server.address().port+url,{headers,method,body:payload?JSON.stringify(payload):undefined});
    };
    try{return await test({request,mounted,counts:()=>[signs,inspections]});}
    finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  }

  it('never exposes ticket routes by default or from a production database target',async()=>{
    for(const config of [{},{...env,DATABASE_URL:'postgres://api@db.krmxdqohgonudtllgzfm.supabase.co/postgres'}]){
      assert.equal(privateVideoStagingConfig(config),null);
      await withServer(async({request,mounted,counts})=>{
        assert.equal(mounted,false);
        assert.equal((await request(endpoint,{account:'alice-test',method:'POST',payload:{bytes:23,type:'video/mp4'}})).status,404);
        assert.deepEqual(counts(),[0,0]);
      },{env:config});
    }
  });
  it('permits only explicit synthetic identities, rejects client-selected ownership, and keeps ticket responses uncached',async()=>{
    await withServer(async({request,mounted,counts})=>{
      assert(mounted);
      assert.equal((await request(endpoint,{method:'POST',payload:{bytes:23,type:'video/mp4'}})).status,401);
      assert.equal((await request(endpoint,{account:'unlisted-test',method:'POST',payload:{bytes:23,type:'video/mp4'}})).status,404);
      const invalid=await request(endpoint,{account:'alice-test',method:'POST',payload:{bytes:23,type:'video/mp4',ownerId:'bob-test'}});
      assert.equal(invalid.status,400);
      assert.equal((await request(endpoint,{account:'alice-test',method:'POST',payload:{bytes:23,type:'video/mp4',personId:'bob-test'}})).status,400);
      assert.deepEqual(counts(),[0,0]);
      const allowed=await request(endpoint,{account:'alice-test',method:'POST',payload:{bytes:23,type:'video/mp4'}});
      assert.equal(allowed.status,201);
      assert.equal(allowed.headers.get('Cache-Control'),'private, no-store');
      assert.deepEqual(counts(),[1,0]);
    });
  });
  it('protects ticket visibility and completion on separate identities and exposes only bounded status',async()=>{
    await withServer(async({request,counts})=>{
      const made=await request(endpoint,{account:'alice-test',method:'POST',payload:{bytes:23,type:'video/mp4'}});
      const {ticket}=await made.json();
      const own=endpoint+'/'+ticket.id;
      assert.equal((await request(own,{account:'bob-test'})).status,404);
      assert.equal((await request(own+'/complete',{account:'bob-test',method:'POST',payload:{}})).status,404);
      assert.deepEqual(counts(),[1,0]);
      assert.equal((await request(own+'/complete',{account:'alice-test',method:'POST',payload:{path:'supplied'}})).status,400);
      const completed=await request(own+'/complete',{account:'alice-test',method:'POST',payload:{}});
      assert.equal(completed.status,202);
      assert.deepEqual(await completed.json(),{job:{id:ticket.id,status:'queued'}});
      const status=await request(own,{account:'alice-test'});
      assert.deepEqual(await status.json(),{job:{id:ticket.id,status:'queued'}});
      assert.deepEqual(counts(),[1,1]);
    });
  });
  it('gives only allowlisted accounts safe capabilities without resolving an object',async()=>{
    await withServer(async({request,counts})=>{
      const p='/api/staging/private-video/capabilities';
      assert.equal((await request(p,{account:'unlisted-test'})).status,404);
      const capability=await request(p,{account:'alice-test'});
      assert.equal(capability.status,200);
      const value=await capability.json();
      assert.equal(value.scope,'staging-private');assert.equal(value.publish,false);assert.equal(value.archive,true);
      assert.deepEqual(counts(),[0,0]);
    });
  });
  it('an owner can archive their completed clip; status hides playback and metadata is retained',async()=>{
    await withServer(async({request,counts})=>{
      const path='/api/media/videos/rendition-'+'a'.repeat(32)+'-'+'b'.repeat(32)+'.mp4';
      const id='a'.repeat(32), owner='alice-test';
      await db.query('insert into cuisine_runtime.private_video_upload_owner(owner_id) values ($1)',[owner]);
      await db.query(`insert into cuisine_runtime.private_video_upload
        (id,owner_id,object_key,content_type,bytes,created_at,expires_at,status,object_version,queued_at,rendition_path,rendition_version)
        values ($1,$2,$3,'video/mp4',23,1,1000,'ready','"input"',1,$4,'"output"')`,[id,owner,`raw-${id}.mp4`,path]);
      await db.query('insert into cuisine_media_uploads values($1,$2)',[path,owner]);
      const scoped=endpoint+'/'+id;
      assert.deepEqual(await (await request(scoped,{account:owner})).json(),{job:{id,status:'ready',playbackPath:path}});
      assert.equal((await request(scoped+'/archive',{account:'bob-test',method:'POST',payload:{}})).status,404);
      const first=await request(scoped+'/archive',{account:owner,method:'POST',payload:{}});
      assert.equal(first.status,200);
      assert.deepEqual(await first.json(),{job:{id,status:'archived'}});
      assert.deepEqual(await (await request(scoped,{account:owner})).json(),{job:{id,status:'archived'}});
      assert.equal((await request(scoped+'/complete',{account:owner,method:'POST',payload:{}})).status,404);
      assert(await db.ownsMedia(path,owner),'archive does not delete the original registration');
      assert.deepEqual(counts(),[0,0],'archive does not call Storage');
    });
  });
  it('refuses worker setup on serverless or with the wrong DB/role, and normal boot never opens a connection',async()=>{
    assert(privateVideoWorkerConfig(env));
    assert(privateVideoWorkerConfig({...env,DATABASE_URL:undefined}));
    assert.equal(privateVideoWorkerConfig({...env,VERCEL:'1'}),null);
    assert.equal(privateVideoWorkerConfig({...env,CUISINE_VIDEO_STAGING_WORKER_ROLE:'postgres'}),null);
    const prod={...env,CUISINE_VIDEO_STAGING_WORKER_DATABASE_URL:'postgres://cuisine_video_fixture:fixture@db.krmxdqohgonudtllgzfm.supabase.co/postgres'};
    assert.equal(privateVideoWorkerConfig(prod),null);
    let opened=0;
    const defaults=await runPrivateVideoStagingOnce({env,open:async()=>{opened++;throw Error('should not open');}});
    assert.deepEqual(defaults,{status:'disabled'});
    assert.equal(opened,0);
  });
  it('maps one explicit run to at most one allowed owner using an isolated fixture DB and closes its adapter',async()=>{
    for(const [owner,id] of [['forbidden-test','a'.repeat(32)],['alice-test','b'.repeat(32)]]){
      await db.query('insert into cuisine_runtime.private_video_upload_owner values($1)',[owner]);
      await db.query(`insert into cuisine_runtime.private_video_upload(id,owner_id,object_key,content_type,bytes,created_at,expires_at,status,object_version,queued_at)
        values ($1,$2,$3,'video/mp4',23,1,1000,'queued','"fixture-etag"',1)`,[id,owner,`raw-${id}.mp4`]);
    }
    const reads=[];let closed=0;
    const result=await runPrivateVideoStagingOnce({env,explicit:true,
      open:async()=>({db,close:async()=>{closed++;}}),
      storageFactory:({env:scope})=>{assert.equal(scope.DATABASE_URL,env.CUISINE_VIDEO_STAGING_WORKER_DATABASE_URL);return {inspect:async key=>{reads.push(key);return null;}};},
      processorFactory:()=>({render:async()=>assert.fail('invalid object must not render')}),
    });
    assert.deepEqual(result,{status:'failed'});
    assert.deepEqual(reads,[`raw-${'b'.repeat(32)}.mp4`]);
    const {rows}=await db.query('select owner_id,status from cuisine_runtime.private_video_upload order by owner_id');
    assert.deepEqual(rows,[{owner_id:'alice-test',status:'failed'},{owner_id:'forbidden-test',status:'queued'}]);
    assert.equal(closed,1);
  });
});
