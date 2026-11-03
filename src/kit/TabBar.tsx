import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { usePathname, useRouter } from 'expo-router';
import React from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from '@/kit/Icon';
import { usePress } from '@/kit/Motion';
import { useTheme } from '@/theme/ThemeProvider';

const ITEMS: { key: string; label: string; href: string; icon: IconName }[] = [
  { key: 'discover', label: 'Discover', href: '/home', icon: 'explore' },
  { key: 'recipes', label: 'Recipes', href: '/cookbook', icon: 'book' },
  { key: 'plan', label: 'Plan', href: '/home/meal-plan', icon: 'cal' },
  { key: 'cook', label: 'Cook', href: '/home/cook-with', icon: 'hat' },
  { key: 'community', label: 'Community', href: '/challenges/feed', icon: 'users' },
];

const PLAN = ['/home/meal-plan', '/home/prep', '/home/celebration', '/profile/plan', '/profile/life', '/cookbook/shopping'];
const COOK = ['/home/cook-with', '/home/pantry', '/profile/pantry', '/explore/pantry-update', '/home/ingredients', '/home/results', '/home/assistant', '/home/start-cook', '/home/spin', '/home/smoothie', '/home/mystery-box', '/home/tips', '/cook/', '/chef/', '/camera'];
const COMMUNITY = ['/challenges', '/explore/kitchen', '/explore/story', '/live', '/studio'];
const RECIPES = ['/profile/saved', '/profile/saved-posts', '/cookbook', '/studio/library', '/home/recipe', '/explore/recipe'];
const ELSEWHERE = ['/profile', '/home/notifications', '/sign-in'];

function under(pathname: string, roots: string[]) {
  return roots.some((root) => pathname === root || pathname.startsWith(root.endsWith('/') ? root : `${root}/`));
}

function section(pathname: string) {
  if (under(pathname, PLAN)) return 'plan';
  if (under(pathname, COOK)) return 'cook';
  if (under(pathname, RECIPES)) return 'recipes';
  if (under(pathname, COMMUNITY)) return 'community';
  if (pathname === '/explore' || pathname === '/home/search') return 'cook';
  if (under(pathname, ELSEWHERE)) return '';
  return 'discover';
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
    const links = [
      { label: 'Explore', href: '/home/cook-with', on: pathname === '/explore' || pathname.startsWith('/home/search') || pathname.startsWith('/home/cook-with') || pathname.startsWith('/home/recipe') },
      { label: 'Pantry', href: '/profile/pantry', on: pathname.includes('pantry') },
      { label: 'Meal Plan', href: '/home/meal-plan', on: under(pathname, PLAN) },
      { label: 'Recipes', href: '/cookbook', on: under(pathname, RECIPES) && !pathname.startsWith('/home/recipe') },
      { label: 'Cook', href: '/home/cook-with', on: under(pathname, COOK) && !pathname.includes('pantry') },
      { label: 'Community', href: '/challenges/feed', on: under(pathname, COMMUNITY) },
    ];
    return (
      <View style={[styles.top, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cuisine home" onPress={() => router.push('/home')} style={styles.brand}><Icon name="leaf" color={colors.accent} /><Text style={{ color: colors.accent, fontFamily: 'Fraunces_600SemiBold', fontSize: 22 }}>Cuisine</Text></Pressable>
        {links.map((link) => (
          <Pressable key={link.label} accessibilityRole="button" accessibilityState={{ selected: link.on }} accessibilityLabel={link.on ? `${link.label}, selected` : link.label} onPress={() => router.push(link.href)} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ minHeight: 40, paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center', backgroundColor: link.on ? colors.accentSoft : hovered || pressed ? colors.surfaceSoft : 'transparent' })}>
            <Text style={{ color: link.on ? colors.accent : colors.text, fontFamily: link.on ? 'Figtree_700Bold' : 'Figtree_500Medium', fontSize: 15 }}>{link.label}</Text>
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
