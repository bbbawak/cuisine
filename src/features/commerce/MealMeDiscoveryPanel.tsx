import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { requestJson } from '@/lib/http';
import { useTheme } from '@/theme/ThemeProvider';
import { getApiUrl } from '@/utils/api';
import { searchMealMe, type MealMeKind, type MealMeStore } from './mealMeSearch';

export function MealMeDiscoveryPanel({ kind, area, query }: { kind: MealMeKind; area: string; query: string }) {
  const { colors: c } = useTheme();
  const [status, setStatus] = useState('');
  const [stores, setStores] = useState<MealMeStore[]>([]);
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    setStatus(''); setStores([]); setBusy(false);
    return () => { active.current?.abort(); active.current = null; };
  }, [area, query, kind]);

  async function run() {
    if (active.current) return;
    const current = new AbortController();
    active.current = current;
    setBusy(true); setStores([]); setStatus('Searching MealMe…');
    try {
      const result = await searchMealMe(requestJson, getApiUrl(), kind, area, query, current.signal);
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
    <Text accessibilityRole="header" style={{ color: c.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 23 }}>MealMe discovery</Text>
    <Text style={{ color: c.textMuted }}>Optional separate search. Enter a five-digit US ZIP above (city names won’t work for MealMe). Results show places only, not prices, ordering or reservations.</Text>
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={() => void run()} style={{ minHeight: 48, padding: 12, justifyContent: 'center', backgroundColor: c.surfaceSoft, borderRadius: 16 }}>
      <Text style={{ color: c.text, textAlign: 'center' }}>{busy ? 'Searching…' : 'Search with MealMe'}</Text>
    </Pressable>
    {status ? <Text accessibilityLiveRegion="polite" style={{ color: c.textMuted }}>{status}</Text> : null}
    {stores.map(store => <View key={store.id} style={{ gap: 4 }}>
      <Text style={{ color: c.text, fontWeight: '700' }}>{store.name}</Text>
      <Text style={{ color: c.textMuted }}>{[[store.city, store.region].filter(Boolean).join(', '), store.open === null ? '' : store.open ? 'Reported open' : 'Reported closed'].filter(Boolean).join(' · ')}</Text>
    </View>)}
  </View>;
}
