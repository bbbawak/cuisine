import React,{useEffect,useState} from 'react';
import {Text,Pressable,View,Platform} from 'react-native';
import {requestJson} from '@/lib/http';
import {getApiUrl} from '@/utils/api';
import {useTheme} from '@/theme/ThemeProvider';
import {Recipe} from '@/lib/chefApi';
import {searchSuggestions,SearchSuggestion} from '../../../shared/search-suggestions';
export function useAutocomplete(query:string,candidates:Recipe[]){
 const [remote,setRemote]=useState<{q:string;items:SearchSuggestion[]}|null>(null);
 const [unavailable,setUnavailable]=useState(false);
 useEffect(()=>{if(!query.trim()||unavailable)return;const controller=new AbortController();const timer=setTimeout(()=>{requestJson<{suggestions:SearchSuggestion[]}>(`${getApiUrl()}/api/catalog/suggest?q=${encodeURIComponent(query.trim())}`,{signal:controller.signal},'Suggestions unavailable.',4000).then(body=>setRemote({q:query,items:body.suggestions})).catch(error=>{if(!controller.signal.aborted&&(error as {status?:number}).status===404)setUnavailable(true);});},180);return()=>{clearTimeout(timer);controller.abort();};},[query,unavailable]);
 const local=searchSuggestions(query,candidates);return remote?.q===query?remote.items:local;
}
export function Autocomplete({items,active,onPick}:{items:SearchSuggestion[];active:number;onPick:(item:SearchSuggestion)=>void}){
 const {colors}=useTheme();if(!items.length)return null;
 return <View accessibilityRole="list" role={Platform.OS==='web'?'listbox' as any:'list'} nativeID="recipe-suggestions" style={{borderRadius:18,borderWidth:1,borderColor:colors.line,overflow:'hidden',backgroundColor:colors.surface}}>
 <Text accessibilityLiveRegion="polite" style={{padding:12,color:colors.textMuted,fontSize:13}}>{items.length} {items.length===1?'suggestion':'suggestions'} · use arrow keys and Enter, or choose a name</Text>
 {items.map((item,index)=>{const cuisines=(item.cuisines||[]).filter(Boolean);const note=item.available?'Recipe available':item.kind==='dish'?'Dish name · explore recipe options':`${item.kind[0].toUpperCase()+item.kind.slice(1)} · search published recipes`;return <Pressable key={item.id} nativeID={`recipe-suggestion-${index}`} accessibilityRole="button" role={Platform.OS==='web'?'option':'button'} accessibilityLabel={`${item.label}. ${[...cuisines,note].join('. ')}`} accessibilityState={{selected:active===index}} onPress={()=>onPick(item)} style={{padding:14,gap:6,minHeight:60,borderTopWidth:1,borderColor:colors.line,backgroundColor:index===active?colors.accentSoft:colors.surface}}><Text style={{color:colors.text,fontFamily:'Figtree_600SemiBold'}}>{item.label}</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:6,alignItems:'center'}}>{cuisines.map(name=><Text key={name} style={{color:colors.accent,fontFamily:'Figtree_600SemiBold',fontSize:12,backgroundColor:colors.accentSoft,borderRadius:999,overflow:'hidden',paddingHorizontal:8,paddingVertical:2}}>{name}</Text>)}<Text style={{color:colors.textMuted,fontSize:12}}>{note}</Text></View></Pressable>;})}
 </View>;
}
