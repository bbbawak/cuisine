import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MotionScroll } from '@/kit/ScrollMotion';
import { UnavailableButton } from '@/kit/Button';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { type } from '@/theme/typography';

export function ScreenScaffold({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <MotionScroll style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        {router.canGoBack() ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={[styles.back, { backgroundColor: colors.surface, borderColor: colors.surface }]}>
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </Pressable>
        ) : (
          <View style={styles.back} />
        )}
      </View>
      <Text accessibilityRole="header" style={[type.display, { color: colors.text }]}>{title}</Text>
      {children ?? <UnavailableButton />}
    </MotionScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.screen, paddingBottom: 120, gap: space[24], width: '100%', maxWidth: 960, alignSelf: 'center' },
  header: { minHeight: 44, justifyContent: 'center' },
  back: { width: 44, height: 44, borderWidth: 1, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
