import { discoveryFeed, type DiscoveryItem } from '@/lib/discovery';
import { useWindowDimensions } from '@/kit/appWindow';
import { submittedDishHit } from '../../../shared/dish-suggestions';
import { exactDishes } from '../../../shared/dish-identity';
import { cookingQuery } from '@/lib/cookingSession';
import { needsOnboarding } from '@/lib/onboarding';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { cardTime } from '@/lib/time';
import { atlasContinent, atlasContinents } from '../../../shared/food-atlas.js';
import { cuisinePlace } from '../../../shared/world';
import { breakfastCountries, discoverDishes, homeDay, kitchensFor, mealRowsForHour, rankKitchenDishes, rankMealDishes } from '../../../shared/home-choice.js';
import { conversationInventory } from '../../../shared/chloe-inventory';
import { CookingBoard } from '@/features/cook/CookingBoard';
import { DishDropdown, suggestKeys, useDishSuggest } from '@/features/search/DishSuggest';
import { hitHref } from '@/lib/dishSearch';
import { DishCard, Heading, Shelf } from '@/features/home/HomeShelves';
import { DishPhoto, FadeImage, Page, RailSkeleton, useLoad } from '@/features/menu/ui';
import { cardLine, cardRecipe, dishPath, type HomeCard, type HomeFeed } from '@/lib/homeFeed';
import { homeMealPhotoSlot } from "../../../shared/home-layout";
import { isMealSide } from '../../../shared/catalog-search';
import { useFocusEffect } from '@react-navigation/native';
import { kitchen } from '@/lib/kitchen';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';
import { pantryReadiness, type PantryReview } from '../../../shared/pantry-match';
import { Icon, type IconName } from '@/kit/Icon';
import { Glass } from '@/kit/Glass';
import { LinearGradient } from 'expo-linear-gradient';
import { IntelligenceSphere } from '@/features/assistant/IntelligenceSphere';
import { openAssistant, openChloeMode } from '@/features/assistant/openAssistant';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { companionMatchPath } from '../../../shared/cooking-intent';
import { parseSearchIntent } from '../../../shared/catalog-search';
import { interpretPlaceQuery } from '../../../shared/food-discovery';
import { searchPublishedCatalog, writtenHomeMeals, writtenRecipeFor } from '@/lib/catalog';
import { mealPairing } from '../../../shared/meal-pairing';
import { Recipe } from '@/lib/chefApi';
import { useTheme } from '@/theme/ThemeProvider';
import { Rise, Tap } from '@/kit/Motion';
import { FanView, ZoomView } from '@/kit/ScrollMotion';
import { canDisplayRecipePhoto } from '../../../shared/dish-photo-fit';
import { homeMealAt, isHomeMealRecipe, selectHomePhotoPicks, homePhotoKey } from '../../../shared/home-curation';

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
  // A first-time visitor is offered four short questions once. The screen can be skipped, and skipping is remembered.
  useEffect(() => {
    let live = true;
    needsOnboarding().then((first) => { if (live && first) router.replace('/onboarding'); }).catch(() => undefined);
    return () => { live = false; };
  }, [router]);

  const [meal, setMeal] = useState<HomeMeal>(() => homeMealAt(new Date().getHours()));
  const { width } = useWindowDimensions();

  const large=width>=1024;
  const tools=[{label:'Plan your week',detail:'Meals & prep',icon:'cal',href:'/home/meal-plan',tone:colors.accentSoft,ink:colors.accent},{label:'Groceries',detail:'Shopping lists',icon:'cart',href:'/cookbook/shopping',tone:colors.goldSoft,ink:colors.gold},{label:'Pantry',detail:'Use what you have',icon:'basket',href:'/kitchen',tone:colors.successSoft,ink:colors.success},{label:'Dining out',detail:'Explore nearby',icon:'utensils',href:'/home/dining',tone:colors.warningSoft,ink:colors.warning}] as const;
  const headline = { fontFamily: 'Inter_700Bold', color: colors.text, fontSize: large ? 56 : 36, lineHeight: large ? 60 : 40, letterSpacing: large ? -2.4 : -1.4 } as const;
  return <Page title="Home" bare wide>
    <Rise>
      <View style={{ alignItems: 'center', gap: large ? 14 : 10, paddingTop: large ? 24 : 14 }}>
        <Text style={{ fontFamily: 'Inter_600SemiBold', color: colors.accent, fontSize: large ? 21 : 17 }}>{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</Text>
        <Text accessibilityRole="header" style={{ fontFamily: 'Inter_700Bold', textAlign: 'center', fontSize: large ? 82 : width < 360 ? 42 : 52, lineHeight: large ? 88 : width < 360 ? 46 : 56, letterSpacing: large ? -3.6 : -2.0, color: colors.text }}>Your daily{'\n'}kitchen.</Text>
      </View>
    </Rise>
    <PhotoFan meal={meal} large={large} />
    <Rise index={1}>
      <View style={{ gap: 14, zIndex: 2, borderRadius: 28, padding: large ? 28 : 18, backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.line, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        <ChloePanel wide={large} />
        <HomeSearch />
      </View>
    </Rise>
    <View style={{ gap: large ? 28 : 18, marginTop: large ? 72 : 36 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
        <Text accessibilityRole="header" style={headline}>Your next meal.</Text>
        <Pressable accessibilityRole="link" onPress={() => router.push('/explore')} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontFamily: 'Inter_500Medium', fontSize: 17, color: colors.accent }}>Explore all ›</Text></Pressable>
      </View>
      <View accessibilityLabel="Choose a meal" style={{ flexDirection: 'row', alignSelf: 'flex-start', padding: 4, borderRadius: 999, backgroundColor: colors.surfaceSoft }}>
        {(['breakfast', 'lunch', 'dinner'] as const).map((part) => <Pressable key={part} accessibilityRole="button" accessibilityState={{ selected: meal === part }} onPress={() => setMeal(part)} style={{ minHeight: 44, paddingHorizontal: 20, borderRadius: 999, justifyContent: 'center', backgroundColor: meal === part ? colors.accentFill : 'transparent' }}>
          <Text style={{ fontFamily: 'Inter_600SemiBold', fontSize: 15, color: meal === part ? colors.onAccent : colors.textMuted }}>{part[0].toUpperCase() + part.slice(1)}</Text>
        </Pressable>)}
      </View>
      <MealShelf key={meal} meal={meal} title={meal === 'breakfast' ? 'Breakfast today' : meal === 'lunch' ? 'Lunch ideas' : 'Dinner tonight'} note="Three ideas. Something for the time you have." />
    </View>
    <View style={{ gap: large ? 28 : 18, marginTop: large ? 72 : 36 }}>
      <Text accessibilityRole="header" style={headline}>Make it happen.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: large ? 20 : 12 }}>
        {tools.map((tool) => <Pressable key={tool.href} accessibilityRole="link" accessibilityLabel={tool.label} onPress={() => router.push(tool.href as never)} style={{ flexBasis: large ? '22%' : '45%', flexGrow: 1, minHeight: large ? 194 : 148, padding: large ? 24 : 16, borderRadius: 26, backgroundColor: tool.tone, justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}><Icon name={tool.icon} size={26} color={tool.ink} /></View><Icon name="arrowRight" size={18} color={colors.textMuted} /></View>
          <View style={{ gap: 4 }}>
            <Text style={{ fontFamily: 'Inter_700Bold', fontSize: large ? 24 : 19, lineHeight: large ? 28 : 23, letterSpacing: -0.7, color: colors.text }}>{tool.label}</Text>
            <Text style={{ fontFamily: 'Inter_500Medium', fontSize: 15, lineHeight: 20, color: colors.text }}>{tool.detail}</Text>
          </View>
        </Pressable>)}
      </View>
    </View>
    <View style={{ borderRadius: 32, marginTop: large ? 72 : 36, paddingVertical: large ? 72 : 48, paddingHorizontal: 24, alignItems: 'center', gap: 16, overflow: 'hidden', backgroundColor: colors.wash }}>
      <LinearGradient pointerEvents="none" colors={[colors.wash, colors.washEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFillObject} />
      <IntelligenceSphere phase="idle" size={large ? 120 : 88} />
      <Text accessibilityRole="header" style={[headline, { color: colors.washInk, textAlign: 'center' }]}>Cook hands-free.</Text>
      <Text style={{ fontFamily: 'Inter_600SemiBold', fontSize: large ? 21 : 18, lineHeight: large ? 29 : 25, letterSpacing: -0.3, textAlign: 'center', color: colors.washMuted, maxWidth: 520 }}>Ask Chloe what to make, what comes next, or how to fix it. Just talk.</Text>
      <Pressable accessibilityRole="link" onPress={() => router.push('/home/meet-chloe' as never)} style={{ minHeight: 48, paddingHorizontal: 24, borderRadius: 999, justifyContent: 'center', backgroundColor: colors.lime }}><Text style={{ fontFamily: 'Inter_600SemiBold', fontSize: 17, color: colors.wash }}>Meet Chloe</Text></Pressable>
    </View>
    <Discover wide={large} />
    <View style={{ gap: large ? 24 : 16, marginTop: large ? 72 : 36 }}>
      <Text accessibilityRole="header" style={headline}>Cook smarter.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Chip label="Use my pantry" primary onPress={() => router.push('/home/ingredients-discovery?pantry=1')} />
        <Chip label="Under 30 min" onPress={() => router.push({ pathname: '/explore', params: { meal, time: '30', mode: 'all' } })} />
        <Chip label="Browse all cuisines" onPress={() => router.push('/home/atlas')} />
        <Chip label="Watch cooking reels" onPress={() => router.push('/home/discover')} />
        <Chip label="Saved recipes" onPress={() => router.push('/cookbook?section=saved')} />
      </View>
      <HomeShortcuts />
      <CookingBoard tools={false} hideEmpty quiet />
    </View>
  </Page>;
}

// Dish photos stacked like a hand of cards. FanView spreads them as the page moves.
function PhotoFan({ meal, large }: { meal: HomeMeal; large: boolean }) {
  const router = useRouter();
  const { colors } = useTheme();
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const cards = useMemo(() => mealCards(rankMealDishes(writtenHomeMeals(meal), { day: homeDay() }), meal, 48).filter((card) => canDisplayRecipePhoto(cardRecipe(card))), [meal]);
  // The first three appear again under "Your next meal", so the fan starts after them.
  const shown = [...cards.slice(3), ...cards.slice(0, 3)].filter((card) => !failed.has(card.id)).slice(0, 5);
  if (shown.length < 3) return null;
  const size = large ? { width: 300, height: 380 } : { width: 176, height: 226 };
  const middle = (shown.length - 1) / 2;
  const step = large ? 150 : 48;
  return <View style={{ height: size.height + (large ? 110 : 64), alignItems: 'center', justifyContent: 'center', overflow: 'visible' }}>
    {shown.map((card, index) => {
      const place = index - middle;
      return <FanView key={card.id} place={place} style={{ position: 'absolute', zIndex: 10 - Math.abs(Math.round(place * 2)) }}>
        <Pressable accessibilityRole="link" accessibilityLabel={`Open ${card.title}`} onPress={() => router.push(dishPath(card) as never)}
          style={{ ...size, transform: [{ translateX: place * step }, { translateY: Math.abs(place) * (large ? 16 : 9) }, { rotate: `${place * 5}deg` }], borderRadius: large ? 36 : 26, overflow: 'hidden', backgroundColor: colors.surfaceSoft, shadowColor: '#000000', shadowOpacity: 0.18, shadowRadius: 30, shadowOffset: { width: 0, height: 14 } }}>
          <DishPhoto recipe={cardRecipe(card)} priority slot={size.width} style={StyleSheet.absoluteFillObject} onImageFailed={() => setFailed((current) => new Set([...current, card.id]))} />
          {card.imageSource === 'generated' ? <Text style={styles.aiImage}>AI image</Text> : null}
        </Pressable>
      </FanView>;
    })}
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
    imageLevel: recipe.imageLevel,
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

// Keep the card-level photo failure contract consistent for both Home card layouts.
// DishPhoto reports decode/network failures; the shelf marks the card unavailable
// so curation can choose another verified photograph or show a safe empty state.
function HomeMealPhoto({ onPhotoFailed, ...props }: Omit<React.ComponentProps<typeof DishPhoto>, 'onImageFailed'> & { onPhotoFailed: () => void }) {
  return <DishPhoto {...props} onImageFailed={onPhotoFailed} />;
}

function MealShelf({ meal, title, note }: { meal: HomeMeal; title: string; note: string }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const href = `/explore?meal=${meal}&time=45&mode=all`;
  const load = useCallback(async () => {
    const [result, tastes, stock] = await Promise.all([
      searchPublishedCatalog({ meal, time: 45 }, 0, '', 48),
      kitchen.tastes().catch(() => null),
      kitchen.pantry().catch(() => []),
    ]);
    const inventory = conversationInventory(stock, new Set(), [], false);
    const ready = new Set<string>();
    const cues = new Map<string, string>();
    const recipes = (result.recipes || []).filter((recipe) => isHomeMealRecipe(recipe, meal));
    for (const recipe of recipes) {
      if (!inventory.length) continue;
      const review = pantryReadiness(recipe, inventory);
      if (review.ready) ready.add(recipe.id);
      const ingredient = review.lines.find((line) => line.state === 'available')?.name;
      if (ingredient) cues.set(recipe.id, ingredient);
    }
    const ranked = rankMealDishes(recipes, { preferred: kitchensFor(tastes?.cuisines || []), readyIds: [...ready], day: homeDay() });
    const items = mealCards(ranked, meal, 48).map((card) => {
      const ingredient = cues.get(card.id);
      return ingredient ? { ...card, hook: `Uses your ${ingredient.toLowerCase()}` } : card;
    });
    return { items, bundled: Boolean(result.writtenCatalog) };
  }, [meal]);
  const { data, loading, error, reload } = useLoad(load);
  const [failedPhotos, setFailedPhotos] = useState<Set<string>>(() => new Set());
  const [loadedPhoto, setLoadedPhoto] = useState('');
  const photoKey = homePhotoKey;
  const markFailed = (card: HomeCard) => setFailedPhotos(current => {
    const key=photoKey(card); return current.has(key) ? current : new Set([...current,key]);
  });
  const localPicks = useMemo(() => mealCards(rankMealDishes(
    writtenHomeMeals(meal),
    { day: homeDay() },
  ), meal, 48), [meal]);
  const { items, source } = selectHomePhotoPicks(data?.items || [], localPicks, data?.bundled, failedPhotos);
  const shelfNote = source === 'written' ? 'From Chloe’s recipe collection' : source === 'mixed'
    ? 'Live suggestions and Chloe’s recipe collection' : note;
  if (items.length) {
    const wide = width >= 1024;
    const tile = (card: HomeCard, index: number) => {
      const lead = !wide && index === 0;
      const pictured = canDisplayRecipePhoto(card) && !failedPhotos.has(photoKey(card));
      return <Pressable key={card.id} accessibilityRole="link" accessibilityLabel={`Open recipe: ${card.title}`} onPress={() => router.push(dishPath(card) as never)}
        style={{ flexBasis: wide ? '30%' : lead ? '100%' : '45%', flexGrow: 1, flexShrink: 1, minWidth: 0, borderRadius: 28, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
        <View style={{ padding: wide || lead ? 24 : 16, paddingBottom: wide || lead ? 18 : 14, gap: 4, minHeight: wide ? 144 : undefined }}>
          {index === 0 || card.minutes ? <View style={{ alignSelf: 'flex-start', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: colors.accentSoft }}><Text style={{ fontFamily: 'Inter_600SemiBold', fontSize: 12, color: colors.accent }}>{index === 0 ? 'Today' : `${card.minutes} min`}</Text></View> : null}
          <Text numberOfLines={2} style={{ fontFamily: 'Inter_700Bold', fontSize: wide || lead ? 28 : 19, lineHeight: wide || lead ? 32 : 23, letterSpacing: wide || lead ? -1 : -0.6, color: colors.text }}>{card.title}</Text>
          <Text numberOfLines={1} style={{ fontFamily: 'Inter_500Medium', fontSize: 15, color: colors.textMuted }}>{cardLine(card)}</Text>
        </View>
        <View style={{ height: wide ? 300 : lead ? 264 : 158, overflow: 'hidden', backgroundColor: colors.surfaceSoft, marginTop: 'auto' }}>
          {pictured ? <>
            <ZoomView style={StyleSheet.absoluteFillObject}>
              <HomeMealPhoto recipe={cardRecipe(card)} priority slot={wide ? 400 : lead ? width : homeMealPhotoSlot(width)} style={StyleSheet.absoluteFillObject} onPhotoFailed={() => markFailed(card)} />
            </ZoomView>
            {card.imageSource === 'generated' ? <Text style={styles.aiImage}>AI image</Text> : null}
          </> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Icon name="utensils" size={28} color={colors.textMuted} /></View>}
        </View>
      </Pressable>;
    };
    return <View style={{ gap: 14 }}>
      {error ? <Pressable accessibilityRole="button" onPress={reload}><Text style={{ color: colors.accent }}>Retry live suggestions</Text></Pressable> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: wide ? 20 : 12 }}>{items.slice(0, 3).map(tile)}</View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Text style={{ fontFamily: 'Inter_400Regular', fontSize: 14, color: colors.textMuted }}>{shelfNote}</Text>
        <Pressable accessibilityRole="link" onPress={() => router.push(href as never)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontFamily: 'Inter_500Medium', fontSize: 17, color: colors.accent }}>More {title.toLowerCase()} ›</Text></Pressable>
      </View>
    </View>;
  }

  if (loading) return <RailSkeleton />;
  return <View style={{ gap: 6 }}>
    <Heading title={title} note={note} href={href} />
    <Text style={{ color: colors.textMuted }}>{error ? `${title} could not load.` : `No ${meal} recipes within 45 minutes came back.`}</Text>
    {error ? <Pressable accessibilityRole="button" accessibilityLabel={`Try ${title} again`} onPress={reload}><Text style={{ color: colors.accent, fontFamily: 'Inter_700Bold' }}>Try again</Text></Pressable> : null}
  </View>;
}

function BreakfastCountries({ title, note }: { title: string; note: string }) {
  const { colors } = useTheme();
  const [day, setDay] = useState(homeDay);
  useFocusEffect(useCallback(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refreshDay = () => {
      const now = new Date();
      setDay(homeDay(now));
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(refreshDay, midnight.getTime() - now.getTime());
    };
    refreshDay();
    return () => clearTimeout(timer);
  }, []));
  const load = useCallback(async () => {
    const recipes = new Map<string, Recipe>();
    let cursor = '';
    for (let page = 0; ; page += 1) {
      const result = await searchPublishedCatalog({ meal: 'breakfast' }, page, '', 50, cursor);
      const previous = recipes.size;
      for (const recipe of result.recipes || []) recipes.set(recipe.id, recipe);
      if (!result.hasMore || recipes.size === previous) break;
      cursor = result.nextCursor || '';
    }
    return [...recipes.values()];
  }, []);
  const { data, loading, error, reload } = useLoad(load);
  if (loading && !data) return <RailSkeleton />;
  const groups = breakfastCountries(data || [], { day, limit: 3 });
  if (!groups.length) return <View style={{ gap: 6 }}>
    <Heading title={title} note={note} href="/explore?meal=breakfast&mode=all" />
    <Text style={{ color: colors.textMuted }}>{error ? 'Breakfast could not load.' : 'No breakfast recipes came back.'}</Text>
    {error ? <Pressable accessibilityRole="button" accessibilityLabel="Try breakfast again" onPress={reload}><Text style={{ color: colors.accent, fontFamily: 'Inter_700Bold' }}>Try again</Text></Pressable> : null}
  </View>;
  return <View style={{ gap: 22 }}>
    <Heading title={title} note={note} href="/explore?meal=breakfast&mode=all" />
    {groups.map((group) => {
      const filters: Record<string, string> = group.code ? { country: group.code } : { cuisine: group.name };
      const href = `/explore?${new URLSearchParams({ meal: 'breakfast', mode: 'all', ...filters })}`;
      const waiting = group.total - group.shown.length;
      const unit = group.total === 1 ? 'breakfast' : 'breakfasts';
      const countryNote = waiting > 0 ? 'Rotates daily' : '';
      return <Shelf key={group.name} shelf={{ id: group.name, kicker: '', title: group.name, note: countryNote, total: group.total, unit, href, items: mealCards(group.shown, 'breakfast', 3) }} />;
    })}
  </View>;
}

function KitchenShelves() {
  const names = useLoad(useCallback(async () => kitchensFor((await kitchen.tastes().catch(() => null))?.cuisines || []), []));
  const kitchens = names.data || ['American', 'Cameroon', 'Caribbean'];
  return <View style={{ gap: 28 }}>
    <Heading title="Your kitchens" note="American first, because you cook in the United States. Cameroon and the Caribbean follow. See all opens that cuisine." />
    {kitchens.map((name) => <CuisineShelf key={name} name={name} />)}
  </View>;
}

function CuisineShelf({ name }: { name: string }) {
  const { colors } = useTheme();
  const place = cuisinePlace(name);
  const filters: Record<string, string> = place?.code ? { country: place.code } : { cuisine: name };
  const href = `/explore?${new URLSearchParams({ ...filters, mode: 'all' })}`;
  const load = useCallback(async () => {
    const result = await searchPublishedCatalog(filters, 0, '', 50);
    const recipes = rankKitchenDishes((result.recipes || []).filter((recipe) => recipe.ingredients?.length && recipe.steps?.length), name);
    return { total: Number(result.total) || recipes.length, items: mealCards(recipes, '', 8) };
  }, [name]);
  const { data, loading, error, reload } = useLoad(load);
  const note = `${name} dishes with photos. See all opens the full ${name} list.`;
  if (data?.items.length) return <Shelf shelf={{ id: name, kicker: 'Your kitchen', title: name, note, total: data.total, unit: 'dishes', href, items: data.items }} />;
  if (loading) return <RailSkeleton />;
  return <View style={{ gap: 6 }}>
    <Heading kicker="Your kitchen" title={name} note={note} href={href} />
    <Text style={{ color: colors.textMuted }}>{error ? `${name} dishes could not load.` : `No ${name} dishes came back.`}</Text>
    {error ? <Pressable accessibilityRole="button" accessibilityLabel={`Try ${name} dishes again`} onPress={reload}><Text style={{ color: colors.accent, fontFamily: 'Inter_700Bold' }}>Try again</Text></Pressable> : null}
  </View>;
}

function TryShelf() {
  const { colors } = useTheme();
  const href = '/home/atlas';
  const load = useCallback(async () => {
    const [result, tastes] = await Promise.all([
      searchPublishedCatalog({ time: 45 }, 0, '', 50),
      kitchen.tastes().catch(() => null),
    ]);
    const kitchens = kitchensFor(tastes?.cuisines || []);
    const recipes = discoverDishes(result.recipes || [], kitchens, 8, homeDay());
    return { items: mealCards(recipes, '', 8) };
  }, []);
  const { data, loading, error, reload } = useLoad(load);
  const note = 'One plate from a cuisine outside your kitchens. All countries opens the map.';
  if (data?.items.length) return <Shelf shelf={{ id: 'try', kicker: '', title: 'Meals to try', note, total: data.items.length, unit: 'dishes', href, items: data.items }} more="All countries" />;
  if (loading) return <RailSkeleton />;
  return <View style={{ gap: 6 }}>
    <Heading title="Meals to try" note={note} href={href} more="All countries" />
    <Text style={{ color: colors.textMuted }}>{error ? 'Meals to try could not load.' : 'No dishes outside your kitchens came back.'}</Text>
    {error ? <Pressable accessibilityRole="button" accessibilityLabel="Try meals to try again" onPress={reload}><Text style={{ color: colors.accent, fontFamily: 'Inter_700Bold' }}>Try again</Text></Pressable> : null}
  </View>;
}

function CountryFeature({ shelf }: { shelf: HomeFeed['shelves'][number] }) {
  return <View style={{ gap: 8 }}>
    <Heading title={shelf.title} note="One country on the table today. All recipes opens that country's dishes." href={shelf.href} more="All recipes" />
    <Shelf compact hideHeading shelf={{ ...shelf, items: shelf.items.slice(0, 6), note: '' }} />
  </View>;
}

function ContinentBrowse() {
  const router = useRouter();
  const { colors } = useTheme();
  const continents = atlasContinents();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [full, setFull] = useState<Record<string, boolean>>({});
  return <View style={{ gap: 12 }}>
    <Heading title="By continent" note="Expand a continent to see its countries, including the Caribbean inside the Americas." href="/home/atlas" more="All countries" />
    {continents.map((item) => {
      const expanded = Boolean(open[item.name]);
      const page = expanded ? atlasContinent(item.name) : null;
      const countries = page?.countries || [];
      const shown = full[item.name] ? countries : countries.slice(0, 8);
      return <View key={item.name} style={{ gap: 10, borderRadius: 22, backgroundColor: colors.surface, padding: 16 }}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={`${expanded ? 'Collapse' : 'Expand'} ${item.name}`} onPress={() => setOpen((current) => ({ ...current, [item.name]: !current[item.name] }))} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <Text style={{ color: colors.text, fontFamily: 'Inter_700Bold', fontSize: 22 }}>{item.name}</Text>
            <Text style={{ color: colors.accent, fontFamily: 'Inter_700Bold', fontSize: 15 }}>{expanded ? 'Show less' : `Expand ${item.name}`}</Text>
          </View>
          <Text style={{ color: colors.textMuted, fontFamily: 'Inter_400Regular', fontSize: 15 }}>{item.countries} countries · {item.dishes.toLocaleString()} dishes{item.examples.length ? ` · ${item.examples.join(', ')}` : ''}</Text>
        </Pressable>
        {expanded ? <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {shown.map((country: { code: string; name: string; region: string; dishes: number; examples: string[] }) => <Pressable key={country.code} accessibilityRole="link" accessibilityLabel={`${country.name}, ${country.region}, ${country.dishes} dishes`} onPress={() => router.push(`/home/dishes?q=${encodeURIComponent(country.name)}` as never)} style={{ flexBasis: 180, flexGrow: 1, borderRadius: 16, backgroundColor: colors.surface, padding: 12, gap: 2 }}>
              <Text style={{ color: colors.textMuted, fontFamily: 'Inter_500Medium', fontSize: 12 }}>{country.region}</Text>
              <Text style={{ color: colors.text, fontFamily: 'Inter_700Bold', fontSize: 16 }}>{country.name}</Text>
              <Text style={{ color: colors.textMuted, fontFamily: 'Inter_400Regular', fontSize: 13 }}>{country.dishes} dishes{country.examples.length ? ` · ${country.examples.slice(0, 2).join(', ')}` : ''}</Text>
            </Pressable>)}
          </View>
          {countries.length > 8 ? <Pressable accessibilityRole="button" accessibilityLabel={full[item.name] ? `Show fewer ${item.name} countries` : `Show all ${countries.length} ${item.name} countries`} onPress={() => setFull((current) => ({ ...current, [item.name]: !current[item.name] }))} style={styles.seeAll}><Text style={{ color: colors.accent, fontFamily: 'Inter_700Bold', fontSize: 15 }}>{full[item.name] ? 'Show fewer countries' : `Show all ${countries.length} countries`}</Text></Pressable> : null}
        </View> : null}
      </View>;
    })}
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
    if (request.intent === 'social' || request.intent === 'recommend_category' || request.intent === 'suggest') {
      setNote(''); setOpen(false);
      if (!openAssistant({ text: typed, listen: false })) router.push({ pathname: '/home/assistant', params: { q: typed } });
      return;
    }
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
    const heard = parseSearchIntent({ q }) as { q?: string; time?: number | string; meal?: string; diet?: string; avoid?: string[] };
    if (Number(request.minutes) > 0) heard.time = request.minutes;
    if (request.meal && !heard.meal) heard.meal = request.meal;
    if (request.diet) heard.diet = request.diet;
    const written = limited || Number(heard.time) || heard.meal ? null : writtenRecipeFor(q);
    if (written) { router.push(`/home/recipe/${written.id}`); return; }
    const known = !limited && !Number(heard.time) && !heard.meal ? exactDishes(q) : [];
    if (known.length === 1 && known[0].recipeId) { router.push(`/home/recipe/${known[0].recipeId}` as never); return; }
    if (known.length === 1) { router.push(`/home/dish/${known[0].id}` as never); return; }
    const asked = new URLSearchParams({ mode: 'all' });
    if (String(heard.q || '').trim()) asked.set('q', String(heard.q).trim());
    if (Number(heard.time) > 0) asked.set('time', String(heard.time));
    if (heard.meal) asked.set('meal', heard.meal);
    if (heard.diet) asked.set('diet', heard.diet);
    const avoid = [...new Set([...(heard.avoid || []), ...(request.excluded || [])])];
    if (avoid.length) asked.set('avoid', avoid.join(','));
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
      <TextInput value={query} onChangeText={(value) => { setQuery(value); setOpen(true); setActive(-1); setNote(''); }} onFocus={() => { if (blurTimer.current) clearTimeout(blurTimer.current); setOpen(true); }} onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 250); }} onSubmitEditing={submit} onKeyPress={(event) => { const key = event.nativeEvent.key; if (!show) return; if (key === 'ArrowDown' || key === 'ArrowUp') { event.preventDefault(); setActive((old) => suggestKeys(key, old, dish.rows.length)); } else if (key === 'Escape') setOpen(false); }} accessibilityLabel="Search recipes, ingredients, cuisines or countries" {...(Platform.OS === 'web' ? { role: 'searchbox' } : { accessibilityRole: 'search' as const })}       placeholder="Ask about a meal or ingredient…" placeholderTextColor={colors.textMuted} returnKeyType="search" autoCorrect={false} maxLength={120} style={[styles.searchText, { color: colors.text, minWidth: 0, outlineStyle: 'none' } as object]} />
      <Pressable accessibilityRole="button" accessibilityLabel="Search recipes" onPress={submit}
        style={({ pressed }) => [styles.mic, { backgroundColor: colors.accentFill, opacity: pressed ? 0.86 : 1 }]}>
        <Icon name="search" size={19} color={colors.onAccent} />
      </Pressable>
    </View>
    {note ? <Text accessibilityLiveRegion="polite" style={{ color: colors.text, fontFamily: 'Inter_500Medium', fontSize: 13 }}>{note}</Text> : null}
    {open && !query.trim() ? <View style={{ backgroundColor: colors.surface, borderWidth: 0, borderRadius: 22, paddingVertical: 6 }}>
      <Text style={{ color: colors.textMuted, fontFamily: 'Inter_600SemiBold', fontSize: 13, paddingHorizontal: 14, paddingVertical: 8 }}>Suggested searches</Text>
      {SEARCH_IDEAS.map((item) => <Pressable key={item.name} accessibilityRole="button" accessibilityLabel={`${item.name}, ${item.detail}`} onPress={() => go(item.name)} style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 10, backgroundColor: pressed ? colors.surfaceSoft : 'transparent' })}>
        <Text style={{ color: colors.text, fontFamily: 'Inter_600SemiBold', fontSize: 15 }}>{item.name}</Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Inter_500Medium', fontSize: 12, marginTop: 2 }}>{item.detail}</Text>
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
  if (error || !data?.matches.length) return null;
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
      <Text numberOfLines={2} style={{ color: colors.text, fontFamily: 'Inter_700Bold', fontSize: 17 }}>{recipe.title}</Text>
      <Text numberOfLines={2} style={{ color: colors.textMuted }}>{status}</Text>
    </View>
    <Icon name="chev" size={16} color={colors.textMuted} />
  </Pressable>;
}

const styles = StyleSheet.create({
  aiImage: { position: 'absolute', bottom: 10, left: 10, borderRadius: 999, overflow: 'hidden', color: '#FFFFFF', fontFamily: 'Inter_500Medium', fontSize: 11, backgroundColor: 'rgba(0,0,0,0.72)', paddingHorizontal: 9, paddingVertical: 4 },
  feature: { borderRadius: 26, borderWidth: 1, overflow: 'hidden' },
  featureWide: { flexDirection: 'row', minHeight: 280, maxHeight: 420 },
  featurePhoto: { flex: 3, width: undefined, aspectRatio: undefined, minHeight: 280, maxHeight: 420, borderRadius: 0 },
  featureCopy: { padding: 20, marginTop: 0 },
  featureCopyWide: { flex: 2, justifyContent: 'center', padding: 32 },
  kitchenMatch: { minHeight: 92, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 0, borderRadius: 18, padding: 8 },
  kitchenMatchPhoto: { width: 72, height: 72, borderRadius: 10 },
  chipScroll: { marginHorizontal: -16, flexGrow: 0 },
  chipScrollInner: { gap: 10, paddingHorizontal: 16 },
  seeAll: { minHeight: 44, justifyContent: 'center', flexShrink: 0 },
  seeAllText: { fontFamily: 'Inter_500Medium', fontSize: 15 },
  plateGrid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 22 },
  plate: { width: '47%', flexGrow: 1, minWidth: 0, gap: 4 },
  plateWide: { width: '22%' },
  platePhoto: { width: '100%', height: 168, borderRadius: 18, overflow: 'hidden' },
  platePhotoWide: { height: 200 },
  plateTitle: { fontFamily: 'Inter_700Bold', fontSize: 17, lineHeight: 22, marginTop: 10 },
  plateNote: { fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 20 },
  season: { borderWidth: 1, borderRadius: 24, overflow: 'hidden', gap: 16, padding: 16 },
  seasonWide: { flexDirection: 'row', alignItems: 'center' },
  seasonPhoto: { width: '100%', height: 220, borderRadius: 16 },
  heroCopy: { width: '100%', maxWidth: 520, gap: 14, zIndex: 2 },
  heroPrimary: { minHeight: 48, borderRadius: 999, paddingHorizontal: 18, backgroundColor: '#DCEDAA', alignItems: 'center', justifyContent: 'center' },
  heroPrimaryText: { color: '#183824', fontFamily: 'Inter_700Bold', fontSize: 15 },
  heroGhost: { minHeight: 48, borderRadius: 999, paddingHorizontal: 18, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  heroGhostText: { color: '#21452F', fontFamily: 'Inter_700Bold', fontSize: 15 },
  idea: { position: 'absolute', right: 22, bottom: 22, width: 210, borderRadius: 16, backgroundColor: '#FFFFFF', padding: 14, zIndex: 3 },
  countryCard: { paddingRight: 0 },
  countryPhoto: { width: '100%', aspectRatio: 1, borderRadius: 18 },
  countryShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 78, zIndex: 2, borderBottomLeftRadius: 17, borderBottomRightRadius: 17, backgroundColor: 'rgba(7,27,19,0.55)' },
  countryName: { position: 'absolute', left: 14, bottom: 14, zIndex: 2, color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontSize: 18 },
  hero: { marginTop: 4, paddingHorizontal: 4, paddingTop: 8, paddingBottom: 8 },
  heroInner: { gap: 22 },
  heroCenter: { width: '100%', maxWidth: 1180, alignSelf: 'center' },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 36 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eyebrowText: { color: '#CADC78', fontFamily: 'Inter_700Bold', fontSize: 12, letterSpacing: 0, textTransform: 'none' },
  editorial: { gap: 12, paddingTop: 8, zIndex: 2 },
  greet: { fontFamily: 'Inter_500Medium', fontSize: 15 },
  dinnerFrame: { width: '100%', position: 'relative', aspectRatio: 1, borderRadius: 20, overflow: 'hidden', backgroundColor: '#E7ECE4' },
  dinnerCopy: { gap: 2, marginTop: 12 },
  dinnerKicker: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  dinnerName: { fontFamily: 'Inter_700Bold', fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  dinnerMeta: { fontFamily: 'Inter_400Regular', fontSize: 15 },
  searchHero: { flexDirection: 'row', borderWidth: 1, borderRadius: 26, padding: 16, gap: 18, zIndex: 1 },
  heroContent: { flex: 1, minWidth: 0, gap: 14, justifyContent: 'center', paddingVertical: 6 },
  heroTitle: { fontFamily: 'Inter_700Bold', fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  searchHeroPhoto: { flex: 0.7, minHeight: 220, borderRadius: 18, overflow: 'hidden', justifyContent: 'flex-end', padding: 12 },
  heroPhotoLabel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderRadius: 12 },
  chloeHero: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 16, borderRadius: 20 },
  homeActionCopy: { flex: 1, gap: 3 },
  chloeHeading: { fontFamily: 'Inter_700Bold', fontSize: 26 },
  homeActionRow: { flexDirection: 'row', gap: 10 },
  homeAction: { flex: 1, padding: 13, gap: 4, borderRadius: 15, minHeight: 88 },
  homeActionTitle: { fontFamily: 'Inter_700Bold', fontSize: 15 },
  homeActionNote: { fontFamily: 'Inter_500Medium', fontSize: 13, lineHeight: 18 },
  heroLead: { fontFamily: 'Inter_400Regular', fontSize: 18, lineHeight: 26, maxWidth: 560 },
  heroFrame: { position: 'relative', flex: 1, minWidth: 280, height: 460, borderTopLeftRadius: 180, borderTopRightRadius: 180, borderBottomLeftRadius: 22, borderBottomRightRadius: 22, overflow: 'hidden', backgroundColor: '#1C3328' },
  heroFramePhone: { flex: 0, width: '100%', minWidth: 0, height: 340, marginTop: 8 },
  heroImage: { width: '100%', height: 340 },
  heroShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 140, backgroundColor: 'rgba(5,16,10,0.55)' },
  heroCaption: { position: 'absolute', left: 20, right: 74, bottom: 18, zIndex: 4, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  heroMeta: { color: '#DBE895', fontFamily: 'Inter_700Bold', fontSize: 11, letterSpacing: 0, textTransform: 'none' },
  heroName: { color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontSize: 22, lineHeight: 26, marginTop: 4 },
  heroGo: { position: 'absolute', right: 18, bottom: 18, zIndex: 5, width: 44, height: 44, borderRadius: 22, backgroundColor: '#B8D64A', alignItems: 'center', justifyContent: 'center' },
  moreControl: { borderWidth: 1, borderRadius: 20, padding: 16, minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 12 },
  search: { minHeight: 56, borderRadius: 999, borderWidth: 1, paddingLeft: 16, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchText: { flex: 1, minHeight: 48, fontFamily: 'Inter_400Regular', fontSize: 16 },
  mic: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  submit: { minHeight: 46, borderRadius: 10, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, maxWidth: '100%' },
  chip: { minHeight: 44, borderRadius: 22, borderWidth: 0, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#E5EBD6' },
  heroPhoto: { width: '100%', aspectRatio: 5 / 3, borderRadius: 22, overflow: 'hidden' },
  heroSave: { position: 'absolute', top: 12, right: 12, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(28,32,30,0.65)', alignItems: 'center', justifyContent: 'center' },
  heroDish: { fontFamily: 'Inter_600SemiBold', fontSize: 22, lineHeight: 28, marginTop: 14 },
  heroDishNote: { fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 20, marginTop: 2 },
  discoverRow: { flexDirection: 'row', gap: 10 },
  discoverCard: { flex: 1, minWidth: 0, gap: 8 },
  discoverPhoto: { width: '100%', aspectRatio: 1, borderRadius: 18 },
  discoverName: { fontFamily: 'Inter_500Medium', fontSize: 16, lineHeight: 20 },
  seasonPanel: { borderRadius: 22, padding: 22, gap: 8 },
  seasonKicker: { fontFamily: 'Inter_700Bold', fontSize: 15, letterSpacing: -0.2 },
  seasonTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 25, lineHeight: 31, letterSpacing: -0.5 },
  seasonBody: { fontFamily: 'Inter_400Regular', fontSize: 16, lineHeight: 23 },
  seasonLink: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  seasonLinkText: { fontFamily: 'Inter_600SemiBold', fontSize: 16 },
  countryLabel: { fontFamily: 'Inter_500Medium', fontSize: 16, marginTop: 10 },
  chipText: { fontFamily: 'Inter_500Medium', fontSize: 15 },
  kicker: { fontFamily: 'Inter_600SemiBold', fontSize: 15, letterSpacing: 0 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  section: { flex: 1, flexShrink: 1, minWidth: 0, fontFamily: 'Inter_600SemiBold', fontSize: 24, lineHeight: 30, letterSpacing: -0.4 },
  sectionPhone: { fontSize: 20, lineHeight: 26 },
  link: { fontFamily: 'Inter_700Bold', fontSize: 14 },
  pair: { flexDirection: 'row', gap: 16 },
  pairStack: { flexDirection: 'column' },
  action: { flex: 1, minWidth: 0, gap: 8, borderWidth: 1, borderRadius: 22, padding: 22 },
  toolIcon: { width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  cardLabel: { fontFamily: 'Inter_700Bold', fontSize: 11, letterSpacing: 0, textTransform: 'none' },
  actionTitle: { fontFamily: 'Inter_700Bold', fontSize: 20, lineHeight: 26, letterSpacing: -0.4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -8 },
  discoverGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  atlasCard: { flexBasis: 200, flexGrow: 1, padding: 16, borderRadius: 18, borderWidth: 1 },
  discoverPhotoWrap: { borderTopLeftRadius: 18, borderTopRightRadius: 18, overflow: 'hidden', backgroundColor: '#ECECE6' },
  discoverBody: { gap: 4, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderTopWidth: 0, borderColor: '#E8E8E1', borderBottomLeftRadius: 18, borderBottomRightRadius: 18 },
  cuisine: { fontFamily: 'Inter_700Bold', fontSize: 11, letterSpacing: 0, textTransform: 'none' },
  discoverTitle: { fontFamily: 'Inter_700Bold', fontSize: 18, lineHeight: 23, letterSpacing: -0.4 },
  discoverMeta: { fontFamily: 'Inter_500Medium', fontSize: 15 },
  worldRow: { flexDirection: 'row', gap: 16 },
  worldCard: { paddingRight: 8 },
  lift: { ...(Platform.OS === 'web' ? ({ transitionProperty: 'transform, box-shadow', transitionDuration: '460ms', transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)' } as object) : {}) },
  lifted: { transform: [{ translateY: 0 }], shadowOpacity: 0 },
  worldPhoto: { width: '100%', height: 180, borderRadius: 18 },
  todayPhoto: { width: '100%', height: 240, borderRadius: 18 },
  kitchenPhoto: { width: 190, height: 132, borderRadius: 16 },
  readiness: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
});

const CHLOE_SHORTCUTS: { label: string; href: string; icon: IconName }[] = [
  { label: 'Market', href: '/home/market', icon: 'cart' },
  { label: 'Dining out', href: '/home/dining', icon: 'utensils' },
  { label: 'Cook together', href: '/challenges/feed?lane=live', icon: 'users' },
  { label: 'Community', href: '/challenges/feed', icon: 'users' },
];

// Chloe's front door on Home: a compact dark panel with the live sphere and a voice button.
function ChloePanel({wide}:{wide:boolean}){const router=useRouter();const {colors}=useTheme();const talk=()=>{if(!openChloeMode())router.push('/home/assistant')};return <View style={{flexDirection:'row',alignItems:'center',gap:12}}><View style={{width:54,height:54,borderRadius:20,alignItems:'center',justifyContent:'center',backgroundColor:colors.wash}}><IntelligenceSphere phase="idle" size={48}/></View><View style={{flex:1,minWidth:0,gap:3}}><Text style={{color:colors.accent,fontFamily:'Inter_600SemiBold',fontSize:14,letterSpacing:-.1}}>Chloe, your cooking companion</Text><Text accessibilityRole="header" style={{fontFamily:'Inter_700Bold',fontSize:wide?28:22,lineHeight:wide?33:26,letterSpacing:-.8,color:colors.text}}>What are we cooking?</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Talk to Chloe" onPress={talk} style={{width:48,height:48,borderRadius:24,alignItems:'center',justifyContent:'center',backgroundColor:colors.accentFill}}><Icon name="mic" size={22} color={colors.onAccent}/></Pressable></View>}

// Put navigation outside the hero. It stays one tap away without hiding the meal picks below the fold.
function HomeShortcuts() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const compact = width < 620;
  const sidebar = width >= 1024;
  return <View style={[chloeStyles.grid,sidebar&&{flexWrap:'wrap'}]}>
    {CHLOE_SHORTCUTS.map(item => (
      <Pressable key={item.label} accessibilityRole="link" accessibilityLabel={item.label}
        onPress={() => router.push(item.href as never)}
        style={({ pressed }) => [chloeStyles.shortcut, compact && chloeStyles.shortcutCompact, sidebar&&{flexBasis:'46%',minHeight:46,flexGrow:1}, {
          backgroundColor: pressed ? colors.surfaceSoft : 'transparent', borderColor: colors.line,
        }]}>
        <View style={[chloeStyles.shortcutBadge, { backgroundColor: 'transparent' }]}>
          <Icon name={item.icon} size={compact ? 18 : 21} color={colors.accent} />
        </View>
        <Text numberOfLines={1} style={[chloeStyles.shortcutText, compact && { textAlign: 'center', fontSize: 11, lineHeight: 15 }, { color: colors.text }]}>{item.label}</Text>
      </Pressable>
    ))}
  </View>;
}

const chloeStyles = StyleSheet.create({
  panel: { gap: 9 },
  panelWide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, flexGrow: 1, flexShrink: 1 },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  kicker: { fontFamily: 'Inter_600SemiBold', fontSize: 15, letterSpacing: -0.2 },
  title: { fontFamily: 'Inter_700Bold', letterSpacing: -0.8 },
  lead: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 19 },
  talk: { minHeight: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  talkText: { fontFamily: 'Inter_700Bold', fontSize: 16 },
  grid: { flexDirection: 'row', gap: 6 },
  shortcut: { flex: 1, minWidth: 0, minHeight: 48, borderTopWidth:1,borderBottomWidth:1,paddingHorizontal:4,paddingVertical:4,flexDirection:'row',alignItems:'center',gap:4 },
  shortcutCompact: { flexDirection: 'column', justifyContent: 'center', paddingHorizontal: 3, paddingVertical: 5, gap: 3 },
  shortcutBadge: { width: 25, height: 25, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  shortcutText: { flexShrink: 1, fontFamily: 'Inter_600SemiBold', fontSize: 15, lineHeight: 20 },
});
