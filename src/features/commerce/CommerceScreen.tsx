import React, { useMemo, useState } from 'react';
import { Linking, Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Page } from '@/features/menu/ui';
import { Rise, Tap } from '@/kit/Motion';
import { Icon } from '@/kit/Icon';
import { useTheme } from '@/theme/ThemeProvider';
import { mockSearch, mockQuote, mockCheckout, dollars, type CommerceKind, type Fulfillment, type CartLine } from '@/lib/mealmeMock';

export function CommerceScreen({kind}:{kind:CommerceKind}) {
  const {colors:c}=useTheme(); const router=useRouter(); const {width}=useWindowDimensions();
  const params=useLocalSearchParams<{q?:string;area?:string}>();
  const [query,setQuery]=useState(typeof params.q==='string'?params.q:'');
  const [area,setArea]=useState(typeof params.area==='string'?params.area:'');
  const [selected,setSelected]=useState('');
  const [quantities,setQuantities]=useState<Record<string,number>>({});
  const [fulfillment,setFulfillment]=useState<Fulfillment>('pickup');
  const [review,setReview]=useState(false);
  const [receipt,setReceipt]=useState<ReturnType<typeof mockCheckout>|null>(null);
  const [error,setError]=useState('');
  const all=useMemo(()=>mockSearch(kind),[kind]);
  const results=useMemo(()=>mockSearch(kind,query),[kind,query]);
  const store=all.find(s=>s.id===selected)||all[0];
  const items:CartLine[]=Object.entries(quantities).filter(([,n])=>n>0).map(([productId,quantity])=>({productId,quantity}));
  const quote=mockQuote(store.id,items,fulfillment);
  const candidates=results.find(s=>s.id===store.id)?.products||[];
  const change=(id:string,delta:number)=>{setQuantities(old=>({...old,[id]:Math.max(0,Math.min(99,(old[id]||0)+delta))}));setReview(false);setReceipt(null);};
  const panel={backgroundColor:c.surface,borderWidth:1,borderColor:c.line,borderRadius:24,padding:20,gap:14} as const;
  const field={backgroundColor:c.surfaceSoft,borderRadius:16,padding:14,color:c.text,minHeight:48,fontSize:16} as const;
  const action=(label:string,run:()=>void,active=false)=> <Tap onPress={run} style={{minHeight:46,justifyContent:'center',paddingHorizontal:16,borderRadius:16,backgroundColor:active?c.accentFill:c.surfaceSoft}}><Text style={{color:active?c.onAccent:c.text,fontFamily:'Figtree_600SemiBold',textAlign:'center'}}>{label}</Text></Tap>;
  return <Page title={kind==='grocery'?'Market':'Dining'} bare wide>
    <Rise><View style={{backgroundColor:'#101415',padding:26,borderRadius:28,gap:12}}>
      <Text style={{color:'#D8F5BA',fontFamily:'Figtree_600SemiBold'}}>Demo commerce · no live orders</Text>
      <Text accessibilityRole="header" style={{color:'#F4F2EC',fontFamily:'Fraunces_600SemiBold',fontSize:width>700?46:34}}>{kind==='grocery'?'A smarter basket.':'A table worth sharing.'}</Text>
      <Text style={{color:'#B8C4CE',fontSize:15,lineHeight:22}}>Explore sample {kind==='grocery'?'products and compare baskets':'menus and dining options'}. Prices, availability, taxes and delivery fees are simulated.</Text>
      <TextInput accessibilityLabel={kind==='grocery'?'Search products':'Search cuisine or menu'} placeholder={kind==='grocery'?'Milk, chicken, rice…':'Italian, salmon, jollof…'} placeholderTextColor="#B8C4CE" value={query} onChangeText={setQuery} style={{...field,backgroundColor:'#252F31',color:'#F4F2EC'}}/>
      {kind==='restaurant'?<TextInput accessibilityLabel="City or ZIP" placeholder="City or ZIP (for map search)" placeholderTextColor="#B8C4CE" value={area} onChangeText={setArea} style={{...field,backgroundColor:'#252F31',color:'#F4F2EC'}}/>:null}
    </View></Rise>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:10}}>
      {action('Market',()=>router.replace('/home/market' as never),kind==='grocery')}
      {action('Dining',()=>router.replace('/home/dining' as never),kind==='restaurant')}
      {action('My grocery lists',()=>router.push('/cookbook/shopping'))}
      {kind==='restaurant'?action('Search real restaurants on Maps',()=>{void Linking.openURL('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([query||'restaurants',area||'near me'].join(' '))).catch(()=>setError('Could not open Maps.'));}):null}
    </View>
    <View style={{flexDirection:width>=1150?'row':'column',gap:16,alignItems:'stretch'}}>
      <View style={{...panel,flex:1}}>
        <Text accessibilityRole="header" style={{color:c.text,fontFamily:'Fraunces_600SemiBold',fontSize:27}}>{kind==='grocery'?'Choose a sample store':'Choose a sample restaurant'}</Text>
        <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>{all.map(s=><Pressable key={s.id} accessibilityRole="button" accessibilityState={{selected:s.id===store.id}} onPress={()=>{if(s.id!==store.id){setSelected(s.id);setQuantities({});setReview(false);setReceipt(null);}}} style={{padding:13,borderRadius:14,backgroundColor:s.id===store.id?c.accentFill:c.surfaceSoft}}><Text style={{color:s.id===store.id?c.onAccent:c.text,fontWeight:'600'}}>{s.name}</Text></Pressable>)}</View>
        {!candidates.length?<Text style={{color:c.textMuted}}>No sample items match. Try another search or store.</Text>:null}
        {candidates.map(p=><View key={p.id} style={{borderTopWidth:1,borderColor:c.line,paddingVertical:14,gap:8,flexDirection:'row',alignItems:'center'}}>
          <View style={{flex:1}}><Text style={{color:c.text,fontFamily:'Figtree_700Bold',fontSize:17}}>{p.name}</Text><Text style={{color:c.textMuted}}>{p.size} · {dollars(p.cents)}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel={'Remove '+p.name} disabled={!quantities[p.id]} onPress={()=>change(p.id,-1)} style={{padding:14,opacity:quantities[p.id]?1:0.4}}><Text style={{color:c.text,fontSize:22}}>−</Text></Pressable>
          <Text style={{color:c.text,fontSize:16}}>{quantities[p.id]||0}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={'Add '+p.name} onPress={()=>change(p.id,1)} style={{padding:14,backgroundColor:c.accentFill,borderRadius:14}}><Icon name="plus" color={c.onAccent}/></Pressable>
        </View>)}
      </View>
      <View style={{...panel,flex:width>=1150?0.65:undefined}}>
        <Text accessibilityRole="header" style={{color:c.text,fontFamily:'Fraunces_600SemiBold',fontSize:27}}>Your demo basket</Text>
        {quote.lines.length?quote.lines.map(p=><View key={p.id} style={{flexDirection:'row',justifyContent:'space-between',gap:8}}><Text style={{color:c.text,flex:1}}>{p.quantity} × {p.name}</Text><Text style={{color:c.text}}>{dollars(p.totalCents)}</Text></View>):<Text style={{color:c.textMuted}}>Add an item to see a simulated quote.</Text>}
        {kind==='grocery'&&items.length>0?<View style={{backgroundColor:c.surfaceSoft,padding:12,borderRadius:16,gap:6}}><Text style={{color:c.text,fontWeight:'700'}}>Compare the same basket</Text>{all.map(s=><Text key={s.id} style={{color:c.text}}>{s.name} · {dollars(mockQuote(s.id,items,fulfillment).subtotalCents)}</Text>)}</View>:null}
        <View style={{flexDirection:'row',gap:8}}>{(['pickup','delivery'] as Fulfillment[]).map(f=><View key={f} style={{flex:1}}>{action(f==='pickup'?'Pickup':'Delivery',()=>{setFulfillment(f);setReview(false);setReceipt(null);},f===fulfillment)}</View>)}</View>
        <Text style={{color:c.textMuted}}>Subtotal {dollars(quote.subtotalCents)} · Demo tax {dollars(quote.taxCents)} · Delivery {dollars(quote.deliveryCents)}</Text>
        <Text style={{color:c.text,fontFamily:'Figtree_700Bold',fontSize:32}}>{dollars(quote.totalCents)}</Text>
        {receipt?<View accessibilityLiveRegion="polite" style={{backgroundColor:c.successSoft,padding:16,borderRadius:16,gap:4}}><Text style={{color:c.success,fontWeight:'700'}}>Simulation complete</Text><Text style={{color:c.text}}>Demo receipt {receipt.id}. No order placed, no payment charged.</Text></View>:review?<View style={{gap:8}}><Text style={{color:c.textMuted}}>Confirm a simulated {fulfillment} order. Nothing will be purchased.</Text>{action('Confirm demo order',()=>{setReceipt(mockCheckout(store.id,items,fulfillment,true));setReview(false);},true)}{action('Cancel review',()=>setReview(false))}</View>:items.length?action('Review demo order',()=>setReview(true),true):null}
        {error?<Text style={{color:c.error}}>{error}</Text>:null}
      </View>
    </View>
  </Page>;
}
