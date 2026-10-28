import React, { useCallback } from 'react';
import { chefApi, Recipe } from '@/lib/chefApi';
import { kitchen } from '@/lib/kitchen';
import { Page, RecipeGrid, Status, useLoad } from '@/features/menu/ui';

export default function SavedScreen() {
  const load = useCallback(async () => {
    const [ids, catalog, local] = await Promise.all([kitchen.saved(), chefApi.recipes(), chefApi.localRecipes()]);
    const byId = new Map<string, Recipe>();
    [...local, ...catalog.recipes].forEach((recipe) => byId.set(recipe.id, recipe));
    return ids.map((id) => byId.get(id)).filter((recipe): recipe is Recipe => Boolean(recipe));
  }, []);
  const { data, error, loading, reload } = useLoad(load);
  const recipes = data || [];
  return (
    <Page title="Saved" subtitle="Recipes you kept on this device.">
      <Status loading={loading} error={error ? "Couldn't load saved recipes." : ''} empty={!loading && !error && recipes.length === 0 ? 'No saved recipes yet. Open a recipe and tap Save.' : ''} onRetry={reload}>
        <RecipeGrid recipes={recipes} base="/home/recipe" />
      </Status>
    </Page>
  );
}
