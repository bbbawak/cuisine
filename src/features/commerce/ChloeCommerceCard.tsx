import React,{useEffect,useState} from 'react';
import {Text,View} from 'react-native';
import {Button} from '@/kit/Button';
import {Field} from '@/features/menu/ui';
import {useTheme} from '@/theme/ThemeProvider';
import {chloeCommerce,ensureChloeCommerce} from '@/lib/chloeCommerce';
import {onStudioVoiceAccountChange,studioVoiceAccount} from '@/lib/studio';
import type {CommerceItem,CommerceLine} from '../../../shared/chloe-commerce-session';

const usd=(v:number)=>'$'+(v/100).toFixed(2);
export function ChloeCommerceCard({accountId}:{accountId?:string}){
 const {colors:c}=useTheme();
 const [view,setView]=useState(chloeCommerce.view());
 const [utterance,setUtterance]=useState(''),[zipcode,setZipcode]=useState(''),[deadline,setDeadline]=useState('');
 const [recipient,setRecipient]=useState(''),[phone,setPhone]=useState(''),[street,setStreet]=useState(''),[city,setCity]=useState(''),[region,setRegion]=useState('');
 const [notice,setNotice]=useState(''),[addressDirty,setAddressDirty]=useState(false);
 useEffect(()=>{
  setView(chloeCommerce.view());setRecipient('');setPhone('');setStreet('');setCity('');setRegion('');setNotice('');setUtterance('');setZipcode('');setDeadline('');setAddressDirty(false);
  const unsub=chloeCommerce.subscribe(()=>setView(chloeCommerce.view()));if(accountId)void ensureChloeCommerce(accountId);return unsub;
 },[accountId]);
 const state=view.actorId===accountId?view.state:null;
 const send=async(action:{type:string;[key:string]:unknown})=>{if(!accountId)return;if(!await ensureChloeCommerce(accountId)){setNotice('Sign in again to access your basket.');return;}await chloeCommerce.dispatch(action,accountId);};
 const submit=async()=>{if(!accountId||!utterance.trim())return;const input=utterance;setUtterance('');if(!await ensureChloeCommerce(accountId))return;const result=await chloeCommerce.utterance(input,accountId);if(!result)setNotice('Try “add two limes”, “make it pickup”, or “under $20”.');else setNotice('');};
 const message=state?view.outcome?.message:undefined;
 const editAddress=(setter:(value:string)=>void)=>(value:string)=>{setter(value);if(!addressDirty&&(view.quote||view.approval)){setAddressDirty(true);void send({type:'clearAddress'});}};
 const quote=state&&!addressDirty?view.quote:null,previous=state?view.previous:null;
 return <View style={{borderWidth:1,borderColor:c.line,backgroundColor:c.surface,borderRadius:20,padding:16,gap:10}}>
  <Text accessibilityRole="header" style={{color:c.text,fontFamily:'Figtree_700Bold',fontSize:21}}>Chloe smart basket</Text>
  {!accountId||!state?<Text style={{color:c.textMuted}}>Sign in to build and review your private basket. No order will be placed.</Text>:<>
   <Text style={{color:c.textMuted}}>The same basket follows you between Chloe and this marketplace. Provider quotes are review-only.</Text>
   <Field label="Ask Chloe about this basket" value={utterance} onChangeText={setUtterance}/>
   <Button label="Update smart basket" disabled={view.busy||!utterance.trim()} onPress={submit}/>
   <Field label="Discovery ZIP" value={zipcode||state.zipCode||''} onChangeText={editAddress(setZipcode)}/>
   <Button label="Use ZIP and find stores" disabled={view.busy||!/^\d{5}$/.test(zipcode||state.zipCode||'')} onPress={async()=>{await send({type:'update',patch:{zipCode:zipcode||state.zipCode}});await send({type:'discover'});}}/>
   <Text style={{color:c.text}}>Fulfillment: {state.fulfillment} · Budget: {state.budgetCents===null?'Not set':usd(state.budgetCents)}</Text>
   <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{(['delivery','pickup'] as const).map(mode=><Button key={mode} label={mode==='delivery'?'Delivery':'Pickup'} fill={false} variant="secondary" disabled={view.busy||mode===state.fulfillment} onPress={()=>send({type:'update',patch:{fulfillment:mode}})}/>)}</View>
   <Field label="Deadline (ISO date/time including time zone)" value={deadline} onChangeText={setDeadline}/>
   <Button label="Set deadline" variant="secondary" disabled={view.busy||!Number.isFinite(Date.parse(deadline))} onPress={()=>send({type:'update',patch:{deadline:new Date(deadline).toISOString()}})}/>
   {state.deadlinePending&&<Text style={{color:c.textMuted}}>Before-dinner deadline requested; exact time needs review. Approval remains blocked until timing is verified.</Text>}
   {state.deadline&&<Text style={{color:c.textMuted}}>Requested deadline: {new Date(state.deadline).toLocaleString()}. Provider ETA must be confirmed.</Text>}
   {state.stores.map(store=><Button key={store.id} label={(state.storeId===store.id?'Selected: ':'Choose ')+store.name} variant="secondary" disabled={view.busy} onPress={()=>send({type:'selectStore',storeId:store.id})}/>)}
   {state.lines.map(line=><View key={line.lineId} style={{padding:10,borderColor:c.line,borderWidth:1,borderRadius:13,gap:6}}>
    <Text style={{color:c.text,fontWeight:'700'}}>{line.quantity} {line.unit} · {line.name}</Text>
    {line.selection?<Text style={{color:c.text}}>Selected: {line.selection.quantity} package(s) of {line.selection.name} · {usd(line.selection.priceCents)} per listed package</Text>:<Text style={{color:c.textMuted}}>Exact product and package count need review.</Text>}
    <Button label={'Remove '+line.name} variant="secondary" disabled={view.busy} onPress={()=>send({type:'update',patch:{remove:[line.name]}})}/>
    {line.candidates.map(item=><ProductChoice key={item.id} item={item} line={line} busy={view.busy} onChoose={(quantity,optionIds)=>send({type:'selectItem',lineId:line.lineId,itemId:item.id,quantity,optionIds})}/>)}
   </View>)}
   {!!state.storeId&&<Button label="Recheck complete basket" disabled={view.busy} variant="secondary" onPress={()=>send({type:'refresh'})}/>}
   {state.lines.length>0&&state.lines.every(l=>l.selection)&&<View style={{gap:8}}>
    <Text style={{color:c.textMuted}}>The provider requires reviewed recipient and address details even for pickup. These are used only for the quote and are not saved to the chat.</Text>
    <Field label="Recipient name" value={recipient} onChangeText={editAddress(setRecipient)}/><Field label="Phone" value={phone} onChangeText={editAddress(setPhone)}/><Field label="Street address" value={street} onChangeText={editAddress(setStreet)}/><Field label="City" value={city} onChangeText={editAddress(setCity)}/><Field label="State code" value={region} onChangeText={editAddress(setRegion)}/>
    <Button label="Review address and request quote (no purchase)" disabled={view.busy||![recipient,phone,street,city].every(v=>v.trim())||!state.zipCode||!/^[a-z]{2}$/i.test(region)} onPress={async()=>{await send({type:'reviewAddress',recipient:{name:recipient,phone},address:{line1:street,city,state:region.toUpperCase(),postalCode:state.zipCode},consent:true});await send({type:'quote'});setAddressDirty(false);}}/>
   </View>}
   {previous&&<Text style={{color:c.textMuted}}>Previous basket reference: {usd(previous.quote.totalCents)} receipt; not a valid current quote or reserved slot.</Text>}
   {quote&&<View style={{gap:6}}>
    <Text style={{color:c.text,fontFamily:'Figtree_700Bold'}}>Current provider receipt: {usd(quote.totalCents)}</Text>
    <Text style={{color:c.textMuted}}>Total with known API fee: {quote.combinedTotalCents===null?'Not confirmed':usd(quote.combinedTotalCents)} · ETA: {quote.etaMinutes===null?'Not confirmed':quote.etaMinutes+' min'}</Text>
    <Text style={{color:c.textMuted}}>Budget: {quote.budgetStatus} · Deadline: {quote.deadlineStatus} · Expires {new Date(quote.expiresAt).toLocaleTimeString()}</Text>
    <Button label={view.approval?'Quote review recorded (no purchase)':'Approve exact quote review (no purchase)'} disabled={view.busy||!!view.approval||['exceeded','unknown'].includes(quote.budgetStatus)||['missed','unknown'].includes(quote.deadlineStatus)} onPress={()=>send({type:'approve',quoteId:quote.quoteId,revision:quote.revision,consent:true})}/>
   </View>}
   {view.busy&&<Text accessibilityLiveRegion="polite" style={{color:c.textMuted}}>Checking provider evidence…</Text>}
   {!!(notice||message)&&<Text accessibilityLiveRegion="polite" style={{color:c.textMuted}}>{notice||message}</Text>}
  </>}
 </View>;
}
function ProductChoice({item,line,busy,onChoose}:{item:CommerceItem;line:CommerceLine;busy:boolean;onChoose:(quantity:number,optionIds:string[])=>void}){
 const {colors:c}=useTheme();const [quantity,setQuantity]=useState(String(line.quantity));const [ids,setIds]=useState<string[]>([]);
 useEffect(()=>{setQuantity(String(line.quantity));setIds([]);},[line.quantity,item.id]);
 const valid=(item.groups||[]).every(g=>{const n=g.choices.filter(o=>ids.includes(o.id)).length;return n>=g.min&&n<=g.max;});
 return <View style={{gap:4,borderTopWidth:1,borderColor:c.line,paddingTop:6}}><Text style={{color:c.text}}>{item.name} · {usd(item.priceCents)} per listed package</Text>
  <Field label={'Packages of '+item.name} value={quantity} onChangeText={setQuantity}/>
  {(item.groups||[]).map(g=><View key={g.id} style={{gap:4}}><Text style={{color:c.textMuted}}>{g.name}</Text>{g.choices.map(choice=><Button key={choice.id} label={(ids.includes(choice.id)?'Selected: ':'Choose ')+choice.name+' · '+usd(choice.priceCents)} variant="secondary" disabled={busy} onPress={()=>setIds(old=>old.includes(choice.id)?old.filter(x=>x!==choice.id):[...old,choice.id])}/>)}</View>)}
  <Button label={'Select exact product: '+item.name} disabled={busy||!valid||!/^\d+$/.test(quantity)||Number(quantity)<1||Number(quantity)>20} onPress={()=>onChoose(Number(quantity),ids)}/>
 </View>;
}
export function AccountCommerceCard(){
 const [accountId,setAccountId]=useState<string|undefined>();
 useEffect(()=>{let alive=true;const unsubscribe=onStudioVoiceAccountChange(id=>{if(alive)setAccountId(id)});void studioVoiceAccount().then(id=>{if(alive)setAccountId(id)}).catch(()=>{});return()=>{alive=false;unsubscribe();};},[]);
 return <ChloeCommerceCard accountId={accountId}/>;
}
