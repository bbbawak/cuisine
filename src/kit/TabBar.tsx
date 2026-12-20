import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { usePathname, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from '@/kit/Icon';
import { usePress } from '@/kit/Motion';
import { Sheet, SheetRow } from '@/kit/Sheet';
import { useTheme } from '@/theme/ThemeProvider';
import { AssistantDock } from '@/features/assistant/AssistantDock';
import { onChloeModeOpenChange, openChloeMode } from '@/features/assistant/openAssistant';

// Phone: Home, Discover, Plan, and Community stay visible. Studio, Kitchen, and AI Chef
// open from More so those destinations stay one tap away on a narrow bar.
const ITEMS: { key: string; label: string; href: string; icon: IconName }[] = [
  { key: 'home', label: 'Home', href: '/home', icon: 'home' },
  { key: 'discover', label: 'Discover', href: '/explore', icon: 'explore' },
  { key: 'plan', label: 'Plan', href: '/home/meal-plan', icon: 'cal' },
  { key: 'community', label: 'Community', href: '/challenges/feed', icon: 'users' },
  { key: 'more', label: 'More', href: '', icon: 'more' },
];

const MORE: { label: string; detail: string; href: string; icon: IconName }[] = [
  { label: 'Studio', detail: 'Record and edit a cooking video', href: '/studio/create', icon: 'camera' },
  { label: 'Kitchen', detail: 'Pantry, groceries, and saved recipes', href: '/kitchen', icon: 'basket' },
  { label: 'AI Chef', detail: 'Ask while you cook', href: '/home/assistant', icon: 'mic' },
  { label: 'Clips', detail: 'Short cooking videos', href: '/home/discover', icon: 'play' },
  { label: 'Market', detail: 'Compare sample grocery baskets', href: '/home/market', icon: 'cart' },
  { label: 'Dining', detail: 'Explore menus and restaurants', href: '/home/dining', icon: 'utensils' },
  { label: 'Groceries', detail: 'What is still missing', href: '/cookbook/shopping', icon: 'cart' },
  { label: 'You', detail: 'Profile and settings', href: '/profile', icon: 'user' },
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
const EXPLORE = ['/explore', '/home/atlas', '/home/dishes', '/home/dish', '/home/search'];
const ELSEWHERE = ['/home/notifications', '/sign-in'];

function under(pathname: string, roots: string[]) {
  return roots.some((root) => pathname === root || pathname.startsWith(root.endsWith('/') ? root : `${root}/`));
}

function section(pathname: string) {
  if (under(pathname, PLAN)) return 'plan';
  if (under(pathname, COMMUNITY)) return 'community';
  if (under(pathname, STUDIO) || under(pathname, KITCHEN) || under(pathname, AI) || under(pathname, GROCERIES) || under(pathname, MARKET) || under(pathname, DINING) || under(pathname, SAVED) || pathname === '/home/discover' || pathname.startsWith('/home/discover/') || pathname.startsWith('/profile')) return 'more';
  if (pathname === '/explore' || pathname.startsWith('/explore/') || under(pathname, EXPLORE)) return 'discover';
  if (under(pathname, ELSEWHERE)) return '';
  return 'home';
}

function selected(pathname: string, key: string) {
  return section(pathname) === key;
}

// The desktop sidebar lists each destination on its own. A phone tab groups several routes together, so the sidebar uses the real path.
function sidebarSelected(pathname: string, key: string) {
  if (key === 'home') return pathname === '/home' || pathname === '/' || pathname.startsWith('/home/recipe') || pathname.startsWith('/cook');
  if (key === 'explore') return false;
  if (key === 'discover') return pathname === '/explore' || pathname.startsWith('/explore/') || pathname.startsWith('/home/atlas') || pathname.startsWith('/home/dishes') || pathname.startsWith('/home/dish') || pathname.startsWith('/home/search') || pathname.startsWith('/home/cuisines');
  if (key === 'clips') return pathname === '/home/discover' || pathname.startsWith('/home/discover/');
  if (key === 'plan') return under(pathname, PLAN);
  if (key === 'kitchen') return under(pathname, KITCHEN);
  if (key === 'market') return under(pathname, MARKET);
  if (key === 'dining') return under(pathname, DINING);
  if (key === 'groceries') return under(pathname, GROCERIES);
  if (key === 'community') return under(pathname, COMMUNITY);
  if (key === 'studio') return under(pathname, STUDIO);
  if (key === 'saved') return under(pathname, SAVED);
  if (key === 'occasions') return under(pathname, OCCASIONS);
  if (key === 'ai') return under(pathname, AI);
  if (key === 'profile') return pathname === '/profile' || pathname.startsWith('/profile/');
  return false;
}

export function TabBar(_props: BottomTabBarProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = width >= 1024;
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  // While Chloe Mode is open, the bar hides so there is one voice control on screen.
  const [chloeOpen, setChloeOpen] = useState(false);
  useEffect(() => onChloeModeOpenChange(setChloeOpen), []);
  const talk = () => { if (!openChloeMode({ returnTo: { pathname } })) router.push('/home/assistant?voice=1' as never); };
  // Menu and sidebar links go to their pages, including the AI Chef page. The mic opens Chloe Mode.
  const go = (href: string) => router.push(href as never);

  const assistants = <AssistantDock />;
  if (wide) return <>{!chloeOpen ? <Sidebar pathname={pathname} onOpen={go} onTalk={talk} /> : null}{assistants}</>;

  return (
    <>{!chloeOpen ? (<View
      {...({ dataSet: { chrome: 'true' } } as object)}
      style={[
        styles.bar,
        {
          backgroundColor: colors.background,
          borderColor: 'transparent',
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      {ITEMS.map((item, index) => (
        <React.Fragment key={item.key}>
          {index === 2 ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Ask Chloe" onPress={talk} style={styles.mic}>
              <View style={[styles.micInner, { backgroundColor: colors.cta }]}>
                <Icon name="mic" size={22} color={colors.onCta} />
              </View>
            </Pressable>
          ) : null}
          <TabItem
            item={item}
            on={selected(pathname, item.key)}
            wide={false}
            narrow={width < 380}
            onOpen={() => (item.key === 'more' ? setMoreOpen(true) : router.push(item.href))}
          />
        </React.Fragment>
      ))}
      <Sheet visible={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        {MORE.map((item) => (
          <SheetRow key={item.href} icon={item.icon} label={item.label} detail={item.detail} onPress={() => { setMoreOpen(false); go(item.href); }} />
        ))}
      </Sheet>
    </View>) : null}{assistants}</>
  );
}

const SIDE_PRIMARY: { key: string; label: string; access: string; href: string; icon: IconName }[] = [
  { key: 'home', label: 'Home', access: 'Home', href: '/home', icon: 'home' },
  { key: 'discover', label: 'Discover', access: 'Discover', href: '/explore', icon: 'explore' },
  { key: 'ai', label: 'AI Chef', access: 'AI Chef', href: '/home/assistant', icon: 'mic' },
  { key: 'plan', label: 'Plan', access: 'Plan', href: '/home/meal-plan', icon: 'cal' },
  { key: 'kitchen', label: 'Kitchen', access: 'Kitchen', href: '/kitchen', icon: 'basket' },
  { key: 'community', label: 'Community', access: 'Community', href: '/challenges/feed', icon: 'users' },
  { key: 'studio', label: 'Studio', access: 'Studio', href: '/studio/create', icon: 'camera' },
];

const SIDE_SECONDARY: { key: string; label: string; access: string; href: string; icon: IconName }[] = [
  { key: 'market', label: 'Market', access: 'Market', href: '/home/market', icon: 'cart' },
  { key: 'dining', label: 'Dining', access: 'Dining', href: '/home/dining', icon: 'utensils' },
  { key: 'groceries', label: 'Groceries', access: 'Grocery List', href: '/cookbook/shopping', icon: 'cart' },
  { key: 'saved', label: 'Saved recipes', access: 'Saved recipes', href: '/cookbook?section=saved', icon: 'bookmark' },
  { key: 'occasions', label: 'Occasions', access: 'Occasions', href: '/home/occasions', icon: 'cal' },
  { key: 'clips', label: 'Clips', access: 'Clips', href: '/home/discover', icon: 'play' },
  { key: 'profile', label: 'You', access: 'You', href: '/profile', icon: 'user' },
];

function Sidebar({ pathname, onOpen, onTalk }: { pathname: string; onOpen: (href: string) => void; onTalk: () => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const link = (item: (typeof SIDE_PRIMARY)[number]) => {
    const on = sidebarSelected(pathname, item.key);
    return (
      <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={on ? `${item.access}, selected` : item.access} onPress={() => onOpen(item.href)} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ minHeight: 44, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: on ? colors.accentSoft : hovered || pressed ? colors.surfaceSoft : 'transparent' })}>
        <Icon name={item.icon} size={18} color={on ? colors.accent : colors.textMuted} />
        <Text style={{ color: on ? colors.accent : colors.text, fontFamily: on ? 'Figtree_700Bold' : 'Figtree_600SemiBold', fontSize: 14 }}>{item.label}</Text>
      </Pressable>
    );
  };
  return (
    <View {...({ dataSet: { chrome: 'true' } } as object)} style={[styles.side, { backgroundColor: colors.background, borderColor: colors.line }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cuisine home" onPress={() => router.push('/home')} style={styles.brand}>
        <Icon name="hat" color={colors.text} size={22} />
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22, letterSpacing: -0.6 }}>cuisine<Text style={{ color: colors.olive }}>.</Text></Text>
      </Pressable>
      <Animated.ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 12 }} showsVerticalScrollIndicator={false}>
        <Text style={[styles.group, { color: colors.textMuted }]}>Discover and cook</Text>
        {SIDE_PRIMARY.map(link)}
        <Text style={[styles.group, { color: colors.textMuted }]}>Your space</Text>
        {SIDE_SECONDARY.map(link)}
      </Animated.ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Ask Chloe" onPress={onTalk} style={[styles.promo, { backgroundColor: colors.accentFill }]}>
        <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 16, lineHeight: 21 }}>More than recipes.</Text>
        <Text style={{ color: colors.washMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18, marginTop: 4 }}>Explore the world, one meal at a time.</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Your profile and kitchen" onPress={() => router.push('/profile')} style={[styles.account, { borderColor: colors.line }]}>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="user" size={16} color={colors.accent} /></View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 13 }}>Your kitchen</Text>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 12 }}>Profile</Text>
        </View>
      </Pressable>
    </View>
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
  mic: { width: 64, alignItems: 'center', justifyContent: 'center', minHeight: 56 },
  micInner: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  iconWrap: { minWidth: 44, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: 'Figtree_600SemiBold', fontSize: 11 },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 64,
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 8, paddingBottom: 16 },
  side: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 248, borderRightWidth: 1, paddingHorizontal: 14, paddingTop: 22, paddingBottom: 14, zIndex: 20 },
  group: { fontFamily: 'Figtree_600SemiBold', fontSize: 13, letterSpacing: 0, textTransform: 'none', marginTop: 16, marginBottom: 6, marginLeft: 12 },
  promo: { borderRadius: 16, padding: 14, marginBottom: 10 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderTopWidth: 1, paddingTop: 10 },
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
      <View style={{ flex: 1, marginLeft: wide ? 248 : 0 }}>{children}</View>
      <TabBar {...({} as BottomTabBarProps)} />
    </View>
  );
}
