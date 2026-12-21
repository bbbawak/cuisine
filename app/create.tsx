import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, type IconName } from '@/kit/Icon';
import { Rise } from '@/kit/Motion';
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

  return (
    <WithNavigation>
      <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
        <ScrollView contentContainerStyle={styles.content}>
          <Rise>
            <Text style={[styles.eyebrow, { color: colors.accent }]}>YOUR KITCHEN, YOUR STORY</Text>
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>Create something</Text>
            <Text style={[styles.copy, { color: colors.textMuted }]}>Start with a recipe, a short video, or bring the two together.</Text>
          </Rise>
          {options.map((option, index) => (
            <Rise key={option.title} index={index + 1}>
              <Pressable accessibilityRole="button" accessibilityLabel={option.title} accessibilityHint={option.text}
                onPress={() => {
                  if (option.title === 'Reel') {
                    router.push({ pathname: '/challenges/feed', params: { compose: 'video', intent: String(Date.now()) } });
                  } else {
                    router.push(option.route);
                  }
                }}
                style={({ pressed }) => [styles.card, { borderColor: colors.line, backgroundColor: pressed ? colors.accentSoft : colors.surface }]}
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
            </Rise>
          ))}
        </ScrollView>
      </SafeAreaView>
    </WithNavigation>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 660, alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 32, gap: 12 },
  eyebrow: { fontFamily: 'Figtree_700Bold', fontSize: 11, letterSpacing: 1.3, marginBottom: 8 },
  heading: { fontFamily: 'Fraunces_600SemiBold', fontSize: 35, marginBottom: 8 },
  copy: { fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 21 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, minHeight: 92, padding: 14 },
  badge: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  cardCopy: { flex: 1, gap: 4 },
  title: { fontFamily: 'Figtree_700Bold', fontSize: 17 },
  arrow: { fontSize: 18 },
});
