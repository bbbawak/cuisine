import { useRouter } from 'expo-router';
import { useWindowDimensions } from '@/kit/appWindow';
import React, { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { DishPhoto } from '@/features/menu/ui';
import { Icon } from '@/kit/Icon';
import { Rise } from '@/kit/Motion';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { HomeCard, HomeCelebration, HomeClip, HomeFeed, HomeSeason, HomeShelf, HomeWorld, cardLine, cardRecipe, dishPath } from '@/lib/homeFeed';
import { canDisplayRecipePhoto } from '../../../shared/dish-photo-fit';
import { openAssistant } from '@/features/assistant/openAssistant';
import { kitchen } from '@/lib/kitchen';
import { cardTime } from '@/lib/time';
import { recipes as written } from '../../../backend/data.js';
import type { Recipe } from '@/lib/chefApi';
import { useTheme } from '@/theme/ThemeProvider';

const byId = new Map((written as Recipe[]).map((recipe) => [recipe.id, recipe]));

// Query-string hrefs from the home feed must become Expo params, or Explore/Occasions open without filters.
function openFeedHref(router: { push: (href: never) => void }, href: string) {
  try {
    const url = new URL(href, 'https://cuisine.local');
    const entries = [...url.searchParams.entries()];
    if (entries.length) {
      router.push({ pathname: url.pathname as never, params: Object.fromEntries(entries) } as never);
      return;
    }
  } catch { /* fall through */ }
  router.push(href as never);
}

export function Heading({ kicker, title, note, count, unit = 'dishes', href, more = 'See all' }: { kicker?: string; title: string; note?: string; count?: number; unit?: string; href?: string; more?: string }) {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  return <View style={styles.head}>
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      {kicker ? <Text style={[styles.kicker, { color: colors.accent }]}>{kicker}</Text> : null}
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text, fontFamily: 'Fraunces_600SemiBold' }, width < 600 ? { fontSize: 27, lineHeight: 34 } : null]}>{title}</Text>
      {note ? <Text style={[styles.note, { color: colors.textMuted }]}>{note}</Text> : null}
    </View>
    {href ? <Pressable accessibilityRole="link" accessibilityLabel={[`${title}.`, count ? `${count} ${unit}.` : '', note, `${more}.`].filter(Boolean).join(' ')} onPress={() => openFeedHref(router, href)} hitSlop={8} style={styles.more}>
      {count ? <Text style={[styles.count, { color: colors.textMuted }]}>{count.toLocaleString()} {unit}</Text> : null}
      <Text style={[styles.moreText, { color: colors.accent }]}>{more} →</Text>
    </Pressable> : null}
  </View>;
}

// Capability paths under the intelligence-first hero, Chef, pantry, plan, dinner, world.
export function HomeWays({ feed }: { feed: HomeFeed | null }) {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [pantryCount, setPantryCount] = useState(0);
  useEffect(() => { let live = true; kitchen.pantry().then((stock) => { if (live) setPantryCount(stock.length); }).catch(() => undefined); return () => { live = false; }; }, []);
  const shelf = (id: string) => feed?.shelves.find((item) => item.id === id);
  const tonight = shelf('tonight');
  const season = feed?.season;
  const part = feed?.dayPart === 'breakfast' ? 'breakfast' : feed?.dayPart === 'lunch' ? 'lunch' : 'dinner';
  const mealLabel = part === 'breakfast' ? 'Breakfast' : part === 'lunch' ? 'Lunch' : 'Dinner tonight';
  const mealNoun = part === 'breakfast' ? 'breakfasts' : part === 'lunch' ? 'lunches' : 'dinners';
  const ways: { key: string; label: string; line: string; icon: 'mic' | 'basket' | 'cal' | 'explore' | 'utensils'; href?: string; ask?: string }[] = [
    { key: 'chef', label: 'Cook with Chloe', line: 'Talk through a meal', icon: 'mic', ask: 'What should I cook?' },
    { key: 'pantry', label: 'Use my ingredients', line: pantryCount ? `Dishes for your ${pantryCount} saved ${pantryCount === 1 ? 'item' : 'items'}` : 'Make something from what you have', icon: 'basket', href: '/home/ingredients-discovery?pantry=1' },
    { key: 'plan', label: 'Plan my meals', line: 'Build a smarter week', icon: 'cal', href: '/home/meal-plan' },
    { key: 'tonight', label: mealLabel, line: tonight ? `${tonight.total.toLocaleString()} easy ${mealNoun}` : 'Easy meals, 45 minutes or less', icon: 'utensils', href: tonight?.href || `/explore?meal=${part}&difficulty=Easy&time=45&mode=all` },
    { key: 'world', label: 'Explore the world', line: season ? season.title.replace(/^The /, '') : 'Countries, cuisines, and traditions', icon: 'explore', href: '/explore' },
  ];
  const wide = width >= 900;
  return <View style={{ gap: 10 }}>
    <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 1.1, textTransform: 'uppercase' }}>Continue with Cuisine</Text>
    <ScrollView horizontal={!wide} scrollEnabled={!wide} showsHorizontalScrollIndicator={false} contentContainerStyle={wide ? { flexDirection: 'row', gap: 12, flex: 1 } : { gap: 10, paddingRight: 8 }} style={wide ? { flex: 1 } : { flexGrow: 0 }}>
      {ways.map((way) => (
        <Pressable
          key={way.key}
          accessibilityRole="button"
          accessibilityLabel={`${way.label}. ${way.line}`}
          onPress={() => {
            if (way.ask) { openAssistant({ text: way.ask, listen: false }); return; }
            if (way.href) openFeedHref(router, way.href);
          }}
          style={({ pressed }) => [styles.way, { backgroundColor: colors.accentSoft, opacity: pressed ? 0.9 : 1 }, wide ? { flex: 1, minWidth: 0 } : { width: 196 }]}
        >
          <Icon name={way.icon} size={20} color={colors.accent} />
          <Text numberOfLines={1} style={[styles.wayLabel, { color: colors.text }]}>{way.label}</Text>
          <Text numberOfLines={2} style={[styles.wayLine, { color: colors.textMuted }]}>{way.line}</Text>
        </Pressable>
      ))}
    </ScrollView>
  </View>;
}

// A dish card says what it is, where it is from, how long it takes, and why a cook would open it.
export function DishCard({ card, width = 232, imageHeight, photoUnavailable, onPhotoFailed }: { card: HomeCard; width?: number; imageHeight?: number; photoUnavailable?: boolean; onPhotoFailed?: () => void }) {
  const router = useRouter();
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const [hot, setHot] = useState(false);
  const [loadedPhotoKey, setLoadedPhotoKey] = useState('');
  const [focused, setFocused] = useState(false);
  const recipe = cardRecipe(card);
  const [failedKey, setFailedKey] = useState('');
  const photoKey = `${card.id}:${card.image}`;
  const pictured = !photoUnavailable && canDisplayRecipePhoto(recipe) && failedKey !== photoKey;
  const imageReady = loadedPhotoKey === photoKey;
  const ease = reduce || Platform.OS !== 'web' ? null : ({ transitionProperty: 'transform', transitionDuration: '220ms' } as object);
  return <Pressable accessibilityRole="link" accessibilityLabel={`${card.title}. ${cardLine(card)}. ${card.hook}${card.imageSource === 'generated' && pictured && imageReady ? '. AI image' : ''}`} onPress={() => router.push(dishPath(card) as never)} onHoverIn={() => setHot(true)} onHoverOut={() => setHot(false)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={[{ width, gap: 8 }, ease, { transform: [{ translateY: hot && !reduce ? -3 : 0 }] }]}>
    {pictured ? <View style={{ borderRadius: 20, overflow: 'hidden', backgroundColor: colors.surfaceSoft, borderWidth: focused ? 2 : 0, borderColor: colors.accent }}>
      <DishPhoto key={photoKey} recipe={recipe} style={{ width: '100%', height: imageHeight ?? Math.round(width * 0.92) }} onImageLoaded={() => setLoadedPhotoKey(photoKey)} onImageFailed={() => { setFailedKey(photoKey); onPhotoFailed?.(); }} />
    </View> : <View style={{ minHeight: 52, borderRadius: 14, padding: 12, backgroundColor: colors.surfaceSoft, justifyContent: 'center' }}><Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold' }}>View recipe</Text></View>}
    <Text numberOfLines={2} style={[styles.dish, { color: colors.text }]}>{card.title}</Text>
    {cardLine(card) ? <Text numberOfLines={1} style={[styles.line, { color: colors.textMuted }]}>{cardLine(card)}</Text> : null}
    {card.imageSource === 'generated' && pictured && imageReady ? <Text style={[styles.hook, { color: colors.textMuted }]}>AI image</Text> : null}
  </Pressable>;
}

function SeeAll({ shelf, height }: { shelf: Pick<HomeShelf, 'href' | 'total' | 'unit' | 'title'>; height: number }) {
  const router = useRouter();
  const { colors } = useTheme();
  return <Pressable accessibilityRole="link" accessibilityLabel={`See all ${shelf.total} ${shelf.unit}: ${shelf.title}`} onPress={() => openFeedHref(router, shelf.href)} style={[styles.tile, { height, backgroundColor: colors.accentSoft }]}>
    <Text style={[styles.tileNumber, { color: colors.text }]}>{shelf.total.toLocaleString()}</Text>
    <Text style={[styles.tileUnit, { color: colors.textMuted }]}>{shelf.unit}</Text>
    <Text style={[styles.tileGo, { color: colors.accent }]}>See all →</Text>
  </Pressable>;
}

export function Shelf({ shelf, compact = false, hideHeading = false, more: linkLabel, preview = false }: { shelf: HomeShelf; compact?: boolean; hideHeading?: boolean; more?: string; preview?: boolean }) {
  const { width } = useWindowDimensions();
  const card = width >= 900 ? 248 : width >= 600 ? 232 : 208;
  const more = !compact && !preview && shelf.total > shelf.items.length;
  return <View style={{ gap: 14 }}>
    {!hideHeading ? <Heading kicker={shelf.kicker} title={shelf.title} note={shelf.note} count={compact || preview ? undefined : shelf.total} unit={shelf.unit} href={shelf.href} more={linkLabel} /> : null}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingRight: 8 }}>
      {shelf.items.map((item, index) => <Rise key={item.id} index={Math.min(index, 5)}><DishCard card={item} width={card} /></Rise>)}
      {more ? <SeeAll shelf={shelf} height={Math.round(card * 0.78)} /> : null}
    </ScrollView>
  </View>;
}

// The calendar: every celebration that has a menu, soonest first, then the seasons. The one already shown as the festival shelf is left out of the rail.
export function CelebrationsShelf({ celebrations, seasons, skip }: { celebrations: HomeCelebration[]; seasons: HomeSeason[]; skip?: string }) {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const card = width >= 900 ? 232 : 192;
  const shown = celebrations.filter((item) => item.id !== skip);
  if (!shown.length) return null;
  const open = (collection: string) => router.push({ pathname: '/home/occasions', params: { collection } } as never);
  return <View style={{ gap: 14 }}>
    <Heading kicker="Seasons & celebrations" title="Cook for the calendar" note="Holidays and feasts from around the world, each with a full menu." count={celebrations.length} unit="celebrations" href="/home/occasions" more="All celebrations" />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingRight: 8 }}>
      {shown.map((item) => <Pressable key={item.id} accessibilityRole="link" accessibilityLabel={`${item.title}. ${item.when}. ${item.total} recipes`} onPress={() => open(item.id)} style={{ width: card, gap: 6 }}>
        <View style={{ borderRadius: 20, overflow: 'hidden', backgroundColor: colors.surfaceSoft }}>
          <DishPhoto decorative recipe={cardRecipe(item.card)} style={{ width: card, height: Math.round(card * 0.92), borderRadius: 20 }} />
        </View>
        <Text numberOfLines={2} style={[styles.dish, { color: colors.text }]}>{item.title}</Text>
        <Text numberOfLines={1} style={[styles.line, { color: colors.textMuted }]}>{item.when}</Text>
        <Text style={[styles.hook, { color: colors.textMuted }]}>{item.total} recipes</Text>
      </Pressable>)}
    </ScrollView>
    {seasons.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
      <Text style={[styles.line, { color: colors.textMuted, marginRight: 4 }]}>By season</Text>
      {seasons.map((season) => <Pressable key={season.id} accessibilityRole="link" accessibilityLabel={`${season.title}. ${season.total} recipes`} onPress={() => open(season.id)} style={[styles.seasonChip, { backgroundColor: colors.accentSoft }]}>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{season.title}</Text>
      </Pressable>)}
    </View> : null}
  </View>;
}

export function WorldShelf({ world, countries, dishes }: { world: HomeWorld[]; countries: number; dishes: number }) {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const card = width >= 900 ? 248 : 208;
  if (!world.length) return null;
  return <View style={{ gap: 14 }}>
    <Heading kicker="Taste the world" title="Start with a country" note="Open a country for recipes you can cook, plus dishes we know from there." count={countries} unit="countries" href="/home/atlas" more="All countries" />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingRight: 8 }}>
      {world.map((place) => {
        const ready = place.recipes || 0;
        const known = place.dishes || 0;
        const line = ready === 1 ? '1 cookable recipe' : `${ready.toLocaleString()} cookable recipes`;
        const extra = known > ready ? ` · ${known.toLocaleString()} named dishes` : '';
        return <Pressable key={place.code} accessibilityRole="link" accessibilityLabel={`${place.name}. ${line}${extra}`} onPress={() => router.push(place.href as never)} style={{ width: card, gap: 6 }}>
        <View style={{ borderRadius: 20, overflow: 'hidden', backgroundColor: colors.surfaceSoft }}>
          <DishPhoto recipe={cardRecipe(place.image)} style={{ width: card, height: Math.round(card * 0.92), borderRadius: 20 }} />
        </View>
        <Text numberOfLines={2} style={[styles.dish, { color: colors.text }]}>{place.name}</Text>
        <Text style={[styles.line, { color: colors.textMuted }]}>{line}{place.region ? ` · ${place.region}` : ''}</Text>
        {known > ready ? <Text numberOfLines={2} style={[styles.hook, { color: colors.textMuted }]}>{known.toLocaleString()} named dishes in the atlas · browse may list fewer until every name has a page</Text> : place.examples.length ? <Text numberOfLines={2} style={[styles.hook, { color: colors.textMuted }]}>{place.examples.join(', ')}</Text> : null}
      </Pressable>;
      })}
      <Pressable accessibilityRole="link" accessibilityLabel={`All ${countries} countries`} onPress={() => router.push('/home/atlas' as never)} style={[styles.tile, { height: Math.round(card * 0.9), backgroundColor: colors.accentSoft }]}>
        <Text style={[styles.tileNumber, { color: colors.text }]}>{countries}</Text>
        <Text style={[styles.tileUnit, { color: colors.textMuted }]}>countries · {dishes.toLocaleString()} dishes</Text>
        <Text style={[styles.tileGo, { color: colors.accent }]}>Explore all →</Text>
      </Pressable>
    </ScrollView>
  </View>;
}

// What the cooking screen does today: one step at a time, a timer per step, a voice coach, and swaps listed on the recipe.
export function CookAlongside({ card }: { card: HomeCard | null }) {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 860;
  const points = ['One step at a time, with the heat and the sign that it is ready', 'A timer for every step that needs one', 'Ask the voice coach while your hands are busy', 'Swaps listed on each recipe when an ingredient is missing'];
  return <View style={[styles.cook, { backgroundColor: colors.accentFill }, wide ? { flexDirection: 'row', alignItems: 'center' } : null]}>
    <View style={{ flex: 1, gap: 10 }}>
      <Text style={[styles.kicker, { color: colors.lime }]}>Cook alongside Cuisine</Text>
      <Text accessibilityRole="header" style={styles.cookTitle}>A partner in the kitchen, not a page to scroll.</Text>
      <View style={{ gap: 6 }}>{points.map((line) => <View key={line} style={{ flexDirection: 'row', gap: 8 }}><Icon name="leaf" size={16} color={colors.lime} /><Text style={styles.cookLine}>{line}</Text></View>)}</View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 }}>
        {card ? <Pressable accessibilityRole="button" accessibilityLabel={`Start cooking ${card.title}`} onPress={() => router.push(`/cook/${card.id}` as never)} style={styles.cookButton}><Text style={[styles.cookButtonText, { color: colors.accentFill }]}>Start with {card.title}</Text></Pressable> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Open the Cook page" onPress={() => router.push('/home/cook' as never)} style={[styles.cookButton, { backgroundColor: 'transparent', borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)' }]}><Text style={[styles.cookButtonText, { color: '#FFFFFF' }]}>Open Cook</Text></Pressable>
      </View>
    </View>
    {card && wide ? <Pressable accessibilityRole="link" accessibilityLabel={card.title} onPress={() => router.push(dishPath(card) as never)} style={{ marginLeft: 24 }}><DishPhoto recipe={cardRecipe(card)} style={{ width: 280, height: 210, borderRadius: 18 }} /></Pressable> : null}
  </View>;
}

// Only what real cooks have posted. With nothing posted yet, the section says so and shows how to be first.
export function RealKitchens({ kitchens }: { kitchens: HomeFeed['kitchens'] }) {
  const router = useRouter();
  const { colors } = useTheme();
  const clips: HomeClip[] = kitchens?.clips || [];
  const recipes = kitchens?.recipes?.items || [];
  if (!clips.length && !recipes.length) {
    return <View style={{ gap: 12 }}>
      <Heading kicker="From real kitchens" title="Cooks teaching cooks" />
      <View style={[styles.invite, { backgroundColor: colors.accentSoft }]}>
        <Text style={[styles.dish, { color: colors.text }]}>No home cooks have shared a video or recipe here yet.</Text>
        <Text style={[styles.hook, { color: colors.textMuted, fontSize: 15, lineHeight: 22 }]}>Cuisine only shows what real people post, so this shelf stays empty until they do. Record your own dish, and it appears here with your name on it.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Record a cooking video in Studio" onPress={() => router.push('/studio/create' as never)} style={[styles.cookButton, { backgroundColor: colors.accentFill }]}><Text style={[styles.cookButtonText, { color: colors.onAccent }]}>Record a cooking video</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Watch cooking clips" onPress={() => router.push('/home/discover' as never)} style={[styles.cookButton, { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.line }]}><Text style={[styles.cookButtonText, { color: colors.text }]}>Watch clips</Text></Pressable>
        </View>
      </View>
    </View>;
  }
  return <View style={{ gap: 14 }}>
    <Heading kicker="From real kitchens" title="Cooks teaching cooks" count={kitchens.recipes.total || undefined} unit="recipes" href="/explore?creator=community&mode=all" />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingRight: 8 }}>
      {clips.map((clip) => <Pressable key={clip.id} accessibilityRole="link" accessibilityLabel={`Watch ${clip.title || 'a cooking clip'} by ${clip.author}`} onPress={() => router.push(clip.recipeId ? (`/home/recipe/${clip.recipeId}` as never) : ('/home/discover' as never))} style={{ width: 200, gap: 6 }}>
        <View style={[styles.clip, { backgroundColor: colors.surfaceSoft }]}>{clip.poster ? <DishPhoto recipe={{ id: clip.id, title: clip.title, image: clip.poster } as unknown as Recipe} style={{ width: 200, height: 300, borderRadius: 18 }} /> : null}<View style={styles.play}><Icon name="play" size={18} color="#FFFFFF" /></View></View>
        <Text numberOfLines={2} style={[styles.dish, { color: colors.text }]}>{clip.title || 'Cooking clip'}</Text>
        <Text style={[styles.line, { color: colors.accent }]}>{clip.author || clip.username}</Text>
      </Pressable>)}
      {recipes.map((item) => <DishCard key={item.id} card={item} />)}
    </ScrollView>
  </View>;
}

// Privacy-first Live strip on Today: feed before any map. Empty state stays honest, no fake cooks.
export function LiveNowTeaser() {
  const router = useRouter();
  const { colors } = useTheme();
  return <View style={[styles.invite, { backgroundColor: colors.accentSoft, gap: 10 }]}>
    <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 1.1, textTransform: 'uppercase' }}>Live</Text>
    <Text accessibilityRole="header" style={[styles.dish, { color: colors.text, fontSize: 20 }]}>The world is cooking</Text>
    <Text style={[styles.hook, { color: colors.textMuted, fontSize: 15, lineHeight: 22 }]}>Public rooms appear only when a host chooses Public. Starting a cook stays private by default, no household map pins.</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Open the Live feed" onPress={() => router.push('/challenges/feed?lane=live' as never)} style={[styles.cookButton, { backgroundColor: colors.accentFill }]}>
        <Text style={[styles.cookButtonText, { color: colors.onAccent }]}>Open Live feed</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Host Cook Together" onPress={() => router.push('/studio/host' as never)} style={[styles.cookButton, { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.line }]}>
        <Text style={[styles.cookButtonText, { color: colors.text }]}>Host Cook Together</Text>
      </Pressable>
    </View>
  </View>;
}

// The Community, one tap from Home: the feed, groups, live rooms, and the leaderboard.
const COMMUNITY_LINKS: { label: string; detail: string; href: string }[] = [
  { label: 'Community feed', detail: 'Share a plate or read what others posted', href: '/challenges/feed' },
  { label: 'Groups', detail: 'Start or join a cooking group', href: '/challenges/feed?lane=groups' },
  { label: 'Live rooms', detail: 'Open a live cook-along when you want company', href: '/challenges/feed?lane=live' },
  { label: 'Leaderboard', detail: 'See recent cooking activity', href: '/profile/leaderboard' },
];
export function CommunityLinks() {
  const router = useRouter();
  const { colors } = useTheme();
  return <View style={{ gap: 12 }}>
    <Heading kicker="Community" title="Cook with other people" />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {COMMUNITY_LINKS.map((link) => <Pressable key={link.href} accessibilityRole="link" accessibilityLabel={link.label} onPress={() => router.push(link.href as never)} style={[styles.invite, { backgroundColor: colors.surfaceSoft, flexGrow: 1, flexBasis: 220, gap: 4 }]}>
        <Text style={[styles.dish, { color: colors.text }]}>{link.label} →</Text>
        <Text style={[styles.hook, { color: colors.textMuted }]}>{link.detail}</Text>
      </Pressable>)}
    </View>
  </View>;
}

// Returning cooks: what they saved, one tap away, above everything else. Cooking in progress is the board above it.
export function Saved() {
  const router = useRouter();
  const { colors } = useTheme();
  const [ids, setIds] = useState<string[]>([]);
  const load = useCallback(() => { kitchen.saved().then((list) => setIds(list)).catch(() => undefined); }, []);
  useEffect(() => { load(); }, [load]);
  const recipes = ids.map((id) => byId.get(id)).filter((recipe): recipe is Recipe => Boolean(recipe));
  if (!recipes.length) return null;
  return <View style={{ gap: 14 }}>
    <Heading kicker="Welcome back" title="Your saved dishes" count={ids.length} unit="saved" href="/cookbook?section=saved" />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingRight: 8 }}>
      {recipes.slice(0, 12).map((recipe) => <Pressable key={recipe.id} accessibilityRole="link" accessibilityLabel={recipe.title} onPress={() => router.push(`/home/recipe/${recipe.id}` as never)} style={{ width: 168, gap: 6 }}>
        <DishPhoto recipe={recipe} style={{ width: 168, height: 124, borderRadius: 16 }} />
        <Text numberOfLines={2} style={[styles.dish, { color: colors.text, fontSize: 15, lineHeight: 20 }]}>{recipe.title}</Text>
        <Text numberOfLines={1} style={[styles.line, { color: colors.textMuted }]}>{[recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · ')}</Text>
      </Pressable>)}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  kicker: { fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 1, textTransform: 'uppercase' },
  title: { fontFamily: 'Figtree_700Bold', fontSize: 28, lineHeight: 34, letterSpacing: -0.7 },
  note: { fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21, marginTop: 2 },
  more: { minHeight: 44, justifyContent: 'center', alignItems: 'flex-end', flexShrink: 0 },
  count: { fontFamily: 'Figtree_500Medium', fontSize: 13 },
  moreText: { fontFamily: 'Figtree_700Bold', fontSize: 15 },
  dish: { fontFamily: 'Figtree_700Bold', fontSize: 17, lineHeight: 22, marginTop: 6 },
  line: { fontFamily: 'Figtree_600SemiBold', fontSize: 13 },
  hook: { fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 19 },
  seasonChip: { minHeight: 44, borderRadius: 999, paddingHorizontal: 16, justifyContent: 'center' },
  way: { minHeight: 96, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12, gap: 4, justifyContent: 'center' },
  wayLabel: { fontFamily: 'Figtree_700Bold', fontSize: 16, lineHeight: 21 },
  wayLine: { fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18 },
  badge: { position: 'absolute', left: 10, top: 10, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, backgroundColor: 'rgba(28,40,34,0.72)', paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { color: '#FFFFFF', fontFamily: 'Figtree_600SemiBold', fontSize: 11 },
  tile: { width: 150, borderRadius: 18, alignItems: 'center', justifyContent: 'center', padding: 14, gap: 4 },
  tileNumber: { fontFamily: 'Figtree_700Bold', fontSize: 34, letterSpacing: -1 },
  tileUnit: { fontFamily: 'Figtree_500Medium', fontSize: 14, textAlign: 'center' },
  tileGo: { fontFamily: 'Figtree_700Bold', fontSize: 14, marginTop: 6 },
  placeShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 90, backgroundColor: 'rgba(15,10,5,0.5)' },
  placeName: { position: 'absolute', left: 14, bottom: 12, color: '#FFFFFF', fontFamily: 'Figtree_700Bold', fontSize: 22, letterSpacing: -0.4 },
  cook: { borderRadius: 28, padding: 26, gap: 18 },
  cookTitle: { color: '#FFFFFF', fontFamily: 'Figtree_700Bold', fontSize: 28, lineHeight: 34, letterSpacing: -0.7 },
  cookLine: { color: '#E7EDE4', fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21, flex: 1 },
  cookButton: { minHeight: 48, borderRadius: 999, paddingHorizontal: 20, backgroundColor: '#F4F3EE', alignItems: 'center', justifyContent: 'center' },
  cookButtonText: { fontFamily: 'Figtree_700Bold', fontSize: 15 },
  invite: { borderRadius: 24, padding: 22, gap: 10 },
  clip: { width: 200, height: 300, borderRadius: 18, overflow: 'hidden' },
  play: { position: 'absolute', right: 10, bottom: 10, width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
});
