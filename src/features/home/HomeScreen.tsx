import { platedPhoto } from '../../../shared/plated-photos.js';
import { unpicturedRecipes } from '../../../shared/dish-photo-fit.js';
import {eligibleFeatured} from '../../../shared/featured-selection';
import { mealExperience } from '../../../shared/recipe-quality';
import { slideMatches } from '../../../shared/home-slideshow';
import { RecipeSlideshow } from './RecipeSlideshow';
import { submittedDishHit } from '../../../shared/dish-suggestions';
import { exactDishes } from '../../../shared/dish-identity';
import { cookingQuery } from '@/lib/cookingSession';
import { needsOnboarding } from '@/lib/onboarding';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { cardTime } from '@/lib/time';
import { CookingBoard } from '@/features/cook/CookingBoard';
import { DishDropdown, suggestKeys, useDishSuggest } from '@/features/search/DishSuggest';
import { hitHref } from '@/lib/dishSearch';
import { DishPhoto, Page, RailSkeleton, useLoad } from '@/features/menu/ui';
import { useFocusEffect } from '@react-navigation/native';
import { kitchen } from '@/lib/kitchen';
import { blockedReason } from '@/lib/safety';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';
import type { PantryReview } from '../../../shared/pantry-match';
import { Icon, IconName } from '@/kit/Icon';
import { Rise } from '@/kit/Motion';
import { useReduceMotion } from '@/kit/useReduceMotion';

import { parseSearchIntent } from '../../../shared/catalog-search';
import { interpretPlaceQuery } from '../../../shared/food-discovery';
import { writtenRecipeFor } from '@/lib/catalog';
import { recipes as writtenRecipes } from '../../../backend/data.js';
import { referencePlate } from '../../../shared/reference-plates.js';
import { cardPhoto } from '../../../shared/card-photo.js';
import { mealPairing } from '../../../shared/meal-pairing';
import { Recipe } from '@/lib/chefApi';
import { useTheme } from '@/theme/ThemeProvider';

const CHIPS: { label: string; icon: IconName; href: string }[] = [
  { label: 'Cook from my pantry', icon: 'basket', href: '/home/ingredients-discovery?pantry=1' },
  { label: 'Explore countries', icon: 'explore', href: '/home/cuisines?kind=countries' },
  { label: '30 minutes or less', icon: 'clock', href: '/explore?time=30&mode=all' },
];

const SEARCH_IDEAS = [
  { name: 'Food from Gambia', detail: 'Explore a country' },
  { name: 'I have eggs, tomatoes and onions', detail: 'Cook with ingredients' },
  { name: 'Breakfast under 20 minutes', detail: 'Find a quick meal' },
  { name: 'My stew is too salty', detail: 'Get cooking help' },
];

export function HomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [life, setLife] = useState<Awaited<ReturnType<typeof kitchen.life>> | null>(null);
  const [preferred, setPreferred] = useState<string[]>([]);
  // A first-time visitor is offered four short questions once. The screen can be skipped, and skipping is remembered.
  useEffect(() => {
    let live = true;
    needsOnboarding().then((first) => { if (live && first) router.replace('/onboarding'); }).catch(() => undefined);
    return () => { live = false; };
  }, [router]);
  useEffect(() => {
    let live = true;
    kitchen.life().then((value) => { if (live) setLife(value); }).catch(() => undefined);
    kitchen.tastes().then((value) => { if (live) setPreferred([...(value.cuisines || []), ...(value.explore || [])]); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  const day = new Date().getDate();
  const photographed = (writtenRecipes as Recipe[]).flatMap((recipe) => {
    if (recipe.source === 'historical' || blockedReason(recipe, life) || unpicturedRecipes.has(recipe.id)) return [];
    if (recipe.imageSource === 'photograph' && /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(String(recipe.image || ''))) return [{ ...recipe, image: cardPhoto(String(recipe.image), 500) }];
    const reference = referencePlate(recipe.id);
    if (reference) return [{ ...recipe, image: reference.image, imageSource: 'generated' as const, imageLevel: 2 as const, imageCredit: '', imageLabel: reference.label }];
    const plated = platedPhoto(recipe.id);
    if (plated) return [{ ...recipe, image: plated.image, imageSource: 'photograph' as const, imageLevel: 2 as const, imageCredit: plated.credit, imageLabel: plated.label }];
    if (String(recipe.image || '').startsWith('/photos/')) return [recipe];
    if (recipe.id === 'jollof-cm' || recipe.id === 'egusi-cm') return [];
    return [];
  });
  const photos = [...photographed.slice(day % Math.max(1, photographed.length)), ...photographed.slice(0, day % Math.max(1, photographed.length))];
  const { width } = useWindowDimensions();
  const wideHero = width >= 980;
  const cuisineKeys = [...new Set(photos.map(recipe => recipe.cuisine).filter(Boolean))];
  const favored = cuisineKeys.filter(cuisine => photos.some(recipe => recipe.cuisine === cuisine && preferred.some(name => slideMatches(recipe, name))));
  const featuredKeys = [...new Set([...favored.slice(0, 2), ...cuisineKeys])].slice(0, 6);
  const discovery = featuredKeys.flatMap(cuisine => photos.find(recipe => recipe.cuisine === cuisine) || []);

  return (
    <Page title="Home" bare wide>
      <View style={styles.hero}>
        <View style={[styles.heroInner, wideHero ? styles.heroRow : null]}>
          <View style={{ flex: 1, minWidth: 0, gap: 14 }}>
            <View style={styles.eyebrow}>
              <Icon name="sparkle" size={15} color="#CADC78" />
              <Text style={styles.eyebrowText}>Find a meal. Cook with confidence.</Text>
            </View>
            <Text accessibilityRole="header" style={[styles.heroTitle, wideHero ? null : styles.heroTitlePhone]}>What are we{'\n'}<Text style={{ color: colors.lime }}>cooking today?</Text></Text>
            <Text style={styles.heroLead}>Find something delicious, anywhere in the world.</Text>
            <HomeSearch />
            <View style={styles.chips}>
              {CHIPS.map((item) => <Chip key={item.label} {...item} tone="hero" onPress={() => router.push(item.href as never)} />)}
            </View>
          </View>
          <RecipeSlideshow recipes={eligibleFeatured(photos)} wide={wideHero} preferred={preferred} />
        </View>
      </View>
      <CookingBoard tools={false} hideEmpty />
      <KitchenRail />
      {discovery.length > 0 ? <View style={{ gap: 12 }}>
        <View style={styles.sectionHead}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[styles.kicker, { color: colors.olive }]}>A selection from the recipe collection</Text>
            <Text accessibilityRole="header" style={[styles.section, { color: colors.text }]}>Discover something delicious</Text>
          </View>
          <Chip label="Browse all recipes" icon="explore" onPress={() => router.push('/explore?mode=all')} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
          {discovery.map(recipe => <DiscoverCard key={recipe.id} recipe={recipe} width={260} />)}
        </ScrollView>
      </View> : null}
      <ActionCard icon="cal" title="Plan your meals" body="Choose what fits your week, then build a plan." action="Build a plan" label="Open the meal plan" tone="plan" onPress={() => router.push('/home/meal-plan')} />
    </Page>
  );
}

function HomeSearch() {
  const router = useRouter();
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [note, setNote] = useState('');
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The same worldwide dish predictions as Explore, from the shared search engine.
  const dish = useDishSuggest(open ? query : '');
  const show = open && query.trim().length > 0;
  const [example, setExample] = useState(0);
  const examples = ['Githeri', 'breakfast under 20 min', 'Poulet DG', 'soup without peanuts', 'Cameroonian dinner under 30 minutes'];
  useEffect(() => {
    if (query.trim() || reduce) return undefined;
    const timer = setInterval(() => setExample((value) => (value + 1) % examples.length), 4000);
    return () => clearInterval(timer);
  }, [query, reduce, examples.length]);
  const go = (text: string) => {
    const typed = text.trim();
    if (!typed) return;
    const request = cookingQuery(typed);
    if (request.intent === 'pantry') { setNote(''); setOpen(false); router.push('/home/ingredients-discovery?pantry=1' as never); return; }
    if (request.intent === 'undecided') { setNote(request.reason); setOpen(false); return; }
    if (request.intent === 'refuse' || request.intent === 'contradiction' || request.intent === 'clarify') { setNote(request.reason); setOpen(false); return; }
    if (request.required.length && !request.dish && !request.excluded.length && !request.diet && !request.minutes && !request.technique && !request.price && !request.occasion) { setNote(''); setOpen(false); router.push(`/home/ingredients-discovery?ingredients=${encodeURIComponent(request.required.join(','))}` as never); return; }
    if (/^(?:my .+ (?:is|turned out) (?:too salty|too spicy|too thin|too thick|too dry|too sweet)|how (?:can|do) i (?:fix|rescue)\b.+)[.?!]*$/i.test(typed)) {
      setNote('');
      setOpen(false);
      router.push({ pathname: '/home/assistant', params: { q: typed } });
      return;
    }
    const named = request.dish && exactDishes(request.dish).length ? request.dish : '';
    const limited = Boolean(request.excluded.length || request.required.length || request.diet || request.minutes || request.technique || request.price || request.occasion || request.servings);
    if (named && !limited) {
      setNote('');
      setOpen(false);
      const written = writtenRecipeFor(named);
      if (written) { router.push(`/home/recipe/${written.id}`); return; }
      router.push(`/explore?q=${encodeURIComponent(named)}&mode=all` as never);
      return;
    }
    const q = request.sentence || typed;
    setNote('');
    setOpen(false);
    if (mealPairing(q)) { router.push({ pathname: '/home/meal', params: { q } }); return; }
    const place = interpretPlaceQuery(q);
    if (!limited && place && 'code' in place && place.code && !place.clarify) { router.push({ pathname: '/home/dishes', params: { q } }); return; }
    const heard = parseSearchIntent({ q }) as { time?: number | string; meal?: string };
    const written = limited || Number(heard.time) || heard.meal ? null : writtenRecipeFor(q);
    if (written) { router.push(`/home/recipe/${written.id}`); return; }
    if (!limited && !Number(heard.time) && !heard.meal && exactDishes(q).length) { router.push(`/home/preparing?q=${encodeURIComponent(q)}` as never); return; }
    const asked = new URLSearchParams({ q, mode: 'all' });
    if (Number(heard.time) > 0) asked.set('time', String(heard.time));
    if (heard.meal) asked.set('meal', heard.meal);
    router.push(`/explore?${asked.toString()}`);
  };
  const submit = () => {
    const hit = show && active >= 0 ? dish.rows[active] : submittedDishHit(query, dish.data, dish.rows);
    if (hit) {
      setOpen(false);
      router.push(hitHref(hit) as never);
    } else if (query.trim()) {
      go(query);
    } else {
      router.push('/explore?mode=all');
    }
  };
  const talk = () => {
    setOpen(false);
    setNote('');
    router.push({ pathname: '/home/assistant', params: { voice: '1', ...(query.trim() ? { q: query.trim() } : {}) } });
  };
  return <View style={{ gap: 8, zIndex: 2 }}>
    <View style={[styles.search, { backgroundColor: colors.surface, borderColor: open ? colors.accent : colors.line }, reduce ? null : ({ transitionProperty: 'border-color', transitionDuration: '180ms' } as object)]}>
      <Icon name="search" size={18} color={colors.textMuted} />
      <TextInput value={query} onChangeText={(value) => { setQuery(value); setOpen(true); setActive(-1); }} onFocus={() => { if (blurTimer.current) clearTimeout(blurTimer.current); setOpen(true); }} onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 250); }} onSubmitEditing={submit} onKeyPress={(event) => { const key = event.nativeEvent.key; if (!show) return; if (key === 'ArrowDown' || key === 'ArrowUp') { event.preventDefault(); setActive((old) => suggestKeys(key, old, dish.rows.length)); } else if (key === 'Escape') setOpen(false); }} accessibilityRole="search" accessibilityLabel="Search recipes, ingredients, cuisines or countries" placeholder={`Try "${examples[example]}"`} placeholderTextColor={colors.textMuted} returnKeyType="search" autoCorrect={false} maxLength={120} style={[styles.searchText, { color: colors.text, outlineStyle: 'none' } as object]} />
      <Pressable accessibilityRole="button" accessibilityLabel="Search" onPress={submit} style={[styles.submit, { backgroundColor: colors.accentFill }]}><Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>Search</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Ask Cuisine by voice" onPress={talk} style={styles.mic}><Icon name="mic" size={18} color={colors.textMuted} /></Pressable>
    </View>
    {note ? <Text accessibilityLiveRegion="polite" style={{ color: '#F4F6EF', fontFamily: 'Figtree_500Medium', fontSize: 13 }}>{note}</Text> : null}
    {open && !query.trim() ? <View style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 16, paddingVertical: 6 }}>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 12, letterSpacing: 0.4, paddingHorizontal: 14, paddingVertical: 8 }}>SUGGESTED SEARCHES</Text>
      {SEARCH_IDEAS.map((item) => <Pressable key={item.name} accessibilityRole="button" accessibilityLabel={`${item.name}, ${item.detail}`} onPress={() => go(item.name)} style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 10, backgroundColor: pressed ? colors.surfaceSoft : 'transparent' })}>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{item.name}</Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 12, marginTop: 2 }}>{item.detail}</Text>
      </Pressable>)}
    </View> : null}
    {show ? <DishDropdown query={query} data={dish.data} rows={dish.rows} loading={dish.loading} error={dish.error} active={active} onFill={(name) => { setQuery(name); setActive(-1); setOpen(true); }} onClose={() => setOpen(false)} onSearchRecipes={go} /> : null}
  </View>;
}

function Chip({ label, icon, tone, onPress }: { label: string; icon: IconName; tone?: 'hero'; onPress: () => void }) {
  const { colors } = useTheme();
  const hero = tone === 'hero';
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.chip, hero ? { backgroundColor: pressed ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.2)' } : { backgroundColor: pressed ? colors.accentSoft : colors.surface, borderColor: colors.line }]}>
    <Icon name={icon} size={15} color={hero ? '#F4F6EF' : colors.text} />
    <Text style={[styles.chipText, { color: hero ? 'rgba(255,255,255,0.86)' : colors.text }]}>{label}</Text>
  </Pressable>;
}

function ActionCard({ icon, title, body, action, label, tone, onPress }: { icon: IconName; title: string; body: string; action: string; label: string; tone?: 'pantry' | 'plan'; onPress: () => void }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.action, { backgroundColor: tone === 'plan' ? colors.accentSoft : colors.surface, borderColor: colors.line, opacity: pressed ? 0.92 : 1 }]}>
    <View style={[styles.toolIcon, { backgroundColor: colors.accentFill }]}><Icon name={icon} size={20} color={colors.onAccent} /></View>
    <Text style={[styles.cardLabel, { color: colors.textMuted }]}>{title}</Text>
    <Text style={[styles.actionTitle, { color: colors.text }]}>{body}</Text>
    <Text style={[styles.link, { color: colors.accent }]}>{action} →</Text>
  </Pressable>;
}

function DiscoverCard({ recipe, width }: { recipe: Recipe; width: number | `${number}%` }) {
  const router = useRouter();
  const { colors } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={`Open ${recipe.title}`} onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={({ pressed }) => [styles.discoverCard, { width }, pressed ? { opacity: 0.94 } : null]}>
    <View style={[styles.discoverPhotoWrap, { backgroundColor: colors.surfaceSoft }]}><DishPhoto recipe={recipe} style={styles.discoverPhoto} /></View>
    <View style={[styles.discoverBody, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      {recipe.cuisine ? <Text style={[styles.cuisine, { color: colors.olive }]}>{recipe.cuisine}</Text> : null}
      <Text numberOfLines={2} style={[styles.discoverTitle, { color: colors.text }]}>{recipe.title}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Icon name="clock" size={14} color={colors.textMuted} />
        <Text style={[styles.discoverMeta, { color: colors.textMuted }]}>{[mealExperience(recipe).label, cardTime(recipe) || 'Recipe'].filter(Boolean).join(' · ')}</Text>
      </View>
    </View>
  </Pressable>;
}

// Dishes ranked against the saved pantry across the whole catalog, each saying what is still missing.
function KitchenRail() {
  const router = useRouter();
  const { colors } = useTheme();
  const load = useCallback(async () => {
    const [stock, prefs, life] = await Promise.all([kitchen.pantry(), kitchen.discoveryPrefs(), kitchen.life()]);
    if (!stock.length) return { empty: true, matches: [] as { recipe: Recipe; readiness: PantryReview }[] };
    const page = await requestJson<{ matches: { recipe: Recipe; readiness: PantryReview }[] }>(`${getApiUrl()}/api/catalog/pantry`, { method: 'POST', body: JSON.stringify({ inventory: stock, life, assumeStaples: prefs.assumeStaples, offset: 0 }) }, 'Your kitchen could not be compared.', 20000);
    return { empty: false, matches: page.matches.slice(0, 10) };
  }, []);
  const { data, loading, error, reload } = useLoad(load);
  const seen = React.useRef(false);
  useFocusEffect(useCallback(() => { if (seen.current) reload(); else seen.current = true; }, [reload]));
  if (loading && !data) return <RailSkeleton />;
  if (error || !data) return null;
  if (data.empty) return null;
  if (!data.matches.length) return null;
  return <View style={{ gap: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 21 }}>From your kitchen</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="See all dishes from your kitchen" onPress={() => router.push('/home/ingredients-discovery?pantry=1')} hitSlop={10} style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 12 }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>See all →</Text></Pressable>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 20 }} style={{ marginRight: -20 }}>
      {data.matches.map(({ recipe, readiness }, index) => {
        const missing = readiness.missing.map((line) => line.name);
        const ready = readiness.ready;
        return <Rise key={recipe.id} index={Math.min(index, 5)}><Pressable accessibilityRole="button" accessibilityLabel={`${recipe.title}. ${ready ? 'Ready to cook' : `Missing ${missing.join(', ')}`}`} onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={({ pressed }) => [{ width: 190, gap: 6 }, pressed ? { opacity: 0.9 } : null]}>
          <DishPhoto recipe={recipe} style={styles.kitchenPhoto} />
          <View style={[styles.readiness, { backgroundColor: ready ? colors.successSoft : colors.warningSoft }]}><Text style={{ color: ready ? colors.success : colors.warning, fontFamily: 'Figtree_700Bold', fontSize: 12 }}>{ready ? 'Ready to cook' : readiness.label}</Text></View>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15, lineHeight: 20 }}>{recipe.title}</Text>
          {missing.length ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18 }}>Need {missing.slice(0, 3).join(', ')}{missing.length > 3 ? ` +${missing.length - 3}` : ''}</Text> : <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>{[mealExperience(recipe).label, recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · ')}</Text>}
        </Pressable></Rise>;
      })}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  hero: { marginHorizontal: -18, marginTop: -16, backgroundColor: '#10251B', borderBottomLeftRadius: 28, borderBottomRightRadius: 28, paddingHorizontal: 22, paddingTop: 28, paddingBottom: 28 },
  heroInner: { gap: 22 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 36 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eyebrowText: { color: '#CADC78', fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' },
  heroTitle: { color: '#FFFFFF', fontFamily: 'Figtree_700Bold', fontSize: 52, lineHeight: 54, letterSpacing: -1.8 },
  heroTitlePhone: { fontSize: 36, lineHeight: 40, letterSpacing: -1.2 },
  heroLead: { color: 'rgba(255,255,255,0.7)', fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 24, maxWidth: 460 },
  heroFrame: { position: 'relative', flex: 1, minWidth: 280, height: 460, borderTopLeftRadius: 180, borderTopRightRadius: 180, borderBottomLeftRadius: 22, borderBottomRightRadius: 22, overflow: 'hidden', backgroundColor: '#1C3328' },
  heroFramePhone: { flex: 0, width: '100%', minWidth: 0, height: 340, marginTop: 8 },
  heroImage: { width: '100%', height: 340 },
  heroShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 140, backgroundColor: 'rgba(5,16,10,0.55)' },
  heroCaption: { position: 'absolute', left: 20, right: 74, bottom: 18, zIndex: 4, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  heroMeta: { color: '#DBE895', fontFamily: 'Figtree_700Bold', fontSize: 11, letterSpacing: 1.1, textTransform: 'uppercase' },
  heroName: { color: '#FFFFFF', fontFamily: 'Figtree_700Bold', fontSize: 22, lineHeight: 26, marginTop: 4 },
  heroGo: { position: 'absolute', right: 18, bottom: 18, zIndex: 5, width: 44, height: 44, borderRadius: 22, backgroundColor: '#B8D64A', alignItems: 'center', justifyContent: 'center' },
  search: { minHeight: 60, borderRadius: 14, borderWidth: 0, paddingLeft: 16, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 4 },
  searchText: { flex: 1, minHeight: 48, fontFamily: 'Figtree_400Regular', fontSize: 15 },
  mic: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  submit: { minHeight: 46, borderRadius: 10, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 36, borderRadius: 18, borderWidth: 1, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipText: { fontFamily: 'Figtree_600SemiBold', fontSize: 13 },
  kicker: { fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 1.3, textTransform: 'uppercase' },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 },
  section: { fontFamily: 'Figtree_700Bold', fontSize: 28, lineHeight: 34, letterSpacing: -0.8 },
  link: { fontFamily: 'Figtree_700Bold', fontSize: 14 },
  pair: { flexDirection: 'row', gap: 16 },
  pairStack: { flexDirection: 'column' },
  action: { flex: 1, minWidth: 0, gap: 8, borderWidth: 1, borderRadius: 22, padding: 22 },
  toolIcon: { width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  cardLabel: { fontFamily: 'Figtree_700Bold', fontSize: 11, letterSpacing: 1.1, textTransform: 'uppercase' },
  actionTitle: { fontFamily: 'Figtree_700Bold', fontSize: 20, lineHeight: 26, letterSpacing: -0.4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -8 },
  discoverCard: { paddingHorizontal: 8, paddingBottom: 16 },
  discoverPhotoWrap: { borderTopLeftRadius: 18, borderTopRightRadius: 18, overflow: 'hidden', backgroundColor: '#ECECE6' },
  discoverPhoto: { width: '100%', height: 210 },
  discoverBody: { gap: 4, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderTopWidth: 0, borderColor: '#E8E8E1', borderBottomLeftRadius: 18, borderBottomRightRadius: 18 },
  cuisine: { fontFamily: 'Figtree_700Bold', fontSize: 11, letterSpacing: 1.1, textTransform: 'uppercase' },
  discoverTitle: { fontFamily: 'Figtree_700Bold', fontSize: 18, lineHeight: 23, letterSpacing: -0.4 },
  discoverMeta: { fontFamily: 'Figtree_500Medium', fontSize: 13 },
  kitchenPhoto: { width: 190, height: 132, borderRadius: 16 },
  readiness: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
});
