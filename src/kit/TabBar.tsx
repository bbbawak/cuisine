import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useWindowDimensions } from '@/kit/appWindow';
import { usePathname, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from '@/kit/Icon';
import { usePress } from '@/kit/Motion';
import { Glass } from '@/kit/Glass';
import { AppearanceControl } from '@/kit/AppearanceControl';
import { useTheme } from '@/theme/ThemeProvider';
import { AssistantDock } from '@/features/assistant/AssistantDock';
import { onChloeModeOpenChange, openChloeMode } from '@/features/assistant/openAssistant';

// The main bar keeps discovery and Chloe one tap away.
const ITEMS: { key: string; label: string; href: string; icon: IconName }[] = [
  { key: 'home', label: 'Home', href: '/home', icon: 'home' },
  { key: 'discover', label: 'Discover', href: '/home/discover', icon: 'explore' },
  { key: 'kitchen', label: 'Kitchen', href: '/kitchen', icon: 'basket' },
  { key: 'more', label: 'More', href: '/menu', icon: 'user' },
];

// Which tab a screen belongs to. Cooking mode, recipes and Discover keep the tab they were opened from
// in spirit: recipes are part of Explore, cooking help and Discover are part of Home.
const PLAN = ['/home/meal-plan', '/home/prep', '/profile/plan'];
const OCCASIONS = ['/home/occasions', '/home/celebration'];
const AI = ['/home/assistant', '/chef/talk'];
const GROCERIES = ['/cookbook/shopping'];
const MARKET = ['/home/market'];
const DINING = ['/home/dining'];
const STUDIO = ['/studio'];
const SAVED = ['/cookbook', '/profile/saved', '/profile/saved-posts'];
const KITCHEN = ['/kitchen', '/home/pantry', '/profile/pantry', '/explore/pantry-update', '/home/ingredients', '/home/ingredients-discovery', '/home/results', '/camera', '/profile/life'];
const COMMUNITY = ['/challenges', '/explore/kitchen', '/explore/story', '/live', '/shorts'];
const EXPLORE = ['/home/discover', '/explore', '/home/atlas', '/home/dishes', '/home/dish', '/home/search', '/home/cuisines'];
const ELSEWHERE = ['/home/notifications', '/sign-in'];

function under(pathname: string, roots: string[]) {
  return roots.some((root) => pathname === root || pathname.startsWith(root.endsWith('/') ? root : `${root}/`));
}

function section(pathname: string) {
  if (pathname === '/create') return 'create';
  if (under(pathname, ['/menu'])) return 'more';
  if (under(pathname, PLAN)) return 'plan';
  if (under(pathname, OCCASIONS)) return 'more';
  if (under(pathname, COMMUNITY)) return 'community';
  if (under(pathname, KITCHEN)) return 'kitchen';
  if (under(pathname, GROCERIES) || under(pathname, SAVED) || under(pathname, MARKET) || under(pathname, DINING)) return 'more';
  if (under(pathname, STUDIO) || under(pathname, AI) || pathname.startsWith('/profile')) return 'more';
  if (pathname === '/explore' || pathname.startsWith('/explore/') || under(pathname, EXPLORE)) return 'discover';
  if (under(pathname, ELSEWHERE)) return '';
  return 'home';
}

function selected(pathname: string, key: string) {
  const active = section(pathname);
  if (key === 'discover') return active === 'discover' || active === 'community';
  if (key === 'kitchen') return active === 'kitchen';
  if (key === 'more') return active === 'more' || active === 'plan' || active === 'create';
  return active === key;
}

// The desktop sidebar lists each destination on its own. A phone tab groups several routes together, so the sidebar uses the real path.
function sidebarSelected(pathname: string, key: string) {
  if (key === 'create') return pathname === '/create';
  if (key === 'market') return under(pathname, MARKET);
  if (key === 'dining') return under(pathname, DINING);
  if (under(pathname, MARKET) || under(pathname, DINING)) return false;
  if (key === 'groceries') return under(pathname, GROCERIES);
  if (under(pathname, GROCERIES)) return false;
  if (key === 'saved') return under(pathname, SAVED);
  if (under(pathname, SAVED)) return false;
  if (key === 'kitchen') return under(pathname, KITCHEN);
  if (under(pathname, KITCHEN)) return false;
  if (key === 'occasions') return under(pathname, OCCASIONS);
  if (under(pathname, OCCASIONS)) return false;
  if (under(pathname, AI)) return false;
  if (key === 'plan') return under(pathname, PLAN);
  if (key === 'studio') return under(pathname, STUDIO);
  if (key === 'menu') return under(pathname, ['/menu']);
  if (key === 'profile') return under(pathname, ['/profile']) && section(pathname) !== 'plan';
  if (key === 'community') return under(pathname, COMMUNITY);
  if (key === 'discover') return under(pathname, EXPLORE) && !under(pathname, COMMUNITY);
  return key === 'home' && section(pathname) === 'home';
}

export function TabBar(_props: BottomTabBarProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = width >= 1024;
  const pathname = usePathname();
  const router = useRouter();
  // While Chloe Mode is open, the bar hides so there is one voice control on screen.
  const [chloeOpen, setChloeOpen] = useState(false);
  useEffect(() => onChloeModeOpenChange(setChloeOpen), []);
  const talk = () => { if (!openChloeMode({ returnTo: { pathname } })) router.push('/home/assistant?voice=1' as never); };
  const go = (href: string) => {
    if (pathname === href) return;
    if (!wide && href !== '/create' && pathname !== '/create' && ITEMS.some(item => item.href === pathname)) router.replace(href as never);
    else router.push(href as never);
  };

  const assistants = <AssistantDock />;
  if (wide) return <>{!chloeOpen ? <Sidebar pathname={pathname} onOpen={go} onTalk={talk} /> : null}{assistants}</>;

  return (
    <>{!chloeOpen ? (<Glass tone="strong" kind="frosted" radius={26} blur={28}
      {...({ dataSet: { chrome: 'true' } } as object)}
      style={[
        styles.bar,
        {
          borderColor: colors.line,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      {ITEMS.map((item, index) => (
        <React.Fragment key={item.key}>
          {index === 2 ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Ask Chloe" onPress={talk} style={[styles.mic, { width: width < 380 ? 48 : 64 }]}>
              <View style={[styles.micInner, { backgroundColor: colors.accentFill }]}><Icon name="mic" size={24} color={colors.onAccent} /></View>
              <Text numberOfLines={1} style={[styles.micLabel, { color: colors.accent }]}>Chloe</Text>
            </Pressable>
          ) : null}
          <TabItem
            item={item}
            on={selected(pathname, item.key)}
            narrow={width < 380}
            onOpen={() => go(item.href)}
          />
        </React.Fragment>
      ))}
    </Glass>) : null}{assistants}</>
  );
}

const SIDE_PRIMARY: { key: string; label: string; access: string; href: string; icon: IconName }[] = [
  { key: 'home', label: 'Home', access: 'Home', href: '/home', icon: 'home' },
  { key: 'discover', label: 'Discover', access: 'Discover', href: '/home/discover', icon: 'explore' },
  { key: 'plan', label: 'Plan', access: 'Plan Week', href: '/home/meal-plan', icon: 'cal' },
  { key: 'kitchen', label: 'Kitchen', access: 'My Kitchen', href: '/kitchen', icon: 'basket' },
  { key: 'community', label: 'Community', access: 'Community', href: '/challenges/feed', icon: 'users' },
  { key: 'create', label: 'Create', access: 'Create', href: '/create', icon: 'plus' },
  { key: 'studio', label: 'Studio', access: 'Studio', href: '/studio/create', icon: 'camera' },
];

const SIDE_SECONDARY: { key: string; label: string; access: string; href: string; icon: IconName }[] = [
  { key: 'groceries', label: 'Groceries', access: 'Grocery List', href: '/cookbook/shopping', icon: 'cart' },
  { key: 'market', label: 'Market', access: 'Market', href: '/home/market', icon: 'cart' },
  { key: 'dining', label: 'Dining out', access: 'Dining out', href: '/home/dining', icon: 'utensils' },
  { key: 'saved', label: 'Saved recipes', access: 'Saved recipes', href: '/cookbook?section=saved', icon: 'bookmark' },
  { key: 'occasions', label: 'Occasions', access: 'Occasions', href: '/home/occasions', icon: 'cal' },
  { key: 'menu', label: 'All destinations', access: 'All destinations', href: '/menu', icon: 'more' },
];

function Sidebar({ pathname, onOpen, onTalk }: { pathname: string; onOpen: (href: string) => void; onTalk: () => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const link = (item: (typeof SIDE_PRIMARY)[number]) => {
    const on = sidebarSelected(pathname, item.key);
    return (
      <Pressable key={item.key} accessibilityRole="button" aria-current={on ? 'page' : undefined}
        accessibilityState={{ selected: on }} accessibilityLabel={item.access} onPress={() => onOpen(item.href)}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
          styles.sideLink,
          { backgroundColor: on ? colors.accentSoft : hovered || pressed ? colors.surfaceSoft : 'transparent', borderLeftWidth:2, borderLeftColor:on?colors.accent:'transparent' },
        ]}>
        <View style={[styles.sideGlyph, { backgroundColor: 'transparent' }]}>
          <Icon name={item.icon} size={17} color={on ? colors.accent : colors.textMuted} />
        </View>
        <Text style={{ color: on ? colors.accent : colors.text, fontFamily: on ? 'Figtree_700Bold' : 'Figtree_600SemiBold', fontSize: 14 }}>{item.label}</Text>
      </Pressable>
    );
  };
  return (
    <Glass tone="strong" kind="frosted" radius={18} blur={28} {...({ dataSet: { chrome: 'true' } } as object)} style={[styles.side, { borderColor: colors.line }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cuisine home" onPress={() => onOpen('/home')} style={styles.brand}>
        <Text style={[styles.sideWordmark, { color: colors.text }]}>cuisine<Text style={{ color: colors.terracotta }}>.</Text></Text>
      </Pressable>
      <Animated.ScrollView accessibilityLabel="Cuisine navigation" style={{ flex: 1, minHeight:0, flexShrink:1 }} contentContainerStyle={styles.sideContent} showsVerticalScrollIndicator={false}>
        <Text style={[styles.groupLabel, { color: colors.textMuted }]}>Discover and cook</Text>
        {SIDE_PRIMARY.map(link)}
        <View style={[styles.sideTools, { borderColor: colors.line }]}>
          <Text style={[styles.groupLabel, { color: colors.textMuted }]}>Your space</Text>
          {SIDE_SECONDARY.map(link)}
        </View>
      </Animated.ScrollView>
      <AppearanceControl label />
      <Pressable accessibilityRole="button" accessibilityLabel="Ask Chloe" onPress={onTalk} style={[styles.voiceAction, { backgroundColor: colors.accentFill }]}>
        <Icon name="mic" size={19} color={colors.onAccent} />
        <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Ask Chloe</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Profile" onPress={() => router.push('/profile')} accessibilityState={{ selected: sidebarSelected(pathname, 'profile') }}
        style={[styles.sideLink, { backgroundColor: sidebarSelected(pathname, 'profile') ? colors.accentSoft : 'transparent' }]}>
        <View style={[styles.sideGlyph, { backgroundColor: colors.accentSoft }]}><Icon name="user" size={17} color={colors.accent} /></View>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>Profile</Text>
      </Pressable>
    </Glass>
  );
}

function TabItem({
  item,
  on,
  narrow,
  onOpen,
}: {
  item: (typeof ITEMS)[number];
  on: boolean;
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
      style={styles.tab}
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
    borderWidth: 1, marginHorizontal: 12, marginBottom: 7, marginTop: 4,
    flexDirection: 'row',
    paddingTop: 7,
    paddingHorizontal: 8,
  },
  tab: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  mic: { width: 64, alignItems: 'center', justifyContent: 'center', minHeight: 56 },
  micLabel: { fontFamily: 'Figtree_600SemiBold', fontSize: 10 },
  micInner: { width: 52, height: 52, borderRadius: 26, borderWidth:1, borderColor:'rgba(255,255,255,0.55)', alignItems: 'center', justifyContent: 'center' },
  iconWrap: { minWidth: 44, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: 'Figtree_600SemiBold', fontSize: 11 },
  brand: { alignItems: 'flex-start', justifyContent: 'center', paddingHorizontal: 10, minHeight: 54, marginBottom: 12 },
  sideWordmark: { fontFamily: 'Fraunces_600SemiBold', fontSize: 37, letterSpacing: -1.4 },
  sideContent: { gap: 0, paddingBottom: 16 },
  sideLink: { minHeight: 44, borderRadius: 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 9 },
  sideGlyph: { width: 26, height: 26, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  groupLabel: { fontFamily: 'Figtree_700Bold', fontSize: 12, paddingHorizontal: 9, marginVertical: 5 },
  sideTools: { borderTopWidth: 1, marginTop: 10, paddingTop: 10, gap: 3 },
  side: { position: 'absolute', top: 12, bottom: 12, left: 12, width: 224, borderWidth: 1, paddingHorizontal: 12, paddingTop: 18, paddingBottom: 12, zIndex: 20 },
  voiceAction: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, flexShrink:0, borderRadius: 12, marginTop:8, paddingHorizontal: 14, marginBottom: 8 },

});

// Screens outside the tab layout (Studio) still get the same way around the app:
// the bottom bar on a phone, the sidebar on a wide screen.
export function WithNavigation({ children }: { children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  const wide = width >= 1024;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, marginLeft: wide ? 248 : 0 }}>{children}</View>
      <TabBar {...({} as BottomTabBarProps)} />
    </View>
  );
}
