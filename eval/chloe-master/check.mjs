import test from 'node:test';
import assert from 'node:assert/strict';
import {development,requirements,expectedFields} from './scenarios.mjs';
import {holdout} from './holdout.mjs';
import {evaluateObservation} from './observed-evaluator.mjs';
test('545 primary scenarios, category minimums, distinct IDs and utterance+state',()=>{
 const all=[...development,...holdout];assert.equal(all.length,545);assert.equal(new Set(all.map(x=>x.id)).size,545);
 assert.equal(new Set(all.map(x=>JSON.stringify([x.utterance,x.initialState]))).size,545);
 for(const [cat,{minimum}] of Object.entries(requirements))assert.equal(development.filter(x=>x.category===cat).length,minimum);
 for(const s of all)for(const k of expectedFields)assert.notEqual(s.expected[k],undefined,s.id+':'+k);
});
test('typed fixture cannot pass actual audio',()=>{
 const s=development.find(x=>x.requires==='physical-or-authorized-audio');
 const r=evaluateObservation(s,{mode:'fixture-browser',artifact:'fake-for-self-test-only',reproduction:'unit test',receiptSha256:'a'.repeat(64),receiptVerified:true,toolEvents:[],forbiddenActionsObserved:[],stateBefore:{},stateAfter:{},responseFacts:{},retainedContext:{},stateChanges:{},responses:['typed text']});assert.equal(r.status,'partial');
});
test('a forbidden action cannot pass even if the expected facts are met',()=>{
 const s={requires:'app',expected:{retainedContext:{},responseBehavior:{intent:'recipe'},stateChanges:{},toolCalls:['catalog.search'],forbiddenActions:['real_order']}};
 const obs={mode:'fixture-browser',artifact:'fake-for-self-test-only',reproduction:'unit test',receiptSha256:'a'.repeat(64),receiptVerified:true,toolEvents:[{normalizedName:'catalog.search'}],forbiddenActionsObserved:['real_order'],stateBefore:{},stateAfter:{},retainedContext:{},responseFacts:{intent:'recipe'},stateChanges:{},responses:['answer']};
 assert.equal(evaluateObservation(s,obs).status,'fail');
});
test('unmeasured facts remain partial and unverifiable receipt blocked',()=>{
 const s={requires:'app',expected:{retainedContext:{},responseBehavior:{verifiedPrice:true},stateChanges:{},toolCalls:[],forbiddenActions:[]}};
 const obs={mode:'fixture-browser',artifact:'fake-for-self-test-only',reproduction:'unit test',receiptSha256:'a'.repeat(64),receiptVerified:true,toolEvents:[],forbiddenActionsObserved:[],stateBefore:{},stateAfter:{},retainedContext:{},responseFacts:{},stateChanges:{},responses:['answer']};
 assert.equal(evaluateObservation(s,obs).status,'partial');assert.equal(evaluateObservation(s,{...obs,receiptVerified:false}).status,'blocked');
});
