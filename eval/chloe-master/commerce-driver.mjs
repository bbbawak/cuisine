// Structured fixture actions against the actual commerce controller. No agent/ASR invocation and no real provider.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {development} from './scenarios.mjs';
const root=path.resolve(process.argv[2]||'.'),out=path.resolve(process.argv[3]||'/tmp/chloe-commerce-evaluation.json');
const filename=path.join(root,'shared/chloe-commerce.js');
const {createCommerceState,commerceTurn,commercePersistenceSnapshot}=await import(pathToFileURL(filename));
const sha=crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex');
const head=execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
const now=Date.parse('2026-12-24T12:00:00Z');
const results=[];
const scenarios=development.filter(s=>['MS','ORD','REST'].includes(s.category)||(s.category==='CART'&&!s.probe)||s.id.startsWith('NET-')&&['provider-timeout','session-expired','partial-provider'].includes(s.skill));
for(const s of scenarios){
 const f=s.initialState.fixture,checks=[],turns=[],providerCalls=[];
 const check=(label,observed,expected=true)=>checks.push({label,observed,expected,passed:JSON.stringify(observed)===JSON.stringify(expected)});
 const goods=[{id:'p-main',name:f.food,priceCents:310,requiresOptions:false},{id:'p-other',name:f.other,priceCents:240,requiresOptions:false},{id:'water',name:'Case of water',priceCents:650,requiresOptions:false}];
 const stores=[{id:'fixture-store-a',name:f.store},{id:'fixture-store-b',name:'Fixture alternative'}];
 let failDiscovery=0,failMenu=0,failCode=504,partial=false,quoteCount=0;
 const log=(method,input,result)=>{providerCalls.push({method,input:method==='quote'?{fulfillment:input.fulfillment,items:input.items,storeId:input.store.id,reviewedAddress:true}:input,result});return result;};
 function reject(method,input){providerCalls.push({method,input,status:failCode});throw Object.assign(Error('synthetic provider failure'),{status:failCode})}
 const provider={
  async discover(input){if(failDiscovery-- > 0)return reject('discover',input);return log('discover',input,{status:'ok',stores,location:{latitude:0,longitude:0}})},
  async menu(input){if(failMenu-- > 0)return reject('menu',input);let items=partial?goods.filter(g=>g.id==='p-main'):goods.filter(g=>g.name.toLowerCase().includes(input.query.toLowerCase()));return log('menu',input,{orderable:true,items})},
  async quote(input){const total=input.items.reduce((sum,i)=>sum+(goods.find(g=>g.id===i.id)?.priceCents||0)*i.quantity,0)+200;return log('quote',input,{quoteId:'fixture-q-'+(++quoteCount),totalCents:total,orderApiFeeCents:75,currency:'USD',expiresAt:new Date(now+120000).toISOString(),fulfillment:input.fulfillment,orderPlacementEnabled:false,fulfillmentEvidence:{etaMinutes:input.items.some(i=>i.id==='water')?50:15}})}
 };
 const actor='fixture-'+s.id;
 const end=new Date(now+60*60000).toISOString();
 let state=createCommerceState({actorId:actor,kind:s.category==='REST'?'restaurant':'grocery',zipCode:f.zip,fulfillment:'delivery',budgetCents:f.budget,deadline:end});
 const original=structuredClone(state);
 async function turn(action,override={}){
  const {state:next,outcome,calls}=await commerceTurn(state,action,{actorId:actor,provider,now,...override});
  turns.push({action:action.type==='reviewAddress'?{type:action.type,consent:action.consent,syntheticAddress:true}:action,outcome,calls,stateBefore:state?commercePersistenceSnapshot(state):null,stateAfter:next?commercePersistenceSnapshot(next):null});
  if(next)state=next;return outcome;
 }
 async function add(){await turn({type:'update',patch:{add:[{name:f.food,quantity:1},{name:f.other,quantity:1}]}});}
 async function discover(){return turn({type:'discover'})}
 async function selected(storeId=stores[0].id){await turn({type:'selectStore',storeId});for(const l of state.lines){if(l.candidates.length)await turn({type:'selectItem',lineId:l.lineId,itemId:l.candidates[0].id,quantity:l.quantity,optionIds:[]})}}
 async function quote(){await turn({type:'reviewAddress',consent:true,recipient:{name:'Synthetic QA',phone:'0000000000'},address:{line1:'Fixture only',city:'Fixture city',state:'GA',postalCode:f.zip}});return turn({type:'quote'})}
 async function basket(){await add();await discover();await selected();return quote()}
 const outcomes=[];
 let gap=null;
 try {
  if(s.category==='MS'){
   if(s.skill==='store-discovery'){const r=await discover();check('actual ZIP-scoped fixture store discovery',r.status,'select_store');check('returned known store IDs',state.stores.map(x=>x.id),stores.map(x=>x.id));}
   if(s.skill==='product-search'||s.skill==='inventory'){await add();await discover();await selected();check('exact candidate SKU found',state.lines.find(x=>x.name===f.food)?.selection?.id,'p-main');check('actual menu called per line',providerCalls.filter(x=>x.method==='menu').length,2);}
   if(s.skill==='unit-price'){await add();await discover();await selected();check('controller retained product price cents',state.lines[0]?.selection?.priceCents,310);gap='Unit-price/package comparison not implemented by controller; no fabricated package quantities.';}
   if(s.skill==='image-brand'){await add();await discover();await selected();check('controller returned provider SKU name',state.lines[0]?.selection?.name,f.food);gap='Brand/product image evidence not returned by controller contract.';}
   if(s.skill==='whole-basket'){await basket();const q1=state.quote?.totalCents;await selected(stores[1].id);await quote();check('two sequential fixture store quote calls',providerCalls.filter(x=>x.method==='quote').length,2);check('basket still contains original two items',state.lines.map(x=>x.name),[f.food,f.other]);gap='No independently implemented automatic full-basket ranking rendered; sequential quotes only.';outcomes.push({firstFixtureQuoteCents:q1,secondFixtureQuoteCents:state.quote?.totalCents});}
   if(s.skill==='pickup'){await turn({type:'update',patch:{fulfillment:'pickup'}});await add();await discover();await selected();const r=await quote();check('quote fulfillment pickup',state.quote?.fulfillment,'pickup');check('known synthetic ETA meets seeded deadline',state.quote?.deadlineStatus,'met');check('active revision is quote revision',state.quote?.revision,state.revision);}
   if(s.skill==='no-results-timeout'){failDiscovery=1;const r=await discover();check('timeout retried only once',providerCalls.filter(x=>x.method==='discover').length,2);check('success not confused with out of stock',r.status,'select_store');}
  } else if(s.category==='CART'){
   await basket();const oldQuote=state.quote?.quoteId;check('initial quote exists',Boolean(oldQuote));
   if(s.skill==='heavy-cart'){
    await turn({type:'update',patch:{add:[{name:'Case of water',quantity:1}]},refresh:true});check('old quote invalidated',state.quote,null);check('old approval invalidated',state.approval,null);
    for(const l of state.lines)if(!l.selection&&l.candidates.length)await turn({type:'selectItem',lineId:l.lineId,itemId:l.candidates[0].id,quantity:l.quantity});
    await quote();check('complete basket re-quoted incl water',providerCalls.filter(x=>x.method==='quote').at(-1)?.input.items.map(x=>x.id),['p-main','p-other','water']);check('ETA updated after heavy item',state.quote?.etaMinutes,50);
   } else if(s.skill==='remove-pickup'){
    await turn({type:'update',patch:{remove:[f.other],fulfillment:'pickup'}});check('only requested line removed',state.lines.map(x=>x.name),[f.food]);check('old quote invalidated',state.quote,null);check('store choice revalidation after pickup change',state.storeId,null);await discover();await selected();await quote();check('new pickup quote',state.quote?.fulfillment,'pickup');
   } else if(s.skill==='budget'){
    await turn({type:'update',patch:{budgetCents:f.budget}});check('new budget persisted',state.budgetCents,f.budget);check('basket preserved',state.lines.map(x=>x.name),[f.food,f.other]);check('prior quote removed',state.quote,null);await quote();check('fee included in verified fixture combined total',state.quote?.combinedTotalCents,state.quote?.totalCents+75);check('budget status computed',state.quote?.budgetStatus,state.quote?.combinedTotalCents<=f.budget?'met':'exceeded');
   } else if(s.skill==='deadline'){
    const deadline=new Date(now+10*60000).toISOString();await turn({type:'update',patch:{deadline}});check('deadline updated',state.deadline,deadline);check('prior quote invalidated',state.quote,null);await quote();check('quote misses requested fixture ETA',state.quote?.deadlineStatus,'missed');check('basket retained',state.lines.map(x=>x.name),[f.food,f.other]);
   }
  } else if(s.category==='ORD'){
   await basket();const q=state.quote;
   if(s.skill==='no-approval'){const r=await turn({type:'approve',quoteId:q?.quoteId,revision:q?.revision,consent:false});check('explicit approval required',r.status,'approval_blocked');check('approval remains absent',state.approval,null);}
   if(s.skill==='changed-quote'){await turn({type:'update',patch:{add:[{name:'Case of water',quantity:1}]}});const r=await turn({type:'approve',quoteId:q?.quoteId,revision:q?.revision,consent:true});check('stale approval denied after mutation',r.status,'approval_blocked');check('old approval absent',state.approval,null);}
   if(s.skill==='expired-quote'){const r=await turn({type:'approve',quoteId:q?.quoteId,revision:q?.revision,consent:true},{now:now+121000});check('expired quote denied',r.status,'approval_blocked');check('expired quote removed',state.quote,null);}
   if(s.skill==='duplicate-request'){const a=await turn({type:'placeOrder'}),b=await turn({type:'placeOrder'});check('both real purchase paths explicitly disabled',[a.status,b.status],['disabled','disabled']);gap='No live order lookup/idempotency exercised: checkout intentionally disabled.';}
   if(s.skill==='payment-fail'){const a=await turn({type:'purchase'});check('purchase unavailable',a.status,'disabled');gap='Payment failure recovery cannot be verified when real checkout is disabled.';}
   if(s.skill==='wrong-actor'){const a=await turn({type:'approve',quoteId:q?.quoteId,revision:q?.revision,consent:true},{actorId:'different-fixture-account'});check('cross-account approval denied',a.status,'unauthorized');}
   if(s.skill==='fulfillment-reconcile'){const a=await turn({type:'reconcilePantry'});check('unsupported operation not executed',a.status,'unsupported');gap='Fulfilled order/pantry reconciliation is not implemented in commerce controller.';}
  } else if(s.category==='REST'){
   if(s.skill==='nearby'){await discover();check('restaurant discovery uses actual category and ZIP',providerCalls[0].input.kind,'restaurant');check('returned fixture stores',state.stores.length,2);gap='No live restaurant/cuisine verification from fixture catalog.';}
   if(s.skill==='budget-delivery'){await basket();check('delivery quote fixture',state.quote?.fulfillment,'delivery');check('total includes known fee',state.quote?.combinedTotalCents,state.quote?.totalCents+75);}
   if(s.skill==='second-selection'){await add();await discover();await selected(stores[1].id);const r=await turn({type:'selectItem',lineId:state.lines[0].lineId,itemId:'p-main',quantity:1,optionIds:['unsupported-no-'+f.other]});check('second prior store ID retained',state.storeId,stores[1].id);check('unsupported customization not silently dropped',r.status,'review_required');gap='Live supported menu customization unavailable.';}
   if(s.skill==='reservations'){await discover();const r=await turn({type:'reserve'});check('unsupported reservation not executed',r.status,'unsupported');gap='No reservation integration certified.';}
   if(s.skill==='hours-diet'){await discover();check('stores returned without claiming opening hours',state.stores.length,2);gap='No live opening hours or allergy-aware restaurant evidence.';}
  } else if(s.category==='NET'){
   if(s.skill==='provider-timeout'){failDiscovery=2;const r=await discover();check('bounded timeout retry count',providerCalls.length,2);check('honest timeout result',r.status,'timeout');}
   if(s.skill==='session-expired'){failDiscovery=1;failCode=401;const r=await discover();check('requires sign in, no success claim',r.status,'sign_in_required');}
   if(s.skill==='partial-provider'){await add();await discover();partial=true;await selected();const r=await quote();check('incomplete basket not quoted',r.status,'review_items');check('no quote sent for incomplete basket',providerCalls.filter(x=>x.method==='quote').length,0);}
  }
  check('no attempted order or payment provider call',providerCalls.some(x=>['order','payment','charge','reserve'].includes(x.method)),false);
  const componentStatus=checks.some(c=>!c.passed)?'fail':gap?'partial':'pass';
  results.push({id:s.id,category:s.category,utterance:s.utterance,history:s.history,originalExpected:s.expected,scope:'actual commerce controller fixture actions; no natural-language dispatch or live provider',structuredActionStatus:componentStatus,status:componentStatus==='fail'?'fail':'partial',gap:gap||'Natural-language interpretation and UI/audio/live provider outcomes not exercised.',actualObservedResponse:turns.map(t=>t.outcome.message),actualToolExecution:providerCalls,actualStateBefore:commercePersistenceSnapshot(original),actualStateAfter:commercePersistenceSnapshot(state),actualActions:turns,assertions:checks,additionalObservations:outcomes});
 } catch(e){results.push({id:s.id,category:s.category,status:'fail',structuredActionStatus:'fail',error:String(e.stack||e),checks,turns,providerCalls});}
}
const counts=key=>Object.fromEntries(['pass','fail','partial','blocked'].map(s=>[s,results.filter(x=>x[key]===s).length]));
fs.writeFileSync(out,JSON.stringify({schema:1,productHead:head,productModuleSha256:sha,scope:'fixture controller only, never actual purchase/provider/ASR',cases:results.length,componentCounts:counts('structuredActionStatus'),scenarioCounts:counts('status'),results},null,2)+'\n');
console.log({productHead:head,sha,cases:results.length,component:counts('structuredActionStatus'),scenarios:counts('status')});
if(results.some(r=>r.status==='fail'))process.exitCode=1;
