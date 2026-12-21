import { openAssistant } from '@/features/assistant/openAssistant';
import { useWindowDimensions } from '@/kit/appWindow';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Photo } from '@/kit/Photo';
import { cardTime, formatMinutes, listMinutes } from '@/lib/time';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, TextInput, View } from 'react-native';
import { GeneratedDish } from './GeneratedDish';
import { Page } from '@/features/menu/ui';
import { Icon } from '@/kit/Icon';
import { searchPublishedCatalog } from '@/lib/catalog';
import { useTheme } from '@/theme/ThemeProvider';
import { getApiUrl } from '@/utils/api';
import { type DishHit, type DishSearch, hitHref, searchDishes } from '@/lib/dishSearch';
import type { Recipe } from '@/lib/chefApi';

// Every dish that matches a search, 20 at a time.
export function DishResults() {
  const { q = '', kind = '' } = useLocalSearchParams<{ q?: string; kind?: string }>();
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
      const page = await searchDishes(String(q), next, controller.signal, String(kind || ''));
      if (controller.signal.aborted) return;
      if (!next) { setFirst(page); setItems(page.results); } else setItems((old) => [...old, ...page.results.filter((hit) => !old.some((item) => item.id === hit.id))]);
      setCursor(page.nextCursor);
    } catch { if (!controller.signal.aborted) setError('Could not load dishes. Check your connection and try again.'); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  };
  useEffect(() => { setFirst(null); setItems([]); setCursor(null); setRecipes(null); more(); return () => request.current?.abort(); }, [q, kind]);
  useEffect(() => {
    if (!first || first.total) return undefined;
    const asked = String(q);
    let live = true;
    searchPublishedCatalog({ q: asked }, 0, '', 6).then((page) => { if (live) setRecipes(page.recipes || []); }).catch(() => { if (live) setRecipes('error'); });
    return () => { live = false; };
  }, [first, q]);
  const [typed, setTyped] = useState('');
  const submitSearch = () => {
    const name = placeName;
    const words = typed.trim();
    router.setParams({ q: words && name ? `${name} ${words}` : name || String(q), kind: words ? '' : String(kind || '') });
  };
  const placeName = first?.place?.name || '';
  useEffect(() => {
    if (!placeName) return;
    const asked = String(q).trim();
    setTyped(asked.toLowerCase() === placeName.toLowerCase() ? '' : asked.replace(new RegExp(`^${placeName}\\s+`, 'i'), ''));
  }, [placeName, q]);
  const muted = { color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14 };
  const place = first?.place;
  const countryBrowse = Boolean(place && String(q).trim().toLowerCase() === place.name.toLowerCase());
  const { width } = useWindowDimensions();
  const columns = width >= 1100 ? 4 : width >= 760 ? 3 : 2;
  return <Page wide title={place ? `Explore ${place.name} food` : `Dishes for “${q}”`}>
    <View style={{ gap: 16 }}>
      {place ? <View style={{ gap: 12 }}>
        <Text style={muted}>A recorded selection from {place.name}. People there cook many more dishes than this list.</Text>
        <View style={{ minHeight: 52, borderRadius: 999, borderWidth: 0, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 6 }}>
          <TextInput accessibilityLabel={`Search any ${place.name} dish or ingredient`} value={typed} onChangeText={setTyped} onSubmitEditing={submitSearch} placeholder={`Search any ${place.name} dish or ingredient…`} placeholderTextColor={colors.textMuted} returnKeyType="search" style={{ flex: 1, minHeight: 48, color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 16 }} />
          <Pressable accessibilityRole="button" accessibilityLabel="Ask Chloe about this search" onPress={() => { const q = typed.trim() ? `${place.name} ${typed.trim()}` : ''; if (!openAssistant({ text: q, listen: true })) router.push({ pathname: '/home/assistant', params: { voice: '1', ...(q ? { q } : {}) } }); }} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentFill }}><Icon name="sparkle" size={18} color={colors.onAccent} /></Pressable>
        </View>
        {countryBrowse && first?.categories?.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <CategoryChip label="All" selected={!kind} onPress={() => router.setParams({ kind: '' })} />
          {first.categories.map((item) => <CategoryChip key={item.id} label={item.label} selected={kind === item.id} onPress={() => router.setParams({ kind: kind === item.id ? '' : item.id })} />)}
        </View> : null}
      </View> : null}
      {first?.didYouMean ? <Text style={{ color: colors.text, fontFamily: 'Figtree_500Medium', fontSize: 15 }}>Showing results for <Text style={{ fontFamily: 'Figtree_700Bold' }}>{first.didYouMean}</Text>.</Text> : null}
      {first ? <Text style={muted}>{first.total ? `Showing ${items.length} of ${first.total} in this browse view` : 'No matching dish in the catalog. Cuisine can write an AI-assisted recipe.'}</Text> : null}
      {first?.mealUnrecorded ? <Text style={muted}>{first.mealUnrecorded} more {first.place?.name} dishes have no meal recorded, so they are not listed as {first.meal}.</Text> : null}
      {place ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {items.map((hit) => <DishCard key={hit.id} hit={hit} width={`${100 / columns - 2}%`} onPress={() => router.push((hit.variantCount && place ? `/home/dishes?q=${encodeURIComponent(`${place.name} ${hit.name}`)}` : hitHref(hit)) as never)} />)}
      </View> : items.map((hit) => <ResultRow key={hit.id} hit={hit} onPress={() => router.push(hitHref(hit) as never)} />)}
      {first && !first.total && !loading ? <View style={{ gap: 12 }}>
        <View style={{ gap: 8, padding: 18, borderRadius: 18, backgroundColor: colors.surfaceSoft }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>No dish in the catalog matches “{q}”.</Text>
          {recipes === null ? <Text style={muted}>Checking published recipes.</Text> : recipes === 'error' ? <Text style={muted}>Published recipes could not be checked. Search recipes to try again.</Text> : recipes.length ? <Text style={muted}>{recipes.length === 1 ? 'One published recipe uses this search.' : `${recipes.length} published recipes use this search.`}</Text> : <Text style={muted}>No published recipe matches either. Cuisine can write one and label it AI-generated.</Text>}
          <Pressable accessibilityRole="button" onPress={() => router.push(`/explore?q=${encodeURIComponent(String(q))}&mode=all`)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Search recipes for “{q}”</Text></Pressable>
        </View>
        {Array.isArray(recipes) ? recipes.map((recipe) => <Pressable key={recipe.id} accessibilityRole="button" accessibilityLabel={`Open ${recipe.title}`} onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={({ pressed }) => ({ minHeight: 64, borderRadius: 18, borderWidth: 0, backgroundColor: pressed ? '#D7E0C6' : colors.accentSoft, paddingHorizontal: 16, paddingVertical: 12, justifyContent: 'center' })}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{recipe.title}</Text>
          <Text style={muted}>{[recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · ')}</Text>
        </Pressable>) : null}
        <GeneratedDish query={String(q)} enabled={Array.isArray(recipes) && recipes.length === 0} />
      </View> : null}
      {error ? <Pressable accessibilityRole="button" onPress={() => more(attemptedCursor.current)}><Text style={{ color: colors.error, fontFamily: 'Figtree_500Medium' }}>{error} Tap to try again.</Text></Pressable> : null}
      {loading ? <ActivityIndicator color={colors.accent} style={{ padding: 16 }} /> : cursor ? <Pressable accessibilityRole="button" accessibilityLabel="Load more dishes" onPress={() => more(cursor)} style={({ pressed }) => ({ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, opacity: pressed ? 0.8 : 1 })}><Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Load more</Text></Pressable> : null}
    </View>
  </Page>;
}

function hitTime(hit: DishHit) {
  const n = listMinutes({ minutes: hit.minutes, prepMinutes: (hit as { prepMinutes?: number }).prepMinutes, cookMinutes: (hit as { cookMinutes?: number }).cookMinutes, waitMinutes: (hit as { waitMinutes?: number }).waitMinutes });
  // Overnight soaks often arrive as a single huge minutes field with no waitMinutes on the dish hit.
  if (!n) return '';
  if (n >= 480) return formatMinutes(Math.max(60, n - 480));
  return formatMinutes(n);
}

function ResultRow({ hit, onPress }: { hit: DishHit; onPress: () => void }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  const image = hit.image && !failed ? (hit.image.startsWith('/media/') ? `${getApiUrl()}${hit.image}` : hit.image) : '';
  const meta = [hit.countries.slice(0, 3).join(', '), hit.recipeId ? [hitTime(hit), hit.recipeCount > 1 ? `${hit.recipeCount} recipes` : 'Recipe', hit.recipeSource === 'AI-assisted' ? 'AI-assisted' : ''].filter(Boolean).join(' · ') : 'Find a recipe'].filter(Boolean).join(' · ');
  return <Pressable accessibilityRole="button" accessibilityLabel={`${hit.name}. ${meta}`} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: pressed ? colors.surfaceSoft : colors.surface })}>
    {image ? <Photo uri={image} onError={() => setFailed(true)} style={{ width: 64, height: 64, borderRadius: 12 }} /> : <View style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="utensils" color={colors.textMuted} /></View>}
    <View style={{ flex: 1, gap: 3 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{hit.name}</Text>
      <Text numberOfLines={2} style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>{meta}</Text>
    </View>
    <Icon name="chev" size={16} color={colors.textMuted} />
  </Pressable>;
}

function CategoryChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 999, backgroundColor: selected ? colors.accentFill : colors.accentSoft, justifyContent: 'center' }}>
    <Text style={{ color: selected ? colors.onAccent : colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{label}</Text>
  </Pressable>;
}

function DishCard({ hit, width, onPress }: { hit: DishHit; width: `${number}%`; onPress: () => void }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  const image = hit.image && !failed ? (hit.image.startsWith('/media/') ? `${getApiUrl()}${hit.image}` : hit.image) : '';
  const line = hit.recipeId
    ? [hitTime(hit), hit.recipeCount > 1 ? `${hit.recipeCount} recipes` : 'Recipe'].filter(Boolean).join(' · ')
    : 'Find a recipe';
  const note = hit.variantCount ? `${hit.variantCount} more ${hit.variantCount === 1 ? 'form' : 'forms'} in this dish` : '';
  const picture = /generated|styled plate|ai-generated/i.test(`${hit.imageSource || ''} ${hit.imageLabel || ''}`)
    ? 'AI-generated illustration'
    : /wikimedia/i.test(hit.image) ? 'Photograph' : '';
  return <Pressable accessibilityRole="button" accessibilityLabel={`${hit.name}. ${line}`} onPress={onPress} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ width, flexGrow: 0, flexBasis: width, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, opacity: pressed ? 0.94 : 1, transform: hovered && !pressed ? [{ translateY: -3 }] : [] })}>
    {image ? <Photo uri={image} width={420} accessibilityLabel={hit.name} onError={() => setFailed(true)} style={{ width: '100%', height: 160 }} /> : <View accessibilityLabel={`${hit.name}. Photograph not available yet.`} style={{ width: '100%', height: 160, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center', padding: 12 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>{hit.name.slice(0, 1)}</Text>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 12, marginTop: 4, textAlign: 'center' }}>Photo coming</Text>
    </View>}
    <View style={{ padding: 12, gap: 4 }}>
      <Text numberOfLines={2} style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{hit.name}</Text>
      {hit.summary ? <Text numberOfLines={2} style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>{hit.summary}</Text> : null}
      <Text numberOfLines={2} style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>{[line, note, picture].filter(Boolean).join(' · ')}</Text>
    </View>
  </Pressable>;
}
