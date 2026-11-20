import { matchCountry } from '../../../shared/world';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Choice, Page, Status, useLoad } from '@/features/menu/ui';
import { ResultPager } from '@/kit/ResultPager';
import { loadCuisinePage } from '@/lib/catalog';
import { useTheme } from '@/theme/ThemeProvider';
const labelOf = (entry: {kind:string;name:string}) => entry.kind === 'countries' && entry.name === 'Congo' ? 'Republic of the Congo' : entry.name;
const countsOf = (entry: {kind:string; dishes?: number; recipes?: number}) => {
  if (entry.kind !== 'countries' || typeof entry.dishes !== 'number') return '';
  const recipes = entry.recipes || 0;
  return recipes ? `${entry.dishes} ${entry.dishes === 1 ? 'dish' : 'dishes'} · ${recipes} ${recipes === 1 ? 'recipe' : 'recipes'} you can cook` : `${entry.dishes} ${entry.dishes === 1 ? 'dish' : 'dishes'} · no written recipe yet`;
};
const kinds: Record<string, string> = { cuisines: 'Cuisines', regions: 'Regions', traditions: 'Traditions', countries: 'Countries', styles: 'Cooking styles' };
export default function CuisinesScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ returnQ?: string; time?: string; diet?: string; avoid?: string; creator?: string; ai?: string; tested?: string; difficulty?: string; meal?: string; source?: string; ingredients?: string; sort?: string; mode?: string; kind?: string }>();
  const [query, setQuery] = useState('');
  const openedKind = typeof params.kind === 'string' && kinds[params.kind] ? params.kind : '';
  const [kind, setKind] = useState(openedKind);
  const chooseKind = (next: string) => { setKind(next); router.setParams({ kind: next }); };
  const key = `${query}:${kind}`;
  const [position, setPosition] = useState({ key: '', index: 0 });
  const index = position.key === key ? position.index : 0;
  const load = useCallback(() => loadCuisinePage(query, kind, index, kind === 'countries' ? 50 : 12), [query, kind, index]);
  const { data, loading, error, reload } = useLoad(load);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  const entries = (data?.entries || []).filter((entry) => !kind || entry.kind === kind);
  const page = { index, pages: data?.hasMore ? index + 2 : index + 1, previous: () => setPosition({ key, index: Math.max(0, index - 1) }), next: () => setPosition({ key, index: index + 1 }) };
  return <Page title="Explore cuisines around the world" subtitle="Find familiar favorites or discover something new.">
    <TextInput accessibilityLabel="Search cuisines, regions, and traditions" value={query} onChangeText={setQuery} placeholder="Search any country, region, or cuisine…" placeholderTextColor={colors.textMuted} maxLength={100} style={{ minHeight: 54, borderRadius: 999, borderWidth: 1, borderColor: colors.glassLine, color: colors.text, backgroundColor: colors.clearLightStrong, paddingHorizontal: 16, fontFamily: 'Figtree_400Regular', fontSize: 16 }} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><Choice label="Everything" selected={!kind} onPress={() => chooseKind('')} />{Object.entries(kinds).map(([key, label]) => <Choice key={key} label={label} selected={kind === key} onPress={() => chooseKind(key)} />)}</View>
    <Status loading={loading} error={error ? 'Could not load the directory.' : ''} onRetry={reload}>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 22 }}>Every country is listed, including countries that do not have a written recipe yet. Dish names from public-domain books stay names until a recipe is written.</Text>
      {data?.communityUnavailable ? <Pressable accessibilityRole="button" onPress={reload}><Text style={{ color: colors.accent }}>Community recipes couldn't be loaded. Try again.</Text></Pressable> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{entries.map((entry) => <Pressable key={entry.key} accessibilityRole="button" accessibilityLabel={`Explore ${labelOf(entry)}, ${kinds[entry.kind]}${countsOf(entry) ? `. ${countsOf(entry)}` : ''}`} onPress={() => router.push({ pathname: '/explore', params: { country: entry.kind === 'countries' ? matchCountry(labelOf(entry))?.code || labelOf(entry) : '', cuisine: entry.kind === 'countries' ? '' : entry.name, q: params.returnQ || '', time: params.time || '', diet: params.diet || '', avoid: params.avoid || '', creator: params.creator || '', ai: params.ai || '', tested: params.tested || '', difficulty: params.difficulty || '', meal: params.meal || '', source: params.source || '', ingredients: params.ingredients || '', sort: params.sort || 'relevance', mode: 'all' } })} style={({ pressed }) => ({ flexBasis: 240, flexGrow: 1, padding: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: pressed ? colors.surfaceSoft : colors.surface, borderRadius: 18, minHeight: 98, gap: 8 })}><Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 12 }}>{kinds[entry.kind]}</Text><Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 18 }}>{labelOf(entry)} →</Text>{countsOf(entry) ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>{countsOf(entry)}</Text> : null}</Pressable>)}</View>
      {!entries.length ? <Text style={{ color: colors.textMuted, lineHeight: 23 }}>No country or cuisine matches that search.</Text> : null}
      <ResultPager page={page} label="cuisine directory" />
      <Pressable accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }} onPress={() => router.push({ pathname: '/explore', params: { q: query, mode: 'all' } })}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>Search all published recipes →</Text></Pressable>
      <Pressable accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }} onPress={() => router.push('/cookbook/create')}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>Share a recipe and its food traditions →</Text></Pressable>
    </Status>
  </Page>;
}
