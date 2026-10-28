import { useRouter } from 'expo-router';
import React, { useCallback } from 'react';
import { chefApi, Recipe } from '@/lib/chefApi';
import { CookSession, kitchen } from '@/lib/kitchen';
import { Button } from '@/kit/Button';
import { MenuRow, Page, Status, useLoad } from '@/features/menu/ui';

export default function StartCookScreen() {
  const router = useRouter();
  const load = useCallback(async () => {
    const [session, ids] = await Promise.all([kitchen.cook(), kitchen.saved()]);
    const recipes = (
      await Promise.all(ids.slice(0, 8).map((id) => chefApi.recipe(id).then((result) => result.recipe).catch(() => null)))
    ).filter((recipe): recipe is Recipe => Boolean(recipe));
    return { session, recipes };
  }, []);
  const { data, loading, reload } = useLoad(load);
  const session: CookSession | null = data?.session || null;
  const recipes = data?.recipes || [];

  return (
    <Page title="Cook" subtitle="Continue a meal, or start from what you have.">
      <Status loading={loading} empty="" onRetry={reload}>
        {session ? (
          <Button
            label={`Continue ${session.title}`}
            onPress={() => router.push(`/cook/${session.recipeId}`)}
          />
        ) : null}
        <Button label="Cook with what you have" variant={session ? 'secondary' : 'primary'} onPress={() => router.push('/home/ingredients')} />
        <Button label="Find a recipe" variant="secondary" onPress={() => router.push('/explore')} />
        {recipes.map((recipe) => (
          <MenuRow key={recipe.id} title={recipe.title} body={recipe.minutes ? `${recipe.minutes} min` : 'Saved recipe'} onPress={() => router.push(`/cook/${recipe.id}`)} />
        ))}
      </Status>
    </Page>
  );
}
