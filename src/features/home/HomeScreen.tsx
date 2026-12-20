import { mealExperience } from '../../../shared/recipe-quality';
import { submittedDishHit } from '../../../shared/dish-suggestions';
import { exactDishes } from '../../../shared/dish-identity';
import { cookingQuery } from '@/lib/cookingSession';
import { needsOnboarding } from '@/lib/onboarding';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { cardTime } from '@/lib/time';
import { CookingBoard } from '@/features/cook/CookingBoard';
import { DishDropdown, suggestKeys, useDishSuggest } from '@/features/search/DishSuggest';
import { hitHref } from '@/lib/dishSearch';
import { DishPhoto, FadeImage, Page, RailSkeleton, useLoad, warmPhoto } from '@/features/menu/ui';
import { useFocusEffect } from '@react-navigation/native';
import { kitchen } from '@/lib/kitchen';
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
import { mealPairing } from '../../../shared/meal-pairing';
import { Recipe } from '@/lib/chefApi';
import { useTheme } from '@/theme/ThemeProvider';
import { openChloeMode } from '@/features/assistant/openAssistant';
import { IntelligenceSphere } from '@/features/assistant/IntelligenceSphere';

const CHIPS: { label: string; href: string }[] = [
  { label: '30-minute meals', href: '/explore?time=30&mode=all' },
  { label: 'Explore countries', href: '/home/atlas' },
  { label: 'My ingredients', href: '/home/ingredients-discovery?pantry=1' },
];

// Hand-picked plates for the "Inspired for you" grid: each id is a catalog recipe with its own photo.
const recipeById = new Map((writtenRecipes as Recipe[]).map((recipe) => [recipe.id, recipe]));

const SEARCH_IDEAS = [
  { name: 'Food from Gambia', detail: 'Explore a country' },
  { name: 'I have eggs, tomatoes and onions', detail: 'Cook with ingredients' },
  { name: 'Breakfast under 20 minutes', detail: 'Find a quick meal' },
  { name: 'My stew is too salty', detail: 'Get cooking help' },
];

export function HomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  // A first-time visitor is offered four short questions once. The screen can be skipped, and skipping is remembered.
  useEffect(() => {
    let live = true;
    needsOnboarding().then((first) => { if (live && first) router.replace('/onboarding'); }).catch(() => undefined);
    return () => { live = false; };
  }, [router]);
  useEffect(() => {
    ['hol-roast-turkey', 'ndole', 'jollof', 'egusi'].forEach((id) => warmPhoto(recipeById.get(id)?.image));
    ['/photos/editorial-cameroon.jpg', '/photos/editorial-italy.jpg', '/photos/editorial-japan.jpg'].forEach((uri) => warmPhoto(uri));
  }, []);

  const wide = width >= 800;

  return (
    <Page title="Home" bare wide>
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={[styles.heroTitle, { color: colors.text }, wide ? null : styles.heroTitlePhone]}>What are we cooking today?</Text>
        <Text style={[styles.heroLead, { color: colors.textMuted }]}>Explore flavors from everywhere. Cook with confidence.</Text>
      </View>
      <Rise><View style={{borderRadius:28,backgroundColor:'#101415',padding:wide?28:18,gap:18}}>
        <View style={{flexDirection:'row',alignItems:'center',gap:16}}>
          <IntelligenceSphere phase="idle" size={wide?100:72}/>
          <View style={{flex:1,gap:6}}>
            <Text style={{color:'#D8F5BA',fontFamily:'Figtree_600SemiBold',fontSize:14}}>Chloe intelligence</Text>
            <Text style={{color:'#F4F2EC',fontFamily:'Fraunces_600SemiBold',fontSize:wide?38:27}}>Good food begins here.</Text>
            <Text style={{color:'#B8C4CE',lineHeight:21}}>Talk, discover, plan or cook with Chloe.</Text>
          </View>
        </View>
        <Pressable accessibilityRole="button" onPress={()=>{if(!openChloeMode())router.push('/home/assistant');}} style={{minHeight:48,backgroundColor:'#D8F5BA',borderRadius:16,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:10}}><Icon name="mic" color="#101415"/><Text style={{color:'#101415',fontFamily:'Figtree_700Bold'}}>Talk to Chloe</Text></Pressable>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
          {([{label:'Market',href:'/home/market',icon:'cart'},{label:'Dining',href:'/home/dining',icon:'utensils'},{label:'Cook together',href:'/challenges/feed?lane=live',icon:'users'},{label:'My kitchen',href:'/kitchen',icon:'basket'}] as {label:string;href:string;icon:IconName}[]).map(item=><Pressable key={item.label} accessibilityRole="button" onPress={()=>router.push(item.href as never)} style={({pressed})=>({flexGrow:1,flexBasis:'42%',borderRadius:16,minHeight:52,padding:12,backgroundColor:pressed?'#394649':'#252F31',flexDirection:'row',alignItems:'center',gap:10})}><Icon name={item.icon} color="#D8F5BA"/><Text style={{color:'#F4F2EC',fontFamily:'Figtree_600SemiBold'}}>{item.label}</Text></Pressable>)}
        </View>
      </View></Rise>
      <HomeSearch />
      <ChipRow>
        {CHIPS.map((item) => <Chip key={item.label} label={item.label} onPress={() => router.push(item.href as never)} />)}
      </ChipRow>
      <CookingBoard tools={false} hideEmpty quiet />
      <Rise index={0}><Discover wide={wide} /></Rise>
      <Rise index={1}><SeasonCard /></Rise>
      <Rise index={2}><HomeCountries /></Rise>
      <Rise index={3}><KitchenRail /></Rise>
      <Rise index={4}><KitchenSmart /></Rise>
    </Page>
  );
}

// One quiet row of filters. On a phone it scrolls sideways instead of wrapping into a wall of chips.
function ChipRow({ children }: { children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  if (width < 600) return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chipScrollInner}>{children}</ScrollView>;
  return <View style={styles.chips}>{children}</View>;
}

const DISCOVER_ROW = [
  { id: 'ndole', title: 'Ndolé' },
  { id: 'jollof', title: 'Jollof Rice' },
  { id: 'egusi', title: 'Egusi Soup' },
];

function Discover({ wide }: { wide: boolean }) {
  const router = useRouter();
  const { colors } = useTheme();
  const turkey = recipeById.get('hol-roast-turkey');
  const [saved, setSaved] = useState(false);
  useEffect(() => { kitchen.saved().then((ids) => setSaved(ids.includes('hol-roast-turkey'))).catch(() => undefined); }, []);
  const toggleSave = async () => {
    const ids = await kitchen.saved();
    const next = ids.includes('hol-roast-turkey') ? ids.filter((id) => id !== 'hol-roast-turkey') : ['hol-roast-turkey', ...ids];
    await kitchen.saveSaved(next);
    setSaved(next.includes('hol-roast-turkey'));
  };
  return <View style={{ gap: 14 }}>
    <View style={styles.sectionHead}>
      <Text accessibilityRole="header" style={[styles.section, { color: colors.text }, wide ? null : styles.sectionPhone]}>Discover something delicious</Text>
      <Pressable accessibilityRole="link" accessibilityLabel="Explore all recipes" onPress={() => router.push('/explore?mode=all')} style={styles.seeAll}><Text style={[styles.seeAllText, { color: colors.textMuted }]}>Explore all</Text></Pressable>
    </View>
    <View style={{ position: 'relative' }}>
      <Pressable accessibilityRole="link" accessibilityLabel="Herb-roasted turkey. American. Holiday favorite" onPressIn={() => warmPhoto(turkey?.image)} onPress={() => router.push('/home/recipe/hol-roast-turkey')} style={({ pressed }) => [pressed ? { opacity: 0.96 } : null]}>
        <View style={[styles.heroPhoto, { backgroundColor: colors.surfaceSoft }]}>
          {turkey ? <DishPhoto priority recipe={turkey} style={styles.heroPhoto} /> : null}
        </View>
        <Text style={[styles.heroDish, { color: colors.text }]}>Herb-roasted turkey</Text>
        <Text style={[styles.heroDishNote, { color: colors.textMuted }]}>American · Holiday favorite</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Remove turkey from saved recipes' : 'Save herb-roasted turkey'} onPress={() => { void toggleSave(); }} style={[styles.heroSave, saved ? { backgroundColor: 'rgba(244,243,238,0.94)' } : null]}><Icon name="bookmark" size={18} color={saved ? colors.accentFill : '#F4F3EE'} /></Pressable>
    </View>
    <View style={styles.discoverRow}>
      {DISCOVER_ROW.map((item) => {
        const recipe = recipeById.get(item.id);
        if (!recipe) return null;
        return <Pressable key={item.id} accessibilityRole="link" accessibilityLabel={item.title} onPressIn={() => warmPhoto(recipe.image)} onPress={() => router.push(`/home/recipe/${item.id}`)} style={styles.discoverCard}>
          <View style={[styles.discoverPhoto, { backgroundColor: colors.surfaceSoft }]}><DishPhoto priority recipe={recipe} style={styles.discoverPhoto} /></View>
          <Text numberOfLines={1} style={[styles.discoverName, { color: colors.text }]}>{item.title}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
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
  const go = (text: string) => {
    const typed = text.trim();
    if (!typed) return;
    const request = cookingQuery(typed);
    if (request.intent === 'pantry') { setNote(''); setOpen(false); router.push('/home/ingredients-discovery?pantry=1' as never); return; }
    if (request.intent === 'undecided') { setNote(request.reason); setOpen(false); return; }
    if (request.intent === 'refuse' || request.intent === 'contradiction' || request.intent === 'clarify') { setNote(request.reason); setOpen(false); return; }
    if (request.required.length && !request.dish && !request.excluded.length && !request.diet && !request.minutes && !request.technique && !request.price && !request.occasion) { setNote(''); setOpen(false); router.push(`/home/ingredients-discovery?ingredients=${encodeURIComponent(request.required.join(','))}` as never); return; }
    if (/^(?:help me\b|how (?:do|can|should) i\b|why (?:is|did|does)\b|can you\b|what (?:can|should|do) i\b)/i.test(typed)) {
      setNote('');
      setOpen(false);
      router.push({ pathname: '/home/assistant', params: { q: typed } });
      return;
    }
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
      const stored = exactDishes(named).find((dish: { recipeId?: string }) => dish.recipeId);
      if (stored?.recipeId) { router.push(`/home/recipe/${stored.recipeId}` as never); return; }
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
    const known = !limited && !Number(heard.time) && !heard.meal ? exactDishes(q) : [];
    if (known.length === 1 && known[0].recipeId) { router.push(`/home/recipe/${known[0].recipeId}` as never); return; }
    if (known.length === 1) { router.push(`/home/dish/${known[0].id}` as never); return; }
    const asked = new URLSearchParams({ q, mode: 'all' });
    if (Number(heard.time) > 0) asked.set('time', String(heard.time));
    if (heard.meal) asked.set('meal', heard.meal);
    router.push(`/explore?${asked.toString()}`);
  };
  // Enter pressed while suggestions for this text are still loading waits for them, so a place or a
  // corrected spelling ("cameroon jellof") is not lost to a fast typist.
  const waitingSubmit = useRef(false);
  useEffect(() => {
    if (!waitingSubmit.current || dish.loading) return;
    waitingSubmit.current = false;
    submit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dish.loading, dish.data]);
  const submit = () => {
    if (dish.loading && query.trim() && active < 0) { waitingSubmit.current = true; return; }
    const hit = show && active >= 0 ? dish.rows[active] : submittedDishHit(query, dish.data, dish.rows);
    // Suggestion data for exactly this query, e.g. { place: Cameroon, corrected: 'jollof' } for "cameroon jellof".
    const heard = dish.data as { query?: string; place?: { code?: string }; corrected?: string; didYouMean?: string } | null;
    const fresh = heard && String(heard.query || '').trim().toLowerCase() === query.trim().toLowerCase() ? heard : null;
    if (hit) {
      setOpen(false);
      router.push(hitHref(hit, query) as never);
    } else if (fresh?.place?.code && (fresh.corrected || fresh.didYouMean)) {
      // A place plus a dish searches that dish in that country instead of the generic dish page.
      setOpen(false);
      router.push(`/explore?q=${encodeURIComponent(fresh.corrected || fresh.didYouMean || query)}&country=${encodeURIComponent(fresh.place.code)}&mode=all` as never);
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
      <TextInput value={query} onChangeText={(value) => { setQuery(value); setOpen(true); setActive(-1); }} onFocus={() => { if (blurTimer.current) clearTimeout(blurTimer.current); setOpen(true); }} onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 250); }} onSubmitEditing={submit} onKeyPress={(event) => { const key = event.nativeEvent.key; if (!show) return; if (key === 'ArrowDown' || key === 'ArrowUp') { event.preventDefault(); setActive((old) => suggestKeys(key, old, dish.rows.length)); } else if (key === 'Escape') setOpen(false); }} accessibilityLabel="Search recipes, ingredients, cuisines or countries" {...(Platform.OS === 'web' ? { role: 'searchbox' } : { accessibilityRole: 'search' as const })}       placeholder="Dish, ingredient, or idea..." placeholderTextColor={colors.textMuted} returnKeyType="search" autoCorrect={false} maxLength={120} style={[styles.searchText, { color: colors.text, minWidth: 0, outlineStyle: 'none' } as object]} />
      <Pressable accessibilityRole="button" accessibilityLabel="Ask Cuisine by voice" onPress={talk} style={[styles.mic, { backgroundColor: colors.accentFill }]}><Icon name="mic" size={18} color={colors.onAccent} /></Pressable>
    </View>
    {note ? <Text accessibilityLiveRegion="polite" style={{ color: colors.text, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>{note}</Text> : null}
    {open && !query.trim() ? <View style={{ backgroundColor: colors.surface, borderWidth: 0, borderRadius: 22, paddingVertical: 6 }}>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 13, paddingHorizontal: 14, paddingVertical: 8 }}>Suggested searches</Text>
      {SEARCH_IDEAS.map((item) => <Pressable key={item.name} accessibilityRole="button" accessibilityLabel={`${item.name}, ${item.detail}`} onPress={() => go(item.name)} style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 10, backgroundColor: pressed ? colors.surfaceSoft : 'transparent' })}>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{item.name}</Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 12, marginTop: 2 }}>{item.detail}</Text>
      </Pressable>)}
    </View> : null}
    {show ? <DishDropdown query={query} data={dish.data} rows={dish.rows} loading={dish.loading} error={dish.error} active={active} onFill={(name) => { setQuery(name); setActive(-1); setOpen(true); }} onClose={() => setOpen(false)} onSearchRecipes={go} /> : null}
  </View>;
}

function Chip({ label, tone, onPress }: { label: string; tone?: 'hero'; onPress: () => void }) {
  const { colors } = useTheme();
  const hero = tone === 'hero';
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.chip, hero ? { backgroundColor: pressed ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.2)' } : { backgroundColor: pressed ? '#D7E0C6' : colors.accentSoft, borderColor: 'transparent' }]}>
    <Text style={[styles.chipText, { color: hero ? 'rgba(255,255,255,0.86)' : colors.text }]}>{label}</Text>
  </Pressable>;
}

function SeasonCard() {
  const router = useRouter();
  const { colors } = useTheme();
  return <View style={{ gap: 12 }}>
    <View style={styles.sectionHead}>
      <Text accessibilityRole="header" style={[styles.section, { color: colors.text }]}>Made for this season</Text>
      <Pressable accessibilityRole="link" accessibilityLabel="All occasions" onPress={() => router.push('/home/occasions')} style={styles.seeAll}><Text style={[styles.seeAllText, { color: colors.textMuted }]}>All occasions</Text></Pressable>
    </View>
    <Pressable accessibilityRole="link" accessibilityLabel="Thanksgiving inspiration. Explore dishes" onPress={() => router.push({ pathname: '/home/occasions', params: { collection: 'thanksgiving' } })} style={({ pressed }) => [styles.seasonPanel, { backgroundColor: pressed ? colors.olive : colors.accentSoft }]}>
      <Text style={[styles.seasonKicker, { color: colors.accent }]}>Thanksgiving inspiration</Text>
      <Text style={[styles.seasonTitle, { color: colors.text }]}>A table full of possibilities.</Text>
      <Text style={[styles.seasonBody, { color: colors.textMuted }]}>Traditional favorites and dishes from kitchens around the world.</Text>
      <View style={[styles.seasonLink, { justifyContent: 'space-between' }]}><Text style={[styles.seasonLinkText, { color: colors.text }]}>Explore dishes</Text><View style={{ transform: [{ rotate: '-45deg' }] }}><Icon name="arrowRight" size={18} color={colors.text} /></View></View>
    </Pressable>
  </View>;
}

function KitchenSmart() {
  const router = useRouter();
  const { colors } = useTheme();
  return <View style={[styles.smart, { backgroundColor: colors.accentFill }]}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Icon name="sparkle" size={18} color={colors.lime} />
      <Text accessibilityRole="header" style={styles.smartTitle}>Your kitchen, made smarter.</Text>
    </View>
    <Text style={styles.smartBody}>Cook with what you have, plan your meals, and get help from your AI Chef.</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="My pantry" onPress={() => router.push('/home/ingredients-discovery?pantry=1')} style={styles.smartButton}><Text style={[styles.smartButtonText, { color: colors.accentFill }]}>My pantry</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Meal plan" onPress={() => router.push('/home/meal-plan')} style={styles.smartButton}><Text style={[styles.smartButtonText, { color: colors.accentFill }]}>Meal plan</Text></Pressable>
    </View>
  </View>;
}

const HOME_PLACES = [
  { name: 'Cameroon', query: 'Cameroon', photo: '/photos/editorial-cameroon.jpg' },
  { name: 'Italy', query: 'Italy', photo: '/photos/editorial-italy.jpg' },
  { name: 'Japan', query: 'Japan', photo: '/photos/editorial-japan.jpg' },
  { name: 'Mexico', query: 'Mexico', photo: '' },
  { name: 'India', query: 'India', photo: '' },
  { name: 'Nigeria', query: 'Nigeria', photo: '' },
];

function HomeCountries() {
  const router = useRouter();
  const { colors } = useTheme();
  const places = HOME_PLACES.slice(0, 3);
  const cards = places.map((place) => {
    return <Pressable key={place.name} accessibilityRole="link" accessibilityLabel={`${place.name}. Explore dishes`} onPressIn={() => warmPhoto(place.photo)} onPress={() => router.push(`/home/dishes?q=${encodeURIComponent(place.query)}` as never)} style={({ pressed }) => [styles.countryCard, { flex: 1, minWidth: 0 }, pressed ? { opacity: 0.92 } : null]}>
      <View style={[styles.countryPhoto, { backgroundColor: colors.surfaceSoft, overflow: 'hidden' }]}>
        {place.photo ? <FadeImage priority uri={place.photo} label={`${place.name} food`} style={styles.countryPhoto} /> : null}
      </View>
      <Text style={[styles.countryLabel, { color: colors.text }]}>{place.name}</Text>
    </Pressable>;
  });
  return <View style={{ gap: 12 }}>
    <Text accessibilityRole="header" style={[styles.section, { color: colors.text }]}>Explore the world</Text>
    <View style={styles.worldRow}>{cards}</View>
  </View>;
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
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 4 }}>
      {data.matches.map(({ recipe, readiness }, index) => {
        const missing = readiness.missing.map((line) => line.name);
        const ready = readiness.ready;
        return <Rise key={recipe.id} index={Math.min(index, 5)}><Pressable accessibilityRole="button" accessibilityLabel={`${recipe.title}. ${ready ? 'Ready with your pantry' : `Missing ${missing.join(', ')}`}`} onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={({ pressed }) => [{ width: 190, gap: 6 }, pressed ? { opacity: 0.9 } : null]}>
          <DishPhoto recipe={recipe} style={styles.kitchenPhoto} />
          <View style={[styles.readiness, { backgroundColor: ready ? colors.successSoft : colors.warningSoft }]}><Text style={{ color: ready ? colors.success : colors.warning, fontFamily: 'Figtree_700Bold', fontSize: 12 }}>{ready ? 'Ready with your pantry' : readiness.label}</Text></View>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15, lineHeight: 20 }}>{recipe.title}</Text>
          {missing.length ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18 }}>Need {missing.slice(0, 3).join(', ')}{missing.length > 3 ? ` +${missing.length - 3}` : ''}</Text> : <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>{[mealExperience(recipe).label, recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · ')}</Text>}
        </Pressable></Rise>;
      })}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  intro: { gap: 10, paddingTop: 12, maxWidth: 720 },
  chipScroll: { marginHorizontal: -16, flexGrow: 0 },
  chipScrollInner: { gap: 10, paddingHorizontal: 16 },
  seeAll: { minHeight: 44, justifyContent: 'center', flexShrink: 0 },
  seeAllText: { fontFamily: 'Figtree_500Medium', fontSize: 15 },
  plateGrid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 22 },
  plate: { width: '47%', flexGrow: 1, minWidth: 0, gap: 4 },
  plateWide: { width: '22%' },
  platePhoto: { width: '100%', height: 168, borderRadius: 18, overflow: 'hidden' },
  platePhotoWide: { height: 200 },
  plateTitle: { fontFamily: 'Figtree_700Bold', fontSize: 17, lineHeight: 22, marginTop: 10 },
  plateNote: { fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 20 },
  season: { borderWidth: 1, borderRadius: 24, overflow: 'hidden', gap: 16, padding: 16 },
  seasonWide: { flexDirection: 'row', alignItems: 'center' },
  seasonPhoto: { width: '100%', height: 220, borderRadius: 16 },
  heroCopy: { width: '100%', maxWidth: 520, gap: 14, zIndex: 2 },
  heroPrimary: { minHeight: 48, borderRadius: 999, paddingHorizontal: 18, backgroundColor: '#DCEDAA', alignItems: 'center', justifyContent: 'center' },
  heroPrimaryText: { color: '#183824', fontFamily: 'Figtree_700Bold', fontSize: 15 },
  heroGhost: { minHeight: 48, borderRadius: 999, paddingHorizontal: 18, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  heroGhostText: { color: '#21452F', fontFamily: 'Figtree_700Bold', fontSize: 15 },
  idea: { position: 'absolute', right: 22, bottom: 22, width: 210, borderRadius: 16, backgroundColor: '#FFFFFF', padding: 14, zIndex: 3 },
  countryCard: { paddingRight: 0 },
  countryPhoto: { width: '100%', aspectRatio: 1, borderRadius: 18 },
  countryShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 78, zIndex: 2, borderBottomLeftRadius: 17, borderBottomRightRadius: 17, backgroundColor: 'rgba(7,27,19,0.55)' },
  countryName: { position: 'absolute', left: 14, bottom: 14, zIndex: 2, color: '#FFFFFF', fontFamily: 'Figtree_700Bold', fontSize: 18 },
  hero: { marginTop: 4, paddingHorizontal: 4, paddingTop: 8, paddingBottom: 8 },
  heroInner: { gap: 22 },
  heroCenter: { width: '100%', maxWidth: 1180, alignSelf: 'center' },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 36 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eyebrowText: { color: '#CADC78', fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 0, textTransform: 'none' },
  heroTitle: { fontFamily: 'Figtree_700Bold', fontSize: 46, lineHeight: 52, letterSpacing: -1.4, maxWidth: 640 },
  heroTitlePhone: { fontSize: 34, lineHeight: 39, letterSpacing: -1 },
  heroLead: { fontFamily: 'Figtree_400Regular', fontSize: 18, lineHeight: 26, maxWidth: 560 },
  heroFrame: { position: 'relative', flex: 1, minWidth: 280, height: 460, borderTopLeftRadius: 180, borderTopRightRadius: 180, borderBottomLeftRadius: 22, borderBottomRightRadius: 22, overflow: 'hidden', backgroundColor: '#1C3328' },
  heroFramePhone: { flex: 0, width: '100%', minWidth: 0, height: 340, marginTop: 8 },
  heroImage: { width: '100%', height: 340 },
  heroShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 140, backgroundColor: 'rgba(5,16,10,0.55)' },
  heroCaption: { position: 'absolute', left: 20, right: 74, bottom: 18, zIndex: 4, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  heroMeta: { color: '#DBE895', fontFamily: 'Figtree_700Bold', fontSize: 11, letterSpacing: 0, textTransform: 'none' },
  heroName: { color: '#FFFFFF', fontFamily: 'Figtree_700Bold', fontSize: 22, lineHeight: 26, marginTop: 4 },
  heroGo: { position: 'absolute', right: 18, bottom: 18, zIndex: 5, width: 44, height: 44, borderRadius: 22, backgroundColor: '#B8D64A', alignItems: 'center', justifyContent: 'center' },
  moreControl: { borderWidth: 1, borderRadius: 20, padding: 16, minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 12 },
  search: { minHeight: 56, borderRadius: 999, borderWidth: 0, paddingLeft: 16, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchText: { flex: 1, minHeight: 48, fontFamily: 'Figtree_400Regular', fontSize: 16 },
  mic: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  submit: { minHeight: 46, borderRadius: 10, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'nowrap', gap: 6, maxWidth: '100%' },
  chip: { minHeight: 44, borderRadius: 22, borderWidth: 0, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#E5EBD6' },
  heroPhoto: { width: '100%', aspectRatio: 5 / 3, borderRadius: 22, overflow: 'hidden' },
  heroSave: { position: 'absolute', top: 12, right: 12, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(28,32,30,0.42)', alignItems: 'center', justifyContent: 'center' },
  heroDish: { fontFamily: 'Figtree_600SemiBold', fontSize: 22, lineHeight: 28, marginTop: 14 },
  heroDishNote: { fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 20, marginTop: 2 },
  discoverRow: { flexDirection: 'row', gap: 10 },
  discoverCard: { flex: 1, minWidth: 0, gap: 8 },
  discoverPhoto: { width: '100%', aspectRatio: 1, borderRadius: 18 },
  discoverName: { fontFamily: 'Figtree_500Medium', fontSize: 16, lineHeight: 20 },
  seasonPanel: { borderRadius: 22, padding: 22, gap: 8 },
  seasonKicker: { fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' },
  seasonTitle: { fontFamily: 'Figtree_600SemiBold', fontSize: 25, lineHeight: 31, letterSpacing: -0.5 },
  seasonBody: { fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 23 },
  seasonLink: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  seasonLinkText: { fontFamily: 'Figtree_600SemiBold', fontSize: 16 },
  countryLabel: { fontFamily: 'Figtree_500Medium', fontSize: 16, marginTop: 10 },
  smart: { borderRadius: 24, padding: 22, gap: 12 },
  smartTitle: { color: '#F4F3EE', fontFamily: 'Figtree_600SemiBold', fontSize: 22, lineHeight: 28 },
  smartBody: { color: '#E7EDE4', fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 23 },
  smartButton: { minHeight: 44, borderRadius: 22, paddingHorizontal: 18, backgroundColor: '#F4F3EE', alignItems: 'center', justifyContent: 'center' },
  smartButtonText: { fontFamily: 'Figtree_700Bold', fontSize: 15 },
  chipText: { fontFamily: 'Figtree_500Medium', fontSize: 15 },
  kicker: { fontFamily: 'Figtree_600SemiBold', fontSize: 15, letterSpacing: 0 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  section: { flex: 1, flexShrink: 1, minWidth: 0, fontFamily: 'Figtree_600SemiBold', fontSize: 24, lineHeight: 30, letterSpacing: -0.4 },
  sectionPhone: { fontSize: 20, lineHeight: 26 },
  link: { fontFamily: 'Figtree_700Bold', fontSize: 14 },
  pair: { flexDirection: 'row', gap: 16 },
  pairStack: { flexDirection: 'column' },
  action: { flex: 1, minWidth: 0, gap: 8, borderWidth: 1, borderRadius: 22, padding: 22 },
  toolIcon: { width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  cardLabel: { fontFamily: 'Figtree_700Bold', fontSize: 11, letterSpacing: 0, textTransform: 'none' },
  actionTitle: { fontFamily: 'Figtree_700Bold', fontSize: 20, lineHeight: 26, letterSpacing: -0.4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -8 },
  discoverGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  atlasCard: { flexBasis: 200, flexGrow: 1, padding: 16, borderRadius: 18, borderWidth: 1 },
  discoverPhotoWrap: { borderTopLeftRadius: 18, borderTopRightRadius: 18, overflow: 'hidden', backgroundColor: '#ECECE6' },
  discoverBody: { gap: 4, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderTopWidth: 0, borderColor: '#E8E8E1', borderBottomLeftRadius: 18, borderBottomRightRadius: 18 },
  cuisine: { fontFamily: 'Figtree_700Bold', fontSize: 11, letterSpacing: 0, textTransform: 'none' },
  discoverTitle: { fontFamily: 'Figtree_700Bold', fontSize: 18, lineHeight: 23, letterSpacing: -0.4 },
  discoverMeta: { fontFamily: 'Figtree_500Medium', fontSize: 15 },
  worldRow: { flexDirection: 'row', gap: 16 },
  worldCard: { paddingRight: 8 },
  lift: { ...(Platform.OS === 'web' ? ({ transitionProperty: 'transform, box-shadow', transitionDuration: '460ms', transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)' } as object) : {}) },
  lifted: { transform: [{ translateY: -8 }], shadowColor: '#203027', shadowOpacity: 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 14 } },
  worldPhoto: { width: '100%', height: 180, borderRadius: 18 },
  todayPhoto: { width: '100%', height: 240, borderRadius: 18 },
  kitchenPhoto: { width: 190, height: 132, borderRadius: 16 },
  readiness: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
});
