import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, Text, TextInput, View } from 'react-native';
import { Suggestions } from '@/features/menu/complete';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { Button } from '@/kit/Button';
import { chefApi, Recipe, savedRecipes } from '@/lib/chefApi';
import { useTheme } from '@/theme/ThemeProvider';

const SIZE = 280;
const MARKS = 12;

function cuisineOf(recipe: Recipe) {
  return (recipe.cuisine || '').trim() || 'Home cooking';
}

export default function SpinScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const spin = useRef(new Animated.Value(0)).current;
  const [query, setQuery] = useState('');
  const [pick, setPick] = useState<Recipe | null>(null);
  const [scopeLine, setScopeLine] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [reduced, setReduced] = useState(false);
  const load = React.useCallback(async () => {
    const [catalog, saved] = await Promise.all([chefApi.recipes(), savedRecipes()]);
    const byId = new Map<string, Recipe>();
    for (const recipe of [...saved, ...(catalog.recipes || [])]) {
      if (recipe?.id) byId.set(recipe.id, recipe);
    }
    return { recipes: [...byId.values()] };
  }, []);
  const { data, error, loading, reload } = useLoad(load);
  const recipes = data?.recipes || [];

  const countries = useMemo(() => {
    const names = new Set(recipes.map(cuisineOf));
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [recipes]);

  const needle = query.trim().toLowerCase();
  const matchedCountries = needle ? countries.filter((name) => name.toLowerCase().includes(needle)) : countries;
  const pool = useMemo(() => {
    const allowed = new Set(matchedCountries);
    return recipes
      .filter((recipe) => allowed.has(cuisineOf(recipe)))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [recipes, matchedCountries]);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => setReduced(false));
  }, []);

  function clearSpin() {
    setPick(null);
    setScopeLine('');
    setNote('');
  }

  function turn() {
    if (needle && !matchedCountries.length) {
      clearSpin();
      setNote(`${query.trim()} is not in the saved kitchen yet. Recipes can open it.`);
      return;
    }
    if (pool.length < 2) {
      const only = pool[0];
      setPick(only || null);
      setScopeLine('');
      setNote(only ? `${only.title} is the only saved recipe in this search.` : 'The kitchen needs at least two recipes before the wheel can spin.');
      return;
    }
    const winner = Math.floor(Math.random() * pool.length);
    const turns = 5 + Math.floor(Math.random() * 3);
    const landing = 360 * turns + Math.random() * 360;
    const where = matchedCountries.length === countries.length
      ? `${pool.length} saved recipes`
      : `${pool.length} ${pool.length === 1 ? 'recipe' : 'recipes'} in this country`;
    setPick(null);
    setScopeLine('');
    setNote('');
    setBusy(true);
    spin.setValue(0);
    Animated.timing(spin, {
      toValue: landing,
      duration: reduced ? 0 : 2400,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(() => {
      setPick(pool[winner]);
      setScopeLine(`Chosen at random from ${where}.`);
      setBusy(false);
    });
  }

  const showNames = pool.length > 0 && pool.length <= 6;
  const radius = SIZE / 2 - 62;
  const summary = needle && !matchedCountries.length
    ? ''
    : matchedCountries.length === countries.length
      ? `${pool.length} recipes across ${countries.length} countries. The spin uses every one.`
      : `${pool.length} ${pool.length === 1 ? 'recipe' : 'recipes'} in this search. The spin uses every one.`;

  return (
    <Page title="Spin to cook" subtitle="Search a country, or leave it open. The wheel picks at random from every recipe in that scope.">
      <Status loading={loading} error={error ? "Couldn't load recipes." : ''} onRetry={reload}>
        <TextInput
          value={query}
          onChangeText={(value) => { setQuery(value); clearSpin(); }}
          placeholder="Any country"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Any country"
          style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, fontFamily: 'Figtree_500Medium', fontSize: 18, paddingVertical: 8 }}
        />
        <Suggestions value={query} kind="food" options={countries} onPick={(value) => { setQuery(value); clearSpin(); }} />
        {summary ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{summary}</Text> : null}
        <View style={{ alignItems: 'center', gap: 8, marginTop: 8 }}>
          <View style={{ width: 0, height: 0, borderLeftWidth: 10, borderRightWidth: 10, borderTopWidth: 16, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: colors.orange }} />
          <View style={{ width: SIZE, height: SIZE }}>
            <Animated.View
              style={{
                width: SIZE,
                height: SIZE,
                borderRadius: SIZE / 2,
                backgroundColor: colors.surface,
                borderWidth: 8,
                borderColor: colors.accentFill,
                alignItems: 'center',
                justifyContent: 'center',
                transform: [{ rotate: spin.interpolate({ inputRange: [0, 3600], outputRange: ['0deg', '3600deg'] }) }],
              }}
            >
              {(showNames ? pool : Array.from({ length: MARKS }, (_, index) => index)).map((item, index) => {
                const count = showNames ? pool.length : MARKS;
                const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
                if (!showNames) {
                  return (
                    <View
                      key={index}
                      style={{
                        position: 'absolute',
                        width: index === 0 ? 12 : 8,
                        height: index === 0 ? 12 : 8,
                        borderRadius: 6,
                        backgroundColor: index === 0 ? colors.orange : colors.accent,
                        left: SIZE / 2 + Math.cos(angle) * radius - 4,
                        top: SIZE / 2 + Math.sin(angle) * radius - 4,
                      }}
                    />
                  );
                }
                const recipe = item as Recipe;
                const labelWidth = Math.max(56, Math.min(88, 2 * radius * Math.sin(Math.PI / count) - 8));
                return (
                  <Text
                    key={recipe.id}
                    numberOfLines={2}
                    style={{
                      position: 'absolute',
                      width: labelWidth,
                      textAlign: 'center',
                      color: colors.text,
                      fontFamily: 'Figtree_700Bold',
                      fontSize: 12,
                      lineHeight: 15,
                      left: SIZE / 2 + Math.cos(angle) * radius - labelWidth / 2,
                      top: SIZE / 2 + Math.sin(angle) * radius - 14,
                    }}
                  >
                    {recipe.title}
                  </Text>
                );
              })}
            </Animated.View>
            <View pointerEvents="none" style={{ position: 'absolute', width: 84, height: 84, borderRadius: 42, backgroundColor: colors.accentFill, alignItems: 'center', justifyContent: 'center', padding: 6, left: SIZE / 2 - 42, top: SIZE / 2 - 42 }}>
              <Text numberOfLines={2} style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 14, lineHeight: 18, textAlign: 'center' }}>{needle ? query.trim() : 'All'}</Text>
            </View>
          </View>
        </View>
        <Button label={busy ? 'Spinning' : 'Spin'} loading={busy} accessibilityLabel={busy ? 'Spinning' : 'Spin'} onPress={turn} />
        {note ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{note}</Text> : null}
        {scopeLine ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{scopeLine}</Text> : null}
        {needle && !matchedCountries.length ? (
          <Button label={`Open ${query.trim()} in Recipes`} variant="secondary" onPress={() => router.push(`/explore?q=${encodeURIComponent(query.trim())}`)} />
        ) : null}
        {pick ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={pick.title}
            onPress={() => router.push(`/home/recipe/${pick.id}`)}
            style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 22, padding: 18, gap: 6 }}
          >
            <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold' }}>{cuisineOf(pick)}</Text>
            <Text style={{ color: colors.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 28, lineHeight: 34 }}>{pick.title}</Text>
            <Text style={{ color: colors.textMuted }}>{[cuisineOf(pick), pick.minutes ? `${pick.minutes} min` : ''].filter(Boolean).join(' · ')}</Text>
            <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Open recipe</Text>
          </Pressable>
        ) : null}
      </Status>
    </Page>
  );
}
