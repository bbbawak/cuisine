import React, { useRef, useState } from 'react';
import { Linking, Pressable, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';

type Restaurant = { id: string; name: string; address: string };
export default function Dining() {
  const { colors } = useTheme();
  const { q, area: requestArea } = useLocalSearchParams<{q?: string; area?: string}>();
  const [query, setQuery] = useState(typeof q === 'string' ? q.slice(0,120) : '');
  const [area, setArea] = useState(typeof requestArea === 'string' ? requestArea.slice(0,80) : '');
  const [result, setResult] = useState<{ restaurants: Restaurant[]; provider: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const revision = useRef(0);
  const reset = () => { revision.current++; setResult(null); setError(''); setBusy(false); };
  const open = (url: string) => void Linking.openURL(url).catch(() => setError('Could not open that service.'));
  const find = async () => {
    if (!area.trim() || busy) return;
    const turn = ++revision.current;
    setBusy(true); setError(''); setResult(null);
    try {
      const data = await requestJson<{restaurants:Restaurant[];provider:string}>(getApiUrl()+'/api/dining/search?'+new URLSearchParams({q:query,area}), {}, 'Restaurant search unavailable.', 12000);
      if (revision.current === turn) setResult(data);
    } catch(e) { if (revision.current===turn) setError(e instanceof Error?e.message:'Search unavailable.'); }
    finally { if (revision.current===turn) setBusy(false); }
  };
  const field = {padding:16,borderRadius:16,borderWidth:1,borderColor:colors.line,backgroundColor:colors.surface,color:colors.text};
  const button = {minHeight:48,padding:14,borderRadius:16,backgroundColor:colors.accentFill};
  return <Page title="Dining out" subtitle="Find a table, discover menus, or plan takeout.">
    <View style={{gap:16,width:'100%',maxWidth:720,alignSelf:'center'}}>
      <View style={{padding:24,borderRadius:26,backgroundColor:colors.wash,gap:15}}>
        <Text style={{color:colors.washInk,fontSize:30,fontFamily:'Fraunces_600SemiBold'}}>Something delicious nearby</Text>
        <TextInput accessibilityLabel="Cuisine or restaurant" value={query} onChangeText={v=>{setQuery(v);reset();}} maxLength={120} placeholder="Italian, sushi, tacos…" placeholderTextColor={colors.textMuted} style={field}/>
        <TextInput accessibilityLabel="City or ZIP code" value={area} onChangeText={v=>{setArea(v);reset();}} maxLength={80} placeholder="City or ZIP code" placeholderTextColor={colors.textMuted} style={field}/>
        <Pressable accessibilityRole="button" accessibilityState={{disabled:busy||!area.trim(),busy}} disabled={busy||!area.trim()} onPress={()=>void find()} style={[button,{opacity:busy||!area.trim()?0.55:1}]}><Text style={{color:colors.onAccent,fontWeight:'700',textAlign:'center'}}>{busy?'Searching…':'Explore restaurants'}</Text></Pressable>
      </View>
      {result?<View style={{gap:10}}><Text accessibilityRole="header" style={{color:colors.text,fontSize:20,fontWeight:'700'}}>{result.provider} results</Text>
        {result.restaurants.length===0?<Text style={{color:colors.textMuted}}>No results. Try another area.</Text>:null}
        {result.restaurants.map(place=><View key={place.id} style={{...field,gap:8}}><Text style={{color:colors.text,fontSize:18,fontWeight:'700'}}>{place.name}</Text><Text style={{color:colors.textMuted}}>{place.address}</Text>{result.provider!=='MealMe mock'?<Pressable accessibilityRole="link" onPress={()=>open('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(place.name+' '+place.address))}><Text style={{color:colors.accent,fontWeight:'700'}}>Menu and directions ↗</Text></Pressable>:<Text style={{color:colors.warning}}>Simulated listing · not a real restaurant</Text>}</View>)}</View>:null}
      {error?<Text accessibilityLiveRegion="polite" style={{color:colors.error}}>{error}</Text>:null}
      <View style={{...field,gap:12}}><Text style={{color:colors.text,fontSize:18,fontWeight:'700'}}>Continue with a dining service</Text>
        {([['Google Maps','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([query||'restaurants',area||'near me'].join(' '))],['OpenTable','https://www.opentable.com/'],['DoorDash','https://www.doordash.com/'],['Uber Eats','https://www.ubereats.com/']] as const).map(([label,url])=><Pressable key={label} accessibilityRole="link" onPress={()=>open(url)} style={{minHeight:44,justifyContent:'center'}}><Text style={{color:colors.accent,fontWeight:'700'}}>{label} ↗</Text></Pressable>)}
        <Text style={{color:colors.textMuted}}>Reservations, payment and delivery are confirmed by the selected service.</Text>
      </View>
    </View>
  </Page>;
}
