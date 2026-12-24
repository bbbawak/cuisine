import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCommerceSession} from './chloe-commerce-session.js';
import {commerceVoiceIntent} from './chloe-commerce-intent.js';
const now=Date.parse('2026-01-01T12:00Z');
const products={limes:{id:'lime',name:'Fresh lime',priceCents:100,requiresOptions:false},cilantro:{id:'cil',name:'Cilantro bunch',priceCents:200,requiresOptions:false},water:{id:'water',name:'Water case 24 pack',priceCents:1000,requiresOptions:false}};
test('typed/spoken-equivalent intents and card actions share exact current basket and previous quote',async()=>{
 const calls=[];const session=createCommerceSession({now:()=>now,providerFor:()=>({
  discover:async()=>({status:'ok',stores:[{id:'fixture',name:'Fixture Market'}]}),
  menu:async({query})=>({items:products[query]?[products[query]]:[],orderable:true}),
  quote:async(input)=>{calls.push(input);return {quoteId:'quote-'+calls.length,totalCents:input.items.reduce((n,i)=>n+Object.values(products).find(p=>p.id===i.id).priceCents*i.quantity,100),orderApiFeeCents:0,currency:'USD',expiresAt:new Date(now+600000).toISOString(),fulfillment:input.fulfillment,orderPlacementEnabled:false};}
 })});
 session.activate('a',{zipCode:'30303'});
 const say=text=>session.utterance(text,'a');
 const act=action=>session.dispatch(action,'a');
 async function productsAndQuote(){
  await act({type:'discover'});await act({type:'selectStore',storeId:'fixture'});
  for(const l of session.view().state.lines)await act({type:'selectItem',lineId:l.lineId,itemId:l.candidates[0].id,quantity:l.quantity});
  await act({type:'reviewAddress',recipient:{name:'Synthetic',phone:'2025550100'},address:{line1:'Synthetic',city:'Fixture',state:'GA',postalCode:'30303'},consent:true});
  await act({type:'quote'});
 }
 assert.match((await say('Get me two limes and a bunch of cilantro before dinner')).message,/actual time/);
 await productsAndQuote();const q=session.view().quote;
 assert.equal(q.totalCents,500);assert.equal(q.deadlineStatus,'unknown');assert.equal(session.view().state.deadlinePending,true);assert.equal(session.view().state.review,null);
 await say('Add a case of water');assert.equal(session.view().quote,null);assert.equal(session.view().previous.quote.quoteId,q.quoteId);
 await productsAndQuote();
 await say('Actually, remove the cilantro and make it pickup');await say('Keep everything under $20');
 assert.equal(session.view().state.fulfillment,'pickup');assert.equal(session.view().state.budgetCents,2000);
 await productsAndQuote();assert.equal(session.view().quote.totalCents,1300);assert.equal(session.view().quote.budgetStatus,'met');assert.equal(session.view().quote.deadlineStatus,'unknown');
 assert.deepEqual(calls.map(q=>q.items.map(i=>i.id+':'+i.quantity)),[['lime:2','cil:1'],['lime:2','cil:1','water:1'],['lime:2','water:1']]);
 const stale=await act({type:'approve',quoteId:q.quoteId,revision:q.revision,consent:true});assert.equal(stale.status,'approval_blocked');
 assert.equal(await session.utterance('get me two limes','other'),null);
 session.activate('b');assert.equal(session.view().state.lines.length,0);assert.equal(session.view().quote,null);assert.equal(session.view().previous,null);
});
test('in-flight result is discarded on account switch',async()=>{
 let release;const session=createCommerceSession({providerFor:()=>({discover:()=>new Promise(r=>release=r)})});
 session.activate('a',{zipCode:'30303'});const old=session.dispatch({type:'discover'},'a');
 await new Promise(r=>setImmediate(r));session.activate('b');release({status:'ok',stores:[{id:'private',name:'Other account store'}]});
 assert.equal((await old).status,'stale');assert.equal(session.view().state.stores.length,0);assert.equal(session.view().actorId,'b');
});
test('ambiguity, irrelevant recipes, explicit quote approval and purchase do not trigger tool calls',()=>{
 assert.equal(commerceVoiceIntent('How do I cook rice?',null),null);assert.equal(commerceVoiceIntent('Add two limes to my grocery list',null),null);assert.equal(commerceVoiceIntent('Find Italian restaurants',null),null);assert.equal(commerceVoiceIntent('30303',null),null);
 assert.equal(commerceVoiceIntent('I want to buy the order',null).kind,'clarify');
 assert.equal(commerceVoiceIntent('Approve the quote',null).kind,'clarify');
 assert.equal(commerceVoiceIntent('Add some water',{lines:[{name:'limes'}]}).kind,'clarify');
});
