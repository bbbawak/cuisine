import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { openAssistant } from '@/features/assistant/openAssistant';
import { GroupRow, MenuGroup, Page, Status, useLoad } from '@/features/menu/ui';
import { Icon, IconName } from '@/kit/Icon';
import { Rise } from '@/kit/Motion';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { kitchen } from '@/lib/kitchen';
import { IngredientLink } from '@/features/pantry/IngredientLink';
import { useTheme } from '@/theme/ThemeProvider';

// Kitchen is everything you own: the pantry, the grocery list and your recipes. Cooking from the
// pantry is the main action because it is where those three meet.
export function KitchenScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const load = useCallback(async () => {
    const [pantry, shop, saved, folders] = await Promise.all([kitchen.pantry(), kitchen.shop(), kitchen.saved(), kitchen.folders()]);
    return { pantry, open: shop.filter((row) => !row.done), bought: shop.filter((row) => row.done).length, saved: saved.length, folders: folders.length };
  }, []);
  const { data, error, loading, reload } = useLoad(load);
  const seen = React.useRef(false);
  useFocusEffect(useCallback(() => { if (seen.current) reload(); else seen.current = true; }, [reload]));
  const pantry = data?.pantry.length || 0;
  const open = data?.open || [];
  const wide = width >= 720;
  return (
    <Page title="My Kitchen" subtitle="Pantry, plans, shopping, and saved recipes, in one place.">
      <Status loading={loading && !data} error={error && !data ? "Couldn't open your kitchen on this device." : ''} onRetry={reload}>
        <Rise>
          <View style={[styles.hero, { backgroundColor: colors.midnight }]}>
            <Text style={[styles.eyebrow, { color: colors.stone }]}>{pantry ? `${pantry} ${pantry === 1 ? 'ingredient' : 'ingredients'} in your pantry` : 'Your culinary workspace'}</Text>
            <Text style={[styles.heroTitle, { color: colors.ivory }]}>{pantry ? 'Cook with what you have' : 'Start with what you have'}</Text>
            <Text style={[styles.heroBody, { color: colors.washMuted }]}>{pantry ? 'See recipes your quantities already cover, and what a few more would need.' : 'Add the food you already own and Cuisine shows what you can cook with it.'}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6, alignItems: 'center' }}>
              <HeroButton label={pantry ? 'Find recipes' : 'Add ingredients'} icon={pantry ? 'search' : 'plus'} onPress={() => router.push(pantry ? '/home/ingredients-discovery?pantry=1' : '/profile/pantry')} />
              <Pressable accessibilityRole="button" accessibilityLabel="Ask Chloe" onPress={() => { if (!openAssistant({})) router.push('/home/assistant'); }} style={styles.quiet}><Text style={[styles.quietText, { color: colors.ivory }]}>Ask Chloe</Text></Pressable>
            </View>
          </View>
        </Rise>
        <View style={[styles.pair, wide ? styles.pairWide : null]}>
          <Rise index={1}><Tile icon="basket" title="Pantry" value={pantry ? `${pantry} ${pantry === 1 ? 'item' : 'items'}` : 'Empty'} body={pantry ? data!.pantry.slice(0, 4).map((item) => item.name).join(', ') + (pantry > 4 ? '…' : '') : 'Type, scan a receipt or photograph your shelf.'} onPress={() => router.push('/profile/pantry')} /></Rise>
          <Rise index={2}><Tile icon="cart" title="Grocery list" value={open.length ? `${open.length} to buy` : 'Nothing to buy'} body={open.length ? open.slice(0, 4).map((row) => row.name).join(', ') + (open.length > 4 ? '…' : '') : 'Missing ingredients from recipes and your plan land here.'} onPress={() => router.push('/cookbook/shopping')} /></Rise>
        </View>
        {open.length ? <Rise index={3}>
          <View style={[styles.list, { backgroundColor: 'transparent', borderWidth: 0 }]}>
            {open.slice(0, 6).map((row, index) => <View key={row.id} style={[styles.row, index ? { borderTopWidth: 1, borderTopColor: colors.line } : null]}>
              <View style={[styles.dot, { borderColor: colors.line }]} />
              <Text style={[styles.rowName, { color: colors.text }]}>{row.name}</Text>
              {row.amount ? <Text style={[styles.rowAmount, { color: colors.textMuted }]}>{row.amount}</Text> : null}
            </View>)}
            <Pressable accessibilityRole="button" onPress={() => router.push('/cookbook/shopping')} style={[styles.more, { borderTopColor: colors.line }]}><Text style={[styles.moreText, { color: colors.accent }]}>{open.length > 6 ? `Open the full list · ${open.length - 6} more` : 'Open the list'}</Text></Pressable>
          </View>
        </Rise> : null}
        <MenuGroup title="Cook with Cuisine">
          <GroupRow icon="mic" title="Ask Chloe" body="Ingredients, plans, or what went wrong" onPress={() => router.push('/home/assistant')} />
          <GroupRow icon="cal" title="Meal plan" body="Place a recipe on a day" onPress={() => router.push('/home/meal-plan')} />
          <GroupRow icon="utensils" title="Start cooking" body="Open cook mode and active sessions" onPress={() => router.push('/home/cook')} />
          <GroupRow icon="explore" title="Explore the world" body="Countries, cuisines, and dishes" onPress={() => router.push('/explore')} />
        </MenuGroup>
        <MenuGroup title="Your recipes">
          <GroupRow icon="heart" title="Saved recipes" body={data?.saved ? `${data.saved} saved` : 'Recipes you keep for later'} onPress={() => router.push('/cookbook?section=saved')} />
          <GroupRow icon="pen" title="My recipes" body="Recipes you wrote or adapted" onPress={() => router.push('/cookbook?section=mine')} />
          <GroupRow icon="list" title="Collections" body={data?.folders ? `${data.folders} ${data.folders === 1 ? 'collection' : 'collections'}` : 'Group recipes your way'} onPress={() => router.push('/cookbook?section=collections')} />
          <GroupRow icon="plus" title="Write a recipe" body="Add your own, or adapt one you saved" onPress={() => router.push('/cookbook/create')} />
        </MenuGroup>
      </Status>
    </Page>
  );
}

function HeroButton({ label, icon, onPress }: { label: string; icon: IconName; onPress: () => void }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.heroButton, { backgroundColor: colors.accentFill, opacity: pressed ? 0.9 : 1 }]}>
    <Icon name={icon} size={18} color={colors.onAccent} />
    <Text style={[styles.heroButtonText, { color: colors.onAccent }]}>{label}</Text>
  </Pressable>;
}

function Tile({ icon, title, value, body, onPress }: { icon: IconName; title: string; value: string; body: string; onPress: () => void }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const [hot, setHot] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${value}`} onPress={onPress} onHoverIn={() => setHot(true)} onHoverOut={() => setHot(false)} style={({ pressed }) => [styles.tile, { backgroundColor: hot ? '#D7E0C6' : colors.accentSoft, borderWidth: 0, shadowOpacity: 0, transform: [{ scale: pressed && !reduce ? 0.99 : 1 }] }]}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={[styles.tileIcon, { backgroundColor: colors.surface }]}><Icon name={icon} size={18} color={colors.accent} /></View>
      <Text style={[styles.tileTitle, { color: colors.text }]}>{title}</Text>
      <Icon name="chev" size={16} color={colors.textMuted} />
    </View>
    <Text style={[styles.tileValue, { color: colors.text }]}>{value}</Text>
    <Text style={[styles.tileBody, { color: colors.textMuted }]}>{body}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  hero: { borderRadius: 26, padding: 24, gap: 8 },
  eyebrow: { fontFamily: 'Figtree_600SemiBold', fontSize: 13 },
  heroTitle: { fontFamily: 'Figtree_700Bold', fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  heroBody: { fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 },
  heroButton: { minHeight: 48, borderRadius: 24, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroButtonText: { fontFamily: 'Figtree_700Bold', fontSize: 15 },
  quiet: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12 },
  quietText: { fontFamily: 'Figtree_600SemiBold', fontSize: 14 },
  pair: { gap: 12 },
  pairWide: { flexDirection: 'row' },
  tile: { flex: 1, borderRadius: 22, borderWidth: 0, padding: 18, gap: 6 },
  tileIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tileTitle: { flex: 1, fontFamily: 'Figtree_700Bold', fontSize: 16 },
  tileValue: { fontFamily: 'Figtree_700Bold', fontSize: 22, lineHeight: 28, marginTop: 4 },
  tileBody: { fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 },
  list: { borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 48, paddingVertical: 10 },
  dot: { width: 18, height: 18, borderRadius: 6, borderWidth: 1.5 },
  rowName: { flex: 1, fontFamily: 'Figtree_500Medium', fontSize: 15 },
  rowAmount: { fontFamily: 'Figtree_600SemiBold', fontSize: 14 },
  more: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, borderTopWidth: 1 },
  moreText: { fontFamily: 'Figtree_700Bold', fontSize: 14 },
});
