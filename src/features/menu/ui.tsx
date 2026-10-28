import { usePathname, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Animated, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Button } from '@/kit/Button';
import { Icon } from '@/kit/Icon';
import { useReduceMotion } from '@/features/menu/GatherFoods';
import { Rise, usePress } from '@/kit/Motion';
import { Recipe } from '@/lib/chefApi';
import { Suggestions, SuggestKind } from '@/features/menu/complete';
import { useTheme } from '@/theme/ThemeProvider';

export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const reload = useCallback(() => {
    let live = true;
    setLoading(true);
    setError('');
    load()
      .then((value) => {
        if (live) setData(value);
      })
      .catch(() => {
        if (live) setError('offline');
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [load]);
  useEffect(() => {
    const stop = reload();
    return stop;
  }, [reload]);
  return { data, error, loading, reload };
}

export function Page({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const path = usePathname();
  const tabRoot = ['/home', '/explore', '/profile', '/profile/pantry', '/challenges'].includes(path);
  const showBack = !tabRoot && router.canGoBack();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={styles.page}>
      <View style={styles.column}>
        {showBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={[styles.round, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <View style={{ transform: [{ rotate: '180deg' }] }}>
              <Icon name="chev" color={colors.text} />
            </View>
          </Pressable>
        ) : null}
        <Rise>
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          {subtitle ? <Text style={[styles.sub, { color: colors.textMuted, marginTop: 6 }]}>{subtitle}</Text> : null}
        </Rise>
        {children}
      </View>
    </ScrollView>
  );
}

export function Status({
  loading,
  loadingLabel,
  error,
  empty,
  onRetry,
  children,
}: {
  loading: boolean;
  loadingLabel?: string;
  error?: string;
  empty?: string;
  onRetry?: () => void;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  if (loading) {
    return (
      <View style={{ marginTop: 28, gap: 12, alignItems: 'flex-start' }}>
        <FindingMark color={colors.accent} />
        <Text style={[styles.body, { color: colors.textMuted }]}>{loadingLabel || 'Looking through the kitchen…'}</Text>
      </View>
    );
  }
  if (error) {
    return (
      <View style={[styles.notice, { backgroundColor: colors.errorSoft }]}>
        <Text style={[styles.body, { color: colors.error }]}>{error}</Text>
        {onRetry ? <Button label="Try again" onPress={onRetry} /> : null}
      </View>
    );
  }
  if (empty) return <Text style={[styles.body, { color: colors.textMuted }]}>{empty}</Text>;
  return <>{children}</>;
}

function FindingMark({ color }: { color: string }) {
  const reduce = useReduceMotion();
  const spin = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (reduce) return undefined;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1200, useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [reduce, spin]);
  const turn = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <Animated.View style={{ transform: [{ rotate: reduce ? '0deg' : turn }] }}>
      <Icon name="leaf" size={28} color={color} />
    </Animated.View>
  );
}

function recipeKind(recipe: Recipe) {
  if (recipe.family === 'variation') {
    const name = recipe.variation && recipe.variation !== 'simplified' ? recipe.variation : '';
    return name ? `Variation · ${name}` : 'Variation';
  }
  if (recipe.family === 'recipe') return 'Another recipe';
  if (recipe.family === 'dish') return 'Dish';
  return '';
}

export function RecipeCard({ recipe, href, wide, note }: { recipe: Recipe; href: string; wide?: boolean; note?: string }) {
  const { colors, scheme } = useTheme();
  const router = useRouter();
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(href)} style={[styles.card, wide ? styles.cardHalf : null]}>
      <View
        style={[
          styles.cardInner,
          {
            backgroundColor: colors.surface,
            borderColor: colors.line,
            shadowOpacity: scheme === 'dark' ? 0 : 0.06,
          },
        ]}
      >
        {recipe.image ? <Image source={{ uri: recipe.image }} style={styles.photo} /> : (
          <View style={[styles.photo, styles.photoEmpty, { backgroundColor: colors.accentSoft }]}>
            <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>No photo yet</Text>
          </View>
        )}
        {recipe.image && recipe.imageLevel && recipe.imageLevel > 1 ? <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 12, marginHorizontal: 14, marginTop: 8 }}>{recipe.imageLevel === 3 ? 'Similar dish' : 'Representative'}</Text> : null}
        <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={2}>{recipe.title}</Text>
        <Text style={[styles.cardMeta, { color: colors.textMuted }]} numberOfLines={2}>
          {recipeKind(recipe) ? <Text style={{ color: colors.accent }}>{recipeKind(recipe)}</Text> : null}
          {recipeKind(recipe) && (recipe.minutes || recipe.cuisine) ? ' · ' : ''}
          {recipe.minutes ? `${recipe.minutes} min` : ''}
          {recipe.minutes && recipe.cuisine ? ' · ' : ''}
          {recipe.cuisine || (!recipe.minutes && !recipeKind(recipe) ? 'Recipe' : '')}
        </Text>
        {note ? <Text style={[styles.cardNote, { color: note.startsWith('Missing 0') || note.startsWith('Simplified') ? colors.success : colors.accent }]} numberOfLines={4}>{note}</Text> : null}
      </View>
    </Pressable>
  );
}

export function RecipeGrid({
  recipes,
  base = '/explore/recipe',
  have,
  noteFor,
}: {
  recipes: Recipe[];
  base?: string;
  have?: string;
  noteFor?: (recipe: Recipe) => string;
}) {
  const { width } = useWindowDimensions();
  const scene = width >= 1024 ? width - 112 : width;
  const wide = scene >= 720;
  const suffix = have ? `?have=${encodeURIComponent(have)}` : '';
  return (
    <View style={styles.grid}>
      {recipes.map((recipe) => (
        <RecipeCard key={recipe.id || recipe.title} recipe={recipe} href={`${base}/${recipe.id}${suffix}`} wide={wide} note={noteFor?.(recipe)} />
      ))}
    </View>
  );
}

export function Choice({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={selected ? `${label}, selected` : label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? colors.accentFill : colors.surfaceSoft, borderColor: selected ? colors.accentFill : colors.surfaceSoft }]}
    >
      <Text style={{ color: selected ? colors.onAccent : colors.text, fontFamily: selected ? 'Figtree_600SemiBold' : 'Figtree_500Medium', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  suggest,
  fill = 'all',
  options,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  suggest?: SuggestKind;
  fill?: 'all' | 'word' | 'list';
  options?: string[];
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.meta, { color: colors.textMuted }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.line }]}
      />
      {suggest ? <Suggestions value={value} kind={suggest} fill={fill} options={options} onPick={onChangeText} /> : null}
    </View>
  );
}

export function MenuRow({ title, body, onPress }: { title: string; body?: string; onPress: () => void }) {
  const { colors } = useTheme();
  const press = usePress();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={(event) => press.onPress(event, onPress)}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={{ width: '100%' }}
    >
      <Animated.View style={[styles.row, press.style, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
          {body ? <Text style={[styles.meta, { color: colors.textMuted, marginTop: 2 }]}>{body}</Text> : null}
        </View>
        <Icon name="chev" color={colors.textMuted} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 96, alignItems: 'center' },
  column: { width: '100%', maxWidth: 760, gap: 22 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: 'Fraunces_600SemiBold', fontSize: 32, lineHeight: 40, letterSpacing: -0.6 },
  sub: { fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 },
  body: { fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 },
  notice: { borderRadius: 18, padding: 16, gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  card: { width: '100%', paddingBottom: 12 },
  cardHalf: { width: '50%', paddingHorizontal: 6 },
  cardInner: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
    paddingBottom: 14,
    shadowColor: '#1C2822',
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  photo: { width: '100%', aspectRatio: 4 / 3, backgroundColor: '#E7EBE7' },
  photoEmpty: { alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontFamily: 'Figtree_700Bold', fontSize: 16, lineHeight: 21, marginTop: 12, marginHorizontal: 14 },
  rowTitle: { fontFamily: 'Figtree_700Bold', fontSize: 16 },
  cardMeta: { fontFamily: 'Figtree_500Medium', fontSize: 13, marginHorizontal: 14, marginTop: 4 },
  cardNote: { fontFamily: 'Figtree_600SemiBold', fontSize: 13, lineHeight: 18, marginHorizontal: 14, marginTop: 8 },
  meta: { fontFamily: 'Figtree_500Medium', fontSize: 13 },
  chip: { height: 40, borderRadius: 20, borderWidth: 1, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  input: { height: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, fontFamily: 'Figtree_400Regular', fontSize: 15 },
  row: { borderRadius: 18, borderWidth: 1, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
