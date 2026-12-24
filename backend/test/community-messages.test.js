import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import {createDurableCommunityMessages,mutualCommunityContacts,combineMessageNotices} from '../community-messages.js';
describe('private durable community messages',function(){
 this.timeout(20000);let db,a,b;
 beforeEach(async()=>{db=new PGlite();await db.exec('create table cuisine_documents(key text primary key,payload jsonb not null)');a=createDurableCommunityMessages(db);b=createDurableCommunityMessages(db);});
 afterEach(async()=>{await db.close();});
 const requestId='9d7c61fc-67e9-41c2-933a-3a4c951127d2';
 const draft={fromId:'alice',fromName:'Alice',toId:'ben',toName:'Ben',body:'Try the recipe!',requestId};
 it('persists into independently read private inboxes and deduplicates retries',async()=>{const first=await a.send(draft);const retry=await b.send(draft);assert.equal(first.id,retry.id);assert.deepEqual(await a.list('alice'),[first]);assert.deepEqual(await b.list('ben'),[first]);assert.deepEqual(await b.list('other'),[]);await assert.rejects(()=>b.send({...draft,body:'changed'}),{status:409});assert.equal((await b.list('ben')).length,1);});
 it('imports only the participant legacy history and derives recipient notices',async()=>{const old={...draft,id:'old',at:1,read:false,requestId:'2d7c61fc-67e9-41c2-933a-3a4c951127d2'};await db.query('insert into cuisine_documents values($1,$2::jsonb)',['studio-sessions.json',JSON.stringify({messages:[old]})]);assert.equal((await a.list('alice'))[0].id,'old');assert.deepEqual(await b.list('stranger'),[]);const first=await a.send(draft);assert.equal((await b.list('ben')).length,2);assert.equal(combineMessageNotices([], [first], 'ben').length,1);assert.equal(combineMessageNotices([], [first], 'alice').length,0);});
 it('matches only accepted mutual ID links, never name collisions',()=>{const store={profiles:[{id:'ben',name:'Ben'},{id:'other',name:'Ben'}],follows:[{followerId:'alice',hostId:'ben',status:'accepted'},{followerId:'ben',hostId:'alice',status:'accepted'},{followerId:'alice',hostId:'other',status:'pending'},{followerId:'other',hostId:'alice',status:'accepted'}]};assert.deepEqual(mutualCommunityContacts(store,'alice').map(x=>x.id),['ben']);});
});