import { atlasContinent, atlasContinents } from '../../../shared/food-atlas.js';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Choice, Page } from '@/features/menu/ui';
import { CountryMark } from '@/lib/marks';
import { useTheme } from '@/theme/ThemeProvider';

type Country = { code: string; name: string; region: string; dishes: number; examples: string[]; dishNames: string[] };

export function FoodAtlas() {
  const { continent = '' } = useLocalSearchParams<{ continent?: string }>();
  const asked = typeof continent === 'string' ? continent : '';
  const page = atlasContinent(asked);
  if (!page) return <ContinentList />;
  return <ContinentPage name={page.name} countries={page.countries} regions={page.regions.map((region) => region.name)} dishes={page.dishes} />;
}

function ContinentList() {
  const router = useRouter();
  const { colors } = useTheme();
  return <Page title="Explore food by country" subtitle="Every country is listed. Dish counts are what Cuisine has indexed, not every dish people cook there.">
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {atlasContinents().map((item) => <Pressable key={item.name} accessibilityRole="button" accessibilityLabel={`${item.name}, ${item.countries} countries, ${item.dishes} dishes`} onPress={() => router.push(`/home/atlas?continent=${encodeURIComponent(item.name)}` as never)} style={({ pressed }) => ({ flexBasis: 220, flexGrow: 1, padding: 18, borderRadius: 22, backgroundColor: pressed ? '#D7E0C6' : colors.accentSoft, gap: 6 })}>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 20 }}>{item.name}</Text>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_500Medium', fontSize: 15 }}>{item.countries} countries · {item.dishes} dishes in Cuisine's collection</Text>
      </Pressable>)}
    </View>
  </Page>;
}

function ContinentPage({ name, countries, regions, dishes }: { name: string; countries: Country[]; regions: string[]; dishes: number }) {
  const router = useRouter();
  const { colors } = useTheme();
  const [region, setRegion] = useState('');
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const shown = useMemo(() => countries.filter((country) => {
    if (region && country.region !== region) return false;
    if (!needle) return true;
    return country.name.toLowerCase().includes(needle) || country.dishNames.some((dish) => dish.toLowerCase().includes(needle));
  }), [countries, region, needle]);
  return <Page wide title={name} subtitle={`${countries.length} countries · ${dishes} indexed dishes. Country pages may show a slightly smaller browse set when related names are grouped. A dish can be opened before a recipe is written.`}>
    <TextInput accessibilityLabel={`Search countries and dishes in ${name}`} value={query} onChangeText={setQuery} placeholder="Dish, ingredient, or idea..." placeholderTextColor={colors.textMuted} maxLength={80} style={{ minHeight: 56, borderRadius: 999, borderWidth: 0, color: colors.text, backgroundColor: colors.surface, paddingHorizontal: 18, fontFamily: 'Figtree_400Regular', fontSize: 16 }} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      <Choice label="All regions" selected={!region} onPress={() => setRegion('')} />
      {regions.map((item) => <Choice key={item} label={item} selected={region === item} onPress={() => setRegion(item)} />)}
    </View>
    <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular' }}>{shown.length} {shown.length === 1 ? 'country' : 'countries'}</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {shown.map((country) => <Pressable key={country.code} accessibilityRole="button" accessibilityLabel={`${country.name}, ${country.region}, ${country.dishes} dishes`} onPress={() => router.push(`/home/dishes?q=${encodeURIComponent(country.name)}` as never)} style={({ pressed }) => ({ flexBasis: 160, flexGrow: 1, padding: 14, borderRadius: 18, backgroundColor: pressed ? colors.surfaceSoft : colors.surface, gap: 4 })}>
        <CountryMark code={country.code} label={country.name} />
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 12 }}>{country.region}</Text>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 17 }}>{country.name}</Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>{country.dishes} indexed {country.dishes === 1 ? 'dish' : 'dishes'}{country.examples.length ? ` · ${country.examples.join(' · ')}` : ''}</Text>
      </Pressable>)}
    </View>
    {!shown.length ? <Text style={{ color: colors.textMuted }}>No country or dish matches that search.</Text> : null}
  </Page>;
}
