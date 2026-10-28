import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { usePathname, useRouter } from 'expo-router';
import React from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from '@/kit/Icon';
import { usePress } from '@/kit/Motion';
import { PeopleStack } from '@/kit/PeopleStack';
import { useTheme } from '@/theme/ThemeProvider';

const ITEMS: { key: string; label: string; href: string; icon: IconName }[] = [
  { key: 'home', label: 'Home', href: '/home', icon: 'home' },
  { key: 'recipes', label: 'Recipes', href: '/explore', icon: 'explore' },
  { key: 'pantry', label: 'Pantry', href: '/profile/pantry', icon: 'basket' },
  { key: 'community', label: 'Community', href: '/challenges', icon: 'chat' },
  { key: 'profile', label: 'Profile', href: '/profile', icon: 'user' },
];

function selected(pathname: string, key: string) {
  const pantry = pathname.includes('/pantry');
  const community = pathname.startsWith('/challenges') || pathname.startsWith('/explore/kitchen') || pathname.startsWith('/live') || pathname.startsWith('/studio');
  const profile = ((pathname.startsWith('/profile') && !pantry) || pathname.startsWith('/home/meal-plan') || pathname.startsWith('/home/prep') || pathname.startsWith('/home/celebration') || pathname.includes('/shopping'));
  const recipes = !pantry && !community && !profile && (
    pathname.startsWith('/explore')
    || pathname.startsWith('/cookbook')
    || pathname.startsWith('/home/recipe')
    || pathname.startsWith('/home/search')
    || pathname.startsWith('/home/results')
    || pathname.startsWith('/home/ingredients')
    || pathname.startsWith('/home/filters')
  );
  if (key === 'pantry') return pantry;
  if (key === 'community') return community;
  if (key === 'profile') return profile;
  if (key === 'recipes') return recipes;
  return !pantry && !community && !profile && !recipes;
}

export function TabBar(_props: BottomTabBarProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = width >= 1024;
  const pathname = usePathname();
  const router = useRouter();

  return (
    <View
      style={[
        wide ? styles.rail : styles.bar,
        {
          backgroundColor: colors.surface,
          borderColor: colors.line,
          paddingBottom: wide ? 12 : Math.max(insets.bottom, 8),
        },
      ]}
    >
      {ITEMS.map((item) => (
        <TabItem
          key={item.key}
          item={item}
          on={selected(pathname, item.key)}
          wide={wide}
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
      accessibilityLabel={on ? `${item.label}, selected` : item.label}
      onPress={(event) => press.onPress(event, onOpen)}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={wide ? styles.railTab : styles.tab}
    >
      <Animated.View style={[styles.iconWrap, press.style, { backgroundColor: on ? colors.accentSoft : 'transparent' }]}>
        {item.key === 'community' ? (
          <PeopleStack color={on ? colors.accent : colors.textMuted} ring={colors.surface} fill={on ? colors.surface : colors.accentSoft} size={20} />
        ) : (
          <Icon name={item.icon} color={on ? colors.accent : colors.textMuted} />
        )}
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
