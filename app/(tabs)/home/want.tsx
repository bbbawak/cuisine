import { loadPublishedCatalog } from '@/lib/catalog';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi, Recipe } from '@/lib/chefApi';
import { kitchen } from '@/lib/kitchen';
import { blockedReason } from '@/lib/safety';
import { Field, Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

const STAPLES = new Set(['salt', 'water', 'oil', 'vegetable oil', 'olive oil', 'cooking oil', 'black pepper']);

function matches(recipe: Recipe, sentence: string) {
  const text = sentence.toLowerCase();
  const title = recipe.title.toLowerCase();
  if (text.includes(title)) return true;
  const words = title.split(/[^a-z0-9]+/).filter((word) => word.length > 3);
  return words.length > 0 && words.every((word) => text.includes(word));
}

export default function WantScreen() {
  const { colors } = useTheme();
  const [sentence, setSentence] = useState('');
  const [lines, setLines] = useState<{ name: string; amount: string }[]>([]);
  const [missed, setMissed] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);

  async function build() {
    setBusy(true);
    setSaved('');
    setMissed('');
    try {
      const [catalog, life, pantry] = await Promise.all([loadPublishedCatalog(), kitchen.life(), kitchen.pantry()]);
      const have = pantry.map((item) => item.name.toLowerCase());
      const found = catalog.recipes.filter((recipe) => matches(recipe, sentence) && !blockedReason(recipe, life));
      const blocked = catalog.recipes.filter((recipe) => matches(recipe, sentence) && blockedReason(recipe, life));
      if (!found.length) {
        setLines([]);
        setMissed(blocked.length ? blocked.map((recipe) => blockedReason(recipe, life)).join(' ') : 'No saved recipe title matched that sentence.');
        return;
      }
      const rows = new Map<string, { name: string; amount: string }>();
      found.forEach((recipe) => {
        recipe.ingredients.forEach((item) => {
          const name = item.name.trim();
          if (!name || STAPLES.has(name.toLowerCase()) || have.some((food) => food.includes(name.toLowerCase()) || name.toLowerCase().includes(food))) return;
          if (!rows.has(name.toLowerCase())) rows.set(name.toLowerCase(), { name, amount: [item.amount, item.unit].filter(Boolean).join(' ') });
        });
      });
      setLines([...rows.values()]);
      setMissed(`Using ${found.map((recipe) => recipe.title).join(', ')}. Amounts stay as written on the recipe. Servings are not resized. ${blocked.length ? blocked.map((recipe) => blockedReason(recipe, life)).join(' ') : ''}`);
    } catch {
      setMissed('The grocery list did not come back. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function shop() {
    const current = await kitchen.shop();
    const seen = new Set(current.map((item) => item.name.toLowerCase()));
    const added = lines.filter((item) => !seen.has(item.name.toLowerCase())).map((item) => ({
      id: `${Date.now()}-${item.name}`,
      name: item.name,
      amount: item.amount,
      done: false,
    }));
    await kitchen.saveShop([...current, ...added]);
    setSaved(added.length ? `Added ${added.length} items. Prices are not on these foods.` : 'Those items are already on the shopping list.');
  }

  return (
    <Page title="I know what I want" subtitle="Name the dishes. The list uses recipes that already list their ingredients, then leaves out what is in My Kitchen.">
      <Field label="What do you want to eat?" value={sentence} onChangeText={setSentence} placeholder="Describe a dish, ingredient, or cuisine" suggest="food" fill="word" />
      <Button label="Build the grocery list" loading={busy} onPress={build} />
      {missed ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{missed}</Text> : null}
      {lines.map((item) => (
        <View key={item.name} style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 14 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>{item.name}</Text>
          {item.amount ? <Text style={{ color: colors.textMuted }}>{item.amount}</Text> : null}
        </View>
      ))}
      {lines.length ? <Button label="Add these to the shopping list" variant="secondary" onPress={shop} /> : null}
      {saved ? <Text style={{ color: colors.accent, lineHeight: 20 }}>{saved}</Text> : null}
    </Page>
  );
}
