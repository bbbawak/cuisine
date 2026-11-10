import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { usePathname, useRouter } from 'expo-router';
import React from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from '@/kit/Icon';
import { usePress } from '@/kit/Motion';
import { useTheme } from '@/theme/ThemeProvider';

const ITEMS: { key: string; label: string; href: string; icon: IconName }[] = [
  { key: 'home', label: 'Home', href: '/home', icon: 'home' },
  { key: 'discover', label: 'Discover', href: '/home/discover', icon: 'play' },
  { key: 'plan', label: 'Plan', href: '/home/meal-plan', icon: 'cal' },
  { key: 'community', label: 'Community', href: '/challenges/feed', icon: 'users' },
  { key: 'kitchen', label: 'Kitchen', href: '/kitchen', icon: 'basket' },
];

// Which tab a screen belongs to. Cooking mode, recipes and Discover keep the tab they were opened from
// in spirit: recipes are part of Explore, cooking help and Discover are part of Home.
const PLAN = ['/home/meal-plan', '/home/prep', '/home/celebration', '/profile/plan'];
const KITCHEN = ['/kitchen', '/home/pantry', '/profile/pantry', '/explore/pantry-update', '/home/ingredients', '/home/ingredients-discovery', '/home/results', '/cookbook', '/profile/saved', '/profile/saved-posts', '/studio/library', '/camera', '/profile/life'];
const DISCOVER = ['/home/discover', '/shorts', '/home/recipe', '/explore/recipe', '/explore/nutrition', '/home/cuisines', '/home/spin', '/home/smoothie', '/home/mystery-box'];
const COOK = ['/home/assistant'];
const COMMUNITY = ['/challenges', '/explore/kitchen', '/explore/story', '/live', '/studio', '/shorts'];
const ELSEWHERE = ['/profile', '/home/notifications', '/sign-in'];

function under(pathname: string, roots: string[]) {
  return roots.some((root) => pathname === root || pathname.startsWith(root.endsWith('/') ? root : `${root}/`));
}

function section(pathname: string) {
  if (under(pathname, COOK)) return 'cook';
  if (under(pathname, PLAN)) return 'plan';
  if (under(pathname, KITCHEN)) return 'kitchen';
  if (under(pathname, DISCOVER)) return 'discover';
  if (under(pathname, COMMUNITY)) return 'community';
  if (under(pathname, ELSEWHERE)) return '';
  return 'home';
}

function selected(pathname: string, key: string) {
  return section(pathname) === key;
}

export function TabBar(_props: BottomTabBarProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = width >= 1024;
  const pathname = usePathname();
  const router = useRouter();

  if (wide) {
    const links = ITEMS.map((item) => ({ label: item.label, href: item.href, on: selected(pathname, item.key) }));
    return (
      <View style={[styles.top, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cuisine home" onPress={() => router.push('/home')} style={styles.brand}><View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' }}><Icon name="leaf" color="#17211A" size={16} /></View><Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22, letterSpacing: -0.6 }}>cuisine<Text style={{ color: colors.olive }}>.</Text></Text></Pressable>
        {links.map((link) => (
          <Pressable key={link.label} accessibilityRole="button" accessibilityState={{ selected: link.on }} accessibilityLabel={link.on ? `${link.label}, selected` : link.label} onPress={() => router.push(link.href)} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ minHeight: 40, paddingHorizontal: 12, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered || pressed ? colors.surfaceSoft : 'transparent' })}>
            <Text style={{ color: link.on ? colors.accent : colors.textMuted, fontFamily: link.on ? 'Figtree_700Bold' : 'Figtree_600SemiBold', fontSize: 14 }}>{link.label}</Text>
            <View style={{ width: 5, height: 5, borderRadius: 3, marginTop: 2, backgroundColor: link.on ? colors.lime : 'transparent' }} />
          </Pressable>
        ))}
        <View style={{ flex: 1 }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Your profile and kitchen" accessibilityState={{ selected: pathname.startsWith('/profile') && !pathname.includes('pantry') }} onPress={() => router.push('/profile')} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: hovered || pressed ? colors.surfaceSoft : 'transparent' })}><Icon name="user" color={colors.text} /></Pressable>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.surface,
          borderColor: colors.line,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      {ITEMS.map((item) => (
        <TabItem
          key={item.key}
          item={item}
          on={selected(pathname, item.key)}
          wide={false}
          narrow={width < 380}
          onOpen={() => router.push(item.href)}
        />
      ))}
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
      <Text style={[styles.label, { color: on ? colors.accent : colors.textMuted, fontSize: narrow ? 10 : 11 }]} numberOfLines={1}>
        {item.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: 1,
    flexDirection: 'row',
    paddingTop: 8,
  },
  tab: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconWrap: { minWidth: 48, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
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
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingRight: 12 },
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
