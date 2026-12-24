// Provider-neutral, quote-only commerce state machine. No order/payment method
// exists here. Caller must persist per-authenticated-account and serialize turns.
const clean = (v,n=120) => typeof v === 'string' && v.trim() && v.length<=n && !/[\x00-\x1f\x7f]/.test(v) ? v.trim() : null;
const integer = (v,min,max) => Number.isSafeInteger(v)&&v>=min&&v<=max;
const copy = value => JSON.parse(JSON.stringify(value));
const mode = v => ['pickup','delivery'].includes(v);
const kind = v => ['grocery','restaurant'].includes(v);
const zip = v => typeof v==='string'&&/^\d{5}$/.test(v);
const date = v => typeof v==='string'&&Number.isFinite(Date.parse(v));
const canonical = v => v.trim().toLowerCase().replace(/\s+/g,' ');
const answer = (state,status,message,calls=[],details={}) => ({state,outcome:{status,message,...details},calls});
const cents = v => integer(v,0,35000);
const price = v => cents(v)?v:null;

export function createCommerceState({actorId,kind:category='grocery',zipCode=null,fulfillment='delivery',budgetCents=null,deadline=null}={}) {
 if(!clean(actorId,350)||!kind(category)||!mode(fulfillment)||zipCode!==null&&!zip(zipCode)||budgetCents!==null&&!cents(budgetCents)||deadline!==null&&!date(deadline))throw Error('Invalid commerce state');
 return {actorId,kind:category,zipCode,fulfillment,budgetCents,deadline,deadlinePending:false,query:'',revision:0,nextLine:1,lines:[],stores:[],storeId:null,quote:null,approval:null,previous:null,review:null};
}
function invalidate(s) {
 if(s.quote)s.previous={revision:s.revision,quote:copy(s.quote),lines:copy(s.lines),storeId:s.storeId,fulfillment:s.fulfillment,budgetCents:s.budgetCents,deadline:s.deadline,deadlinePending:s.deadlinePending===true};
 s.revision++;s.quote=null;s.approval=null;
}
function safeItem(i) {
 if(!clean(i?.id,350)||!clean(i?.name,160)||!cents(i?.priceCents))return null;
 if(i.requiresOptions!==false&&!Array.isArray(i.groups))return null;
 return {id:i.id,name:i.name,priceCents:i.priceCents,requiresOptions:i.requiresOptions!==false,groups:i.groups||[]};
}
function validOptions(item,ids){
 if(!Array.isArray(ids)||ids.length>40||new Set(ids).size!==ids.length)return false;
 if(!item.groups.length)return !item.requiresOptions&&ids.length===0;
 const available=new Set(item.groups.flatMap(g=>g.choices.map(c=>c.id)));
 return ids.every(id=>available.has(id))&&item.groups.every(g=>{
  const count=g.choices.filter(c=>ids.includes(c.id)).length;
  return count>=g.min&&count<=g.max;
 });
}
function failure(e) {
 return e?.status===504||['AbortError','TimeoutError'].includes(e?.name)?'timeout':e?.status===401?'sign_in_required':e?.status===429?'rate_limited':'unavailable';
}
// Adapter methods return vetted server contracts. The client, not the model,
// executes these methods. No recipient/address in discovery or menu requests.
export function createCommerceProvider(request,base='') {
 const send=(path,body)=>request(base+'/api/commerce/'+path,{method:'POST',body:JSON.stringify(body)},'MealMe unavailable. Availability is unknown.',35000);
 return {
  discover:({zipCode,kind,query,fulfillment})=>send('discovery',{zipCode,type:kind,query,fulfillment}),
  menu:({store,zipCode,query,fulfillment})=>{
   if(!store?.location)throw Error('Location not confirmed');
   return send('mealme/menu',{restaurantId:store.id,zipCode,...store.location,query,fulfillment});
  },
  quote:({store,recipient,address,items,fulfillment})=>send('mealme/quote',{restaurantId:store.id,recipient,address,items,fulfillment})
 };
}
export async function commerceTurn(state, action, {actorId,provider,now=Date.now()}={}) {
 if(!state||!actorId||state.actorId!==actorId)return answer(null,'unauthorized','Sign in to access your own basket.');
 const s=copy(state), calls=[];
 const done=(status,message,details={})=>answer(s,status,message,calls,details);
 if(s.quote&&Date.parse(s.quote.expiresAt)<=now){s.quote=null;s.approval=null;}
 const store=()=>s.stores.find(x=>x.id===s.storeId);
 async function invoke(method,input,retry=false){
  // Call receipts contain operation status, never personal information.
  try {const result=await provider[method](input);calls.push({method,status:'returned'});return result;}
  catch(e){const status=failure(e);calls.push({method,status});if(retry&&status==='timeout')return invoke(method,input,false);throw Object.assign(Error(status),{commerceStatus:status});}
 }
 async function menu(line){
  let result=await invoke('menu',{store:store(),zipCode:s.zipCode,query:line.name,fulfillment:s.fulfillment},true);
  if(!Array.isArray(result?.items))throw Error('Invalid menu');
  if(result.orderable===false)return {items:[],orderable:false};
  if(result.items.length===0&&/^(?:fresh )?cilantro$/i.test(line.name)){
   result=await invoke('menu',{store:store(),zipCode:s.zipCode,query:'fresh coriander leaves',fulfillment:s.fulfillment},true);
   if(!Array.isArray(result?.items))throw Error('Invalid menu');
   result={...result,items:result.items.filter(i=>/cilantro|coriander/i.test(i.name)&&/fresh|leaves|bunch/i.test(i.name)&&!/seed|ground|powder|dried/i.test(i.name))};
  }
  return {items:result.items.map(safeItem).filter(Boolean),orderable:result.orderable};
 }
 async function refresh(){
  if(!store())return done('select_store','Choose a store before searching products.');
  for(const line of s.lines){
   const result=await menu(line);
   // No silent substitution or package conversion: exact selected SKU must
   // still appear and be supported by the provider for this fulfillment mode.
   const old=line.selection;
   line.candidates=result.items;
   const selected=old&&result.items.find(i=>i.id===old.id);
   const next=selected&&validOptions(selected,old.optionIds||[])?{...selected,quantity:old.quantity,optionIds:old.optionIds||[]}:null;
   if(old&&(!next||next.priceCents!==old.priceCents||JSON.stringify(next.groups)!==JSON.stringify(old.groups)))invalidate(s);
   line.selection=next;
  }
  return done('review_items','Review exact products and package quantities; no substitutions were accepted automatically.',{complete:s.lines.length>0&&s.lines.every(l=>l.selection),lines:s.lines});
 }
 try {
 switch(action?.type){
 case 'update':{
  const p=action.patch||{};
  const allowed=['add','remove','fulfillment','budgetCents','deadline','deadlinePending','zipCode','kind','query','storeId'];
  if(Object.keys(p).some(k=>!allowed.includes(k))||p.fulfillment!==undefined&&!mode(p.fulfillment)||p.kind!==undefined&&!kind(p.kind)||p.zipCode!==undefined&&!zip(p.zipCode)||p.budgetCents!==undefined&&p.budgetCents!==null&&!cents(p.budgetCents)||p.deadline!==undefined&&p.deadline!==null&&!date(p.deadline)||p.deadlinePending!==undefined&&typeof p.deadlinePending!=='boolean'||p.query!==undefined&&typeof p.query!=='string'||p.storeId!==undefined&&!s.stores.some(x=>x.id===p.storeId)||p.add!==undefined&&!Array.isArray(p.add)||p.remove!==undefined&&!Array.isArray(p.remove))return answer(state,'invalid','Review the requested basket change.');
  const adds=p.add||[],removes=p.remove||[];
  if(adds.length>30||removes.length>30||!adds.every(a=>clean(a?.name,80)&&integer(a.quantity,1,20)&&clean(a.unit||'item',40))||!removes.every(v=>clean(v,80)))return answer(state,'invalid','Review item names and quantities.');
  if(s.lines.length+adds.length>30)return answer(state,'invalid','Basket has reached its supported size.');
  if(removes.some(v=>!s.lines.some(l=>canonical(l.name)===canonical(v))))return answer(state,'clarify','Which existing basket item should be removed?');
  invalidate(s);
  const areaChanged=(p.zipCode!==undefined&&p.zipCode!==s.zipCode)||(p.kind!==undefined&&p.kind!==s.kind);
  const modeChanged=p.fulfillment!==undefined&&p.fulfillment!==s.fulfillment;
  const storeChanged=p.storeId!==undefined&&p.storeId!==s.storeId;
  for(const k of ['fulfillment','budgetCents','deadline','deadlinePending','zipCode','kind','query','storeId'])if(p[k]!==undefined)s[k]=p[k];
  if(p.deadline!==undefined&&p.deadline!==null)s.deadlinePending=false;
  s.query=s.query.slice(0,80);
  s.lines=s.lines.filter(l=>!removes.some(v=>canonical(l.name)===canonical(v)));
  for(const a of adds){
   const found=s.lines.find(l=>canonical(l.name)===canonical(a.name)&&canonical(l.unit)===canonical(a.unit||'item'));
   if(found){if(found.quantity+a.quantity>20)return answer(state,'invalid','Review the increased quantity.');found.quantity+=a.quantity;found.selection=null;found.candidates=[];}
   else s.lines.push({lineId:String(s.nextLine++),name:a.name.trim(),quantity:a.quantity,unit:a.unit||'item',selection:null,candidates:[]});
  }
  if(areaChanged){s.stores=[];s.storeId=null;s.review=null;}
  if(areaChanged||modeChanged||storeChanged){s.lines.forEach(l=>{l.selection=null;l.candidates=[];});}
  // Re-discover stores for a new mode, do not assume same store offers it.
  if(modeChanged){s.stores=[];s.storeId=null;s.review=null;}
  if(action.refresh===true&&store())return refresh();
  return done('updated','Basket updated. Previous quotes and approvals are no longer valid.');
 }
 case 'discover':{
  if(!zip(s.zipCode))return done('need_zip','What five-digit ZIP code should I search?');
  const result=await invoke('discover',{zipCode:s.zipCode,kind:s.kind,query:s.query,fulfillment:s.fulfillment},true);
  if(result?.status!=='ok'||!Array.isArray(result.stores))throw Error('Invalid discovery');
  invalidate(s);s.storeId=null;s.lines.forEach(l=>{l.selection=null;l.candidates=[];});
  s.stores=result.stores.filter(i=>clean(i?.id,350)&&clean(i?.name,160)).map(i=>({...i,...(result.location?{location:result.location}:{})}));
  return done(s.stores.length?'select_store':'no_matches',s.stores.length?'Choose a store; prices and availability are not yet confirmed.':'No matching stores returned. Availability is not established.',{stores:s.stores});
 }
 case 'selectStore':{
  if(!s.stores.some(i=>i.id===action.storeId))return done('invalid','Choose a returned store.');
  invalidate(s);s.storeId=action.storeId;s.lines.forEach(l=>{l.selection=null;l.candidates=[];});
  return refresh();
 }
 case 'refresh':return refresh();
 case 'selectItem':{
  const line=s.lines.find(l=>l.lineId===action.lineId),item=line?.candidates.find(i=>i.id===action.itemId);
  // Existing v2 adapter cannot prove supported customizations; never silently drop them.
  if(!item||!integer(action.quantity,1,20)||!validOptions(item,action.optionIds||[]))return done('review_required','Select an exact supported product and confirm the number of packages; customizations require further provider support.');
  const used=s.lines.some(l=>l.lineId!==line.lineId&&l.selection?.id===item.id);
  if(used)return done('review_required','The same product already satisfies another line. Review combined quantities.');
  invalidate(s);line.selection={...item,quantity:action.quantity,optionIds:action.optionIds||[]};
  return done('selected','Product and package count selected; final price and inventory need a fresh quote.');
 }
 case 'clearAddress':{invalidate(s);s.review=null;return done('review_address','Recipient or address changed. Review the updated details and obtain a fresh quote.');}
 case 'reviewAddress':{
  // Caller should supply this only following explicit UI review, not inference.
  const r=action.recipient,a=action.address;
  if(action.consent!==true||!clean(r?.name,100)||!clean(r?.phone,30)||!clean(a?.line1,200)||!clean(a?.city,80)||!/^[A-Z]{2}$/.test(a?.state||'')||!zip(a?.postalCode)||a.postalCode!==s.zipCode)return done('review_address','Review recipient and address, matching the discovery ZIP, before sharing with MealMe.');
  invalidate(s);s.review={recipient:copy(r),address:copy(a),consent:true};
  return done('address_reviewed','Recipient and address reviewed for quote only.');
 }
 case 'quote':{
  if(!store()||!s.lines.length||!s.lines.every(l=>l.selection))return done('review_items','Complete the selected-store basket first.');
  if(!s.review?.consent)return done('review_address','Confirm recipient and address before requesting a quote.');
  // Clear existing approval before network request; failed refresh never keeps old approval.
  invalidate(s);
  await refresh();
  if(!s.lines.every(l=>l.selection))return done('partial_basket','A selected product could not be verified. Review the incomplete basket; no quote requested.');
  const items=s.lines.map(l=>({id:l.selection.id,quantity:l.selection.quantity,optionIds:l.selection.optionIds||[]}));
  const result=await invoke('quote',{store:store(),recipient:s.review.recipient,address:s.review.address,items,fulfillment:s.fulfillment});
  if(!clean(result?.quoteId,120)||!cents(result.totalCents)||result.currency!=='USD'||result.fulfillment!==s.fulfillment||!date(result.expiresAt)||Date.parse(result.expiresAt)<=now||result.orderPlacementEnabled!==false)return done('unavailable','Provider did not return a valid current quote.');
  const eta=result.fulfillmentEvidence?.etaMinutes;
  const knownEta=integer(eta,0,1440)?eta:null;
  const deadlineStatus=s.deadlinePending?'unknown':s.deadline?(knownEta===null?'unknown':now+knownEta*60000<=Date.parse(s.deadline)?'met':'missed'):'none';
  // MealMe's food receipt total excludes API checkout usage. A disclosed fee
  // must count toward the user's budget; absent fee evidence never becomes zero.
  const checkoutFee=price(result.orderApiFeeCents);
  const combinedTotalCents=checkoutFee===null?null:result.totalCents+checkoutFee;
  const budgetStatus=s.budgetCents===null?'none':result.totalCents>s.budgetCents?'exceeded':combinedTotalCents===null?'unknown':combinedTotalCents<=s.budgetCents?'met':'exceeded';
  const fees=Object.fromEntries(['subtotalCents','deliveryFeeCents','serviceFeeCents','taxCents','tipCents','orderApiFeeCents'].map(k=>[k,price(result[k])]));
  s.quote={...fees,combinedTotalCents,quoteId:result.quoteId,revision:s.revision,totalCents:result.totalCents,currency:'USD',expiresAt:result.expiresAt,fulfillment:s.fulfillment,etaMinutes:knownEta,budgetStatus,deadlineStatus,orderPlacementEnabled:false};
  const status=budgetStatus==='exceeded'?'over_budget':budgetStatus==='unknown'?'budget_unknown':deadlineStatus==='missed'?'deadline_missed':deadlineStatus==='unknown'?'deadline_unknown':'quote_review';
  return done(status,'Current quote is available for review. No purchase occurred.',{quote:s.quote});
 }
 case 'approve':{
  const q=s.quote;
  if(action.consent!==true||!q||q.revision!==s.revision||action.revision!==s.revision||action.quoteId!==q.quoteId||['exceeded','unknown'].includes(q.budgetStatus)||['unknown','missed'].includes(q.deadlineStatus))return done('approval_blocked','A fresh matching quote that meets your constraints is required.');
  s.approval={quoteId:q.quoteId,revision:s.revision,expiresAt:q.expiresAt};
  return done('quote_approved','Quote review recorded. Order placement and payments remain disabled.');
 }
 case 'placeOrder':case 'purchase':return done('disabled','Order placement is disabled. No purchase or payment occurred.');
 default:return done('unsupported','Choose a supported commerce action.');
 }
 }catch(e){return done(e?.commerceStatus||'unavailable','Provider response unavailable; availability and prices are unknown. No order occurred.');}
}
// Safe persistence helper: leave recipient and address in short-lived memory,
// not model history, cross-session records or evaluation receipts.
export function commercePersistenceSnapshot(state){if(!state)return null;const result=copy(state);result.review=null;result.approval=null;result.quote=null;result.previous=null;return result;}
