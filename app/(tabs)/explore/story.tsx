import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi, Recipe } from '@/lib/chefApi';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function StoryScreen() {
  const { colors } = useTheme();
  const [posted, setPosted] = useState('');
  const load = React.useCallback(() => chefApi.recipes(), []);
  const { data, error, loading, reload } = useLoad(load);

  async function post(recipe: Recipe) {
    try {
      await chefApi.like(recipe.id);
      setPosted(`Posted ${recipe.title}.`);
    } catch {
      setPosted("Couldn't save that.");
    }
  }

  return (
    <Page title="Story" subtitle="Share a dish you cooked.">
      <Status loading={loading} error={error ? "Couldn't load recipes." : ''} onRetry={reload}>
        <View style={{ gap: 10 }}>
          {(data?.recipes || []).slice(0, 6).map((recipe) => (
            <View key={recipe.id} style={{ gap: 8 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>{recipe.title}</Text>
              <Button label="Post" variant="secondary" onPress={() => post(recipe)} />
            </View>
          ))}
        </View>
      </Status>
      {posted ? <Text style={{ color: colors.success, fontFamily: 'Figtree_500Medium' }}>{posted}</Text> : null}
    </Page>
  );
}
