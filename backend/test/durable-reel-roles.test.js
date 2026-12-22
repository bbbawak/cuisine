import assert from 'node:assert/strict';
import {createDurableReelMetadataPolicy} from '../durable-reel-metadata.js';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createDurableReelQueue} from '../durable-reel-queue.js';
import {createDurableReelPublication} from '../durable-reel-publication.js';
const id='10000000-0000-4000-8000-000000000001',owner={id:'fixture-owner',name:'Fixture Cook',username:'fixture-cook'};
describe('Durable reel least privilege deployment policy',function(){
 this.timeout(20000);
 it('separates app reservation, worker completion, moderation and visibility',async()=>{
   const db=new PGlite();
   try{
     await db.exec(await readFile(new URL('../../supabase/migrations/20261222035900_durable_reel_media.sql',import.meta.url),'utf8'));
   await db.exec(await readFile(new URL('../../supabase/migrations/20261222055400_durable_reel_metadata.sql',import.meta.url),'utf8'));
     await db.exec(await readFile(new URL('../durable-reel-role-policy.sql',import.meta.url),'utf8'));
     const queue=createDurableReelQueue(db);
     await db.exec('set role chloe_reel_app');
     const row=await queue.reserve({id,ownerId:owner.id,key:'raw/'+id+'.mp4',type:'video/mp4',bytes:96});
     assert.equal(row.id,id);
     assert.equal((await queue.queue({id,ownerId:owner.id,bytes:96,type:'video/mp4',verifiedVersion:'"source"'})).state,'queued');
     await assert.rejects(queue.claim(),{code:'42501'});
     await db.exec('reset role; set role chloe_reel_worker');
     const job=await queue.claim(300);assert.equal(job.id,id);
     assert.ok(await queue.leaseCurrent({id,leaseId:job.lease_id}));
     const renditionKey='rendition/'+id+'/'+job.lease_id+'.mp4';
     assert.equal((await queue.complete({id,leaseId:job.lease_id,key:renditionKey,verifiedVersion:'"rendition"'})).state,'ready');
     await assert.rejects(db.query('select * from cuisine_reel_media.publication'),{code:'42501'});
     await db.exec('reset role; set role chloe_reel_app');
     const publication=createDurableReelPublication({db,storage:{inspect:async()=>({type:'video/mp4',bytes:96,version:'"rendition"'})},metadataPolicy:createDurableReelMetadataPolicy({resolveRecipe:async()=>null})});
     const pending=await publication.requestPublication(owner,{uploadId:id,rightsConfirmed:true,publicVisibilityConfirmed:true,metadata:{text:'Dinner',meal:'dinner',cuisine:'Ghanaian',minutes:30}});
     assert.equal(pending.status,'pending');assert.deepEqual(await publication.listVisible(),[]);
     await assert.rejects(db.query("update cuisine_reel_media.publication set moderation='approved' where id=$1",[pending.id]),{code:'42501'});
     await db.exec('reset role; set role chloe_reel_moderator');
     await db.query("update cuisine_reel_media.publication set moderation='approved' where id=$1",[pending.id]);
     await assert.rejects(db.query('select * from cuisine_reel_media.upload'),{code:'42501'});
     await db.exec('reset role; set role chloe_reel_app');
     assert.equal((await publication.listVisible()).length,1);
     assert.equal((await publication.withdraw(owner,pending.id)).status,'withdrawn');
     assert.deepEqual(await publication.listVisible(),[]);
   }finally{await db.close();}
 });
});
