import { needsOnboarding } from '@/lib/onboarding';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { CookingBoard } from '@/features/cook/CookingBoard';
import { HomeHero } from '@/features/home/HomeHero';
import { CelebrationsShelf, CommunityLinks, CookAlongside, Heading, HomeWays, RealKitchens, Saved, Shelf, WorldShelf } from '@/features/home/HomeShelves';
import { RailSkeleton, DishPhoto, useLoad } from '@/features/menu/ui';
import { useFocusEffect } from '@react-navigation/native';
import { kitchen } from '@/lib/kitchen';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';
import { mealExperience } from '../../../shared/recipe-quality';
import type { PantryReview } from '../../../shared/pantry-match';
import { Rise } from '@/kit/Motion';
import { cardTime } from '@/lib/time';
import { loadHomeFeed, rememberedHomeFeed } from '@/lib/homeFeed';
import { Recipe } from '@/lib/chefApi';
import { useTheme } from '@/theme/ThemeProvider';

// The front page: food first, one search that understands a sentence, five ways in, and shelves that each say how many dishes they hold.
export function HomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const inset = width < 360 ? 12 : width < 720 ? 16 : width < 1024 ? 24 : 32;
  // A first-time visitor is offered four short questions once. The screen can be skipped, and skipping is remembered.
  useEffect(() => {
    let live = true;
    needsOnboarding().then((first) => { if (live && first) router.replace('/onboarding'); }).catch(() => undefined);
    return () => { live = false; };
  }, [router]);
  const load = useCallback(() => loadHomeFeed(), []);
  const { data: fresh, loading, error, reload } = useLoad(load);
  const [remembered] = useState(rememberedHomeFeed);
  const feed = fresh || remembered;
  // Shelves in the order a cook needs them: what to cook now, then a celebration close by, then the world.
  const season = feed?.season && (feed.season.kicker.startsWith('Today') || /^\d+ days? to go/.test(feed.season.note)) ? feed.season : null;
  const [first, ...rest] = feed?.shelves || [];
  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ paddingBottom: 96 }}>
      <HomeHero cards={feed?.hero || []} />
      <View style={[styles.column, { paddingHorizontal: inset }]}>
        <HomeWays feed={feed || null} />
        <Saved />
        <CookingBoard tools={false} hideEmpty quiet />
        <KitchenRail />
        {loading && !feed ? <View style={{ gap: 28 }}><RailSkeleton /><RailSkeleton /></View> : null}
        {error && !feed ? <View style={[styles.problem, { backgroundColor: colors.accentSoft }]}>
          <Text style={[styles.problemTitle, { color: colors.text }]}>The shelves did not load.</Text>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 }}>The search above still works. You can also browse every dish.</Text>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Try again" onPress={reload} style={[styles.button, { backgroundColor: colors.accentFill }]}><Text style={[styles.buttonText, { color: colors.onAccent }]}>Try again</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Browse every dish" onPress={() => router.push('/explore?mode=all' as never)} style={[styles.button, { borderWidth: 1, borderColor: colors.line }]}><Text style={[styles.buttonText, { color: colors.text }]}>Browse every dish</Text></Pressable>
          </View>
        </View> : null}
        {first ? <Rise index={0}><Shelf shelf={first} /></Rise> : null}
        {season ? <Rise index={1}><Shelf shelf={season} /></Rise> : null}
        {feed?.celebrations?.length ? <Rise index={1}><CelebrationsShelf celebrations={feed.celebrations} seasons={feed.seasons || []} skip={season ? decodeURIComponent(season.href.split('collection=')[1] || '') : undefined} /></Rise> : null}
        {rest.slice(0, 1).map((shelf) => <Rise key={shelf.id} index={1}><Shelf shelf={shelf} /></Rise>)}
        {feed ? <Rise index={2}><WorldShelf world={feed.world} countries={feed.totals.countries} dishes={feed.totals.dishes} /></Rise> : null}
        {rest.slice(1).map((shelf) => <Rise key={shelf.id} index={2}><Shelf shelf={shelf} /></Rise>)}
        {feed?.season && !season ? <Rise index={3}><Shelf shelf={feed.season} /></Rise> : null}
        {feed ? <Rise index={3}><CookAlongside card={feed.cook} /></Rise> : null}
        {feed ? <Rise index={4}><RealKitchens kitchens={feed.kitchens} /></Rise> : null}
        <Rise index={5}><CommunityLinks /></Rise>
        {feed ? <View style={{ gap: 10 }}>
          <Heading title="Browse every recipe" note="Filter by country, diet, time, and what to avoid." href="/explore?mode=all" count={feed.totals.recipes} unit="recipes" more="Browse all" />
        </View> : null}
      </View>
    </ScrollView>
  );
}

// Dishes ranked against the saved pantry across the whole catalog, each saying what is still missing.
export function KitchenRail() {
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
  column: { width: '100%', maxWidth: 1180 + 64, alignSelf: 'center', gap: 44, paddingTop: 36, boxSizing: 'border-box' } as object,
  problem: { borderRadius: 22, padding: 20, gap: 10 },
  problemTitle: { fontFamily: 'Figtree_700Bold', fontSize: 20 },
  button: { minHeight: 46, borderRadius: 999, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: 'Figtree_700Bold', fontSize: 15 },
  kitchenPhoto: { width: 190, height: 132, borderRadius: 16 },
  readiness: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
});
