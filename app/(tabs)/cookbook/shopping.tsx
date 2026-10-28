import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { kitchen, ShopItem } from '@/lib/kitchen';
import { Field, Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

const STAPLES = new Set(['salt', 'water', 'oil', 'vegetable oil', 'olive oil', 'cooking oil', 'black pepper']);

export default function ShoppingScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [name, setName] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [food, setFood] = useState('');
  const [building, setBuilding] = useState(false);
  const [built, setBuilt] = useState('');
  const load = useCallback(() => kitchen.shop(), []);
  const { data, loading, reload } = useLoad(load);
  const items = data || [];

  async function fromMeal() {
    const asked = food.trim();
    if (!asked) return;
    setBuilding(true);
    setBuilt('');
    try {
      const found = await chefApi.search(asked);
      const place = cuisine.trim().toLowerCase();
      const words = asked.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2);
      const titled = (found.recipes || []).filter((recipe) => {
        const title = recipe.title.toLowerCase();
        return words.length ? words.every((word) => title.includes(word)) : title.includes(asked.toLowerCase());
      });
      const match = titled.find((recipe) => !place || recipe.cuisine.toLowerCase().includes(place));
      if (!match) {
        setBuilt(place ? `No ${asked} recipe is filed under ${cuisine.trim()}.` : `No recipe is filed under ${asked}.`);
        return;
      }
      const servings = Number(match.servings) || 0;
      const foods = (match.ingredients || []).filter((item) => item.name && !STAPLES.has(item.name.toLowerCase()));
      const seen = new Set(items.map((item) => item.name.toLowerCase()));
      const next: ShopItem[] = [...items];
      foods.forEach((item) => {
        if (seen.has(item.name.toLowerCase())) return;
        seen.add(item.name.toLowerCase());
        next.push({ id: `${Date.now()}-${item.name}`, name: item.name, amount: [item.amount, item.unit].filter(Boolean).join(' '), done: false });
      });
      await kitchen.saveShop(next);
      setBuilt(`${match.title}. Amounts stay as written${servings ? ` for ${servings}` : ''}. Salt, oil, and water are not added.`);
      setFood('');
      reload();
    } catch {
      setBuilt('That list could not be built. Try the food name again.');
    } finally {
      setBuilding(false);
    }
  }

  async function add() {
    const title = name.trim();
    if (!title) return;
    const next: ShopItem[] = [...items, { id: `${Date.now()}`, name: title, amount: '', done: false }];
    await kitchen.saveShop(next);
    setName('');
    reload();
  }

  async function toggle(id: string) {
    const next = items.map((item) => (item.id === id ? { ...item, done: !item.done } : item));
    await kitchen.saveShop(next);
    reload();
  }

  async function clearDone() {
    await kitchen.saveShop(items.filter((item) => !item.done));
    reload();
  }

  const sections = ['Produce', 'Meat and seafood', 'Grains', 'Dairy', 'Pantry'];
  function section(name: string) {
    const text = name.toLowerCase();
    if (/tomato|onion|pepper|spinach|garlic|lime|lemon|cucumber|olive|plantain|greens|bitter/.test(text)) return 'Produce';
    if (/chicken|pork|fish|shrimp|crayfish|beef|meat|egg/.test(text)) return 'Meat and seafood';
    if (/rice|bean|noodle|spaghetti|corn|flour|bread/.test(text)) return 'Grains';
    if (/milk|feta|cheese|yogurt|butter/.test(text) && !/peanut butter|almond butter/.test(text)) return 'Dairy';
    return 'Pantry';
  }

  return (
    <Page title="Shopping list" subtitle="Grouped by a food name. Prices are not on these items, so there is no cost total.">
      <Text style={{ color: colors.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 22 }}>From a meal</Text>
      <Text style={{ color: colors.textMuted, lineHeight: 21 }}>Name a cuisine and a food. Amounts stay as written on the recipe. Salt, oil, and water are not added.</Text>
      <Field label="Cuisine" value={cuisine} onChangeText={setCuisine} placeholder="Cameroon" suggest="cuisine" />
      <Field label="Food" value={food} onChangeText={setFood} placeholder="Eru" suggest="food" />
      <Button label="Add these foods" loading={building} disabled={!food.trim()} onPress={fromMeal} />
      {built ? <Text style={{ color: colors.text, lineHeight: 21 }}>{built}</Text> : null}
      <Field label="Add an item" value={name} onChangeText={setName} placeholder="Tomatoes" suggest="ingredient" />
      <Button label="Add" onPress={add} />
      <Status loading={loading} empty={!loading && items.length === 0 ? 'Your shopping list is empty.' : ''}>
        <Text style={{ color: colors.textMuted }}>{items.filter((item) => item.done).length}/{items.length} bought</Text>
        <View style={{ gap: 14 }}>
          {sections.map((name) => {
            const rows = items.filter((item) => section(item.name) === name);
            if (!rows.length) return null;
            return (
              <View key={name} style={{ gap: 8 }}>
                <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>{name}</Text>
                {rows.map((item) => (
                  <Pressable key={item.id} accessibilityRole="button" onPress={() => toggle(item.id)} style={{ minHeight: 44, justifyContent: 'center' }}>
                    <Text style={{ color: item.done ? colors.textMuted : colors.text, fontFamily: 'Figtree_500Medium', fontSize: 16, textDecorationLine: item.done ? 'line-through' : 'none' }}>
                      {item.done ? 'Bought' : 'Need'} · {item.name} {item.amount}
                    </Text>
                  </Pressable>
                ))}
              </View>
            );
          })}
        </View>
      </Status>
      {items.some((item) => item.done) ? <Button label="Add bought items to My Kitchen" onPress={() => router.push({ pathname: '/profile/pantry', params: { add: 'shop' } })} /> : null}
      {items.some((item) => item.done) ? <Button label="Clear bought items" variant="secondary" onPress={clearDone} /> : null}
    </Page>
  );
}
