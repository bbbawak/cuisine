import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Photo } from '@/kit/Photo';
import { Icon } from '@/kit/Icon';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { SoftIconButton } from '@/kit/Premium';
import { useTheme } from '@/theme/ThemeProvider';
import { elevation, radius } from '@/theme/tokens';
import { type } from '@/theme/typography';
import { formatMinutes } from '@/lib/time';

export function Card({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.line,
          borderWidth: 1,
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
  ingredients,
  imageUrl,
  author,
  category,
  variant = 'grid',
  saved = false,
  onPress,
  onSave,
}: {
  title: string;
  description?: string;
  minutes?: number;
  servings?: number;
  difficulty?: string;
  ingredients?: number;
  imageUrl?: string | null;
  author?: string;
  category?: string;
  variant?: 'grid' | 'row' | 'featured' | 'compact';
  saved?: boolean;
  onPress?: () => void;
  onSave?: () => void;
}) {
  const { colors } = useTheme();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [hovered, setHovered] = useState(false);
  const reduceMotion = useReduceMotion();
  const imageFailed = Boolean(imageUrl && failedUrl === imageUrl);
  const meta = [
    formatMinutes(minutes) || null,
    ingredients ? `${ingredients} ingredients` : servings ? `${servings} servings` : null,
    difficulty,
  ]
    .filter(Boolean)
    .join(' · ');
  const tall = variant === 'featured';
  const dense = variant === 'compact' || variant === 'row';
  const lift = hovered && !dense && !reduceMotion;

  // Save sits beside the card's own button, not inside it: a button may not hold another button.
  return (
    <View style={[styles.grid, { transform: [{ translateY: lift ? -4 : 0 }] }]}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View recipe: ${title}`}
      disabled={!onPress}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={styles.grid}
    >
      <Card>
        <View style={[styles.photo, tall ? styles.photoFeatured : dense ? styles.photoRow : null, { backgroundColor: colors.surfaceSoft }]}>
          {imageUrl && !imageFailed ? (
            <Photo
              uri={imageUrl}
              width={dense ? 240 : tall ? 720 : 480}
              style={[StyleSheet.absoluteFill, { transform: [{ scale: lift ? 1.035 : 1 }] }]}
              resizeMode="cover"
              onError={() => setFailedUrl(imageUrl)}
              accessibilityLabel={`Image for ${title}`}
            />
          ) : (
            <View style={styles.plate} accessibilityLabel={`Image unavailable for ${title}`}>
              <View style={[styles.plateIcon, { backgroundColor: colors.accentSoft }]}><Icon name="utensils" size={28} color={colors.accent} /></View>
              <Text style={[styles.plateText, { color: colors.textMuted }]}>Photo unavailable</Text>
            </View>
          )}
          {category ? (
            <View style={[styles.tag, { backgroundColor: colors.glassStrong }]}>
              <Text style={{ color: colors.text, fontFamily: 'Inter_600SemiBold', fontSize: 12 }}>{category}</Text>
            </View>
          ) : null}
        </View>
        <View style={[styles.copy, dense ? styles.copyDense : null]}>
          <Text style={[type.section, { color: colors.text, fontSize: tall ? 22 : dense ? 16 : 18 }]} numberOfLines={dense ? 2 : 3}>{title}</Text>
          {description && !dense ? (
            <Text style={[type.body, { color: colors.textMuted }]} numberOfLines={2}>
              {description}
            </Text>
          ) : null}
          {meta ? <Text style={[type.meta, { color: colors.textMuted }]}>{meta}</Text> : null}
          {author ? <Text style={[type.meta, { color: colors.text }]}>{author}</Text> : null}
        </View>
      </Card>
    </Pressable>
    {onSave ? (
      <View style={styles.save}>
        <SoftIconButton icon="bookmark" label={saved ? 'Remove saved recipe' : 'Save recipe'} active={saved} onPress={onSave} />
      </View>
    ) : null}
    </View>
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
  photo: { height: 176, width: '100%', overflow: 'hidden' },
  photoFeatured: { height: 260 },
  photoRow: { height: 96 },
  plate: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  plateIcon: { width: 56, height: 56, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  plateText: { fontSize: 13, fontWeight: '600' },
  copy: { padding: 18, gap: 7 },
  copyDense: { padding: 14, gap: 4 },
  save: { position: 'absolute', top: 10, right: 10 },
  tag: { position: 'absolute', left: 10, bottom: 10, borderRadius: 999, paddingHorizontal: 10, minHeight: 28, alignItems: 'center', justifyContent: 'center' },
});
