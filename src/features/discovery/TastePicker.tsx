import React, { useCallback, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Choice, useLoad } from '@/features/menu/ui';
import { loadCuisinePage } from '@/lib/catalog';
import { useTheme } from '@/theme/ThemeProvider';
import { cuisinePlace } from '../../../shared/world';

export function TastePicker({ value, onChange }: { value: string[]; onChange: (value: string[]) => void }) {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const load = useCallback(() => query.trim() ? loadCuisinePage(query, '', 0, 8) : Promise.resolve({ entries: [], hasMore: false, communityUnavailable: false }), [query]);
  const { data } = useLoad(load);
  // A person who types "Cameroonian" means the cuisine of Cameroon, so the country is offered as well as any name that contains the text.
  const place = query.trim() ? cuisinePlace(query.trim())?.name : '';
  const listed = [...new Set((data?.entries || []).map((item) => item.name))].filter((name) => query.trim() && name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) && !value.includes(name));
  const matches = place && !value.includes(place) && !listed.includes(place) ? [place, ...listed] : listed;
  function add(name: string) { if (!value.some((item) => item.toLowerCase() === name.toLowerCase())) onChange([...value, name]); setQuery(''); }
  return <View style={{ gap: 12 }}>
    <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 }}>Search or add any cuisine, regional tradition, or cooking style. Leave this empty to explore freely.</Text>
    <TextInput accessibilityLabel="Search or add a cuisine" value={query} onChangeText={setQuery} maxLength={100} placeholder="Any cuisine or food tradition" placeholderTextColor={colors.textMuted} style={{ minHeight: 50, borderWidth: 1, borderColor: colors.line, borderRadius: 16, paddingHorizontal: 14, backgroundColor: colors.surface, color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 16 }} />
    {matches.map((name) => <Pressable key={name} accessibilityRole="button" accessibilityLabel={`Choose ${name}`} onPress={() => add(name)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 16 }}>{name}</Text></Pressable>)}
    {query.trim() && !value.some((name) => name.toLowerCase() === query.trim().toLowerCase()) ? <Pressable accessibilityRole="button" onPress={() => add(query.trim())} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 16 }}>Add “{query.trim()}”</Text></Pressable> : null}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{value.map((name) => <Choice key={name} label={`${name} ×`} selected onPress={() => onChange(value.filter((item) => item !== name))} />)}</View>
    {value.length ? <Pressable accessibilityRole="button" accessibilityLabel="Reset cuisine preferences" onPress={() => onChange([])} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>Reset preferences · explore everything</Text></Pressable> : null}
  </View>;
}
