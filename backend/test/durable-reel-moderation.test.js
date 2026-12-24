import assert from 'node:assert/strict';
import {createReelModerationOperator} from '../durable-reel-moderation.js';
const id='11111111-1111-4111-8111-111111111111',upload='22222222-2222-4222-8222-222222222222';
function fixture(){
 let row={id,upload_id:upload,owner_id:'fixture',rendition_version:'"one"',metadata:{text:'Cooking'},created_at:'2026-12-24T05:00:00Z'},clock=1000,updates=0;
 const db={query:async(sql,params)=>{if(sql.startsWith('update')){updates++;if(!row||row.rendition_version!==params[2]||JSON.stringify(row.metadata)!==params[3])return {rows:[]};const out={id:row.id,moderation:params[1]};row=null;return {rows:[out]};}return {rows:row?[structuredClone(row)]:[]};}};
 const operator=createReelModerationOperator({db,readClip:async()=>Buffer.alloc(32,5),now:()=>clock});return {operator,change:()=>{row.metadata.text='Changed';},expire:()=>{clock+=3600001;},updates:()=>updates};
}
describe('Private reel review operator',()=>{
 it('requires explicit human review and an exact fresh receipt before approving',async()=>{
  const f=fixture();assert.equal((await f.operator.list()).length,1);const review=await f.operator.review(id);
  await assert.rejects(f.operator.decide({id,decision:'approved',receipt:review.receipt,reviewedByHuman:false}));assert.equal(f.updates(),0);
  assert.deepEqual(await f.operator.decide({id,decision:'approved',receipt:review.receipt,reviewedByHuman:true}),{id,status:'approved'});assert.equal((await f.operator.list()).length,0);
 });
 it('rejects changed and expired reviews and never auto-approves',async()=>{
  let f=fixture();const a=await f.operator.review(id);f.change();await assert.rejects(f.operator.decide({id,decision:'approved',receipt:a.receipt,reviewedByHuman:true}));assert.equal(f.updates(),0);
  f=fixture();const b=await f.operator.review(id);f.expire();await assert.rejects(f.operator.decide({id,decision:'rejected',receipt:b.receipt,reviewedByHuman:true}));assert.equal(f.updates(),0);
 });
});
