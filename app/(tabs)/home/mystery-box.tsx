import React, { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { Field, Page, RecipeGrid } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function MysteryBoxScreen() {
  const { colors } = useTheme();
  const [ingredients, setIngredients] = useState('rice, tomato, onion');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [recipes, setRecipes] = useState<Awaited<ReturnType<typeof chefApi.byIngredients>>['recipes']>([]);

  async function generate() {
    const list = ingredients.split(',').map((item) => item.trim()).filter(Boolean);
    if (!list.length) return;
    setBusy(true);
    setError('');
    try {
      const result = await chefApi.byIngredients(list);
      setRecipes(result.recipes);
    } catch {
      setError("Couldn't generate recipes.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Mystery box" subtitle="Type what you already have.">
      <Field label="Ingredients, separated by commas" value={ingredients} onChangeText={setIngredients} />
      <Button label="Generate" loading={busy} onPress={generate} />
      {error ? <Text style={{ color: colors.error }}>{error}</Text> : null}
      <RecipeGrid recipes={recipes} base="/home/recipe" />
    </Page>
  );
}
