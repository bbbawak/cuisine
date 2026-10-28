import React, { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { Choice, Page, RecipeGrid } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

const FRUIT = ['Banana', 'Mango', 'Spinach', 'Peanut butter', 'Yogurt'];

export default function SmoothieScreen() {
  const { colors } = useTheme();
  const [picked, setPicked] = useState<string[]>(['Banana', 'Mango']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [recipes, setRecipes] = useState<Awaited<ReturnType<typeof chefApi.byIngredients>>['recipes']>([]);

  function toggle(name: string) {
    setPicked((current) => (current.includes(name) ? current.filter((item) => item !== name) : [...current, name]));
  }

  async function blend() {
    setBusy(true);
    setError('');
    try {
      const result = await chefApi.byIngredients(picked.length ? picked : ['Banana']);
      setRecipes(result.recipes);
    } catch {
      setError("Couldn't generate recipes.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Smoothie studio" subtitle="Pick a few ingredients and blend a recipe.">
      {FRUIT.map((item) => (
        <Choice key={item} label={item} selected={picked.includes(item)} onPress={() => toggle(item)} />
      ))}
      <Button label="Blend" loading={busy} onPress={blend} />
      {error ? <Text style={{ color: colors.error }}>{error}</Text> : null}
      <RecipeGrid recipes={recipes} base="/home/recipe" />
    </Page>
  );
}
