import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { usePathname, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from '@/kit/Icon';
import { usePress } from '@/kit/Motion';
import { AssistantDock } from '@/features/assistant/AssistantDock';
import { Sheet, SheetRow } from '@/kit/Sheet';
import { useTheme } from '@/theme/ThemeProvider';

// Five places, the same on a phone and on a desktop: Home, Explore, Cook, Watch, and More.
// A phone shows them as a bottom bar. A wide screen shows them as a top bar with the Cuisine wordmark.
const ITEMS: { key: string; label: string; href: string; icon: IconName }[] = [
  { key: 'home', label: 'Home', href: '/home', icon: 'home' },
  { key: 'explore', label: 'Explore', href: '/explore', icon: 'explore' },
  { key: 'cook', label: 'Cook', href: '/home/cook', icon: 'utensils' },
  { key: 'watch', label: 'Watch', href: '/home/discover', icon: 'play' },
  { key: 'more', label: 'More', href: '', icon: 'more' },
];

// Everything that is not one of the five main places, grouped by what it is for, so no page is only reachable by luck.
const MORE_GROUPS: { title: string; items: { label: string; detail: string; href: string; icon: IconName }[] }[] = [
  { title: 'Community', items: [
    { label: 'Community', detail: 'Posts, recipes, and challenges from other cooks', href: '/challenges/feed', icon: 'users' },
    { label: 'Groups', detail: 'Cook with people who share your taste', href: '/challenges/feed?lane=groups', icon: 'users' },
    { label: 'Live rooms', detail: 'Cook together, in real time', href: '/challenges/feed?lane=live', icon: 'play' },
    { label: 'Leaderboard', detail: 'Who has been cooking the most', href: '/profile/leaderboard', icon: 'star' },
  ] },
  { title: 'Your kitchen', items: [
    { label: 'Saved recipes', detail: 'Your cookbook and collections', href: '/cookbook?section=saved', icon: 'bookmark' },
    { label: 'Meal plan', detail: 'Choose meals for the week', href: '/home/meal-plan', icon: 'cal' },
    { label: 'Groceries', detail: 'What is still missing', href: '/cookbook/shopping', icon: 'cart' },
    { label: 'Pantry', detail: 'What you have at home', href: '/kitchen', icon: 'basket' },
  ] },
  { title: 'Make and ask', items: [
    { label: 'Ask Cuisine', detail: 'Talk it through while you cook', href: '/home/assistant', icon: 'mic' },
    { label: 'Studio', detail: 'Record and edit a cooking video', href: '/studio/create', icon: 'camera' },
    { label: 'Occasions', detail: 'Holiday and celebration menus', href: '/home/occasions', icon: 'star' },
  ] },
  { title: 'You', items: [
    { label: 'Profile', detail: 'Your kitchen and settings', href: '/profile', icon: 'user' },
    { label: 'Achievements', detail: 'Badges you have earned', href: '/profile/achievements', icon: 'star' },
    { label: 'Notifications', detail: 'Replies, follows, and reminders', href: '/home/notifications', icon: 'bell' },
  ] },
];

// A wide screen has room for Community as its own link, so it is one click away rather than inside More.
const WIDE_ITEMS = [...ITEMS.slice(0, 4), { key: 'community', label: 'Community', href: '/challenges/feed', icon: 'users' as IconName }, ITEMS[4]];

// Which place a screen belongs to. Order matters: the exceptions inside a section come first.
const COMMUNITY = ['/challenges', '/live', '/profile/leaderboard', '/studio/host'];
const WATCH = ['/home/discover', '/shorts', '/explore/kitchen', '/explore/story'];
const COOK = ['/home/cook', '/cook', '/home/start-cook', '/home/cook-with', '/home/ingredients', '/home/ingredients-discovery', '/home/results', '/home/pantry', '/profile/pantry', '/explore/pantry-update', '/kitchen', '/camera', '/profile/life', '/home/meal-plan', '/home/prep', '/profile/plan', '/home/meal', '/home/mystery-box', '/home/spin', '/home/preparing', '/home/smoothie', '/home/tips', '/cookbook/shopping'];
const MORE_ROOTS = ['/studio', '/cookbook', '/profile', '/home/assistant', '/chef', '/home/occasions', '/home/celebration', '/home/notifications'];
const EXPLORE = ['/explore', '/home/atlas', '/home/dishes', '/home/dish', '/home/search', '/home/cuisines', '/home/filters'];
const ELSEWHERE = ['/sign-in'];

function under(pathname: string, roots: string[]) {
  return roots.some((root) => pathname === root || pathname.startsWith(root.endsWith('/') ? root : `${root}/`));
}

function section(pathname: string) {
  if (under(pathname, COMMUNITY)) return 'community';
  if (under(pathname, WATCH)) return 'watch';
  if (under(pathname, COOK)) return 'cook';
  if (under(pathname, MORE_ROOTS)) return 'more';
  if (under(pathname, EXPLORE)) return 'explore';
  if (under(pathname, ELSEWHERE)) return '';
  return 'home';
}

export function TabBar(_props: BottomTabBarProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = width >= 1024;
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const place = section(pathname);
  // A phone has no Community tab, so its pages light up Watch. A wide screen has the link, so it lights up there.
  const on = place === 'community' && !wide ? 'watch' : place;
  const open = (key: string, href: string) => { if (key === 'more') setMoreOpen(true); else router.push(href as never); };
  const more = (
    <Sheet visible={moreOpen} onClose={() => setMoreOpen(false)} title="More" placement="side">
      {MORE_GROUPS.map((group) => (
        <View key={group.title} style={{ gap: 2, marginTop: 8 }}>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase', paddingHorizontal: 10, paddingVertical: 4 }}>{group.title}</Text>
          {group.items.map((item) => (
            <SheetRow key={item.href} icon={item.icon} label={item.label} detail={item.detail} onPress={() => { setMoreOpen(false); router.push(item.href as never); }} />
          ))}
        </View>
      ))}
    </Sheet>
  );

  if (wide) {
    return (
      <>
        <View {...({ dataSet: { chrome: 'true' } } as object)} style={[styles.top, { backgroundColor: colors.background, borderColor: colors.line }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Cuisine home" onPress={() => router.push('/home')} style={styles.brand}>
            <Icon name="hat" color={colors.text} size={22} />
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22, letterSpacing: -0.6 }}>cuisine<Text style={{ color: colors.olive }}>.</Text></Text>
          </Pressable>
          <View style={styles.topLinks}>
            {WIDE_ITEMS.map((item) => {
              const current = on === item.key;
              return (
                <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: current }} accessibilityLabel={current ? `${item.label}, selected` : item.label} onPress={() => open(item.key, item.href)} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.topLink, { backgroundColor: current ? colors.accentSoft : hovered || pressed ? colors.surfaceSoft : 'transparent' }]}>
                  <Text style={{ color: current ? colors.accent : colors.text, fontFamily: current ? 'Figtree_700Bold' : 'Figtree_600SemiBold', fontSize: 15 }}>{item.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Your profile and kitchen" onPress={() => router.push('/profile')} style={[styles.avatar, { backgroundColor: colors.accentSoft }]}><Icon name="user" size={18} color={colors.accent} /></Pressable>
          {more}
        </View>
        <AssistantDock />
      </>
    );
  }

  return (
    <>
      <View
        {...({ dataSet: { chrome: 'true' } } as object)}
        style={[styles.bar, { backgroundColor: colors.background, borderColor: colors.line, paddingBottom: Math.max(insets.bottom, 8) }]}
      >
        {ITEMS.map((item) => (
          <TabItem key={item.key} item={item} on={on === item.key} wide={false} narrow={width < 380} onOpen={() => open(item.key, item.href)} />
        ))}
        {more}
      </View>
      <AssistantDock />
    </>
  );
}

function TabItem({
  item,
  on,
  wide,
  narrow,
  onOpen,
}: {
  item: (typeof ITEMS)[number];
  on: boolean;
  wide: boolean;
  narrow: boolean;
  onOpen: () => void;
}) {
  const { colors } = useTheme();
  const press = usePress();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      aria-current={on ? 'page' : undefined}
      accessibilityLabel={on ? `${item.label}, selected` : item.label}
      onPress={(event) => press.onPress(event, onOpen)}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={wide ? styles.railTab : styles.tab}
    >
      <Animated.View style={[styles.iconWrap, press.style, { backgroundColor: on ? colors.accentSoft : 'transparent' }]}>
        <Icon name={item.icon} color={on ? colors.accent : colors.textMuted} strokeWidth={on ? 2.2 : 1.8} />
      </Animated.View>
      <Text style={[styles.label, { color: on ? colors.accent : colors.textMuted, fontSize: narrow ? 11 : 12 }]} numberOfLines={1}>
        {item.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: 1,
    flexDirection: 'row',
    paddingTop: 6,
  },
  tab: {
    flex: 1,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconWrap: { minWidth: 44, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: 'Figtree_600SemiBold', fontSize: 11 },
  top: { position: 'absolute', top: 0, left: 0, right: 0, height: 64, zIndex: 20, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 28, borderBottomWidth: 1 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingRight: 24 },
  topLinks: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  topLink: { minHeight: 44, borderRadius: 999, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  rail: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 112,
    borderRightWidth: 1,
    paddingTop: 24,
    gap: 4,
  },
  railTab: {
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 8,
  },
});

// Screens outside the tab layout (Studio) still get the same way around the app:
// the bottom bar on a phone, the sidebar on a wide screen.
export function WithNavigation({ children }: { children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  const wide = width >= 1024;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, marginTop: wide ? 64 : 0 }}>{children}</View>
      <TabBar {...({} as BottomTabBarProps)} />
    </View>
  );
}
