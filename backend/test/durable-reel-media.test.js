import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { createDurableReelQueue } from '../durable-reel-queue.js';
import { createDurableReelUploads } from '../durable-reel-upload.js';

const sql = await readFile(new URL('../../supabase/migrations/20261222035900_durable_reel_media.sql', import.meta.url), 'utf8');
const clip = '10000000-0000-4000-8000-000000000001';
const listing = '20000000-0000-4000-8000-000000000002';
const lease = '30000000-0000-4000-8000-000000000003';
const out = '40000000-0000-4000-8000-000000000004';
const visible = 'select id from cuisine_reel_media.visible_publication';

describe('Durable production reel media schema (isolated database)',function(){
  this.timeout(20000);
  let db;
  const q = (...args) => db.query(...args);
  before(async () => { db = new PGlite(); await db.exec(sql); });
  after(async () => { if(db) await db.close(); });

  it('scopes upload, worker lease, visibility and withdrawal on the same rendition',async()=>{
    assert.equal((await q("select to_regnamespace('cuisine_reel_rehearsal') as rehearsal")).rows[0].rehearsal,null);
    await q("insert into cuisine_reel_media.upload(id,owner_id,source_key,source_type,source_bytes,expires_at) values($1,'owner',$2,'video/mp4',256,now()+interval '10 minutes')",[clip,'raw/'+clip+'.mp4']);
    await assert.rejects(q("update cuisine_reel_media.upload set state='queued' where id=$1",[clip]),{code:'23514'});
    await q("update cuisine_reel_media.upload set state='queued',source_version='source-v1' where id=$1",[clip]);
    await assert.rejects(q("update cuisine_reel_media.upload set state='processing' where id=$1",[clip]),{code:'23514'});
    await q("update cuisine_reel_media.upload set state='processing',lease_id=$2,lease_until=now()+interval '1 minute',attempts=1 where id=$1",[clip,lease]);
    const publish="insert into cuisine_reel_media.publication(id,upload_id,owner_id,rendition_version,rights_confirmed,public_visibility_confirmed) values($1,$2,$3,'render-v1',$4,true)";
    await assert.rejects(q(publish,[listing,clip,'intruder',true]),{code:'23503'});
    await assert.rejects(q(publish,[listing,clip,'owner',false]),{code:'23514'});
    await q(publish,[listing,clip,'owner',true]);
    assert.deepEqual((await q(visible)).rows,[]);
    await q("update cuisine_reel_media.upload set state='ready',lease_id=null,lease_until=null,rendition_key=$2,rendition_version='render-v1' where id=$1",[clip,'rendition/'+clip+'/'+out+'.mp4']);
    assert.deepEqual((await q(visible)).rows,[]);
    await q("update cuisine_reel_media.publication set moderation='approved' where id=$1",[listing]);
    assert.deepEqual((await q(visible)).rows,[{id:listing}]);
    await q("update cuisine_reel_media.upload set rendition_version='render-v2' where id=$1",[clip]);
    assert.deepEqual((await q(visible)).rows,[]);
    await q("update cuisine_reel_media.upload set rendition_version='render-v1' where id=$1",[clip]);
    await q("update cuisine_reel_media.publication set withdrawn_at=now() where id=$1",[listing]);
    assert.deepEqual((await q(visible)).rows,[]);
  });

  it('fences expired workers and enforces verified upload ownership',async()=>{
    const id='50000000-0000-4000-8000-000000000005';
    const queue=createDurableReelQueue(db);
    await q("insert into cuisine_reel_media.upload(id,owner_id,source_key,source_type,source_bytes,expires_at) values($1,'owner',$2,'video/mp4',256,now()+interval '10 minutes')",[id,'raw/'+id+'.mp4']);
    const input={id,ownerId:'owner',bytes:256,type:'video/mp4',verifiedVersion:'v1'};
    assert.equal(await queue.queue({...input,ownerId:'intruder'}),null);
    assert.equal(await queue.queue({...input,bytes:255}),null);
    assert.equal(await queue.queue({...input,verifiedVersion:'W/"weak"'}),null);
    assert.equal((await queue.queue(input)).state,'queued');
    const first=await queue.claim();
    assert.equal(first.id,id);
    assert.equal(await queue.claim(),null);
    await q("update cuisine_reel_media.upload set lease_until=now()-interval '1 second' where id=$1",[id]);
    const second=await queue.claim();
    assert.equal(second.id,id);
    assert.equal(second.attempts,2);
    const attempt=(job)=>({id,leaseId:job.lease_id,key:'rendition/'+id+'/'+job.lease_id+'.mp4',verifiedVersion:'render-v1'});
    assert.equal(await queue.complete(attempt(first)),null);
    assert.equal(await queue.fail({...attempt(first),canRetry:true}),null);
    assert.equal(await queue.complete({...attempt(second),key:'rendition/foreign.mp4'}),null);
    assert.equal((await queue.complete(attempt(second))).state,'ready');
    assert.equal(await queue.complete(attempt(second)),null);
  });

  it('bridges a scoped storage receipt to a durable worker job with a fresh repository instance',async()=>{
    const id='60000000-0000-4000-8000-000000000006',owner={id:'another-owner'};
    const storageOrigin='https://fixture.example.test',bucket='chloe-private-fixture';
    const client=createDurableReelUploads({queue:createDurableReelQueue(db),storageOrigin,bucket,newId:()=>id,
      storage:{signUpload:async key=>`${storageOrigin}/storage/v1/object/upload/sign/${bucket}/${key}?token=synthetic`,
        inspect:async ()=>({type:'video/mp4',bytes:256,version:'"fixture-v1"'})}});
    assert.equal((await client.issue(owner,{type:'video/mp4',bytes:256})).id,id);
    assert.deepEqual(await client.complete(owner,id),{id,status:'queued'});
    const worker=createDurableReelQueue(db);
    const job=await worker.claim();
    assert.equal(job.id,id);
    assert.equal(job.source_version,'"fixture-v1"');
    assert.equal((await worker.complete({id,leaseId:job.lease_id,key:`rendition/${id}/${job.lease_id}.mp4`,verifiedVersion:'"fixture-rendered"'})).state,'ready');
  });

  it('does not expose schema or private tables to an unprivileged viewer role',async()=>{
    await db.exec('create role reel_test_anon');
    const {rows:[grants]}=await q("select has_schema_privilege('reel_test_anon','cuisine_reel_media','USAGE') as schema,has_table_privilege('reel_test_anon','cuisine_reel_media.upload','SELECT') as private_read,has_table_privilege('reel_test_anon','cuisine_reel_media.visible_publication','SELECT') as view_read");
    assert.deepEqual(grants,{schema:false,private_read:false,view_read:false});
  });
});
