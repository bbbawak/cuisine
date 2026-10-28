import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { MenuRow, Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function FolderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const router = useRouter();
  const load = React.useCallback(() => chefApi.folderRecipes(String(id)), [id]);
  const { data, error, loading, reload } = useLoad(load);
  const recipes = data?.recipes || [];
  return (
    <Page title="Folder">
      <Status loading={loading} error={error ? "Couldn't load recipes." : ''} empty={!loading && !error && recipes.length === 0 ? 'This folder is empty.' : ''} onRetry={reload}>
        <View style={{ gap: 10 }}>
          {recipes.map((recipe) => (
            <MenuRow key={recipe.id} title={recipe.title} body={recipe.description} onPress={() => router.push(`/cookbook/edit/${recipe.id}`)} />
          ))}
        </View>
      </Status>
      <Button label="Add a recipe" onPress={() => router.push({ pathname: '/cookbook/add-recipe', params: { folder: id } })} />
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13 }}>Recipes in this folder stay on this device.</Text>
    </Page>
  );
}
