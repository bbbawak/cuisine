import { loadPublishedCatalog } from '@/lib/catalog';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { Text } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { Page, RecipeGrid, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function AuthorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const router = useRouter();
  const load = React.useCallback(() => loadPublishedCatalog(), []);
  const { data, error, loading, reload } = useLoad(load);
  const name = String(id || 'Cook');
  const recipes = useMemo(() => (data?.recipes || []).filter((recipe) => recipe.author === name), [data, name]);

  return (
    <Page title={name} subtitle="Recipes from this cook">
      <Text style={{ color: colors.textMuted, lineHeight: 20 }}>This is the name on the recipe. Follow them from Community when they have an account. A public profile follows right away. A private profile sends a request.</Text>
      <Button label="Find this cook" variant="secondary" onPress={() => router.push(`/challenges?chef=${encodeURIComponent(name)}`)} />
      <Status loading={loading} error={error ? "Couldn't load recipes." : ''} empty={!loading && recipes.length === 0 ? 'No recipes yet.' : ''} onRetry={reload}>
        <RecipeGrid recipes={recipes} />
      </Status>
    </Page>
  );
}
