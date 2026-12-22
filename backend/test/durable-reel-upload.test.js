import assert from 'node:assert/strict';
import { createDurableReelUploads } from '../durable-reel-upload.js';

const id='10000000-0000-4000-8000-000000000001', owner={id:'owner'};
function environment(){
  const key=`raw/${id}.mp4`, calls=[];
  const queue={
    reserve:async row=>{calls.push(['reserve',row]);return {expires_at:'2026-12-22T05:15:00Z'}},
    cancelReserved:async row=>calls.push(['cancel',row]),
    findReserved:async ({ownerId})=>ownerId===owner.id?{source_key:key,source_type:'video/mp4',source_bytes:256}:null,
    queue:async row=>{calls.push(['queue',row]);return {state:'queued'}},
  };
  const storageOrigin='https://storage.example.test',bucket='chloe-private-fixture';
  const storage={
    signUpload:async (asked,options)=>{calls.push(['sign',asked,options]);return `${storageOrigin}/storage/v1/object/upload/sign/${bucket}/${asked}?token=synthetic`},
    inspect:async asked=>{calls.push(['inspect',asked]);return {type:'video/mp4',bytes:256,version:'"fixture-v1"'}},
  };
  return {calls,key,storage,api:createDurableReelUploads({queue,storage,storageOrigin,bucket,newId:()=>id})};
}
describe('Chloe durable upload bridge',()=>{
  it('issues a scoped, no-overwrite ticket and queues the verified exact object',async()=>{
    const {api,key,calls}=environment();
    const ticket=await api.issue(owner,{type:'video/mp4',bytes:256});
    assert.deepEqual(Object.keys(ticket),['id','uploadUrl','completionDeadline']);
    assert.equal(ticket.id,id);
    assert.deepEqual(calls[1],['sign',key,{type:'video/mp4',bytes:256,upsert:false}]);
    assert.deepEqual(await api.complete(owner,id),{id,status:'queued'});
    assert.equal(calls.at(-1)[1].verifiedVersion,'"fixture-v1"');
  });
  it('rejects cross-account completion and wrong-size storage metadata',async()=>{
    const {api,calls,storage}=environment();
    await assert.rejects(api.complete({id:'other'},id),{status:404});
    assert.equal(calls.length,0);
    storage.inspect=async()=>({type:'video/mp4',bytes:17,version:'"fixture-v1"'});
    await assert.rejects(api.complete(owner,id),{status:409});
    assert.equal(calls.length,0);
  });
  it('does not hand out a signed URL for a different host or object',async()=>{
    const {api,calls,storage}=environment();
    storage.signUpload=async()=> 'https://other.example.test/raw.mp4?token=synthetic';
    await assert.rejects(api.issue(owner,{type:'video/mp4',bytes:256}),{status:503});
    assert.deepEqual(calls.at(-1),['cancel',{id,ownerId:'owner'}]);
  });
});
