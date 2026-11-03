import assert from 'node:assert/strict';
import {createStudio,notify,inbox} from '../studio.js';
describe('Shared Community and Reels notifications',()=>{
 it('deduplicates a social notice and keeps it scoped by account rather than display name',()=>{const store=createStudio();notify(store,'one','A cook liked your Reel.','',{kind:'community',postId:'post-1',key:'like-1',personName:'Same name'});notify(store,'one','A cook liked your Reel.','',{kind:'community',postId:'post-1',key:'like-1'});assert.equal(inbox(store,{personId:'one',name:'Same name'}).notices.length,1);assert.equal(inbox(store,{personId:'two',name:'Same name'}).notices.length,0);assert.equal(inbox(store,{personId:'one'}).notices[0].postId,'post-1');});
});
