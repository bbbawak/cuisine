import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { type } from '@/theme/typography';
import { formatMinutes } from '@/lib/time';

export function Card({ children }: { children: React.ReactNode }) {
  const { colors, scheme } = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderWidth: scheme === 'dark' ? 1 : 0,
          borderColor: colors.line,
          shadowOpacity: scheme === 'light' ? 0.08 : 0,
        },
      ]}
    >
      {children}
    </View>
  );
}

export function RecipeCard({
  title,
  description,
  minutes,
  servings,
  difficulty,
  imageUrl,
  author,
  variant = 'grid',
  onPress,
}: {
  title: string;
  description?: string;
  minutes?: number;
  servings?: number;
  difficulty?: string;
  imageUrl?: string | null;
  author?: string;
  variant?: 'grid' | 'row';
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const meta = [formatMinutes(minutes) || null, servings ? `${servings} servings` : null, difficulty]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={variant === 'row' ? styles.row : styles.grid}>
      <Card>
        <View style={[styles.photo, variant === 'row' && styles.photoRow, { backgroundColor: colors.surfaceSoft }]}>
          {imageUrl ? <Image source={{ uri: imageUrl }} style={StyleSheet.absoluteFill} /> : null}
        </View>
        <View style={styles.copy}>
          <Text style={[type.section, { color: colors.text, fontSize: 18 }]}>{title}</Text>
          {description ? (
            <Text style={[type.body, { color: colors.textMuted }]} numberOfLines={2}>
              {description}
            </Text>
          ) : null}
          {meta ? <Text style={[type.meta, { color: colors.textMuted }]}>{meta}</Text> : null}
          {author ? <Text style={[type.meta, { color: colors.text }]}>{author}</Text> : null}
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    overflow: 'hidden',
    shadowColor: '#1C2822',
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  grid: { width: '100%' },
  row: { width: '100%' },
  photo: { height: 140, width: '100%' },
  photoRow: { height: 96 },
  copy: { padding: 14, gap: 6 },
});
