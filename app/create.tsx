import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, type IconName } from '@/kit/Icon';
import { Rise } from '@/kit/Motion';
import { BrandBar } from '@/kit/BrandBar';
import { LinearGradient } from 'expo-linear-gradient';
import { useWindowDimensions } from '@/kit/appWindow';
import { WithNavigation } from '@/kit/TabBar';
import { useTheme } from '@/theme/ThemeProvider';

const options = [
  { title: 'Recipe', icon: 'book', text: 'Write ingredients and steps. Keep a draft or choose who can see it later.', route: '/cookbook/create' },
  { title: 'Reel', icon: 'play', text: 'Upload a cooking clip and preview it before sharing with Community.', route: '/challenges/feed' },
  { title: 'Both', icon: 'camera', text: 'Edit a cooking video in Studio and attach a recipe. Write a new recipe separately, then link it.', route: '/studio/create' },
] as const;

export default function CreateEntry() {
  const router = useRouter();
  const { colors } = useTheme();
  const wide = useWindowDimensions().width >= 1024;

  return (
    <WithNavigation>
      <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
        <ScrollView contentContainerStyle={styles.content}>
          <BrandBar />
          <Rise><LinearGradient colors={[colors.wash, colors.washEnd]} start={{x:0,y:0}} end={{x:1,y:1}} style={styles.hero}>
            <Text style={[styles.kicker, { color: colors.lime }]}>YOUR KITCHEN, YOUR STORY</Text>
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.washInk }]}>Create something</Text>
            <Text style={[styles.copy, { color: colors.washMuted }]}>Start with a recipe, a short video, or bring the two together.</Text>
          </LinearGradient></Rise>
          <View style={[styles.options, wide && { flexDirection: 'row' }]}>
          {options.map((option, index) => (
            <View key={option.title} style={{ flex: wide ? 1 : undefined, minWidth: 0 }}>
            <Rise index={index + 1}>
              <Pressable accessibilityRole="button" accessibilityLabel={option.title} accessibilityHint={option.text}
                onPress={() => {
                  if (option.title === 'Reel') {
                    router.push({ pathname: '/challenges/feed', params: { compose: 'video', intent: String(Date.now()) } });
                  } else {
                    router.push(option.route);
                  }
                }}
                style={({ pressed }) => [styles.card, wide && styles.cardWide, { borderColor: colors.line, backgroundColor: pressed ? colors.accentSoft : colors.surface }]}
              >
                <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
                  <Icon name={option.icon satisfies IconName} color={colors.accent} size={22} />
                </View>
                <View style={styles.cardCopy}>
                  <Text style={[styles.title, { color: colors.text }]}>{option.title}</Text>
                  <Text style={[styles.copy, { color: colors.textMuted }]}>{option.text}</Text>
                </View>
                <Text accessible={false} style={[styles.arrow, { color: colors.accent }]}>→</Text>
              </Pressable>
            </Rise></View>
          ))}</View>
        </ScrollView>
      </SafeAreaView>
    </WithNavigation>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 1060, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 112, gap: 16 },
  hero: { padding: 22, borderRadius: 24, gap: 8 },
  kicker: { fontFamily: 'Figtree_600SemiBold', fontSize: 11, letterSpacing: 1.4 },
  options: { gap: 14 },
  cardWide: { minHeight: 218, flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'space-between', padding: 22 },
  heading: { fontFamily: 'Figtree_700Bold', fontSize: 32, lineHeight: 38 },
  copy: { fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 21 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 20, minHeight: 100, padding: 16 },
  badge: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  cardCopy: { flex: 1, gap: 4 },
  title: { fontFamily: 'Figtree_700Bold', fontSize: 21, lineHeight: 26 },
  arrow: { fontSize: 18 },
});
