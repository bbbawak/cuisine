import React,{useEffect,useRef,useState} from 'react';
import {Text,View} from 'react-native';
import {Button} from '@/kit/Button';
import {Field} from '@/features/menu/ui';
import {useTheme} from '@/theme/ThemeProvider';
import {requestJson} from '@/lib/http';
import {getApiUrl} from '@/utils/api';
import type {MealMeStore} from './mealMeSearch';
import {mealMeQuoteAvailability} from '../../../shared/mealme-quote-availability';
type Item={id:string;name:string;priceCents:number;requiresOptions:boolean};
type Quote={quoteId:string;totalCents:number;currency:string;expiresAt:string;checkoutUsageCredits:number|null;orderPlacementEnabled:false;fulfillmentEvidence?:FulfillmentEvidence;provenance?:{checkoutChannel:string;merchant:string|null;orderService:string|null;deliveryProvider:string|null;eta:string|null}};
type FulfillmentEvidence={etaMinutes:number|null;weightGrams:number|null;sameTrip:boolean|null};
type Snapshot={quote:Quote;cart:Record<string,number>;description:string};
const evidence=(q:Quote)=>({
 eta:Number.isInteger(q.fulfillmentEvidence?.etaMinutes)&&q.fulfillmentEvidence!.etaMinutes!>=0&&q.fulfillmentEvidence!.etaMinutes!<=1440?q.fulfillmentEvidence!.etaMinutes+' min':'Not confirmed',
 weight:Number.isInteger(q.fulfillmentEvidence?.weightGrams)&&q.fulfillmentEvidence!.weightGrams!>0&&q.fulfillmentEvidence!.weightGrams!<=1000000?q.fulfillmentEvidence!.weightGrams! / 1000+' kg':'Not confirmed',
 trip:q.fulfillmentEvidence?.sameTrip===true?'Reported feasible':q.fulfillmentEvidence?.sameTrip===false?'Provider reports a different trip is required':'Not confirmed'
});
const dollars=(cents:number)=>'$'+(cents/100).toFixed(2);
export function MealMeCheckoutPreview({store,area,query,fulfillment}:{store:MealMeStore;area:string;query:string;fulfillment:'pickup'|'delivery'}) {
 const {colors:c}=useTheme();
 const [items,setItems]=useState<Item[]>([]);
 const [menuRows,setMenuRows]=useState<Item[]>([]);
 const [menuQuery,setMenuQuery]=useState(query),[menuStatus,setMenuStatus]=useState('');
 const [original,setOriginal]=useState<Snapshot|null>(null);
 const [cart,setCart]=useState<Record<string,number>>({});
 const [busy,setBusy]=useState(false);
 const pending=useRef<{kind:'menu'|'quote'; controller:AbortController}|null>(null);
 const [loaded,setLoaded]=useState(false);
 const [orderable,setOrderable]=useState<boolean|null>(null);
 const availability=mealMeQuoteAvailability(orderable,store.orderable,store.open);
 const canQuote=loaded&&availability!=='unavailable';
 const [error,setError]=useState('');
 const [quote,setQuote]=useState<Quote|null>(null);
 const [name,setName]=useState(''),[phone,setPhone]=useState(''),[line1,setLine1]=useState(''),[city,setCity]=useState(''),[state,setState]=useState(''),[zip,setZip]=useState(area);
 const endpoint=getApiUrl()+'/api/commerce/mealme/';
 useEffect(()=>()=>{
  const active=pending.current;
  pending.current=null;
  active?.controller.abort();
 },[]);
 useEffect(()=>{
  if(!quote)return;
  const timer=setTimeout(()=>{
   setQuote(null);
   setError('This quote expired. Review your basket and request a new quote.');
  }, Math.max(0,Date.parse(quote.expiresAt)-Date.now()));
  return ()=>clearTimeout(timer);
 },[quote]);

 async function run(kind:'menu'|'quote',fn:(signal:AbortSignal)=>Promise<void>) {
  if(pending.current)return;
  const request={kind,controller:new AbortController()};
  pending.current=request;
  const {signal}=request.controller;
  setBusy(true);setError('');
  try{await fn(signal)}
  catch(e){if(!signal.aborted)setError(e instanceof Error?e.message:'MealMe is unavailable.')}
  finally{if(pending.current===request){pending.current=null;setBusy(false)}}
 }
 function invalidateQuote(preserveBasket=false){
  if(preserveBasket&&quote&&!original)setOriginal({quote,cart:{...cart},description:items.filter(i=>cart[i.id]>0).map(i=>cart[i.id]+' × '+i.name).join(', ')});
  if(!preserveBasket)setOriginal(null);
  if(pending.current?.kind==='quote')pending.current.controller.abort();
  setQuote(null);setError('');
 }
 async function menu(){
  await run('menu',async signal=>{
   if(!store.location)throw new Error('MealMe did not return a location for this store. Search again.');
   const sought=menuQuery.trim().slice(0,80);
   const fetchMenu=(q:string)=>requestJson<{items:Item[];orderable:boolean|null}>(endpoint+'menu',{method:'POST',signal,body:JSON.stringify({restaurantId:store.id,fulfillment,zipCode:area,...store.location,query:q})},'Menu unavailable. Availability is unknown.',35000);
   let result;
   setMenuStatus('');
   try{result=await fetchMenu(sought)}catch(e){
    if(signal.aborted)return;
    const timedOut=(e as {status?:number}).status===504||e instanceof Error&&/took too long/i.test(e.message);
    if(!timedOut){setMenuStatus('Search failed. Availability is unknown.');throw e;}
    setMenuStatus('Search timed out. Retrying once; availability is unknown.');
    try{result=await fetchMenu(sought)}catch(e){if(!signal.aborted)setMenuStatus('Retry did not complete. Availability is unknown.');throw e;}
   }
   if(signal.aborted)return;
   // A genuine zero-result response is different from a timeout.
   if(result.items.length===0&&/^(?:fresh )?cilantro$/i.test(sought)){
    setMenuStatus('No cilantro matches returned. Checking fresh coriander leaves (same herb).');
    result=await fetchMenu('fresh coriander leaves');
    if(signal.aborted)return;
    result={...result,items:result.items.filter(i=>/cilantro|coriander/i.test(i.name)&&/fresh|leaves|bunch/i.test(i.name)&&!/seed|ground|powder|dried/i.test(i.name))};
   }
   setMenuStatus(result.items.length?'':'No matching items returned for this search. Stock is not confirmed.');
   // Keep selected basket lines while adding another item search.
   setItems(previous=>[...new Map([...previous,...result.items].map(i=>[i.id,i])).values()]);
   if(result.orderable===false || result.items.some(i=>chosen.some(old=>old.id===i.id&&(old.priceCents!==i.priceCents||old.requiresOptions!==i.requiresOptions))))invalidateQuote(true);
   setMenuRows(result.items);setOrderable(result.orderable);setLoaded(true);
  });
 }
 function quantity(id:string,delta:number){invalidateQuote(true);setCart(old=>({...old,[id]:Math.max(0,Math.min(20,(old[id]||0)+delta))}));}
 const chosen=items.filter(i=>(cart[i.id]||0)>0);
 const hasUnsupported=chosen.some(i=>i.requiresOptions);
 const edit=(setter:(v:string)=>void)=>(value:string)=>{invalidateQuote();setter(value)};
 async function getQuote(){
  if(!canQuote||chosen.length===0||hasUnsupported)return;
  await run('quote',async signal=>{
   setQuote(null);
   const result=await requestJson<Quote>(endpoint+'quote',{method:'POST',signal,body:JSON.stringify({restaurantId:store.id,fulfillment,address:{line1,city,state:state.toUpperCase(),postalCode:zip},recipient:{name,phone},items:chosen.map(i=>({id:i.id,quantity:cart[i.id],optionIds:[]}))})},'Quote unavailable.',35000);
   if(signal.aborted)return;
   const remaining=Date.parse(result?.expiresAt)-Date.now();
   if(!Number.isFinite(remaining)||remaining<=0)throw new Error('This quote expired or could not be dated. Request a new quote.');
   if(remaining>2_147_483_647||result.orderPlacementEnabled!==false||result.currency!=='USD'||
     !Number.isSafeInteger(result.totalCents)||result.totalCents<0||result.totalCents>35_000)
    throw new Error('MealMe did not return a valid checkout preview. Try again.');
   setQuote(result);
  });
 }
 return <View style={{gap:8,borderTopWidth:1,borderColor:c.line,paddingTop:12}}>
  <Field label="Search menu for another item" value={menuQuery} onChangeText={value=>{if(pending.current?.kind==='menu')pending.current.controller.abort();setMenuQuery(value);setMenuStatus('');}}/>
  {menuStatus?<Text accessibilityLiveRegion="polite" style={{color:c.textMuted}}>{menuStatus}</Text>:null}
  <Button label={loaded?'Search menu':'View live menu and prices'} disabled={busy} variant="secondary" onPress={menu}/>
  {loaded&&availability==='unavailable'?<Text style={{color:c.textMuted}}>This store has not confirmed ordering availability.</Text>:null}
  {loaded&&availability==='quote-to-confirm'?<Text style={{color:c.textMuted}}>Request a quote to confirm availability. No order is placed.</Text>:null}

  {[...new Map([...chosen,...menuRows].map(i=>[i.id,i])).values()].map(i=><View key={i.id} style={{gap:4}}><Text style={{color:c.text}}>{i.name} · {dollars(i.priceCents)}</Text>{i.requiresOptions?<View><Text style={{color:c.textMuted}}>Requires item customization; not supported in this preview.</Text>{cart[i.id]>0?<Button label="Remove item" variant="secondary" disabled={busy} onPress={()=>quantity(i.id,-cart[i.id])}/>:null}</View>:canQuote?<View style={{flexDirection:'row',alignItems:'center',gap:8}}><Button compact fill={false} variant="secondary" label="−" disabled={busy||!cart[i.id]} onPress={()=>quantity(i.id,-1)}/><Text style={{color:c.text}}>{cart[i.id]||0}</Text><Button compact fill={false} variant="secondary" label="+" disabled={busy||(cart[i.id]||0)>=20} onPress={()=>quantity(i.id,1)}/></View>:null}</View>)}
  {canQuote&&chosen.length>0?<View style={{gap:8}}><Text style={{color:c.text}}>Review {fulfillment} basket. A quote sends your recipient and address to MealMe; it does not place an order or charge your card.</Text>
   <Field label="Recipient name" value={name} onChangeText={edit(setName)}/><Field label="Phone" value={phone} onChangeText={edit(setPhone)}/><Field label="Street address" value={line1} onChangeText={edit(setLine1)}/><Field label="City" value={city} onChangeText={edit(setCity)}/><Field label="State (two letters)" value={state} onChangeText={edit(setState)}/><Field label="ZIP" value={zip} onChangeText={edit(setZip)}/>
   <Button label="Request checkout quote (no order)" disabled={busy||hasUnsupported||!name.trim()||!phone.trim()||!line1.trim()||!city.trim()||!/^[a-z]{2}$/i.test(state)||!/^\d{5}$/.test(zip)} onPress={getQuote}/>
  </View>:null}
  {original?<View style={{gap:6,borderWidth:1,borderColor:c.line,padding:10,borderRadius:12}}>
   <Text style={{color:c.text,fontFamily:'Figtree_700Bold'}}>Previous basket (reference only)</Text>
   <Text style={{color:c.textMuted}}>{original.description} · {dollars(original.quote.totalCents)} · Delivery estimate: {evidence(original.quote).eta}</Text>
   <Text style={{color:c.textMuted}}>{quote?'A revised quote is available for the edited basket.':'The edited basket needs a fresh quote.'} The previous delivery estimate is a reference, not a reserved slot.</Text>
   <Button label="Restore previous basket" disabled={busy} variant="secondary" onPress={()=>{setCart({...original.cart});setQuote(null);setOriginal(null);setError('Previous basket restored. Request a fresh quote.')}}/>
   {quote?<Text style={{color:c.textMuted}}>Revised basket: {dollars(quote.totalCents)}. Delivery estimate: {evidence(quote).eta}. Same-trip capacity: {evidence(quote).trip}.</Text>:null}
  </View>:null}
  {quote?<View style={{gap:4}}><Text style={{color:c.text,fontFamily:'Figtree_700Bold'}}>Quoted total: {dollars(quote.totalCents)} USD</Text><Text style={{color:c.textMuted}}>Expires {new Date(quote.expiresAt).toLocaleTimeString()}. {quote.checkoutUsageCredits===null?'':quote.checkoutUsageCredits+' checkout credits. '}Live placement is disabled pending payment authorization.</Text>
   <Text style={{color:c.textMuted}}>Checkout channel: {quote.provenance?.checkoutChannel||'Unknown'} · Merchant: {quote.provenance?.merchant||'Unknown'} · Order service: {quote.provenance?.orderService||'Unknown'} · Delivery provider: {quote.provenance?.deliveryProvider||'Unknown'}</Text>
   <Text style={{color:c.textMuted}}>Delivery estimate: {evidence(quote).eta}. Basket weight: {evidence(quote).weight}. Same-trip capacity: {evidence(quote).trip}.</Text></View>:null}
  {error?<Text accessibilityLiveRegion="polite" style={{color:c.error}}>{error}</Text>:null}
 </View>
}
