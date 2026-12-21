import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { privateVideoLedgerSchema } from '../private-video-ledger.js';
import { createPrivateVideoWorkerQueue, createPrivateVideoProcessor } from '../private-video-processor.js';

const id='1'.repeat(32);
const ownerId='actor-one';
const key=`raw-${id}.mp4`;
const type='video/mp4', bytes=345, version='"source-version"';
const rendition=(job)=>`rendition-${job.id}-${job.leaseId}.mp4`;

describe('disabled private-video worker boundary', function() {
  this.timeout(12000);
  let db, now, seq, queue, stored, rendered, processor, worker;
  const state=async()=> (await db.query('select status,attempts,rendition_path,failure_code from cuisine_runtime.private_video_upload')).rows[0];
  const registrations=async()=> (await db.query('select * from cuisine_media_uploads')).rows;
  before(async()=>{
    db=new PGlite();
    await db.exec(privateVideoLedgerSchema);
    await db.exec('set search_path=cuisine_runtime,public; create table cuisine_media_uploads (path text primary key,owner_id text not null)');
  });
  after(async()=>db.close());
  beforeEach(async()=>{
    now=1000000;seq=0;
    await db.exec('truncate cuisine_runtime.private_video_upload,cuisine_runtime.private_video_upload_owner,cuisine_media_uploads');
    await db.query('insert into cuisine_runtime.private_video_upload_owner values($1)', [ownerId]);
    await db.query(`insert into cuisine_runtime.private_video_upload
      (id,owner_id,object_key,content_type,bytes,created_at,expires_at,status,object_version,queued_at)
      values($1,$2,$3,$4,$5,$6,$7,'queued',$8,$6)`, [id,ownerId,key,type,bytes,now,now+900000,version]);
    queue=createPrivateVideoWorkerQueue(db,{now:()=>now,leaseMs:1000,createLease:()=>(++seq).toString(16).padStart(32,'0')});
    stored=new Map([[key,{type,bytes,version}]]); rendered=[];
    processor={async render(job){
      rendered.push(job);
      const validated={key:job.destination.key,type,bytes:500,version:'"rendition-version"',sourceVersion:version,sourceValidated:true,duration:30};
      stored.set(job.destination.key,validated);
      return validated;
    }};
    worker=createPrivateVideoProcessor({queue,storage:{inspect:async key=>stored.get(key)},processor});
  });
  it('assigns one exclusive lease and does not let an old or different owner finish', async()=>{
    const both=await Promise.all([queue.claim(),queue.claim()]);
    const first=both.find(Boolean);
    assert.equal(both.filter(Boolean).length,1);
    now+=1001;
    const second=await queue.claim();
    assert.notEqual(first.leaseId,second.leaseId);
    assert.equal(await queue.renew(first),false);
    assert.equal(await queue.finish(first,{key:rendition(first),version:'old'}),false);
    assert.equal(await queue.finish({...second, ownerId:'different'},{key:rendition(second),version:'tag'}),false);
    assert.deepEqual(await registrations(),[]);
  });
  it('compares source version before rendering and never registers the private input', async()=>{
    stored.get(key).version='"wrong"';
    assert.deepEqual(await worker.once(),{status:'failed'});
    assert.equal(rendered.length,0);
    assert.equal((await state()).failure_code,'source-changed');
    assert.deepEqual(await registrations(),[]);
  });
  it('registers only the verified MP4 under the current lease in the same completion transaction', async()=>{
    assert.deepEqual(await worker.once(),{status:'ready'});
    assert.equal(rendered[0].source.ifMatch,version);
    assert.equal(rendered[0].destination.upsert,false);
    const outcome=await state();
    assert.equal(outcome.status,'ready');
    assert.deepEqual(await registrations(),[{path:outcome.rendition_path,owner_id:ownerId}]);
    assert(!outcome.rendition_path.includes('raw-'));
    assert.deepEqual(await worker.once(),{status:'idle'});
  });
  it('refuses mismatched provider renditions and refuses to finish after lease expiry', async()=>{
    const normal=processor.render;
    processor.render=async(job)=>{ const out=await normal(job); stored.set(out.key,{...out,version:'stale'}); return out; };
    assert.deepEqual(await worker.once(),{status:'failed'});
    assert.deepEqual(await registrations(),[]);
  });
  it('discards an output processed after lease expiry until a later leased retry', async()=>{
    const normal=processor.render;
    processor.render=async(job)=>{const out=await normal(job); now+=1001; return out;};
    assert.deepEqual(await worker.once(),{status:'lease-lost'});
    assert.deepEqual(await registrations(),[]);
    processor.render=normal;
    assert.deepEqual(await worker.once(),{status:'ready'});
  });
  it('retries with backoff, sanitizes failures, and stops at four tries', async()=>{
    processor.render=async()=>{throw new Error('untrusted provider detail');};
    for(let attempt=1;attempt<=4;attempt++){
      assert.deepEqual(await worker.once(),{status:attempt===4?'failed':'queued'});
      assert.deepEqual(await worker.once(),{status:'idle'});
      assert.equal((await state()).failure_code,'processing-failed');
      now+=1800001;
    }
    assert.equal((await state()).attempts,4);
    assert.deepEqual(await registrations(),[]);
  });
});
