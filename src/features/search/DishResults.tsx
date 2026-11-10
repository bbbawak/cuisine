import { useLocalSearchParams, useRouter } from 'expo-router';
import { formatMinutes } from '@/lib/time';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import { GeneratedDish } from './GeneratedDish';
import { Page } from '@/features/menu/ui';
import { Icon } from '@/kit/Icon';
import { searchPublishedCatalog } from '@/lib/catalog';
import { cardTime } from '@/lib/time';
import { useTheme } from '@/theme/ThemeProvider';
import { getApiUrl } from '@/utils/api';
import { type DishHit, type DishSearch, hitHref, searchDishes } from '@/lib/dishSearch';
import type { Recipe } from '@/lib/chefApi';

// Every dish that matches a search, 20 at a time.
export function DishResults() {
  const { q = '' } = useLocalSearchParams<{ q?: string }>();
  const { colors } = useTheme();
  const router = useRouter();
  const [first, setFirst] = useState<DishSearch | null>(null);
  const [items, setItems] = useState<DishHit[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [recipes, setRecipes] = useState<Recipe[] | 'error' | null>(null);
  const request = useRef<AbortController | null>(null);
  const attemptedCursor = useRef('');
  const more = async (next = '') => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    attemptedCursor.current = next;
    setLoading(true); setError('');
    try {
      const page = await searchDishes(String(q), next, controller.signal);
      if (controller.signal.aborted) return;
      if (!next) { setFirst(page); setItems(page.results); } else setItems((old) => [...old, ...page.results.filter((hit) => !old.some((item) => item.id === hit.id))]);
      setCursor(page.nextCursor);
    } catch { if (!controller.signal.aborted) setError('Could not load dishes. Check your connection and try again.'); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  };
  useEffect(() => { setFirst(null); setItems([]); setCursor(null); setRecipes(null); more(); return () => request.current?.abort(); }, [q]);
  useEffect(() => {
    if (!first || first.total) return undefined;
    const asked = String(q);
    let live = true;
    searchPublishedCatalog({ q: asked }, 0, '', 6).then((page) => { if (live) setRecipes(page.recipes || []); }).catch(() => { if (live) setRecipes('error'); });
    return () => { live = false; };
  }, [first, q]);
  const muted = { color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14 };
  return <Page wide title={`Dishes for “${q}”`}>
    <View style={{ gap: 12 }}>
      {first?.didYouMean ? <Text style={{ color: colors.text, fontFamily: 'Figtree_500Medium', fontSize: 15 }}>Showing results for <Text style={{ fontFamily: 'Figtree_700Bold' }}>{first.didYouMean}</Text>.</Text> : null}
      {first ? <Text style={muted}>{first.total ? `${first.total} ${first.total === 1 ? 'dish' : 'dishes'}${first.place ? ` from ${first.place.name}` : ' worldwide'} · showing ${items.length}` : 'No matching dish in the catalog.'}</Text> : null}
      {first?.mealUnrecorded ? <Text style={muted}>{first.mealUnrecorded} more {first.place?.name} dishes have no meal recorded, so they are not listed as {first.meal}.</Text> : null}
      {items.map((hit) => <ResultRow key={hit.id} hit={hit} onPress={() => router.push(hitHref(hit) as never)} />)}
      {first && !first.total && !loading ? <View style={{ gap: 12 }}>
        <View style={{ gap: 8, padding: 18, borderRadius: 18, backgroundColor: colors.surfaceSoft }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>No dish in the catalog matches “{q}”.</Text>
          {recipes === null ? <Text style={muted}>Checking published recipes.</Text> : recipes === 'error' ? <Text style={muted}>Published recipes could not be checked. Search recipes to try again.</Text> : recipes.length ? <Text style={muted}>{recipes.length === 1 ? 'One published recipe uses this search.' : `${recipes.length} published recipes use this search.`}</Text> : <Text style={muted}>No published recipe matches either. Cuisine can write one and label it AI-generated.</Text>}
          <Pressable accessibilityRole="button" onPress={() => router.push(`/explore?q=${encodeURIComponent(String(q))}&mode=all`)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Search recipes for “{q}”</Text></Pressable>
        </View>
        {Array.isArray(recipes) ? recipes.map((recipe) => <Pressable key={recipe.id} accessibilityRole="button" accessibilityLabel={`Open ${recipe.title}`} onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={({ pressed }) => ({ minHeight: 64, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: pressed ? colors.surfaceSoft : colors.surface, paddingHorizontal: 16, paddingVertical: 12, justifyContent: 'center' })}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{recipe.title}</Text>
          <Text style={muted}>{[recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · ')}</Text>
        </Pressable>) : null}
        <GeneratedDish query={String(q)} enabled={Array.isArray(recipes) && recipes.length === 0} />
      </View> : null}
      {error ? <Pressable accessibilityRole="button" onPress={() => more(attemptedCursor.current)}><Text style={{ color: colors.error, fontFamily: 'Figtree_500Medium' }}>{error} Tap to try again.</Text></Pressable> : null}
      {loading ? <ActivityIndicator color={colors.accent} style={{ padding: 16 }} /> : cursor ? <Pressable accessibilityRole="button" onPress={() => more(cursor)} style={({ pressed }) => ({ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, opacity: pressed ? 0.8 : 1 })}><Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Show more dishes</Text></Pressable> : null}
    </View>
  </Page>;
}

function ResultRow({ hit, onPress }: { hit: DishHit; onPress: () => void }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  const image = hit.image && !failed ? (hit.image.startsWith('/media/') ? `${getApiUrl()}${hit.image}` : hit.image) : '';
  const meta = [hit.countries.slice(0, 3).join(', '), hit.recipeId ? [hit.minutes ? formatMinutes(hit.minutes) : '', hit.recipeCount > 1 ? `${hit.recipeCount} recipes` : 'Recipe', hit.recipeSource === 'AI-assisted' ? 'AI-assisted' : ''].filter(Boolean).join(' · ') : 'No recipe yet'].filter(Boolean).join(' · ');
  return <Pressable accessibilityRole="button" accessibilityLabel={`${hit.name}. ${meta}`} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: pressed ? colors.surfaceSoft : colors.surface })}>
    {image ? <Image source={{ uri: image }} onError={() => setFailed(true)} style={{ width: 64, height: 64, borderRadius: 12 }} /> : <View style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="utensils" color={colors.textMuted} /></View>}
    <View style={{ flex: 1, gap: 3 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{hit.name}</Text>
      <Text numberOfLines={2} style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>{meta}</Text>
    </View>
    <Icon name="chev" size={16} color={colors.textMuted} />
  </Pressable>;
}
