import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { privateVideoLedgerSchema, createPrivateVideoLedger } from '../private-video-ledger.js';
import { createPrivateVideoWorkerQueue } from '../private-video-processor.js';
import { ownedReadyRendition, verifiedRenditionForPublication } from '../private-video-rendition-policy.js';
import { privateMediaRead } from '../private-media-storage.js';

describe('test-only composer verified rendition policy',function(){
  this.timeout(10000);
  let db, ledger;
  const id='a'.repeat(32), lease='b'.repeat(32), owner='test-a', path=`/api/media/videos/rendition-${id}-${lease}.mp4`;
  const version='"verified-version"';
  const args=()=>({actorId:owner,path,ledger,ownsMedia:async()=>true});
  before(async()=>{db=new PGlite();await db.exec(privateVideoLedgerSchema);ledger=createPrivateVideoLedger(db);});
  after(async()=>db.close());
  beforeEach(async()=>{
    await db.exec('truncate cuisine_runtime.private_video_upload,cuisine_runtime.private_video_upload_owner');
    await db.query('insert into cuisine_runtime.private_video_upload_owner values($1)',[owner]);
    await db.query(`insert into cuisine_runtime.private_video_upload
     (id,owner_id,object_key,content_type,bytes,created_at,expires_at,status,object_version,queued_at,rendition_path,rendition_version)
     values($1,$2,$3,'video/mp4',25,1,1000,'ready','"src"',2,$4,$5)`,[id,owner,`raw-${id}.mp4`,path,version]);
  });
  it('requires exact managed path, ready ledger, strong tag, registration, and owner',async()=>{
    assert.equal(await ownedReadyRendition({...args(),actorId:'another'}),null);
    assert.equal(await ownedReadyRendition({...args(),path:`/api/media/videos/raw-${id}.mp4`}),null);
    assert.equal(await ownedReadyRendition({...args(),ownsMedia:async()=>false}),null);
    assert.equal((await ownedReadyRendition(args())).version,version);
    await ledger.archiveOwned({id,ownerId:owner});
    assert.equal(await ownedReadyRendition(args()),null);
  });
  it('rechecks current stored metadata and refuses archive races',async()=>{
    const inspect=async()=>({type:'video/mp4',bytes:35,version});
    assert.deepEqual(await verifiedRenditionForPublication({...args(),storage:{inspect}}),{path,ownerId:owner,version});
    assert.equal(await verifiedRenditionForPublication({...args(),storage:{inspect:async()=>({...await inspect(),version:'"other"'})}}),null);
    assert.equal(await verifiedRenditionForPublication({...args(),storage:{inspect:async()=>{await ledger.archiveOwned({id,ownerId:owner});return inspect();}}}),null);
  });
  it('archiving prevents a queued clip from being leased',async()=>{
    await db.query("update cuisine_runtime.private_video_upload set status='queued',rendition_path=null,rendition_version=null where id=$1",[id]);
    assert.equal(await ledger.archiveOwned({id,ownerId:owner}),'archived');
    assert.equal(await createPrivateVideoWorkerQueue(db).claim(),null);
  });
  it('version-fences hosted reads and refuses a changed object even after authorization',async()=>{
    let status=0,condition='';
    const route=privateMediaRead({read:async(_key,options)=>{
      condition=options.ifMatch;
      return new Response('mismatched bytes',{status:200,headers:{etag:'"another"'}});
    }});
    const res={set(){},status(n){status=n;return this;},json(){}};
    await route({method:'GET',path:'/'+path.split('/').at(-1),get:()=>undefined,privateVideoExpectedVersion:version},res,()=>assert.fail('must not fall through'));
    assert.equal(condition,version);
    assert.equal(status,404);
  });
});
