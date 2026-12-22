import assert from 'node:assert/strict';
import {createDurableReelClient,verifyDurableUploadTicket} from '../../shared/durable-reel-client.js';
import {createDurableReelMetadataPolicy} from '../durable-reel-metadata.js';
const id='10000000-0000-4000-8000-000000000001';
const ticket={id,completionDeadline:'2026-12-22T12:00:00Z',uploadUrl:'https://ebvxalfksspuclrfstmh.supabase.co/storage/v1/object/upload/sign/chloe-reels-staging-fixture1/raw/'+id+'.mp4?token=fixture'};
const now=()=>Date.parse('2026-12-22T05:00:00Z');
describe('Durable composer transport and recipe policy',()=>{
 it('saves reservation before upload, sends no Chloe session to storage, resumes verification and requests explicit public moderation',async()=>{
   const calls=[];let saved=false,reads=0;
   const client=createDurableReelClient({now,delay:async()=>{},api:async(path,init)=>{
     calls.push(path);
     if(path==='/reels/uploads')return ticket;
     if(path.endsWith('/complete'))return {id,status:'queued'};
     if(path==='/reels/uploads/'+id)return {id,state:++reads===1?'processing':'ready'};
     if(path==='/reels/publications'){const body=JSON.parse(init.body);assert.equal(body.metadata.text,'Dinner');return {id,status:'pending'};}
     throw Error('Unexpected path');
   },fetcher:async(url,init)=>{assert.equal(url,ticket.uploadUrl);assert.ok(saved);assert.equal(init.method,'PUT');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');assert.deepEqual(init.headers,{'Content-Type':'video/mp4'});return new Response(null,{status:200});}});
   assert.equal(await client.upload(new Blob([new Uint8Array(96)],{type:'video/mp4'}),{onReserved:async value=>{assert.equal(value,id);saved=true;}}),id);
   assert.equal((await client.waitReady(id)).state,'ready');
   await assert.rejects(client.publish(id,{text:'Dinner'},true,false));
   assert.equal((await client.publish(id,{text:'Dinner'},true,true)).status,'pending');
   assert.equal(calls.filter(x=>x==='/reels/publications').length,1);
 });
 it('rejects an expired ticket or any unexpected host/object before uploading',()=>{
   assert.throws(()=>verifyDurableUploadTicket({...ticket,uploadUrl:ticket.uploadUrl.replace('ebvxalfksspuclrfstmh.supabase.co','attacker.example')},'video/mp4',now()));
   assert.throws(()=>verifyDurableUploadTicket({...ticket,uploadUrl:ticket.uploadUrl.replace(id,'different')},'video/mp4',now()));
   assert.throws(()=>verifyDurableUploadTicket(ticket,'video/mp4',Date.parse('2026-12-22T13:00:00Z')));
 });
 it('uses verified recipe and creator data and rejects spoofed fields, private recipes, captions with contact details',async()=>{
   let recipe={id:'r1',title:'Verified recipe',revision:'v1',source:'community',privacy:'public',meals:['dinner'],cuisine:'Ghanaian',minutes:30};
   let creator={username:'fixture',isPrivate:false};const policy=createDurableReelMetadataPolicy({resolveRecipe:async()=>recipe,resolveCreator:async()=>creator});
   const actor={id:'owner',name:'Fixture Chef',username:'fixture'};
   const data=await policy.prepare(actor,{text:'Dinner',recipeId:'r1',recipeRevision:'v1',cuisine:'Other',minutes:17});
   assert.equal(data.recipeTitle,'Verified recipe');assert.equal(data.authorName,'Fixture Chef');assert.equal(data.cuisine,'Ghanaian');assert.equal(data.minutes,30);
   await assert.rejects(policy.prepare(actor,{text:'Dinner',recipeId:'r1',recipeRevision:'v1',authorName:'Fake'}));
   await assert.rejects(policy.prepare(actor,{text:'Message me at someone@example.test',recipeId:'r1',recipeRevision:'v1'}));
   creator={...creator,isPrivate:true};assert.equal(await policy.stillVisible(data,actor.id),false);await assert.rejects(policy.prepare(actor,{text:'Dinner',recipeId:'r1',recipeRevision:'v1'}),{status:403});creator={...creator,isPrivate:false};
   recipe={...recipe,privacy:'followers'};assert.equal(await policy.stillVisible(data),false);
   await assert.rejects(policy.prepare(actor,{text:'Dinner',recipeId:'r1',recipeRevision:'v1'}),{status:404});
 });
});
