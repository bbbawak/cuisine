import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { elevation, radius } from '@/theme/tokens';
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
          borderWidth: 1,
          borderColor: colors.line,
          shadowOpacity: scheme === 'light' ? 0.035 : 0,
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
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imageFailed = Boolean(imageUrl && failedUrl === imageUrl);
  const meta = [formatMinutes(minutes) || null, servings ? `${servings} servings` : null, difficulty]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`View recipe: ${title}`} disabled={!onPress} onPress={onPress} style={variant === 'row' ? styles.row : styles.grid}>
      <Card>
        <View style={[styles.photo, variant === 'row' && styles.photoRow, { backgroundColor: colors.surfaceSoft }]}>
          {imageUrl && !imageFailed ? (
            <Image source={{ uri: imageUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFailedUrl(imageUrl)} accessibilityLabel={`Image for ${title}`} />
          ) : (
            <View style={styles.plate} accessibilityLabel={`Image unavailable for ${title}`}>
              <Text style={[styles.plateMark, { color: colors.accent }]}>◌</Text>
              <Text style={[styles.plateText, { color: colors.textMuted }]}>Cuisine</Text>
            </View>
          )}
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
    shadowColor: elevation.color,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
  },
  grid: { width: '100%' },
  row: { width: '100%' },
  photo: { height: 176, width: '100%' },
  photoRow: { height: 96 },
  plate: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  plateMark: { fontSize: 42, lineHeight: 44 },
  plateText: { fontSize: 13, fontWeight: '600' },
  copy: { padding: 18, gap: 7 },
});
