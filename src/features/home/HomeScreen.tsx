import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { CookingBoard, CookingTools } from '@/features/cook/CookingBoard';
import { Page, RailSkeleton, RecipeRail, useLoad } from '@/features/menu/ui';
import { Icon, IconName } from '@/kit/Icon';
import { Rise } from '@/kit/Motion';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { searchPublishedCatalog } from '@/lib/catalog';
import { Recipe } from '@/lib/chefApi';
import { studioYou } from '@/lib/studio';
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
    const [you, page] = await Promise.all([studioYou().catch(() => null), searchPublishedCatalog({}, 0, '', 24).catch(() => ({ recipes: [] as Recipe[] }))]);
    const day = new Date().getDate();
    const pictured = (page.recipes || []).filter((recipe: Recipe) => recipe.image && recipe.source !== 'historical');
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
      <Rise index={1}><SearchEntry onPress={() => router.push('/explore')} /></Rise>
      <Rise index={2}>
        {width < 720 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={[styles.shortcuts, { flexWrap: 'nowrap', paddingHorizontal: 20 }]}>{SHORTCUTS.map((item) => <Shortcut key={item.label} {...item} onPress={() => router.push(item.href as never)} />)}</ScrollView> : <View style={styles.shortcuts}>{SHORTCUTS.map((item) => <Shortcut key={item.label} {...item} onPress={() => router.push(item.href as never)} />)}</View>}
      </Rise>
      <CookingBoard tools={false} />
      {loading && !data ? <RailSkeleton /> : data?.picks.length ? <RecipeRail title="For you" recipes={data.picks} base="/home/recipe" onMore={() => router.push('/explore?mode=all')} /> : null}
      <CookingTools wide={width >= 720} />
      <Rise index={3}><WatchCard onPress={() => router.push('/home/discover')} /></Rise>
    </Page>
  );
}

function SearchEntry({ onPress }: { onPress: () => void }) {
  const { colors, scheme } = useTheme();
  const reduce = useReduceMotion();
  const [hot, setHot] = useState(false);
  return <Pressable accessibilityRole="search" accessibilityLabel="Search recipes, ingredients, cuisines or countries" onPress={onPress} onHoverIn={() => setHot(true)} onHoverOut={() => setHot(false)} style={({ pressed }) => [styles.search, { backgroundColor: colors.surface, borderColor: hot ? colors.accent : colors.line, shadowOpacity: scheme === 'dark' ? 0 : hot && !reduce ? 0.1 : 0.05, transform: [{ scale: pressed && !reduce ? 0.99 : 1 }] }, reduce ? null : ({ transitionProperty: 'border-color, box-shadow, transform', transitionDuration: '160ms' } as object)]}>
    <Icon name="search" size={20} color={colors.textMuted} />
    <Text style={[styles.searchText, { color: colors.textMuted }]}>Search recipes, ingredients, cuisines or countries</Text>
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

function WatchCard({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const [hot, setHot] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel="Discover: cooking videos and recipes from the community" onPress={onPress} onHoverIn={() => setHot(true)} onHoverOut={() => setHot(false)} style={({ pressed }) => [styles.watch, { backgroundColor: colors.wash, transform: [{ translateY: hot && !reduce ? -2 : 0 }, { scale: pressed && !reduce ? 0.99 : 1 }] }, reduce ? null : ({ transitionProperty: 'transform', transitionDuration: '180ms' } as object)]}>
    <View style={[styles.watchIcon, { backgroundColor: 'rgba(255,255,255,0.16)' }]}><Icon name="play" size={22} color={colors.washInk} /></View>
    <View style={{ flex: 1, gap: 3 }}>
      <Text style={[styles.watchTitle, { color: colors.washInk }]}>Discover</Text>
      <Text style={[styles.watchBody, { color: colors.washMuted }]}>Cooking videos and recipes from cooks around the world</Text>
    </View>
    <Icon name="chev" color={colors.washInk} />
  </Pressable>;
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hello: { fontFamily: 'Fraunces_600SemiBold', fontSize: 30, lineHeight: 36, letterSpacing: -0.5 },
  sub: { fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 22 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  search: { minHeight: 54, borderRadius: 27, borderWidth: 1, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 10, shadowColor: '#2A1630', shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  searchText: { flex: 1, fontFamily: 'Figtree_400Regular', fontSize: 15 },
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  shortcut: { minHeight: 40, borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 },
  shortcutText: { fontFamily: 'Figtree_600SemiBold', fontSize: 14 },
  watch: { borderRadius: 22, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 },
  watchIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  watchTitle: { fontFamily: 'Fraunces_600SemiBold', fontSize: 20, lineHeight: 25 },
  watchBody: { fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 },
});
