import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { FadeImage, Page, useLoad } from '@/features/menu/ui';
import { searchPublishedCatalog } from '@/lib/catalog';
import { useTheme } from '@/theme/ThemeProvider';

const PLACES = [
  { title: 'A taste of Italy', cuisine: 'Italian', line: 'Pasta, bread, and the long table', query: 'Italy' },
  { title: 'Japan', cuisine: 'Japanese', line: 'Rice, noodles, and the grill', query: 'Japan' },
  { title: 'West Africa', cuisine: 'Nigerian', line: 'Stews, grains, and the pepper pot', query: 'Nigeria' },
];

type Plate = { id: string; title: string; image?: string; cuisine?: string; minutes?: number };

function openPlace(router: { push: (href: never) => void }, query: string) {
  router.push({ pathname: '/home/dishes', params: { q: query } } as never);
}

export function DiscoverPlaces() {
  const router = useRouter();
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const [place, setPlace] = useState(PLACES[0].cuisine);
  const load = useCallback(async () => {
    const pages = await Promise.all(PLACES.map(async (item) => {
      const result = await searchPublishedCatalog({ cuisine: item.cuisine }, 0, '', 8);
      const recipes = (result.recipes || []).filter((recipe) => recipe.image && recipe.ingredients?.length);
      return { cuisine: item.cuisine, recipes: recipes.slice(0, 6) as Plate[] };
    }));
    return pages;
  }, []);
  const { data } = useLoad(load);
  const selected = PLACES.find((item) => item.cuisine === place) || PLACES[0];
  const plates = data?.find((item) => item.cuisine === selected.cuisine)?.recipes || [];
  const featured = plates[0];
  const go = () => {
    const typed = query.trim();
    if (!typed) return;
    router.push(`/explore?q=${encodeURIComponent(typed)}&mode=all` as never);
  };

  return (
    <Page title="Discover" bare wide>
      <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 34, lineHeight: 40 }}>Discover</Text>
      <TextInput accessibilityLabel="Search dishes, countries, or cuisines" value={query} onChangeText={setQuery} onSubmitEditing={go}
        placeholder="Search a country or a dish" placeholderTextColor={colors.textMuted}
        style={{ minHeight: 52, borderRadius: 999, paddingHorizontal: 18, color: colors.text, backgroundColor: colors.surface, fontFamily: 'Figtree_500Medium', fontSize: 16 }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {PLACES.map((item) => {
          const on = item.cuisine === selected.cuisine;
          return <Pressable key={item.cuisine} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setPlace(item.cuisine)}
            style={{ minHeight: 40, borderRadius: 999, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: on ? colors.accentFill : colors.surface }}>
            <Text style={{ color: on ? colors.onAccent : colors.text, fontFamily: 'Figtree_600SemiBold' }}>{item.title}</Text>
          </Pressable>;
        })}
        <Pressable accessibilityRole="button" accessibilityLabel="All countries" onPress={() => router.push('/home/atlas' as never)}
          style={{ minHeight: 40, borderRadius: 999, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: colors.surface }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>All countries</Text>
        </Pressable>
      </ScrollView>
      <Pressable accessibilityRole="link" accessibilityLabel={`${selected.title}. Open this destination.`} onPress={() => openPlace(router, selected.query)} style={{ gap: 10 }}>
        <View style={{ width: '100%', aspectRatio: 4 / 5, borderRadius: 28, overflow: 'hidden', backgroundColor: colors.surfaceSoft }}>
          {featured?.image ? <FadeImage uri={featured.image} label={featured.title} decorative priority slot={960} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
        </View>
        <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>{selected.line}</Text>
        <Text style={{ color: colors.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 28, lineHeight: 34 }}>{selected.title}</Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium' }}>{featured ? featured.title : 'Open the dishes from this place'}</Text>
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
        {plates.slice(1, 6).map((recipe) => (
          <Pressable key={recipe.id} accessibilityRole="link" accessibilityLabel={recipe.title} onPress={() => router.push(`/home/recipe/${recipe.id}` as never)} style={{ width: 168, gap: 8 }}>
            <View style={{ height: 210, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.surfaceSoft }}>
              {recipe.image ? <FadeImage uri={recipe.image} label={recipe.title} decorative slot={360} style={{ width: '100%', height: '100%' }} /> : null}
            </View>
            <Text numberOfLines={2} style={{ color: colors.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 16 }}>{recipe.title}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {PLACES.filter((item) => item.cuisine !== selected.cuisine).map((item) => (
          <Pressable key={item.cuisine} accessibilityRole="button" accessibilityLabel={item.title} onPress={() => setPlace(item.cuisine)}
            style={{ flex: 1, minHeight: 88, borderRadius: 20, padding: 14, justifyContent: 'flex-end', backgroundColor: colors.surface }}>
            <Text style={{ color: colors.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 18 }}>{item.title}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable accessibilityRole="link" accessibilityLabel="Cooking clips" onPress={() => router.push('/home/discover?clips=1' as never)} style={{ minHeight: 48, justifyContent: 'center' }}>
        <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>Cooking clips</Text>
      </Pressable>
    </Page>
  );
}
