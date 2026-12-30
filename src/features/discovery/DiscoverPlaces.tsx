import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { FadeImage, Page, useLoad } from '@/features/menu/ui';
import { Rise, Tap } from '@/kit/Motion';
import { Icon } from '@/kit/Icon';
import { useWindowDimensions } from '@/kit/appWindow';
import { searchPublishedCatalog, writtenDiscoverPlace } from '@/lib/catalog';
import { useTheme } from '@/theme/ThemeProvider';
import { loadDiscoverPlaces } from '../../../shared/discover-places';

const PLACES = [
  { title: 'A taste of Italy', cuisine: 'Italian', line: 'Pasta, bread, and the long table', query: 'Italy' },
  { title: 'Japan', cuisine: 'Japanese', line: 'Rice, noodles, and the grill', query: 'Japan' },
  { title: 'West Africa', cuisine: 'Nigeria', line: 'Stews, grains, and the pepper pot', query: 'Nigeria' },
];

function openPlace(router: { push: (href: never) => void }, query: string) {
  router.push({ pathname: '/home/dishes', params: { q: query } } as never);
}

export function DiscoverPlaces() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 800;
  const [query, setQuery] = useState('');
  const [place, setPlace] = useState(PLACES[0].cuisine);
  const load = useCallback(() => loadDiscoverPlaces(PLACES, async (cuisine) => {
    const controller = new AbortController();
    // Bound the whole regional lookup, including fallback API origins.
    const deadline = setTimeout(() => controller.abort(), 8_000);
    try {
      const result = await searchPublishedCatalog({ cuisine }, 0, '', 60, '', controller.signal);
      return result.recipes || [];
    } finally {
      clearTimeout(deadline);
    }
  }, writtenDiscoverPlace), []);
  const { data, error, loading, reload } = useLoad(load);
  const selected = PLACES.find((item) => item.cuisine === place) || PLACES[0];
  const selectedPage = data?.find((item) => item.cuisine === selected.cuisine);
  const plates = selectedPage?.recipes || [];
  const hasUnavailable = !!error || !!data?.some((item) => item.unavailable);
  const featured = plates[0];
  const go = () => {
    const typed = query.trim();
    if (!typed) return;
    router.push(`/explore?q=${encodeURIComponent(typed)}&mode=all` as never);
  };

  return (
    <Page title="Browse cuisines" bare wide>
      <Rise><Tap onPress={() => router.replace('/home/discover')} style={{ alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 999, backgroundColor: colors.surface }}>
        <Text style={{ color: colors.text, fontFamily: 'Inter_600SemiBold' }}>Back to cooking reels</Text>
      </Tap></Rise>
      <View style={{ gap: 6 }}>
        <Text style={{ color: colors.accent, fontFamily: 'Inter_600SemiBold', fontSize: 15, letterSpacing: -0.2 }}>Food from everywhere</Text>
        <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Inter_700Bold', fontSize: wide ? 42 : 34, lineHeight: wide ? 48 : 40, letterSpacing: -0.9 }}>Browse cuisines and recipes</Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 21 }}>Pick a place and open the dishes people cook there.</Text>
      </View>
      <TextInput accessibilityLabel="Search dishes, countries, or cuisines" value={query} onChangeText={setQuery} onSubmitEditing={go}
        placeholder="Search a country or a dish" placeholderTextColor={colors.textMuted}
        style={{ minHeight: 52, borderRadius: 999, paddingHorizontal: 18, color: colors.text, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, fontFamily: 'Inter_500Medium', fontSize: 16 }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {PLACES.map((item) => {
          const on = item.cuisine === selected.cuisine;
          return <Pressable key={item.cuisine} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setPlace(item.cuisine)}
            style={{ minHeight: 44, borderRadius: 999, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: on ? colors.accentFill : colors.surface }}>
            <Text style={{ color: on ? colors.onAccent : colors.text, fontFamily: 'Inter_600SemiBold' }}>{item.title}</Text>
          </Pressable>;
        })}
        <Pressable accessibilityRole="button" accessibilityLabel="All countries" onPress={() => router.push('/home/atlas' as never)}
          style={{ minHeight: 44, borderRadius: 999, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: colors.surface }}>
          <Text style={{ color: colors.text, fontFamily: 'Inter_600SemiBold' }}>All countries</Text>
        </Pressable>
      </ScrollView>
      {loading ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted }}>Loading featured dishes…</Text> : null}
      {hasUnavailable ? (
        <View style={{ gap: 8 }}>
          <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted }}>
            {selectedPage?.unavailable && plates.length
              ? 'Live featured dishes could not load. Showing recipes included with Cuisine.'
              : selectedPage?.unavailable ? 'Featured dishes from this place could not load.' : 'Featured dishes from some places could not load.'}
          </Text>
          <Pressable accessibilityRole="button" onPress={reload} style={{ minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' }}>
            <Text style={{ color: colors.accent, fontFamily: 'Inter_700Bold' }}>Try again</Text>
          </Pressable>
        </View>
      ) : null}
      {!loading && selectedPage && !selectedPage.unavailable && !plates.length ? (
        <Text style={{ color: colors.textMuted }}>No featured dishes here yet. You can still open the destination.</Text>
      ) : null}
      <Pressable accessibilityRole="link" accessibilityLabel={`${selected.title}. Open this destination.`} onPress={() => openPlace(router, selected.query)}
        style={{ width: '100%', aspectRatio: wide ? 16 / 8 : 4 / 5, maxHeight: 560, borderRadius: 28, overflow: 'hidden', backgroundColor: colors.wash }}>
        {featured?.image ? <FadeImage uri={featured.image} label={featured.title} decorative priority slot={960} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
        <LinearGradient pointerEvents="none" colors={['rgba(16,20,21,0)', 'rgba(16,20,21,0.15)', 'rgba(16,20,21,0.82)']} locations={[0, 0.45, 1]} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: wide ? 28 : 20, gap: 6 }}>
          <Text style={{ color: colors.lime, fontFamily: 'Inter_600SemiBold', fontSize: 15, letterSpacing: -0.2 }}>{selected.line}</Text>
          <Text style={{ color: '#F8F7F1', fontFamily: 'Inter_700Bold', fontSize: wide ? 40 : 30, lineHeight: wide ? 46 : 36, letterSpacing: -0.6 }}>{selected.title}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: 'rgba(248,247,241,0.85)', fontFamily: 'Inter_500Medium', fontSize: 15 }}>{featured ? featured.title : 'Open the dishes from this place'}</Text>
            <Icon name="arrowRight" size={16} color="rgba(248,247,241,0.85)" />
          </View>
        </View>
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
        {plates.slice(1, 6).map((recipe) => (
          <Pressable key={recipe.id} accessibilityRole="link" accessibilityLabel={recipe.title} onPress={() => router.push(`/home/recipe/${recipe.id}` as never)} style={{ width: 168, gap: 8 }}>
            <View style={{ height: 210, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.surfaceSoft }}>
              {recipe.image ? <FadeImage uri={recipe.image} label={recipe.title} decorative slot={360} style={{ width: '100%', height: '100%' }} /> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 }}><Icon name="utensils" size={24} color={colors.accent} /><Text style={{ color: colors.textMuted, fontFamily: 'Inter_500Medium', fontSize: 12 }}>Photo unavailable</Text></View>}
            </View>
            <Text numberOfLines={2} style={{ color: colors.text, fontFamily: 'Inter_700Bold', fontSize: 16 }}>{recipe.title}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {PLACES.filter((item) => item.cuisine !== selected.cuisine).map((item) => {
          const cover = data?.find((page) => page.cuisine === item.cuisine)?.recipes[0]?.image;
          return <Pressable key={item.cuisine} accessibilityRole="button" accessibilityLabel={item.title} onPress={() => setPlace(item.cuisine)}
            style={{ flex: 1, height: wide ? 180 : 132, borderRadius: 22, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: colors.wash }}>
            {cover ? <FadeImage uri={cover} label={item.title} decorative slot={360} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
            <LinearGradient pointerEvents="none" colors={['rgba(16,20,21,0)', 'rgba(16,20,21,0.78)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
            <Text style={{ color: '#F8F7F1', fontFamily: 'Inter_700Bold', fontSize: 19, padding: 14 }}>{item.title}</Text>
          </Pressable>;
        })}
      </View>
      <Pressable accessibilityRole="link" accessibilityLabel="Cooking clips" onPress={() => router.replace('/home/discover' as never)}
        style={({ pressed }) => ({ minHeight: 64, borderRadius: 20, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.wash, opacity: pressed ? 0.9 : 1 })}>
        <Icon name="play" size={20} color={colors.lime} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.washInk, fontFamily: 'Inter_700Bold', fontSize: 16 }}>Cooking clips</Text>
          <Text style={{ color: colors.washMuted, fontFamily: 'Inter_400Regular', fontSize: 14 }}>Short videos from the community</Text>
        </View>
        <Icon name="arrowRight" size={18} color={colors.washInk} />
      </Pressable>
    </Page>
  );
}
