import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { chefApi, Recipe, savedRecipes } from '@/lib/chefApi';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

const SAME: Record<string, string[]> = {
  beginner: ['easy', 'beginner'],
  easy: ['easy', 'beginner'],
  intermediate: ['medium', 'intermediate'],
  medium: ['medium', 'intermediate'],
  advanced: ['hard', 'advanced', 'expert'],
  expert: ['hard', 'advanced', 'expert'],
  hard: ['hard', 'advanced', 'expert'],
};

function matches(recipe: Recipe, needle: string) {
  if (!needle) return true;
  const blob = `${recipe.title} ${recipe.cuisine} ${recipe.difficulty} ${recipe.description || ''} ${(recipe.tags || []).join(' ')}`.toLowerCase();
  return needle.split(/\s+/).filter(Boolean).every((word) => {
    const names = SAME[word] || [word];
    return names.some((name) => blob.includes(name));
  });
}

export default function GlobalKitchenScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const load = React.useCallback(async () => {
    const [catalog, saved] = await Promise.all([chefApi.recipes(), savedRecipes()]);
    const recipes = new Map<string, Recipe>();
    [...saved, ...catalog.recipes].forEach((recipe) => {
      if (recipe?.id) recipes.set(recipe.id, recipe);
    });
    return { recipes: [...recipes.values()] };
  }, []);
  const { data, error, loading, reload } = useLoad(load);
  const recipes = data?.recipes || [];
  const needle = query.trim().toLowerCase();
  const shown = recipes
    .filter((item) => matches(item, needle))
    .sort((a, b) => a.cuisine.localeCompare(b.cuisine) || a.title.localeCompare(b.title));

  return (
    <Page title="Global Kitchen" subtitle="Any cuisine. Any dish. Any difficulty.">
      <Status loading={loading} error={error ? "Couldn't load recipes." : ''} onRetry={reload}>
        <View style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 14, gap: 8 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16, lineHeight: 22 }}>What you can do here</Text>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 }}>
            Type a cuisine, a dish, or a difficulty. The rows below are recipes already saved. A food that is not here yet opens in Recipes, and it can be cooked together after that.
          </Text>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 }}>
            You start a session and send the code. The camera stays off. Nothing is recorded. Hosted classes, paid lessons, and government ID checks are not available yet.
          </Text>
        </View>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Any cuisine, dish, or difficulty"
          placeholderTextColor={colors.textMuted}
          style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, fontFamily: 'Figtree_500Medium', fontSize: 18, paddingVertical: 8 }}
        />
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>
          {needle ? `${shown.length} ${shown.length === 1 ? 'recipe matches' : 'recipes match'} ${query.trim()}` : `${recipes.length} recipes saved. Search is open to any cuisine.`}
        </Text>
        <View style={{ gap: 10 }}>
          {shown.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`Cook ${item.title} together`}
              onPress={() => router.push(`/live/${item.id}`)}
              style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 14, gap: 4 }}
            >
              <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>{item.title}</Text>
              <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15 }}>
                {[item.cuisine, item.difficulty, item.minutes ? `${item.minutes} min` : ''].filter(Boolean).join(' · ')}
              </Text>
              <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>Cook this together</Text>
            </Pressable>
          ))}
          {needle && !shown.length ? (
            <View style={{ gap: 10 }}>
              <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 22 }}>
                {query.trim()} is not in the saved recipes yet. Recipes can open it.
              </Text>
              <Pressable accessibilityRole="button" onPress={() => router.push(`/explore?q=${encodeURIComponent(query.trim())}`)} style={{ backgroundColor: colors.accentFill, borderRadius: 16, paddingVertical: 12, alignItems: 'center' }}>
                <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>Open {query.trim()} in Recipes</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Status>
    </Page>
  );
}
