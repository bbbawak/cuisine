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
type Quote={quoteId:string;totalCents:number;currency:string;expiresAt:string;checkoutUsageCredits:number|null;orderPlacementEnabled:false};
const dollars=(cents:number)=>'$'+(cents/100).toFixed(2);
export function MealMeCheckoutPreview({store,area,query,fulfillment}:{store:MealMeStore;area:string;query:string;fulfillment:'pickup'|'delivery'}) {
 const {colors:c}=useTheme();
 const [items,setItems]=useState<Item[]>([]);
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
 function invalidateQuote(){
  if(pending.current?.kind==='quote')pending.current.controller.abort();
  setQuote(null);setError('');
 }
 async function menu(){
  await run('menu',async signal=>{
   if(!store.location)throw new Error('MealMe did not return a location for this store. Search again.');
   setQuote(null);
   const result=await requestJson<{items:Item[];orderable:boolean|null}>(endpoint+'menu',{method:'POST',signal,body:JSON.stringify({restaurantId:store.id,fulfillment,zipCode:area,...store.location,query:query.trim().slice(0,80)})},'Menu unavailable.',35000);
   if(signal.aborted)return;
   setItems(result.items);setOrderable(result.orderable);setCart({});setLoaded(true);
  });
 }
 function quantity(id:string,delta:number){invalidateQuote();setCart(old=>({...old,[id]:Math.max(0,Math.min(20,(old[id]||0)+delta))}));}
 const chosen=items.filter(i=>(cart[i.id]||0)>0);
 const edit=(setter:(v:string)=>void)=>(value:string)=>{invalidateQuote();setter(value)};
 async function getQuote(){
  if(!canQuote||chosen.length===0)return;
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
  <Button label={loaded?'Refresh menu':'View live menu and prices'} disabled={busy} variant="secondary" onPress={menu}/>
  {loaded&&availability==='unavailable'?<Text style={{color:c.textMuted}}>This store has not confirmed ordering availability.</Text>:null}
  {loaded&&availability==='quote-to-confirm'?<Text style={{color:c.textMuted}}>Request a quote to confirm availability. No order is placed.</Text>:null}
  {loaded&&!items.length?<Text style={{color:c.textMuted}}>No priced matching items returned.</Text>:null}
  {items.map(i=><View key={i.id} style={{gap:4}}><Text style={{color:c.text}}>{i.name} · {dollars(i.priceCents)}</Text>{i.requiresOptions?<Text style={{color:c.textMuted}}>Requires item customization; not supported in this preview.</Text>:canQuote?<View style={{flexDirection:'row',alignItems:'center',gap:8}}><Button compact fill={false} variant="secondary" label="−" disabled={busy||!cart[i.id]} onPress={()=>quantity(i.id,-1)}/><Text style={{color:c.text}}>{cart[i.id]||0}</Text><Button compact fill={false} variant="secondary" label="+" disabled={busy||(cart[i.id]||0)>=20} onPress={()=>quantity(i.id,1)}/></View>:null}</View>)}
  {canQuote&&chosen.length>0?<View style={{gap:8}}><Text style={{color:c.text}}>Review {fulfillment} basket. A quote sends your recipient and address to MealMe; it does not place an order or charge your card.</Text>
   <Field label="Recipient name" value={name} onChangeText={edit(setName)}/><Field label="Phone" value={phone} onChangeText={edit(setPhone)}/><Field label="Street address" value={line1} onChangeText={edit(setLine1)}/><Field label="City" value={city} onChangeText={edit(setCity)}/><Field label="State (two letters)" value={state} onChangeText={edit(setState)}/><Field label="ZIP" value={zip} onChangeText={edit(setZip)}/>
   <Button label="Request checkout quote (no order)" disabled={busy||!name.trim()||!phone.trim()||!line1.trim()||!city.trim()||!/^[a-z]{2}$/i.test(state)||!/^\d{5}$/.test(zip)} onPress={getQuote}/>
  </View>:null}
  {quote?<View style={{gap:4}}><Text style={{color:c.text,fontFamily:'Figtree_700Bold'}}>Quoted total: {dollars(quote.totalCents)} USD</Text><Text style={{color:c.textMuted}}>Expires {new Date(quote.expiresAt).toLocaleTimeString()}. {quote.checkoutUsageCredits===null?'':quote.checkoutUsageCredits+' checkout credits. '}Live placement is disabled pending payment authorization.</Text></View>:null}
  {error?<Text accessibilityLiveRegion="polite" style={{color:c.error}}>{error}</Text>:null}
 </View>
}
