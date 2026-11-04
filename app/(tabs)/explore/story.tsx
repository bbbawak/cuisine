import { ResultPager, useResultPage } from '@/kit/ResultPager';
import { searchCatalog } from '../../../shared/catalog-search';
import { loadPublishedCatalog } from '@/lib/catalog';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi, Recipe } from '@/lib/chefApi';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { RecipeLookup } from '@/features/search/RecipeLookup';
import { useTheme } from '@/theme/ThemeProvider';

export default function StoryScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const load = React.useCallback(() => loadPublishedCatalog(), []);
  const { data, error, loading, reload } = useLoad(load);
  const [query, setQuery] = useState('');
  const recipes = searchCatalog(data?.recipes || [], { q: query }).recipes;
  const page = useResultPage(recipes, 12, query);

  // Opens the community composer with this exact recipe linked; nothing is posted until you press Post.
  function post(recipe: Recipe) {
    router.push(`/challenges/feed?compose=post&recipe=${recipe.id}`);
  }

  return (
    <Page title="Story" subtitle="Share a dish you cooked.">
      <TextInput accessibilityLabel="Search recipes to share" value={query} onChangeText={setQuery} placeholder="Find a published recipe to share" placeholderTextColor={colors.textMuted} style={{ minHeight: 50, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.line, color: colors.text, backgroundColor: colors.surface }} />
      <Status loading={loading} error={error ? "Couldn't load recipes." : ''} onRetry={reload}>
        <View style={{ gap: 10 }}>
          {page.items.map((recipe) => (
            <View key={recipe.id} style={{ gap: 8 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>{recipe.title}</Text>
              <Button label="Share" variant="secondary" onPress={() => post(recipe)} />
            </View>
          ))}
        </View>
        {!recipes.length ? <Text style={{ color: colors.textMuted }}>No published recipes match this search. Try another dish, cuisine, or creator.</Text> : null}
        <ResultPager page={page} label="recipes to share" />
      </Status>
    </Page>
  );
}
