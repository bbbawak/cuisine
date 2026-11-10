import { foldSearch, parseSearchIntent, searchCatalog } from '../../../shared/catalog-search';
import { recipes as writtenRecipes } from '../../../backend/data.js';
import { searchPublishedCatalog } from '@/lib/catalog';
import { dishSuggestionRows, allDishesHref, unstoredDishSuggestion, viewAllDishesLabel } from '../../../shared/dish-suggestions';
import { familySuggestions } from '../../../shared/dish-families';
import { useRouter } from 'expo-router';
import { formatMinutes } from '@/lib/time';
import type { Recipe } from '@/lib/chefApi';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Icon } from '@/kit/Icon';
import { readinessOf } from '@/kit/ReadinessBadge';
import { useTheme } from '@/theme/ThemeProvider';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { getApiUrl } from '@/utils/api';
import { type DishHit, type DishSearch, hitHref, suggestDishes } from '@/lib/dishSearch';
import { previewDishes } from '../../../shared/dish-preview.js';
import { pantryReadiness } from '../../../shared/pantry-match';
import { usePantryInventory } from './usePantryInventory';
import { studioApi } from '@/lib/studio';

function asHit(item: { id: string; label: string; kind?: string; aliases: string[]; recipeId: string; cuisines: string[]; image?: string; minutes?: number | null; ingredients?: DishHit['ingredients']; servings?: number | null }): DishHit {
  const place = item.kind === 'city' || item.kind === 'country';
  return { kind: place ? item.kind as DishHit['kind'] : 'dish', id: item.id, dishId: place ? '' : item.id, name: item.label, countries: item.cuisines || [], countryCodes: [], aliases: item.aliases || [], image: item.image || '', imageCredit: '', recipeId: item.recipeId || '', recipeCount: item.recipeId ? 1 : 0, minutes: item.minutes || null, recipeSource: item.recipeId ? 'Cuisine kitchen' : '', ingredients: item.ingredients || [], servings: item.servings || null };
}
// The curated list shows at once. The catalog search replaces it when it answers.
function localPreview(q: string): DishSearch {
  const preview = previewDishes(q, 8, writtenRecipes);
  return { query: q, corrected: preview.corrected, didYouMean: preview.corrected, place: null, meal: '', mealUnrecorded: 0, results: preview.suggestions.map(asHit), regional: [], related: preview.related.map(asHit), total: preview.total, nextCursor: null, tookMs: 0 };
}
// Worldwide suggestions as the cook types: 180 ms after the last key, the earlier request cancelled.
export function useDishSuggest(query: string) {
  const [data, setData] = useState<DishSearch | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const q = query.trim();
    if (!q) { setData(null); setLoading(false); setError(''); return; }
    const local = localPreview(q);
    setData(local.results.length || local.related.length ? local : null);
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      suggestDishes(q, controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return;
          const arrived = result.results?.length || result.related?.length || result.regional?.length;
          setData(arrived || !(local.results.length || local.related.length) ? result : local);
          setError('');
          setLoading(false);
        })
        .catch(() => { if (!controller.signal.aborted) { setError(local.results.length ? 'Live suggestions are unavailable. Showing this device’s catalog preview.' : 'Suggestions are unavailable right now. Press Enter to search recipes.'); setLoading(false); } });
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);
  // Every row the keyboard can reach, in the order shown.
  const rows = useMemo(() => {
    const listed = dishSuggestionRows(data);
    const extra = unstoredDishSuggestion(query, data, loading);
    const styles = familySuggestions(query) as DishHit[];
    const first = foldSearch(query).split(' ')[0];
    const head = first.slice(0, 4);
    const known = [...styles, ...listed];
    const shown = extra && head.length >= 4 && known.some((hit) => foldSearch(hit.name).split(' ').some((word) => word.startsWith(head))) ? null : extra;
    const merged = [...styles, ...(shown ? [shown] : []), ...listed.filter((hit) => !styles.some((style) => style.name.toLowerCase() === hit.name.toLowerCase()))];
    return merged.slice(0, 12);
  }, [data, query, loading]);
  return { data, rows, loading, error };
}

// Arrow keys move through the rows, Enter opens one, Escape closes the list.
export function suggestKeys(key: string, active: number, count: number) {
  if (key === 'ArrowDown') return count ? (active + 1) % count : -1;
  if (key === 'ArrowUp') return count ? (active <= 0 ? count - 1 : active - 1) : -1;
  return active;
}

const photoUrl = (image: string) => image.startsWith('/media/') ? `${getApiUrl()}${image}` : image;

function Thumb({ hit }: { hit: DishHit }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  const box = { width: 48, height: 48, borderRadius: 12, backgroundColor: colors.surfaceSoft, alignItems: 'center' as const, justifyContent: 'center' as const, overflow: 'hidden' as const };
  // A photo that fails to load falls back to the plain tile, never a broken image.
  if (!hit.image || failed) return <View style={box}><Icon name="utensils" size={20} color={colors.textMuted} /></View>;
  return <View style={box}><Image source={{ uri: photoUrl(hit.image) }} onError={() => setFailed(true)} style={{ width: 48, height: 48 }} accessibilityIgnoresInvertColors /></View>;
}

export function DishDropdown({ query, data, rows, loading, error, active, onFill, onClose, onSearchRecipes }: { query: string; data: DishSearch | null; rows: DishHit[]; loading: boolean; error: string; active: number; onFill: (name: string) => void; onClose: () => void; onSearchRecipes: (q: string) => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const reduce = useReduceMotion();
  const inventory = usePantryInventory();
  const stock = inventory.data?.stock || [];
  const shown = useRef(false);
  const [visible, setVisible] = useState(reduce);
  const [people, setPeople] = useState<{ name: string; username: string }[]>([]);
  const [peopleReady, setPeopleReady] = useState(false);
  useEffect(() => {
    const q = query.trim().replace(/^@/, '');
    if (q.length < 2) { setPeople([]); setPeopleReady(false); return undefined; }
    let live = true;
    setPeopleReady(false);
    const timer = setTimeout(() => {
      studioApi.people(q).then((body) => { if (live) setPeople((body.people || []).slice(0, 6)); }).catch(() => { if (live) setPeople([]); }).finally(() => { if (live) setPeopleReady(true); });
    }, 180);
    return () => { live = false; clearTimeout(timer); };
  }, [query]);
  useEffect(() => { if (!shown.current) { shown.current = true; const timer = setTimeout(() => setVisible(true), 10); return () => clearTimeout(timer); } }, []);
  const q = query.trim();
  const asked = parseSearchIntent({ q }) as { q?: string; time?: number | string; meal?: string };
  const natural = Number(asked.time) > 0 || Boolean(asked.meal);
  const local = useMemo(() => {
    if (!natural) return { recipes: [] as Recipe[], longer: [] as Recipe[] };
    const body = searchCatalog(writtenRecipes as Recipe[], { q });
    return { recipes: (body.recipes || []).slice(0, 6) as Recipe[], longer: (body.longer || []).slice(0, 4) as Recipe[] };
  }, [natural, q]);
  const [found, setFound] = useState<{ q: string; recipes: Recipe[]; longer: Recipe[] }>({ q: '', recipes: [], longer: [] });
  const [finding, setFinding] = useState(false);
  const listed = found.q === q ? found : local;
  useEffect(() => {
    if (!natural) { setFinding(false); return undefined; }
    const controller = new AbortController();
    setFinding(true);
    const timer = setTimeout(() => {
      searchPublishedCatalog({ q }, 0, '', 12, '', controller.signal)
        .then((body) => { if (!controller.signal.aborted) setFound({ q, recipes: body.recipes || [], longer: (body.longer || []).slice(0, 4) }); })
        .catch(() => undefined)
        .finally(() => { if (!controller.signal.aborted) setFinding(false); });
    }, 180);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [q, natural]);
  if (!q) return null;
  const open = (hit: DishHit) => { onClose(); if (!hit.dishId && !hit.recipeId) { onSearchRecipes(hit.name); return; } router.push(hitHref(hit) as never); };
  const readiness = (hit: DishHit) => {
    if (!stock.length || !hit.ingredients.length) return null;
    const review = pantryReadiness({ servings: hit.servings || 4, ingredients: hit.ingredients }, stock, { assumeStaples: inventory.data?.preferences.assumeStaples });
    const status = readinessOf(review);
    return { label: status.label, good: status.state === 'ready', check: status.state === 'check' };
  };
  const lead = data?.results[0];
  const meta = (hit: DishHit) => {
    if (hit.kind === 'city' || hit.kind === 'country') return [hit.countries[0], hit.kind === 'city' ? 'City' : 'Country'].filter(Boolean).join(' · ');
    if (hit.recipeSource === 'Style') return [hit.countries.join(', '), hit.recipeId ? 'Recipe in Cuisine' : 'View recipes'].filter(Boolean).join(' · ');
    if (!hit.dishId && !hit.recipeId) return 'AI-assisted · Not kitchen-tested';
    const where = hit.countries.length > 2 ? `${hit.countries.slice(0, 2).join(', ')} +${hit.countries.length - 2}` : hit.countries.join(', ');
    const what = hit.kind === 'variation' ? (hit.recipeId ? (hit.minutes ? formatMinutes(hit.minutes) : 'Recipe') : 'Regional version · no recipe yet')
      : hit === lead && data?.regional.length ? 'Explore regional versions'
      : hit.recipeId ? [hit.minutes ? formatMinutes(hit.minutes) : '', hit.recipeCount > 1 ? `${hit.recipeCount} recipes` : '', hit.recipeSource === 'AI-assisted' ? 'AI-assisted' : ''].filter(Boolean).join(' · ') || 'Recipe'
      : 'No recipe yet';
    return [where, what].filter(Boolean).join(' · ');
  };
  const row = (hit: DishHit, index: number) => {
    const on = index === active;
    const ready = readiness(hit);
    const title = hit.kind === 'variation' ? `${hit.name} · ${hit.countries[0]}` : hit.name;
    return <View key={hit.id} style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 14, backgroundColor: on ? colors.accentSoft : 'transparent' }}>
      <Pressable accessibilityRole="button" {...(Platform.OS === 'web' ? { role: 'option', 'aria-selected': on } as object : {})} accessibilityLabel={`${title}. ${meta(hit)}${ready ? `. ${ready.label}` : ''}`} onPress={() => open(hit)} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingLeft: 8, borderRadius: 14, backgroundColor: !on && (hovered || pressed) ? colors.surfaceSoft : 'transparent' })}>
        <Thumb hit={hit} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={1} style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 16 }}>{title}</Text>
          <Text numberOfLines={1} style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>{meta(hit)}{ready ? <Text style={{ color: ready.good ? colors.success : ready.check ? colors.text : colors.warning, fontFamily: 'Figtree_600SemiBold' }}>{` · ${ready.label}`}</Text> : null}</Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Put ${hit.name} in the search box`} onPress={() => onFill(hit.name)} hitSlop={6} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="fillIn" size={18} color={colors.textMuted} />
      </Pressable>
    </View>;
  };
  const leadRows = rows.filter((hit) => !data?.related.some((item) => item.id === hit.id));
  const relatedRows = rows.filter((hit) => data?.related.some((item) => item.id === hit.id));
  const mealOnly = Boolean(asked.meal) && !Number(asked.time);
  const dishRows = natural && !mealOnly ? [] : leadRows;
  const phrase = foldSearch(q);
  const family = dishRows.find((hit) => foldSearch(hit.name) === phrase);
  const variations = family ? dishRows.filter((hit) => hit.id !== family.id && foldSearch(hit.name).split(' ').includes(phrase)) : [];
  const grouped = Boolean(family && variations.length);
  const plainRows = grouped ? dishRows.filter((hit) => hit.id !== family!.id && !variations.some((item) => item.id === hit.id)) : dishRows;
  const relatedShown = natural ? [] : relatedRows;
  const askLabel = [asked.meal ? asked.meal.charAt(0).toUpperCase() + asked.meal.slice(1) : '', Number(asked.time) > 0 ? `${asked.time} min or less` : ''].filter(Boolean).join(' · ');
  const heading = natural ? askLabel : data?.didYouMean ? null : data?.place ? `Dishes from ${data.place.name}${data.meal ? ` · ${data.meal}` : ''}` : 'Suggested dishes worldwide';
  const openRecipe = (recipe: Recipe) => { onClose(); router.push(`/home/recipe/${recipe.id}` as never); };
  return <View accessibilityRole="list" {...(Platform.OS === 'web' ? { role: 'listbox', 'aria-label': 'Dish suggestions' } as object : {})} style={{ width: '100%', maxWidth: 720, alignSelf: 'center', borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 10, gap: 4, opacity: visible ? 1 : 0, transform: [{ translateY: visible ? 0 : -4 }], ...(Platform.OS === 'web' && !reduce ? { transitionProperty: 'opacity, transform', transitionDuration: '160ms' } as object : {}), shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 6 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 6, minHeight: 32 }}>
      {data?.didYouMean ? <><Icon name="sparkle" size={16} color={colors.accent} /><Text accessibilityLiveRegion="polite" style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_500Medium', fontSize: 15 }}>Showing results for <Text style={{ fontFamily: 'Figtree_700Bold' }}>{data.didYouMean}</Text></Text></>
        : <Text accessibilityLiveRegion="polite" style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{heading}</Text>}
      {loading || finding ? <ActivityIndicator size="small" color={colors.textMuted} /> : null}
    </View>
    {error ? <Text style={{ paddingHorizontal: 8, paddingBottom: 8, color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14 }}>{error}</Text> : null}
    {!data && loading ? [0, 1, 2].map((index) => <View key={index} style={{ flexDirection: 'row', gap: 12, padding: 8, alignItems: 'center' }}><View style={{ width: 48, height: 48, borderRadius: 12, backgroundColor: colors.surfaceSoft }} /><View style={{ flex: 1, gap: 6 }}><View style={{ height: 12, width: '55%', borderRadius: 6, backgroundColor: colors.surfaceSoft }} /><View style={{ height: 10, width: '35%', borderRadius: 5, backgroundColor: colors.surfaceSoft }} /></View></View>) : null}
    {people.length ? <Text style={{ paddingHorizontal: 8, paddingTop: 4, color: colors.textMuted, fontFamily: 'Figtree_700Bold', fontSize: 11, letterSpacing: 1.2 }}>PEOPLE</Text> : null}
    {people.map((person) => <Pressable key={person.username} accessibilityRole="button" accessibilityLabel={`${person.name}, @${person.username}`} onPress={() => { onClose(); router.push(`/studio/chef/${person.username}` as never); }} style={({ pressed }) => ({ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8, borderRadius: 14, backgroundColor: pressed ? colors.surfaceSoft : 'transparent' })}>
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>{person.name.charAt(0).toUpperCase()}</Text></View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 16 }}>{person.name}</Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>@{person.username}</Text>
      </View>
    </Pressable>)}
    {q.trim().startsWith('@') && peopleReady && !people.length && !rows.length && !loading && !natural ? <Text style={{ paddingHorizontal: 8, color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>No account uses @{q.replace(/^@/, '')} yet. A username appears after that person creates an account on this server.</Text> : null}
    {natural ? <View style={{ gap: 2 }}>
      {finding && !listed.recipes.length && !listed.longer.length ? <Text style={{ paddingHorizontal: 8, color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14 }}>Looking through recipes…</Text> : null}
      {listed.recipes.map((recipe) => <Pressable key={recipe.id} accessibilityRole="button" accessibilityLabel={`${recipe.title}. ${[recipe.cuisine, recipe.minutes ? formatMinutes(recipe.minutes) : ''].filter(Boolean).join('. ')}`} onPress={() => openRecipe(recipe)} style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 8, borderRadius: 14, backgroundColor: pressed ? colors.surfaceSoft : 'transparent' })}>
        <Text numberOfLines={1} style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 16 }}>{recipe.title}</Text>
        <Text numberOfLines={1} style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>{[recipe.cuisine, recipe.minutes ? formatMinutes(recipe.minutes) : '', (recipe.meals || []).join(', ')].filter(Boolean).join(' · ')}</Text>
      </Pressable>)}
      {!listed.recipes.length && listed.longer.length ? <Text style={{ paddingHorizontal: 8, color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>Nothing in the catalog is ready in that time. These take longer.</Text> : null}
      {!listed.recipes.length ? listed.longer.map((recipe) => <Pressable key={recipe.id} accessibilityRole="button" accessibilityLabel={`${recipe.title}. ${recipe.minutes ? formatMinutes(recipe.minutes) : ''}`} onPress={() => openRecipe(recipe)} style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 8, borderRadius: 14, backgroundColor: pressed ? colors.surfaceSoft : 'transparent' })}>
        <Text numberOfLines={1} style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 16 }}>{recipe.title}</Text>
        <Text numberOfLines={1} style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>{[recipe.cuisine, recipe.minutes ? formatMinutes(recipe.minutes) : ''].filter(Boolean).join(' · ')}</Text>
      </Pressable>) : null}
      <Pressable accessibilityRole="button" onPress={() => { onClose(); onSearchRecipes(q); }} style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, borderRadius: 12, opacity: pressed ? 0.7 : 1 })}>
        <Text style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>View all {askLabel || 'matching'} recipes</Text>
        <Icon name="arrowRight" size={18} color={colors.text} />
      </Pressable>
    </View> : null}
    {data && !natural && !rows.length && !loading ? <View style={{ paddingHorizontal: 8, paddingBottom: 8, gap: 4 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>No dish in the catalog matches “{q}”.</Text>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14 }}>Search recipes instead, or check the spelling.</Text>
    </View> : null}
    <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
    {dishRows.length ? <Text style={{ paddingHorizontal: 8, paddingTop: 4, color: colors.textMuted, fontFamily: 'Figtree_700Bold', fontSize: 11, letterSpacing: 1.2 }}>DISHES & VARIATIONS</Text> : null}
    {grouped && family ? <Pressable accessibilityRole="button" accessibilityLabel={`${family.name}. Dish family. ${variations.length} ${variations.length === 1 ? 'variation' : 'variations'} in the catalog.`} onPress={() => open(family)} style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 8, borderRadius: 14, backgroundColor: pressed ? colors.surfaceSoft : 'transparent' })}>
      <Text numberOfLines={1} style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{family.name}</Text>
      <Text numberOfLines={1} style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>{variations.length} {variations.length === 1 ? 'variation' : 'variations'} in the catalog</Text>
    </Pressable> : null}
    {(grouped ? variations : []).map((hit) => row(hit, rows.indexOf(hit)))}
    {plainRows.map((hit) => row(hit, rows.indexOf(hit)))}
    {data?.mealUnrecorded ? <Text style={{ paddingHorizontal: 8, color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>{data.mealUnrecorded} more {data.place?.name} dishes have no meal recorded, so they are not listed as {data.meal}.</Text> : null}
    {relatedShown.length ? <Text style={{ paddingHorizontal: 8, paddingTop: 8, color: colors.textMuted, fontFamily: 'Figtree_700Bold', fontSize: 11, letterSpacing: 1.2 }}>RELATED DISHES · NOT THE SAME DISH</Text> : null}
    {relatedShown.map((hit) => row(hit, rows.indexOf(hit)))}
    </ScrollView>
    <View style={{ height: 1, backgroundColor: colors.line, marginVertical: 4 }} />
    {viewAllDishesLabel(data?.total) ? <Pressable accessibilityRole="button" onPress={() => { onClose(); router.push(allDishesHref(q) as never); }} style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, borderRadius: 12, opacity: pressed ? 0.7 : 1 })}>
      <Text style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{viewAllDishesLabel(data?.total)}</Text>
      <Icon name="arrowRight" size={18} color={colors.text} />
    </Pressable> : null}
    <Pressable accessibilityRole="button" onPress={() => { onClose(); onSearchRecipes(q); }} style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, borderRadius: 12, opacity: pressed ? 0.7 : 1 })}>
      <Text style={{ flex: 1, color: data?.total ? colors.textMuted : colors.text, fontFamily: data?.total ? 'Figtree_500Medium' : 'Figtree_600SemiBold', fontSize: data?.total ? 14 : 15 }}>Search recipes for “{q}”</Text>
    </Pressable>
  </View>;
}
