import React,{useEffect,useRef,useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {requestJson} from '@/lib/http';
import {getApiUrl} from '@/utils/api';
import {useTheme} from '@/theme/ThemeProvider';
type Quote = {simulated:true;basis:string;stores:{id:string;name:string;complete:boolean;subtotalCents:number;lines:{name:string;priceCents:number|null}[]}[]};
const dollars=(c:number)=>'$'+(c/100).toFixed(2);
export function DemoCommerce({items}:{items:{name:string;amount?:string}[]}) {
  const {colors}=useTheme();
  const [quote,setQuote]=useState<Quote|null>(null);
  const [selected,setSelected]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const revision=useRef(0);
  const key=JSON.stringify(items);
  useEffect(()=>{revision.current++;setQuote(null);setSelected('');setMessage('');setError('');setBusy(false);return()=>{revision.current++;};},[key]);
  const run=async(checkout:boolean)=>{
    if(busy)return;
    const turn=++revision.current;
    setBusy(true);setError('');setMessage('');
    try {
      if(checkout){
        const receipt=await requestJson<{simulated:boolean;ordered:boolean;charged:boolean;subtotalCents:number}>(getApiUrl()+'/api/shopping/mock/checkout',{method:'POST',body:JSON.stringify({items,storeId:selected,confirmed:true})},'Demo checkout unavailable.');
        if(revision.current===turn&&receipt.simulated&&!receipt.ordered&&!receipt.charged)setMessage('Simulation complete · '+dollars(receipt.subtotalCents)+' · No money charged or order placed.');
      }else{
        const data=await requestJson<Quote>(getApiUrl()+'/api/shopping/mock/quote',{method:'POST',body:JSON.stringify({items})},'Demo price comparison unavailable.');
        if(revision.current===turn&&data.simulated){setQuote(data);setSelected('');}
      }
    }catch(e){if(revision.current===turn)setError(e instanceof Error?e.message:'Demo unavailable.');}
    finally{if(revision.current===turn)setBusy(false);}
  };
  const button={backgroundColor:colors.accentFill,minHeight:48,padding:14,borderRadius:14,justifyContent:'center' as const};
  return <View style={{borderRadius:20,borderWidth:1,borderColor:colors.line,backgroundColor:colors.surfaceSoft,padding:16,gap:12}}>
    <Text accessibilityRole="header" style={{color:colors.text,fontSize:20,fontWeight:'700'}}>MealMe demo</Text>
    <Text style={{color:colors.textMuted}}>Simulated price comparison and checkout. No real inventory, purchase or payment.</Text>
    <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void run(false)} style={button}><Text style={{color:colors.onAccent,fontWeight:'700'}}>{busy?'Working…':'Compare demo stores'}</Text></Pressable>
    {quote?<><Text style={{color:colors.textMuted}}>{quote.basis}</Text>{quote.stores.map(store=><Pressable key={store.id} accessibilityRole="button" accessibilityState={{selected:selected===store.id,disabled:!store.complete}} disabled={!store.complete||busy} onPress={()=>{setSelected(store.id);setMessage('');}} style={{borderWidth:2,borderColor:selected===store.id?colors.accent:colors.line,padding:12,borderRadius:14,gap:6,backgroundColor:colors.surface}}>
      <Text style={{color:colors.text,fontWeight:'700'}}>{store.name} · {store.complete?dollars(store.subtotalCents):'Incomplete quote'}</Text>
      {store.lines.map((line,index)=><Text key={index} style={{color:colors.textMuted}}>{line.name} · {line.priceCents===null?'Not in demo catalog':dollars(line.priceCents)}</Text>)}
    </Pressable>)}
    <Pressable accessibilityRole="button" accessibilityState={{disabled:!selected||busy}} disabled={!selected||busy} onPress={()=>void run(true)} style={[button,{opacity:selected&&!busy?1:0.5}]}><Text style={{color:colors.onAccent,fontWeight:'700'}}>Confirm simulated checkout</Text></Pressable></>:null}
    {error?<Text accessibilityLiveRegion="polite" style={{color:colors.error}}>{error}</Text>:null}
    {message?<Text accessibilityLiveRegion="polite" style={{color:colors.success,fontWeight:'700'}}>{message}</Text>:null}
  </View>;
}
