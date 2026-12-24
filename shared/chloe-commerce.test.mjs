import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCommerceState,commerceTurn,commercePersistenceSnapshot} from './chloe-commerce.js';
const now=Date.parse('2026-01-01T12:00:00Z');
const actorId='fixture-account';
const address={line1:'Fixture address',city:'Fixture city',state:'GA',postalCode:'30303'};
const recipient={name:'Fixture name',phone:'2025550100'};
const catalog={
 limes:{id:'lime-single',name:'Single fresh lime',priceCents:80,requiresOptions:false},
 'fresh coriander leaves':{id:'cilantro',name:'Fresh coriander leaves bunch',priceCents:220,requiresOptions:false},
 'case of water':{id:'water24',name:'Water 24 × 500 mL case',priceCents:1150,requiresOptions:false},
 chicken:{id:'chicken',name:'Chicken pasta',priceCents:1850,requiresOptions:true,groups:[{id:'mods',name:'Customizations',min:0,max:1,choices:[{id:'no-mushrooms',name:'No mushrooms',priceCents:0}]}]}
};
function fixture(overrides={}){
 const calls=[];
 const provider={
  async discover(input){calls.push(['discover',input]);assert.equal('address' in input,false);return {status:'ok',stores:[{id:'store',name:'Fixture market'}],location:{latitude:33,longitude:-84}};},
  async menu(input){calls.push(['menu',input]);assert.equal('recipient' in input,false);const item=catalog[input.query];return {items:item?[item]:[],orderable:true};},
  async quote(input){calls.push(['quote',input]);const totalCents=input.items.reduce((n,i)=>n+Object.values(catalog).find(v=>v.id===i.id).priceCents*i.quantity,200);return {quoteId:'q'+calls.length,currency:'USD',totalCents,expiresAt:new Date(now+600000).toISOString(),fulfillment:input.fulfillment,orderPlacementEnabled:false,fulfillmentEvidence:{etaMinutes:20},taxCents:100,serviceFeeCents:100,orderApiFeeCents:0};},
  ...overrides
 };
 return {provider,calls};
}
function harness(f=fixture(),initial={}){
 let state=createCommerceState({actorId,zipCode:'30303',...initial});
 const receipts=[];
 const step=async(action,opts={})=>{const r=await commerceTurn(state,action,{actorId,provider:f.provider,now,...opts});state=r.state;receipts.push({action:action.type,status:r.outcome.status,calls:r.calls});return r;};
 const select=async()=>{await step({type:'discover'});await step({type:'selectStore',storeId:'store'});for(const l of state.lines){assert.ok(l.candidates.length);await step({type:'selectItem',lineId:l.lineId,itemId:l.candidates[0].id,quantity:l.quantity,optionIds:[]});}};
 const review=()=>step({type:'reviewAddress',recipient,address,consent:true});
 return {step,select,review,get state(){return state},receipts,...f};
}
test('mandatory basket mutation workflow revalidates full baskets and preserves exact prior quote',async()=>{
 const h=harness(fixture(),{deadline:'2026-01-01T13:00:00Z'});
 await h.step({type:'update',patch:{add:[{name:'limes',quantity:2,unit:'each'},{name:'cilantro',quantity:1,unit:'bunch'}]}});
 await h.select();await h.review();const first=(await h.step({type:'quote'})).state.quote;
 assert.equal(first.totalCents,580);
 await h.step({type:'approve',quoteId:first.quoteId,revision:first.revision,consent:true});
 assert.ok(h.state.approval);
 await h.step({type:'update',patch:{add:[{name:'case of water',quantity:1,unit:'case'}]},refresh:true});
 assert.equal(h.state.quote,null);assert.equal(h.state.approval,null);assert.equal(h.state.previous.quote.quoteId,first.quoteId);
 const water=h.state.lines.find(l=>l.name==='case of water');
 await h.step({type:'selectItem',lineId:water.lineId,itemId:'water24',quantity:1});
 const second=(await h.step({type:'quote'})).state.quote;
 assert.equal(second.totalCents,1730);
 await h.step({type:'update',patch:{remove:['cilantro'],fulfillment:'pickup'}});
 assert.deepEqual(h.state.lines.map(l=>l.name),['limes','case of water']);assert.equal(h.state.deadline,'2026-01-01T13:00:00Z');assert.equal(h.state.review,null);
 await h.select();await h.review();await h.step({type:'quote'});
 await h.step({type:'update',patch:{budgetCents:2000}});assert.equal(h.state.quote,null);
 const final=await h.step({type:'quote'});assert.equal(final.outcome.status,'quote_review');assert.equal(final.state.quote.totalCents,1510);
 assert.deepEqual(h.calls.filter(c=>c[0]==='quote').map(c=>c[1].items.map(i=>i.id+':'+i.quantity)),[['lime-single:2','cilantro:1'],['lime-single:2','cilantro:1','water24:1'],['lime-single:2','water24:1'],['lime-single:2','water24:1']]);
 assert.equal(h.calls.filter(c=>c[0]==='quote').at(-1)[1].fulfillment,'pickup');
 assert.equal(h.calls.some(c=>c[0]==='purchase'),false);
 assert.equal(commercePersistenceSnapshot(h.state).review,null);
});
test('provider timeout retry is distinct from genuine zero and unrelated synonym filtered',async()=>{
 let attempts=0;
 const h=harness(fixture({async menu({query}){if(query==='cilantro'&&attempts++===0)throw Object.assign(Error(),{status:504});return {items:query==='cilantro'?[]:[{id:'seed',name:'Ground coriander seed',priceCents:100,requiresOptions:false}],orderable:true};}}));
 await h.step({type:'update',patch:{add:[{name:'cilantro',quantity:1}]}});
 await h.step({type:'discover'});const r=await h.step({type:'selectStore',storeId:'store'});
 assert.deepEqual(r.calls.map(c=>c.status),['timeout','returned','returned']);assert.equal(h.state.lines[0].candidates.length,0);
});
test('cross-account isolation, no address until consent, partial basket never quoted',async()=>{
 const h=harness();const unauthorized=await commerceTurn(h.state,{type:'discover'},{actorId:'other',provider:h.provider,now});assert.equal(unauthorized.state,null);assert.equal(h.calls.length,0);
 await h.step({type:'update',patch:{add:[{name:'limes',quantity:2}]}});
 await h.select();const noAddress=await h.step({type:'quote'});assert.equal(noAddress.outcome.status,'review_address');
 assert.equal((await h.step({type:'reviewAddress',recipient,address,consent:false})).outcome.status,'review_address');
 await h.review();h.provider.menu=async()=>({items:[],orderable:true});assert.equal((await h.step({type:'quote'})).outcome.status,'partial_basket');assert.equal(h.calls.some(c=>c[0]==='quote'),false);
});
test('over budget, stale revision, expiration and unknown ETA prohibit approval; no purchase route',async()=>{
 const h=harness(fixture(),{budgetCents:100});
 await h.step({type:'update',patch:{add:[{name:'limes',quantity:2}]}});
 await h.select();await h.review();const quote=await h.step({type:'quote'});assert.equal(quote.outcome.status,'over_budget');
 assert.equal((await h.step({type:'approve',revision:h.state.revision,quoteId:quote.state.quote.quoteId,consent:true})).outcome.status,'approval_blocked');
 await h.step({type:'update',patch:{budgetCents:1000}});await h.step({type:'quote'});
 const q=h.state.quote;assert.equal((await h.step({type:'approve',revision:q.revision-1,quoteId:q.quoteId,consent:true})).outcome.status,'approval_blocked');
 assert.equal((await h.step({type:'approve',revision:q.revision,quoteId:q.quoteId,consent:true},{now:now+700000})).outcome.status,'approval_blocked');
 assert.equal((await h.step({type:'placeOrder'})).outcome.status,'disabled');
 await h.step({type:'update',patch:{deadline:'2026-01-01T13:00:00Z'}});
 h.provider.quote=async input=>({quoteId:'unknown-eta',totalCents:400,currency:'USD',expiresAt:new Date(now+600000).toISOString(),fulfillment:input.fulfillment,orderPlacementEnabled:false,orderApiFeeCents:0});
 assert.equal((await h.step({type:'quote'})).outcome.status,'deadline_unknown');
 assert.equal((await h.step({type:'approve',revision:h.state.revision,quoteId:h.state.quote.quoteId,consent:true})).outcome.status,'approval_blocked');
});
test('restaurant modifier is preserved and explicitly validates unsupported requests',async()=>{
 const h=harness(fixture(),{kind:'restaurant',budgetCents:3000});
 await h.step({type:'update',patch:{query:'Italian',add:[{name:'chicken',quantity:1}]}});
 await h.step({type:'discover'});await h.step({type:'selectStore',storeId:'store'});
 const line=h.state.lines[0];
 assert.equal((await h.step({type:'selectItem',lineId:line.lineId,itemId:'chicken',quantity:1,optionIds:['fake']})).outcome.status,'review_required');
 await h.step({type:'selectItem',lineId:line.lineId,itemId:'chicken',quantity:1,optionIds:['no-mushrooms']});
 await h.review();const q=await h.step({type:'quote'});assert.equal(q.outcome.status,'quote_review');assert.equal(h.calls.at(-1)[1].items[0].optionIds[0],'no-mushrooms');
});
