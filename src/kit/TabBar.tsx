import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { usePathname, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from '@/kit/Icon';
import { usePress } from '@/kit/Motion';
import { AssistantDock } from '@/features/assistant/AssistantDock';
import { ChloeMode } from '@/features/assistant/ChloeMode';
import { onChloeModeOpenChange, openChloeMode } from '@/features/assistant/openAssistant';
import { Sheet, SheetRow } from '@/kit/Sheet';
import { useTheme } from '@/theme/ThemeProvider';

// Four primary destinations + Menu hub (Create/Studio lives inside Menu so the bar stays readable).
// Phone: bottom bar. Wide screen: top bar with Cuisine wordmark and the same hierarchy.
const ITEMS: { key: string; label: string; href: string; icon: IconName }[] = [
  { key: 'home', label: 'Today', href: '/home', icon: 'home' },
  { key: 'explore', label: 'Explore', href: '/explore', icon: 'explore' },
  { key: 'menu', label: 'Menu', href: '/menu', icon: 'list' },
  { key: 'kitchen', label: 'You', href: '/kitchen', icon: 'user' },
];

// Overflow sheet mirrors the full Menu page (Create included).
const MORE_GROUPS: { title: string; items: { label: string; detail: string; href: string; icon: IconName }[] }[] = [
  { title: 'Cook', items: [
    { label: 'Start cooking', detail: 'Recipes and active sessions', href: '/home/cook', icon: 'utensils' },
    { label: 'Ask Chloe', detail: 'Talk it through while you cook', href: '/home/assistant', icon: 'mic' },
    { label: 'Meal plan', detail: 'Choose meals for the week', href: '/home/meal-plan', icon: 'cal' },
    { label: 'Groceries', detail: 'What is still missing', href: '/cookbook/shopping', icon: 'cart' },
    { label: 'Pantry', detail: 'Food you already have', href: '/profile/pantry', icon: 'basket' },
  ] },
  { title: 'Discover', items: [
    { label: 'Countries & cuisines', detail: 'Browse the world of food', href: '/home/atlas', icon: 'explore' },
    { label: 'Occasions', detail: 'Holiday and celebration menus', href: '/home/occasions', icon: 'star' },
    { label: 'Clips', detail: 'Short cooking videos', href: '/home/discover', icon: 'play' },
    { label: 'Community', detail: 'Posts and challenges from other cooks', href: '/challenges/feed', icon: 'users' },
  ] },
  { title: 'Create', items: [
    { label: 'Studio', detail: 'Record, import, and edit cooking video', href: '/studio/create', icon: 'camera' },
    { label: 'Host Cook Together', detail: 'Invite friends into a private room', href: '/studio/host', icon: 'users' },
    { label: 'Write a recipe', detail: 'Add your own or adapt one you saved', href: '/cookbook/create', icon: 'pen' },
  ] },
  { title: 'You', items: [
    { label: 'Saved recipes', detail: 'Your cookbook', href: '/cookbook?section=saved', icon: 'bookmark' },
    { label: 'Collections', detail: 'Your cookbook folders', href: '/cookbook', icon: 'book' },
    { label: 'My Kitchen', detail: 'Pantry, plans, shopping, saved', href: '/kitchen', icon: 'hat' },
    { label: 'Profile', detail: 'Preferences and settings', href: '/profile', icon: 'user' },
    { label: 'Notifications', detail: 'Replies, follows, and reminders', href: '/home/notifications', icon: 'bell' },
  ] },
];

const WIDE_ITEMS = [
  { key: 'home', label: 'Today', href: '/home', icon: 'home' as IconName },
  { key: 'explore', label: 'Explore', href: '/explore', icon: 'explore' as IconName },
  { key: 'menu', label: 'Menu', href: '/menu', icon: 'list' as IconName },
  { key: 'kitchen', label: 'You', href: '/kitchen', icon: 'user' as IconName },
];

const STUDIO = ['/studio', '/home/discover', '/shorts'];
const MENU = ['/menu', '/studio', '/home/discover', '/shorts'];
const KITCHEN = ['/kitchen', '/home/cook', '/cook', '/home/start-cook', '/home/cook-with', '/home/ingredients', '/home/ingredients-discovery', '/home/results', '/home/pantry', '/profile/pantry', '/explore/pantry-update', '/camera', '/profile/life', '/home/meal-plan', '/home/prep', '/profile/plan', '/home/meal', '/home/mystery-box', '/home/spin', '/home/preparing', '/home/smoothie', '/home/tips', '/cookbook/shopping', '/home/assistant', '/chef', '/cookbook', '/profile/saved'];
const MORE_ROOTS = ['/profile', '/home/occasions', '/home/celebration', '/home/notifications', '/challenges', '/live', '/profile/leaderboard'];
const EXPLORE = ['/explore', '/home/atlas', '/home/dishes', '/home/dish', '/home/search', '/home/cuisines', '/home/filters', '/explore/kitchen', '/explore/story'];
const ELSEWHERE = ['/sign-in'];

function under(pathname: string, roots: string[]) {
  return roots.some((root) => pathname === root || pathname.startsWith(root.endsWith('/') ? root : `${root}/`));
}

function section(pathname: string) {
  if (pathname === '/home' || pathname === '/') return 'home';
  // Studio/Create opens from Menu — highlight Menu while you are creating.
  if (under(pathname, MENU)) return 'menu';
  if (under(pathname, STUDIO)) return 'menu';
  if (under(pathname, EXPLORE)) return 'explore';
  if (under(pathname, KITCHEN)) return 'kitchen';
  if (under(pathname, MORE_ROOTS)) return 'kitchen';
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
  const [chloeOpen, setChloeOpen] = useState(false);
  useEffect(() => onChloeModeOpenChange(setChloeOpen), []);
  const place = section(pathname);
  const on = place;
  const open = (key: string, href: string) => {
    // Menu is the full hub page. Second tap on You still opens the quick overflow sheet.
    if (key === 'kitchen' && on === 'kitchen') { setMoreOpen(true); return; }
    router.push(href as never);
  };
  const more = (
    <Sheet visible={moreOpen} onClose={() => setMoreOpen(false)} title="Quick menu" placement="side">
      <SheetRow icon="list" label="Open full Menu" detail="Cook, Discover, Create, You" onPress={() => { setMoreOpen(false); router.push('/menu' as never); }} />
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

  // Solid ivory chrome on pages. Clear glass is reserved for overlays on food photos.
  // Hide chrome while Chloe Mode is open so there is only one voice control on screen.
  if (wide) {
    return (
      <>
        {!chloeOpen ? (
          <View {...({ dataSet: { chrome: 'true' } } as object)} style={[styles.top, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Cuisine home" onPress={() => router.push('/home')} style={styles.brand}>
              <Icon name="hat" color={colors.forest} size={22} />
              <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22, letterSpacing: -0.6 }}>cuisine<Text style={{ color: colors.terracotta }}>.</Text></Text>
            </Pressable>
            <View style={styles.topLinks}>
              {WIDE_ITEMS.map((item) => {
                const current = on === item.key;
                return (
                  <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: current }} accessibilityLabel={current ? `${item.label}, selected` : item.label} onPress={() => open(item.key, item.href)} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.topLink, { backgroundColor: current ? colors.accentSoft : hovered || pressed ? colors.surfaceSoft : 'transparent' }]}>
                    <Text style={{ color: current ? colors.forest : colors.text, fontFamily: current ? 'Figtree_700Bold' : 'Figtree_600SemiBold', fontSize: 15 }}>{item.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ask Chloe"
              onPress={() => { if (!openChloeMode({ returnTo: { pathname } })) router.push('/home/assistant?voice=1' as never); }}
              style={[styles.avatar, { backgroundColor: colors.terracotta }]}
            >
              <Icon name="mic" size={18} color={colors.onCta} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Your profile and kitchen" onPress={() => router.push('/profile')} style={[styles.avatar, { backgroundColor: colors.accentSoft }]}><Icon name="user" size={18} color={colors.forest} /></Pressable>
            {more}
          </View>
        ) : null}
        <AssistantDock />
        <ChloeMode />
      </>
    );
  }

  return (
    <>
      {!chloeOpen ? (
        <View
          {...({ dataSet: { chrome: 'true' } } as object)}
          style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.line, paddingBottom: Math.max(insets.bottom, 8) }]}
        >
          {ITEMS.slice(0, 2).map((item) => (
            <TabItem key={item.key} item={item} on={on === item.key} wide={false} narrow={width < 380} onOpen={() => open(item.key, item.href)} />
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ask Chloe"
            onPress={() => { if (!openChloeMode({ returnTo: { pathname } })) router.push('/home/assistant?voice=1' as never); }}
            style={styles.chloeMic}
          >
            <View style={[styles.chloeMicInner, { backgroundColor: colors.terracotta, shadowColor: colors.terracotta }]}>
              <Icon name="mic" size={22} color={colors.onCta} />
            </View>
          </Pressable>
          {ITEMS.slice(2).map((item) => (
            <TabItem key={item.key} item={item} on={on === item.key} wide={false} narrow={width < 380} onOpen={() => open(item.key, item.href)} />
          ))}
          {more}
        </View>
      ) : null}
      <AssistantDock />
      <ChloeMode />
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
    alignItems: 'flex-end',
  },
  chloeMic: {
    width: 72,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -18,
  },
  chloeMicInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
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
