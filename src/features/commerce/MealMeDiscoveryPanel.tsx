import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { requestJson } from '@/lib/http';
import { useTheme } from '@/theme/ThemeProvider';
import { getApiUrl } from '@/utils/api';
import { MealMeCheckoutPreview } from './MealMeCheckoutPreview';
import { searchMealMe, type MealMeKind, type MealMeStore } from './mealMeSearch';

export function MealMeDiscoveryPanel({ kind, area, query, preferredFulfillment }: { kind: MealMeKind; area: string; query: string; preferredFulfillment?: 'pickup' | 'delivery' }) {
  const { colors: c } = useTheme();
  const [fulfillment, setFulfillment] = useState<'pickup' | 'delivery'>(preferredFulfillment || 'pickup');
  useEffect(() => { if (preferredFulfillment) setFulfillment(preferredFulfillment); }, [preferredFulfillment]);
  const [status, setStatus] = useState('');
  const [stores, setStores] = useState<MealMeStore[]>([]);
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    setStatus(''); setStores([]); setBusy(false);
    return () => { active.current?.abort(); active.current = null; };
  }, [area, query, kind, fulfillment]);

  async function run() {
    if (active.current) return;
    const current = new AbortController();
    active.current = current;
    setBusy(true); setStores([]); setStatus('Searching MealMe…');
    try {
      const result = await searchMealMe(requestJson, getApiUrl(), kind, area, query, current.signal, fulfillment);
      if (current.signal.aborted) return;
      setStores(result);
      setStatus(result.length ? '' : 'No matching places found on MealMe for this ZIP code.');
    } catch (error) {
      if (!current.signal.aborted) setStatus(error instanceof Error ? error.message : 'MealMe discovery is unavailable.');
    } finally {
      if (active.current === current) { active.current = null; setBusy(false); }
    }
  }

  return <View style={{ backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 24, padding: 20, gap: 10 }}>
    <Text accessibilityRole="header" style={{ color: c.text, fontFamily: 'Figtree_700Bold', fontSize: 23 }}>MealMe discovery</Text>
    <Text style={{ color: c.textMuted }}>Optional separate search. Enter a five-digit US ZIP above (city names won’t work for MealMe). Choose a store to check live menu prices and request a quote when checkout preview is enabled. Real ordering is not enabled.</Text>
    <View style={{ flexDirection: 'row', gap: 8 }}>{(['pickup', 'delivery'] as const).map(mode => <Pressable key={mode} accessibilityRole="button" accessibilityState={{ selected: fulfillment === mode }} onPress={() => setFulfillment(mode)} style={{ minHeight: 44, padding: 12, borderRadius: 14, backgroundColor: fulfillment === mode ? c.accentFill : c.surfaceSoft }}><Text style={{ color: fulfillment === mode ? c.onAccent : c.text }}>{mode === 'pickup' ? 'Pickup' : 'Delivery'}</Text></Pressable>)}</View>
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={() => void run()} style={{ minHeight: 48, padding: 12, justifyContent: 'center', backgroundColor: c.surfaceSoft, borderRadius: 16 }}>
      <Text style={{ color: c.text, textAlign: 'center' }}>{busy ? 'Searching…' : `Search MealMe ${fulfillment}`}</Text>
    </Pressable>
    {status ? <Text accessibilityLiveRegion="polite" style={{ color: c.textMuted }}>{status}</Text> : null}
    <MealMeStoreResults key={JSON.stringify([area, query, fulfillment, stores.map(store=>store.id)])} stores={stores} area={area} query={query} fulfillment={fulfillment} />
  </View>;
}

export function MealMeStoreResults({ stores, area, query, fulfillment }: { stores: MealMeStore[]; area: string; query: string; fulfillment: 'pickup' | 'delivery' }) {
  const { colors: c } = useTheme();
  const [activeStore, setActiveStore] = useState('');
  return <>
    {stores.map(store => <View key={store.id} style={{ gap: 4 }}>
      <Text style={{ color: c.text, fontWeight: '700' }}>{store.name}</Text>
      <Text style={{ color: c.textMuted }}>{[[store.city, store.region].filter(Boolean).join(', '), store.open === null ? '' : store.open ? 'Reported open' : 'Reported closed', store.orderable === true && store.open !== false ? 'Checkout offered' : store.orderable === false ? 'Menu only' : ''].filter(Boolean).join(' · ')}</Text>
      <Pressable accessibilityRole="button" onPress={()=>setActiveStore(activeStore===store.id?'':store.id)} style={{minHeight:44,justifyContent:'center'}}><Text style={{color:c.accent}}>{activeStore===store.id?'Close menu':'View menu'}</Text></Pressable>
      {activeStore===store.id ? <MealMeCheckoutPreview key={store.id+fulfillment} store={store} area={area} query={query} fulfillment={fulfillment}/> : null}
    </View>)}
  </>;
}
