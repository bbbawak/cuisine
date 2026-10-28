import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Icon, IconName } from '@/kit/Icon';
import { Rise, Tap, usePress } from '@/kit/Motion';
import { studioApi, studioYou } from '@/lib/studio';
import { useTheme } from '@/theme/ThemeProvider';

function FollowCooks() {
  const router = useRouter();
  const { colors } = useTheme();
  const [rows, setRows] = useState<{ id: string; text: string; code: string }[]>([]);
  useEffect(() => {
    let live = true;
    studioYou().then((you) => studioApi.inbox(you)).then((box) => {
      if (!live) return;
      setRows(box.notices.filter((item) => item.kind === 'live' || item.kind === 'scheduled' || /is live:|scheduled a cook/i.test(item.text)).slice(0, 3).map((item) => ({ id: item.id, text: item.text, code: item.code })));
    }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  if (!rows.length) return null;
  return (
    <View style={{ gap: 8 }}>
      {rows.map((row) => (
        <Pressable key={row.id} accessibilityRole="button" onPress={() => row.code && router.push(`/studio/${row.code}`)} style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 14 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>{row.text}</Text>
          <Text style={{ color: colors.textMuted, marginTop: 4 }}>Someone you follow</Text>
        </Pressable>
      ))}
    </View>
  );
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function RoundButton({
  label,
  onPress,
  children,
  soft,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
  soft?: boolean;
}) {
  const { colors } = useTheme();
  const press = usePress();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={(event) => press.onPress(event, onPress)}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View
        style={[
          styles.round,
          press.style,
          {
            backgroundColor: soft ? colors.accentSoft : colors.surface,
            borderColor: soft ? colors.accentSoft : colors.line,
          },
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

export default function HomeScreen() {
  const { colors, scheme } = useTheme();
  const { width } = useWindowDimensions();
  const router = useRouter();
  const narrow = width < 420;

  const mint = scheme === 'dark' ? '#DCFCE7' : colors.successSoft;
  const peach = scheme === 'dark' ? '#FFEDD5' : colors.warningSoft;
  const tileInk = scheme === 'dark' ? '#1F2937' : colors.text;
  const herb = scheme === 'dark' ? '#168A54' : colors.success;
  const clay = scheme === 'dark' ? '#C2410C' : colors.warning;

  return (
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      <ScrollView style={{ flex: 1, backgroundColor: 'transparent', overflow: 'hidden' }} contentContainerStyle={styles.content}>
      <View style={[styles.plate, { backgroundColor: 'transparent' }]}>
      <View style={styles.top}>
        <View style={{ flex: 1 }} />
        <RoundButton label="Notifications" onPress={() => router.push('/home/notifications')}>
          <Icon name="bell" color={colors.text} />
        </RoundButton>
      </View>

      <Rise>
        <Text style={[styles.greet, { color: colors.textMuted }]}>{greeting()}</Text>
        <Text style={[styles.hero, { color: colors.text }]}>What would you like to cook today?</Text>
      </Rise>

      <Rise index={1}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Search for a meal or ingredients"
        onPress={() => router.push('/home/search')}
        style={[styles.search, { flex: 1, backgroundColor: scheme === 'dark' ? '#FFFFFF' : colors.surface, borderColor: scheme === 'dark' ? '#FFFFFF' : colors.line }]}
      >
        <Icon name="search" color={scheme === 'dark' ? '#4B5563' : colors.textMuted} />
        <Text numberOfLines={1} style={[styles.searchText, { color: scheme === 'dark' ? '#4B5563' : colors.textMuted }]}>A meal, a craving, or ingredients you have</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Filter recipes"
        onPress={() => router.push('/home/filters')}
        style={[styles.filter, { backgroundColor: colors.surface, borderColor: colors.line }]}
      >
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Filter</Text>
      </Pressable>
      </View>
      </Rise>
      </View>

      <FollowCooks />

      <Rise index={2}>
      <View style={styles.disc}>
        <Discover
          title="Cook with what I have"
          icon="leaf"
          background={mint}
          foreground={herb}
          ink={tileInk}
          onPress={() => router.push('/home/cook-with')}
        />
        <Discover
          title="Plan the week"
          icon="cal"
          background={peach}
          foreground={clay}
          ink={tileInk}
          onPress={() => router.push('/profile/plan')}
        />
      </View>
      </Rise>

      <Tap accessibilityLabel="Ask ChefBuddy" onPress={() => router.push('/home/assistant')} style={[styles.tips, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }]}>
        <View style={[styles.tipIcon, { backgroundColor: scheme === 'dark' ? '#FFEDD5' : colors.warningSoft }]}>
          <Icon name="chat" color={scheme === 'dark' ? '#C2410C' : colors.text} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.tipTitle, { color: colors.text }]}>Ask ChefBuddy</Text>
          <Text style={[styles.tipBody, { color: colors.textMuted }]}>A cooking question, in text or by voice.</Text>
        </View>
        <Icon name="chev" color={colors.textMuted} />
      </Tap>

      <View style={[styles.play, narrow ? { flexDirection: 'column' } : null]}>
        <Pressable accessibilityRole="button" onPress={() => router.push('/home/spin')} style={[styles.playCard, { backgroundColor: peach }]}>
          <Icon name="wheel" size={36} color={clay} strokeWidth={1.6} />
          <Text style={[styles.playTitle, { color: tileInk }]}>Spin to Cook</Text>
          <Text style={[styles.playBody, { color: scheme === 'dark' ? '#5C4A3D' : colors.textMuted }]}>Let the wheel pick tonight's dish.</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push('/home/smoothie')} style={[styles.playCard, { backgroundColor: mint }]}>
          <Icon name="cup" size={36} color={herb} strokeWidth={1.6} />
          <Text style={[styles.playTitle, { color: tileInk }]}>Smoothie Studio</Text>
          <Text style={[styles.playBody, { color: scheme === 'dark' ? '#3F4A44' : colors.textMuted }]}>Blend your own custom smoothie.</Text>
        </Pressable>
      </View>
      </ScrollView>
    </View>
  );
}

function Discover({
  title,
  icon,
  background,
  foreground,
  ink,
  onPress,
}: {
  title: string;
  icon: IconName;
  background: string;
  foreground: string;
  ink?: string;
  onPress: () => void;
}) {
  const { colors, scheme } = useTheme();
  const onSurface = background === colors.surface;
  return (
    <Tap accessibilityLabel={title} onPress={onPress} style={[styles.tile, { backgroundColor: background, borderWidth: 1, borderColor: onSurface ? colors.line : background }]}>
      <View style={[styles.tileIcon, { backgroundColor: onSurface ? colors.surfaceSoft : scheme === 'dark' ? '#FFFFFF' : colors.surface }]}>
        <Icon name={icon} color={foreground} />
      </View>
      <Text numberOfLines={2} style={[styles.tileText, { color: ink || colors.text }]}>{title}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  plate: { marginHorizontal: -20, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 22, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, gap: 14 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 36, gap: 22 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greet: { fontFamily: 'Figtree_500Medium', fontSize: 15, lineHeight: 20 },
  hero: { fontFamily: 'Fraunces_600SemiBold', fontSize: 30, lineHeight: 38, letterSpacing: -0.4, marginTop: 4 },
  search: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchText: { flex: 1, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 20 },
  filter: { height: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  chef: { borderRadius: 20, borderWidth: 1, padding: 12 },
  chefRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hat: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chefName: { fontFamily: 'Figtree_700Bold', fontSize: 15 },
  chefLine: { fontFamily: 'Figtree_400Regular', fontSize: 13, marginTop: 2 },
  chefIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  disc: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  tile: { width: '48%', minHeight: 104, borderRadius: 20, padding: 12, gap: 12 },
  tileIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tileText: { fontFamily: 'Figtree_700Bold', fontSize: 15, lineHeight: 20 },
  kitchen: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tips: { borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  tipIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tipTitle: { fontFamily: 'Fraunces_600SemiBold', fontSize: 17 },
  tipBody: { fontFamily: 'Figtree_400Regular', fontSize: 13, marginTop: 2 },
  play: { flexDirection: 'row', gap: 12 },
  playCard: { flex: 1, minHeight: 150, borderRadius: 22, padding: 16, justifyContent: 'flex-end', gap: 6 },
  playTitle: { fontFamily: 'Fraunces_600SemiBold', fontSize: 18, lineHeight: 24, color: '#1E1714' },
  playBody: { fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18, color: '#5C4A3D' },
  row: {
    width: '47%',
    borderRadius: 18,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: 'Figtree_700Bold', fontSize: 15 },
  rowBody: { fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18, marginTop: 2 },
});
