import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { cardTime } from '@/lib/time';
import { CookingBoard, CookingTools } from '@/features/cook/CookingBoard';
import { Autocomplete, useAutocomplete } from '@/features/search/Autocomplete';
import { DishPhoto, Page, RailSkeleton, RecipeRail, useLoad } from '@/features/menu/ui';
import { useFocusEffect } from '@react-navigation/native';
import { kitchen } from '@/lib/kitchen';
import { blockedReason } from '@/lib/safety';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';
import type { PantryReview } from '../../../shared/pantry-match';
import { Icon, IconName } from '@/kit/Icon';
import { Rise } from '@/kit/Motion';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { searchPublishedCatalog } from '@/lib/catalog';
import { Recipe } from '@/lib/chefApi';
import { studioYou } from '@/lib/studio';
import { SearchSuggestion } from '../../../shared/search-suggestions';
import { useTheme } from '@/theme/ThemeProvider';

// Each shortcut opens Explore with a real filter the catalog supports; nothing here is decorative.
const SHORTCUTS: { label: string; icon: IconName; href: string }[] = [
  { label: 'Quick · 30 min', icon: 'clock', href: '/explore?time=30&mode=all' },
  { label: 'Vegetarian', icon: 'leaf', href: '/explore?diet=Vegetarian&mode=all' },
  { label: 'Breakfast', icon: 'sun', href: '/explore?meal=breakfast&mode=all' },
  { label: 'Dinner', icon: 'moon', href: '/explore?meal=dinner&mode=all' },
  { label: 'World cuisines', icon: 'explore', href: '/home/cuisines' },
];

function greeting(date = new Date()) {
  const hour = date.getHours();
  return hour < 5 ? 'Good evening' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

// Home answers "what should I cook?": today's plan or the recipe in progress first, then a way to
// search, real filters, and recipes that have a picture.
export function HomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const load = useCallback(async () => {
    const [you, page, life] = await Promise.all([studioYou().catch(() => null), searchPublishedCatalog({}, 0, '', 24).catch(() => ({ recipes: [] as Recipe[] })), kitchen.life().catch(() => null)]);
    const day = new Date().getDate();
    // Nothing that clashes with a saved allergy, diet or dislike is suggested.
    const pictured = (page.recipes || []).filter((recipe: Recipe) => recipe.image && recipe.source !== 'historical' && !blockedReason(recipe, life));
    // Rotate the order daily so Home does not show the same first card every visit.
    const offset = pictured.length ? day % pictured.length : 0;
    return { name: you?.username ? you.name.split(' ')[0] : '', picks: [...pictured.slice(offset), ...pictured.slice(0, offset)].slice(0, 10) };
  }, []);
  const { data, loading } = useLoad(load);
  return (
    <Page title="Home" bare wide={width >= 1024}>
      <Rise>
        <View style={styles.head}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text accessibilityRole="header" style={[styles.hello, { color: colors.text }]}>{greeting()}{data?.name ? `, ${data.name}` : ''}</Text>
            <Text style={[styles.sub, { color: colors.textMuted }]}>What would you like to cook?</Text>
          </View>
          {width < 1024 ? <Pressable accessibilityRole="button" accessibilityLabel="Your profile and settings" onPress={() => router.push('/profile')} style={[styles.round, { borderColor: colors.line, backgroundColor: colors.surface }]}><Icon name="user" color={colors.text} /></Pressable> : null}
        </View>
      </Rise>
      <Rise index={1}><View style={{ gap: 10 }}><HomeSearch recipes={data?.picks || []} /><AskEntry onPress={() => router.push('/home/ask')} /></View></Rise>
      <Rise index={2}>
        {width < 720 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={[styles.shortcuts, { flexWrap: 'nowrap', paddingHorizontal: 20 }]}>{SHORTCUTS.map((item) => <Shortcut key={item.label} {...item} onPress={() => router.push(item.href as never)} />)}</ScrollView> : <View style={styles.shortcuts}>{SHORTCUTS.map((item) => <Shortcut key={item.label} {...item} onPress={() => router.push(item.href as never)} />)}</View>}
      </Rise>
      <CookingBoard tools={false} compactEmpty />
      {data?.picks[0] ? <Rise index={3}><FeaturedHero recipe={data.picks[0]} wide={width >= 720} /></Rise> : null}
      <KitchenRail />
      {loading && !data ? <RailSkeleton /> : (data?.picks.length || 0) > 1 ? <RecipeRail title="For you" recipes={data!.picks.slice(1)} base="/home/recipe" onMore={() => router.push('/explore?mode=all')} /> : null}
      <CookingTools wide={width >= 720} />
      <Rise index={3}><View style={[{ gap: 12 }, width >= 720 ? { flexDirection: 'row' } : null]}>
        <View style={{ flex: width >= 720 ? 1 : undefined }}><WatchCard onPress={() => router.push('/home/discover')} /></View>
        <View style={{ flex: width >= 720 ? 1 : undefined }}><StudioCard onPress={() => router.push('/studio/create')} /></View>
      </View></Rise>
    </Page>
  );
}

function HomeSearch({ recipes }: { recipes: Recipe[] }) {
  const router = useRouter();
  const { colors, scheme } = useTheme();
  const reduce = useReduceMotion();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const suggestions = useAutocomplete(query, recipes).filter((item) => item.kind !== 'ingredient');
  const show = open && query.trim().length > 0 && suggestions.length > 0;
  const go = (text: string) => {
    const q = text.trim();
    if (!q) return;
    setOpen(false);
    router.push(`/explore?q=${encodeURIComponent(q)}&mode=all`);
  };
  const pick = (item: SearchSuggestion) => {
    setOpen(false);
    if (item.kind === 'recipe' && item.recipeId && item.recipeId !== 'historical') router.push(`/home/recipe/${item.recipeId}`);
    else router.push(`/explore?q=${encodeURIComponent(item.label)}&mode=all`);
  };
  return <View style={{ gap: 8, zIndex: 2 }}>
    <View style={[styles.search, { backgroundColor: colors.surface, borderColor: open ? colors.accent : colors.line, shadowOpacity: scheme === 'dark' ? 0 : open && !reduce ? 0.1 : 0.04 }, reduce ? null : ({ transitionProperty: 'border-color, box-shadow', transitionDuration: '180ms' } as object)]}>
      <Icon name="search" size={20} color={open ? colors.accent : colors.textMuted} />
      <TextInput value={query} onChangeText={(value) => { setQuery(value); setOpen(true); setActive(-1); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 180)} onSubmitEditing={() => { if (show && active >= 0) pick(suggestions[active]); else go(query); }} onKeyPress={(event) => { const key = event.nativeEvent.key; if (!show) return; if (key === 'ArrowDown' || key === 'ArrowUp') { event.preventDefault(); setActive((old) => (old + (key === 'ArrowDown' ? 1 : -1) + suggestions.length) % suggestions.length); } else if (key === 'Escape') setOpen(false); }} accessibilityRole="search" accessibilityLabel="Search recipes, ingredients, cuisines or countries" placeholder="Search recipes, ingredients, cuisines or countries" placeholderTextColor={colors.textMuted} returnKeyType="search" autoCorrect={false} maxLength={120} style={[styles.searchText, { color: colors.text, outlineStyle: 'none' } as object]} />
    </View>
    {show ? <Autocomplete items={suggestions.slice(0, 6)} active={active} onPick={pick} /> : null}
  </View>;
}

// The way into the cooking agent: it can search, check the pantry and propose next steps.
function AskEntry({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  const [hot, setHot] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel="Ask Cuisine what to cook" onPress={onPress} onHoverIn={() => setHot(true)} onHoverOut={() => setHot(false)} style={({ pressed }) => [styles.ask, { backgroundColor: pressed || hot ? colors.accentSoft : colors.surfaceSoft }]}>
    <View style={[styles.askIcon, { backgroundColor: colors.accentFill }]}><Icon name="sparkle" size={16} color={colors.onAccent} /></View>
    <View style={{ flex: 1 }}><Text style={[styles.askTitle, { color: colors.text }]}>Ask Cuisine</Text><Text style={[styles.askBody, { color: colors.textMuted }]}>"What can I cook tonight with what I have?"</Text></View>
    <Icon name="chev" size={18} color={colors.textMuted} />
  </Pressable>;
}

function Shortcut({ label, icon, onPress }: { label: string; icon: IconName; onPress: () => void }) {
  const { colors } = useTheme();
  const [hot, setHot] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onHoverIn={() => setHot(true)} onHoverOut={() => setHot(false)} style={({ pressed }) => [styles.shortcut, { backgroundColor: pressed || hot ? colors.accentSoft : colors.surface, borderColor: hot ? colors.accent : colors.line }]}>
    <Icon name={icon} size={16} color={colors.accent} />
    <Text style={[styles.shortcutText, { color: colors.text }]}>{label}</Text>
  </Pressable>;
}

// Cuisine Studio: the video maker, offered next to the place its videos are watched.
function StudioCard({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const [hot, setHot] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel="Cuisine Studio: make a cooking video" onPress={onPress} onHoverIn={() => setHot(true)} onHoverOut={() => setHot(false)} style={({ pressed }) => [styles.watch, { backgroundColor: colors.surface, borderWidth: 1, borderColor: hot ? colors.accent : colors.line, transform: [{ translateY: hot && !reduce ? -2 : 0 }, { scale: pressed && !reduce ? 0.99 : 1 }] }, reduce ? null : ({ transitionProperty: 'transform, border-color', transitionDuration: '180ms' } as object)]}>
    <View style={[styles.watchIcon, { backgroundColor: colors.accentSoft }]}><Icon name="camera" size={22} color={colors.accent} /></View>
    <View style={{ flex: 1, gap: 3 }}>
      <Text style={[styles.watchTitle, { color: colors.text }]}>Cuisine Studio</Text>
      <Text style={[styles.watchBody, { color: colors.textMuted }]}>Turn your cooking clips into a short recipe video</Text>
    </View>
    <Icon name="chev" color={colors.textMuted} />
  </Pressable>;
}

// Tonight's pick: one real recipe, full-bleed, with a slow drift so the photo feels alive.
function FeaturedHero({ recipe, wide }: { recipe: Recipe; wide: boolean }) {
  const router = useRouter();
  const reduce = useReduceMotion();
  const drift = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (reduce) return undefined;
    const loop = Animated.loop(Animated.sequence([Animated.timing(drift, { toValue: 1, duration: 14000, easing: Easing.inOut(Easing.quad), useNativeDriver: false }), Animated.timing(drift, { toValue: 0, duration: 14000, easing: Easing.inOut(Easing.quad), useNativeDriver: false })]));
    loop.start();
    return () => loop.stop();
  }, [drift, reduce]);
  const generated = recipe.imageSource === 'generated';
  // The photo opens the recipe on click; the two buttons are the accessible controls, so none is nested in another.
  return <Pressable accessible={false} focusable={false} onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={[styles.hero, { height: wide ? 420 : 380 }]}>
    <Animated.Image accessibilityLabel={generated ? `${recipe.title}. AI-generated image, not a photograph of this dish.` : recipe.title} source={{ uri: recipe.image }} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', transform: [{ scale: drift.interpolate({ inputRange: [0, 1], outputRange: [1.02, 1.1] }) }, { translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) }] }]} />
    <LinearGradient pointerEvents="none" colors={['rgba(20,14,20,0)', 'rgba(20,14,20,0.15)', 'rgba(20,14,20,0.82)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
    {generated ? <View style={styles.heroBadge}><Icon name="sparkle" size={12} color="#FFFFFF" /><Text style={styles.heroBadgeText}>AI image</Text></View> : null}
    <View style={styles.heroText}>
      <Text style={styles.heroEyebrow}>TONIGHT'S PICK</Text>
      <Text style={[styles.heroTitle, { fontSize: wide ? 40 : 32, lineHeight: wide ? 46 : 38 }]}>{recipe.title}</Text>
      <Text style={styles.heroMeta}>{[recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · ')}</Text>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`View recipe for ${recipe.title}`} onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={({ pressed }) => [styles.heroPrimary, { opacity: pressed ? 0.9 : 1 }]}><Text style={styles.heroPrimaryText}>View recipe</Text><Icon name="chev" size={16} color="#1E151F" /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Ask Cuisine about ${recipe.title}`} onPress={() => router.push({ pathname: '/home/ask', params: { recipe: recipe.id } })} style={({ pressed }) => [styles.heroSecondary, { opacity: pressed ? 0.8 : 1 }]}><Icon name="sparkle" size={16} color="#FFFFFF" /><Text style={styles.heroSecondaryText}>Ask about it</Text></Pressable>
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
  if (data.empty) return <Pressable accessibilityRole="button" onPress={() => router.push('/profile/pantry')} style={({ pressed }) => [styles.kitchenPrompt, { borderColor: colors.line, backgroundColor: pressed ? colors.surfaceSoft : colors.surface }]}>
    <View style={[styles.kitchenIcon, { backgroundColor: colors.accentSoft }]}><Icon name="basket" size={18} color={colors.accent} /></View>
    <View style={{ flex: 1 }}><Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Cook from your kitchen</Text><Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18 }}>Add what you have and Cuisine shows dishes you can make, and what is missing</Text></View>
    <Icon name="chev" size={18} color={colors.textMuted} />
  </Pressable>;
  if (!data.matches.length) return null;
  return <View style={{ gap: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
      <Text style={{ color: colors.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 21 }}>From your kitchen</Text>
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
          {missing.length ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18 }}>Need {missing.slice(0, 3).join(', ')}{missing.length > 3 ? ` +${missing.length - 3}` : ''}</Text> : <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>{[recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · ')}</Text>}
        </Pressable></Rise>;
      })}
    </ScrollView>
  </View>;
}

function WatchCard({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const [hot, setHot] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel="Discover: cooking videos and recipes from the community" onPress={onPress} onHoverIn={() => setHot(true)} onHoverOut={() => setHot(false)} style={({ pressed }) => [styles.watch, { backgroundColor: colors.surface, borderColor: hot ? colors.accent : colors.line, transform: [{ translateY: hot && !reduce ? -4 : 0 }, { scale: pressed && !reduce ? 0.99 : 1 }] }, reduce ? null : ({ transitionProperty: 'transform, border-color', transitionDuration: '220ms' } as object)]}>
    <View style={[styles.watchIcon, { backgroundColor: colors.accentSoft }]}><Icon name="play" size={22} color={colors.accent} /></View>
    <View style={{ flex: 1, gap: 3 }}>
      <Text style={[styles.watchTitle, { color: colors.text }]}>Discover</Text>
      <Text style={[styles.watchBody, { color: colors.textMuted }]}>Cooking videos and recipes from cooks around the world</Text>
    </View>
    <Icon name="chev" color={colors.textMuted} />
  </Pressable>;
}

const styles = StyleSheet.create({
  kitchenPrompt: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, borderRadius: 20, borderWidth: 1, paddingHorizontal: 14 },
  kitchenIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  kitchenPhoto: { width: 190, height: 140, borderRadius: 18 },
  readiness: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  hero: { borderRadius: 28, overflow: 'hidden', backgroundColor: '#1E151F', justifyContent: 'flex-end' },
  heroBadge: { position: 'absolute', top: 16, left: 16, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, backgroundColor: 'rgba(20,14,20,0.6)', paddingHorizontal: 10, paddingVertical: 5 },
  heroBadgeText: { color: '#FFFFFF', fontFamily: 'Figtree_600SemiBold', fontSize: 11 },
  heroText: { padding: 24, gap: 6 },
  heroEyebrow: { color: 'rgba(255,255,255,0.78)', fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 1.8 },
  heroTitle: { color: '#FFFFFF', fontFamily: 'Fraunces_600SemiBold', letterSpacing: -0.6 },
  heroMeta: { color: 'rgba(255,255,255,0.85)', fontFamily: 'Figtree_500Medium', fontSize: 14 },
  heroPrimary: { minHeight: 46, borderRadius: 23, paddingHorizontal: 20, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroPrimaryText: { color: '#1E151F', fontFamily: 'Figtree_700Bold', fontSize: 15 },
  heroSecondary: { minHeight: 46, borderRadius: 23, paddingHorizontal: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.55)', flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroSecondaryText: { color: '#FFFFFF', fontFamily: 'Figtree_700Bold', fontSize: 15 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hello: { fontFamily: 'Fraunces_600SemiBold', fontSize: 30, lineHeight: 36, letterSpacing: -0.5 },
  sub: { fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 22 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  search: { minHeight: 54, borderRadius: 27, borderWidth: 1, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 10, shadowColor: '#2A1630', shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  searchText: { flex: 1, minHeight: 52, fontFamily: 'Figtree_400Regular', fontSize: 16 },
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ask: { minHeight: 60, borderRadius: 22, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  askIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  askTitle: { fontFamily: 'Figtree_700Bold', fontSize: 15 },
  askBody: { fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18 },
  shortcut: { minHeight: 40, borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 },
  shortcutText: { fontFamily: 'Figtree_600SemiBold', fontSize: 14 },
  watch: { borderRadius: 22, borderWidth: 1, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 },
  watchIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  watchTitle: { fontFamily: 'Fraunces_600SemiBold', fontSize: 20, lineHeight: 25 },
  watchBody: { fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 },
});
