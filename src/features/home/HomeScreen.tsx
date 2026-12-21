import { discoveryFeed, type DiscoveryItem } from '@/lib/discovery';
import { useWindowDimensions } from '@/kit/appWindow';
import { submittedDishHit } from '../../../shared/dish-suggestions';
import { exactDishes } from '../../../shared/dish-identity';
import { cookingQuery } from '@/lib/cookingSession';
import { needsOnboarding } from '@/lib/onboarding';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { homeDay, rankMealDishes } from '../../../shared/home-choice.js';
import { homeMealForHour } from '../../../shared/home-layout';
import { focusedHomeShelves } from '../../../shared/focused-home';
import { Rise, Tap } from '@/kit/Motion';
import { conversationInventory } from '../../../shared/chloe-inventory';
import { CookingBoard } from '@/features/cook/CookingBoard';
import { DishDropdown, suggestKeys, useDishSuggest } from '@/features/search/DishSuggest';
import { hitHref } from '@/lib/dishSearch';
import { Heading, Shelf } from '@/features/home/HomeShelves';
import { DishPhoto, FadeImage, Page, RailSkeleton, useLoad } from '@/features/menu/ui';
import { loadHomeFeed, rememberedHomeFeed, type HomeCard, type HomeFeed } from '@/lib/homeFeed';
import { isMealSide } from '../../../shared/catalog-search';
import { useFocusEffect } from '@react-navigation/native';
import { kitchen } from '@/lib/kitchen';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';
import { pantryReadiness, type PantryReview } from '../../../shared/pantry-match';
import { Icon, type IconName } from '@/kit/Icon';
import { IntelligenceSphere } from '@/features/assistant/IntelligenceSphere';
import { openChloeMode } from '@/features/assistant/openAssistant';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { companionMatchPath } from '../../../shared/cooking-intent';
import { parseSearchIntent } from '../../../shared/catalog-search';
import { interpretPlaceQuery } from '../../../shared/food-discovery';
import { searchPublishedCatalog, writtenHomeMeals, writtenRecipeFor } from '@/lib/catalog';
import { mealPairing } from '../../../shared/meal-pairing';
import { Recipe } from '@/lib/chefApi';
import { useTheme } from '@/theme/ThemeProvider';

// Hand-picked plates for the "Inspired for you" grid: each id is a catalog recipe with its own photo.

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

  const wide = width >= 800;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <Page title="Home" bare wide>
      <CookingBoard tools={false} hideEmpty quiet />
      <View style={styles.editorial}>
        <Text style={[styles.greet, { color: colors.textMuted }]}>{greeting}</Text>
        <Text accessibilityRole="header" style={[styles.heroTitle, { color: colors.text, fontSize: wide ? 46 : 34, lineHeight: wide ? 53 : 40 }]}>What are we cooking today?</Text>
        <HomeSearch />
      </View>
      <Rise><ChloePanel wide={wide} /></Rise>
      <QuickActions />
      <KitchenRail />
      <HomeCatalog />
      <Discover wide={wide} />
      <DestinationLinks />
    </Page>
  );
}

const HOME_ACTIONS: { label: string; icon: IconName; href: string }[] = [
  { label: 'My kitchen', icon: 'basket', href: '/kitchen' },
  { label: 'Meal plan', icon: 'cal', href: '/home/meal-plan' },
  { label: 'Market', icon: 'cart', href: '/home/market' },
  { label: 'Dining out', icon: 'utensils', href: '/home/dining' },
  { label: 'Cook together', icon: 'users', href: '/challenges/feed?lane=live' },
  { label: 'Create', icon: 'camera', href: '/studio/create' },
];

function QuickActions() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const columns = width >= 1100 ? 6 : width >= 720 ? 3 : 2;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
    {HOME_ACTIONS.map(action => <Tap key={action.label} accessibilityRole="link" accessibilityLabel={action.label}
      onPress={() => router.push(action.href as never)}
      style={{ flexBasis: `${Math.floor(100 / columns) - 3}%`, flexGrow: 1, minWidth: 0, minHeight: 72, borderRadius: 18, padding: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, justifyContent: 'center' }}>
      <View style={{ flexDirection: 'row', gap: 9, alignItems: 'center' }}>
        <Icon name={action.icon} size={20} color={colors.accent} />
        <Text style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{action.label}</Text>
      </View>
    </Tap>)}
  </View>;
}

function DestinationLinks() {
  const router = useRouter();
  const { colors } = useTheme();
  const links: { title: string; icon: IconName; href: string }[] = [
    { title: 'Explore the world', icon: 'explore', href: '/home/atlas' },
    { title: 'Seasons & celebrations', icon: 'cal', href: '/home/occasions' },
    { title: 'Community', icon: 'users', href: '/challenges/feed' },
    { title: 'Your cookbook', icon: 'book', href: '/cookbook' },
  ];
  return <View style={{ gap: 10 }}>
    <Heading title="Keep exploring" />
    <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 20, paddingHorizontal: 14 }}>
      {links.map((link, index) => <Pressable key={link.href} accessibilityRole="link" onPress={() => router.push(link.href as never)}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, borderBottomWidth: index === links.length - 1 ? 0 : 1, borderColor: colors.line, opacity: pressed ? 0.7 : 1 })}>
        <Icon name={link.icon} color={colors.accent} />
        <Text style={{ flex: 1, color: colors.text, fontSize: 16, fontFamily: 'Figtree_600SemiBold' }}>{link.title}</Text>
        <Icon name="chev" size={16} color={colors.textMuted} />
      </Pressable>)}
    </View>
  </View>;
}

function mealCard(recipe: Recipe): HomeCard {
  const origin = recipe.cuisine && !/^(?:global|international|world|fusion|other)$/i.test(recipe.cuisine) ? recipe.cuisine : '';
  return {
    id: recipe.id,
    title: recipe.title,
    origin,
    minutes: Number(recipe.minutes) || 0,
    hook: '',
    image: recipe.image || '',
    imageSource: recipe.imageSource || '',
    imageLabel: recipe.imageLabel || '',
    imageCredit: recipe.imageCredit || '',
    aiAssisted: recipe.imageSource === 'generated',
    meal: recipe.meals?.[0] || '',
  };
}

type HomeMeal = HomeFeed['dayPart'];

function mealCards(recipes: Recipe[], meal: string, limit = 12) {
  const seen = new Set<string>();
  const items: HomeCard[] = [];
  for (const recipe of recipes) {
    if (!recipe?.id || seen.has(recipe.id) || isMealSide(recipe, meal)) continue;
    seen.add(recipe.id);
    items.push(mealCard(recipe));
    if (items.length >= limit) break;
  }
  return items;
}

function MealShelf({ meal, title, note }: { meal: HomeMeal; title: string; note: string }) {
  const { colors } = useTheme();
  const href = `/explore?meal=${meal}&time=45&mode=all`;
  const load = useCallback(async () => {
    const [result, tastes, stock] = await Promise.all([
      searchPublishedCatalog({ meal, time: 45 }, 0, '', 24),
      kitchen.tastes().catch(() => null),
      kitchen.pantry().catch(() => []),
    ]);
    const inventory = conversationInventory(stock, new Set(), [], false);
    const ready = new Set<string>();
    const cues = new Map<string, string>();
    const recipes = (result.recipes || []).filter((recipe) => recipe.ingredients?.length && recipe.steps?.length && recipe.quality?.status !== 'blocked' && !isMealSide(recipe, meal));
    for (const recipe of recipes) {
      if (!inventory.length) continue;
      const review = pantryReadiness(recipe, inventory);
      if (review.ready) ready.add(recipe.id);
      const ingredient = review.lines.find((line) => line.state === 'available')?.name;
      if (ingredient) cues.set(recipe.id, ingredient);
    }
    const ranked = rankMealDishes(recipes, { preferred: tastes?.cuisines || [], readyIds: [...ready], day: homeDay() });
    const items = mealCards(ranked, meal, 4).map((card) => {
      const ingredient = cues.get(card.id);
      return ingredient ? { ...card, hook: `Uses your ${ingredient.toLowerCase()}` } : card;
    });
    return { total: Number(result.total) || items.length, items, bundled: Boolean(result.writtenCatalog) };
  }, [meal]);
  const { data, loading, error, reload } = useLoad(load);
  if (data?.items.length) return <Shelf preview shelf={{ id: meal, kicker: '', title, note: data.bundled ? 'From Chloe’s recipe collection' : note, total: data.total, unit: 'dishes', href, items: data.items }} />;
  const bundled = (loading || error) ? mealCards(rankMealDishes(writtenHomeMeals(meal).filter(recipe => recipe.ingredients?.length && recipe.steps?.length && recipe.quality?.status !== 'blocked'), { day: homeDay() }), meal, 4) : [];
  if (bundled.length) return <View style={{ gap: 8 }}><Shelf preview shelf={{ id: meal, kicker: '', title, note: 'From Chloe’s recipe collection', total: bundled.length, unit: 'dishes', href, items: bundled }} />{error ? <Pressable accessibilityRole="button" onPress={reload}><Text style={{ color: colors.accent }}>Retry live suggestions</Text></Pressable> : null}</View>;
  if (loading) return <RailSkeleton />;
  return <View style={{ gap: 6 }}>
    <Heading title={title} note={note} href={href} />
    <Text style={{ color: colors.textMuted }}>{error ? `${title} could not load.` : `No ${meal} recipes within 45 minutes came back.`}</Text>
    {error ? <Pressable accessibilityRole="button" accessibilityLabel={`Try ${title} again`} onPress={reload}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Try again</Text></Pressable> : null}
  </View>;
}

// One bounded, server-backed meal shelf and one editorial feature. Full catalog browsing
// remains on Explore, Atlas and Occasions rather than fetching country shelves on Home.
function HomeCatalog() {
  const { colors } = useTheme();
  const router = useRouter();
  const [remembered] = useState(rememberedHomeFeed);
  const load = useCallback(() => loadHomeFeed(), []);
  const { data, loading, error, reload } = useLoad(load);
  const feed = data || remembered;
  const meal = homeMealForHour(new Date().getHours()) as HomeMeal;
  const activeFeed = feed?.dayPart === meal ? feed : null;
  const shelves = focusedHomeShelves(activeFeed);
  const title = meal === 'breakfast' ? 'Breakfast ideas' : meal === 'lunch' ? 'Lunch ideas' : 'Dinner ideas';
  return <View style={{ gap: 28 }}>
    {shelves.meal ? <Shelf preview shelf={{ ...shelves.meal, title, kicker: '', note: '' }} /> :
      <MealShelf meal={meal} title={title} note="" />}
    {shelves.feature ? <Shelf preview shelf={{ ...shelves.feature, kicker: '', note: '' }} /> : null}
    {error && !activeFeed ? <Pressable accessibilityRole="button" onPress={reload} style={styles.seeAll}>
      <Text style={{ color: colors.accent }}>Refresh featured recipes</Text>
    </Pressable> : null}
    <Pressable accessibilityRole="link" onPress={() => router.push('/explore?mode=all')} style={({ pressed }) => ({ minHeight: 48, padding: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 16, backgroundColor: colors.surface, opacity: pressed ? 0.8 : 1 })}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Browse all recipes</Text>
    </Pressable>
  </View>;
}

function Discover({ wide }: { wide: boolean }) {
  const router = useRouter();
  const { colors } = useTheme();
  const [clips, setClips] = useState<DiscoveryItem[]>([]);
  useEffect(() => {
    let mounted = true;
    discoveryFeed('foryou', 'home-clips', '', 'reels').then(result => {
      if (mounted) setClips(result.items.filter(item => item.post?.video).slice(0, 3));
    }).catch(() => undefined);
    return () => { mounted = false; };
  }, []);
  if (!clips.length) return null;
  return <View style={{ gap: 14 }}>
    <View style={styles.sectionHead}>
      <Text accessibilityRole="header" style={[styles.section, { color: colors.text }, wide ? null : styles.sectionPhone]}>
        Cooking from the community
      </Text>
      <Pressable accessibilityRole="link" accessibilityLabel="Open Discover" onPress={() => router.push('/home/discover')} style={styles.seeAll}><Text style={[styles.seeAllText, { color: colors.textMuted }]}>Open Discover</Text></Pressable>
    </View>
    <View style={styles.discoverRow}>
      {clips.map(item => {
        const post = item.post!;
        const title = post.recipeTitle || post.text || 'Cooking clip';
        return <Pressable key={item.id} style={styles.discoverCard} accessibilityRole="link" accessibilityLabel={`Watch ${title}`}
          onPress={() => router.push({ pathname: '/home/discover', params: { start: post.id } })}>
          <View style={[styles.discoverPhoto, { backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }]}>
            {post.video?.cover ? <FadeImage uri={post.video.cover} label={title} decorative style={styles.discoverPhoto} /> : null}
            <View style={{ position: 'absolute', borderRadius: 22, backgroundColor: colors.accentFill, padding: 10 }}>
              <Icon name="play" size={18} color={colors.onAccent} />
            </View>
          </View>
          <Text numberOfLines={1} style={[styles.discoverName, { color: colors.text }]}>{title}</Text>
          <Text numberOfLines={1} style={[styles.seeAllText, { color: colors.textMuted }]}>@{post.username}</Text>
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
    const matchPath = companionMatchPath(request);
    if (matchPath) { setNote(''); setOpen(false); router.push(matchPath as never); return; }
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
  return <View style={{ gap: 8, zIndex: 2 }}>
    <View style={[styles.search, { backgroundColor: colors.surface, borderColor: open ? colors.accent : colors.line }, reduce ? null : ({ transitionProperty: 'border-color', transitionDuration: '180ms' } as object)]}>
      <Icon name="search" size={18} color={colors.textMuted} />
      <TextInput value={query} onChangeText={(value) => { setQuery(value); setOpen(true); setActive(-1); }} onFocus={() => { if (blurTimer.current) clearTimeout(blurTimer.current); setOpen(true); }} onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 250); }} onSubmitEditing={submit} onKeyPress={(event) => { const key = event.nativeEvent.key; if (!show) return; if (key === 'ArrowDown' || key === 'ArrowUp') { event.preventDefault(); setActive((old) => suggestKeys(key, old, dish.rows.length)); } else if (key === 'Escape') setOpen(false); }} accessibilityLabel="Search recipes, ingredients, cuisines or countries" {...(Platform.OS === 'web' ? { role: 'searchbox' } : { accessibilityRole: 'search' as const })}       placeholder="Search dishes, ingredients, or cuisines" placeholderTextColor={colors.textMuted} returnKeyType="search" autoCorrect={false} maxLength={120} style={[styles.searchText, { color: colors.text, minWidth: 0, outlineStyle: 'none' } as object]} />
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

function Chip({ label, detail, primary = false, onPress }: { label: string; detail?: string; primary?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={detail ? `${label}. ${detail}` : label} onPress={onPress} style={({ pressed }) => [
    styles.chip, { backgroundColor: primary ? colors.accentFill : colors.accentSoft, opacity: pressed ? 0.88 : 1 },
  ]}>
    <Text style={[styles.chipText, { color: primary ? colors.onAccent : colors.text }]}>{label}</Text>
  </Pressable>;
}

// Dishes ranked against the saved pantry across the whole catalog, each saying what is still missing.
function KitchenRail() {
  const router = useRouter();
  const { colors } = useTheme();
  const load = useCallback(async () => {
    const [stock, prefs, life] = await Promise.all([kitchen.pantry(), kitchen.discoveryPrefs(), kitchen.life()]);
    if (!stock.length) return { empty: true, matches: [] as { recipe: Recipe; readiness: PantryReview }[] };
    const inventory = conversationInventory(stock, new Set(), [], false);
    const page = await requestJson<{ matches: { recipe: Recipe; readiness: PantryReview }[] }>(`${getApiUrl()}/api/catalog/pantry`, { method: 'POST', body: JSON.stringify({ inventory: inventory.slice(0, 100), life, assumeStaples: prefs.assumeStaples, offset: 0 }) }, 'Your kitchen could not be compared.', 20000);
    return { empty: false, matches: page.matches.slice(0, 1) };
  }, []);
  const { data, error, reload } = useLoad(load);
  const seen = useRef(false);
  useFocusEffect(useCallback(() => { if (seen.current) reload(); else seen.current = true; }, [reload]));
  if (error || !data?.matches.length) return <Pressable accessibilityRole="link" onPress={() => router.push('/kitchen')} style={[styles.kitchenMatch, { backgroundColor: colors.surface, padding: 14 }]}>
    <Icon name="basket" size={24} color={colors.accent} />
    <View style={{ flex: 1, gap: 3 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 17 }}>From your kitchen</Text>
      <Text style={{ color: colors.textMuted }}>{error ? 'Open your kitchen to see ingredients and meal ideas.' : 'Find meals using ingredients you already have.'}</Text>
    </View>
    <Icon name="chev" size={16} color={colors.textMuted} />
  </Pressable>;
  const { recipe, readiness } = data.matches[0];
  const missing = readiness.missing.map(item => item.name);
  const available = readiness.lines.filter(line => line.state === 'available').map(line => line.name).slice(0, 2);
  const status = readiness.ready ? available.length ? `Uses ${available.join(' and ')} · Ready to cook` : 'Ready with what you have'
    : readiness.unknown[0] ? `Check whether you have enough ${readiness.unknown[0].name}`
      : missing.length === 1 ? `One ingredient away · ${missing[0]}` : missing.length ? `Need ${missing.length} ingredients` : '';
  if (!status) return null;
  return <Pressable accessibilityRole="link" accessibilityLabel={`From your kitchen. ${recipe.title}. ${status}`}
    onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={[styles.kitchenMatch, { backgroundColor: colors.surface }]}>
    <DishPhoto recipe={recipe} style={styles.kitchenMatchPhoto} />
    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
      <Text style={[styles.chipText, { color: colors.accent }]}>From your kitchen</Text>
      <Text numberOfLines={2} style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 17 }}>{recipe.title}</Text>
      <Text numberOfLines={2} style={{ color: colors.textMuted }}>{status}</Text>
    </View>
    <Icon name="chev" size={16} color={colors.textMuted} />
  </Pressable>;
}

const styles = StyleSheet.create({
  kitchenMatch: { minHeight: 92, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 0, borderRadius: 18, padding: 8 },
  kitchenMatchPhoto: { width: 72, height: 72, borderRadius: 10 },
  seeAll: { minHeight: 44, justifyContent: 'center', flexShrink: 0 },
  seeAllText: { fontFamily: 'Figtree_500Medium', fontSize: 15 },
  editorial: { gap: 12, paddingTop: 8, zIndex: 2 },
  greet: { fontFamily: 'Figtree_500Medium', fontSize: 15 },
  heroTitle: { fontFamily: 'Figtree_700Bold', fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  search: { minHeight: 56, borderRadius: 999, borderWidth: 0, paddingLeft: 16, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchText: { flex: 1, minHeight: 48, fontFamily: 'Figtree_400Regular', fontSize: 16 },
  chip: { minHeight: 44, borderRadius: 22, borderWidth: 0, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#E5EBD6' },
  discoverRow: { flexDirection: 'row', gap: 10 },
  discoverCard: { flex: 1, minWidth: 0, gap: 8 },
  discoverPhoto: { width: '100%', aspectRatio: 1, borderRadius: 18 },
  discoverName: { fontFamily: 'Figtree_500Medium', fontSize: 16, lineHeight: 20 },
  chipText: { fontFamily: 'Figtree_500Medium', fontSize: 15 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  section: { flex: 1, flexShrink: 1, minWidth: 0, fontFamily: 'Figtree_600SemiBold', fontSize: 24, lineHeight: 30, letterSpacing: -0.4 },
  sectionPhone: { fontSize: 20, lineHeight: 26 },
});

// A single voice entry, plus a text entry that never requests microphone permission.
function ChloePanel({ wide }: { wide: boolean }) {
  const router = useRouter();
  const { colors } = useTheme();
  const launch = (listen: boolean) => {
    if (!openChloeMode({ listen, returnTo: { pathname: '/home' } })) {
      router.push({ pathname: '/home/assistant', params: { voice: listen ? '1' : '0' } });
    }
  };
  return (
    <View style={{ borderRadius: 26, gap: 20, backgroundColor: colors.wash, padding: wide ? 28 : 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <IntelligenceSphere phase="idle" size={wide ? 112 : 78} />
        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          <Text style={{ color: colors.lime, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>Chloe</Text>
          <Text accessibilityRole="header" style={{ color: colors.washInk, fontFamily: 'Figtree_700Bold', fontSize: wide ? 32 : 24, lineHeight: wide ? 38 : 30 }}>Your personal AI chef</Text>
          <Text style={{ color: colors.washMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 }}>Find a meal, plan the week, or get help while cooking.</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Tap onPress={() => launch(true)} accessibilityLabel="Talk to Chloe" style={{ flex: 1, minHeight: 52, backgroundColor: colors.lime, borderRadius: 15, justifyContent: 'center', paddingHorizontal: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Icon name="mic" color={colors.wash} />
            <Text style={{ color: colors.wash, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Talk to Chloe</Text>
          </View>
        </Tap>
        <Tap onPress={() => launch(false)} accessibilityLabel="Chat with Chloe" style={{ flex: 1, minHeight: 52, backgroundColor: 'rgba(255,255,255,0.10)', borderRadius: 15, justifyContent: 'center', paddingHorizontal: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Icon name="chat" color={colors.washInk} />
            <Text style={{ color: colors.washInk, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>Type a message</Text>
          </View>
        </Tap>
      </View>
    </View>
  );
}
