import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi, PlanDay } from '@/lib/chefApi';
import { kitchen } from '@/lib/kitchen';
import { Choice, Field, Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function CelebrationScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [occasion, setOccasion] = useState('');
  const [place, setPlace] = useState('');
  const [guests, setGuests] = useState('8');
  const [saved, setSaved] = useState('');
  const [dishes, setDishes] = useState<PlanDay[]>([]);
  const [note, setNote] = useState('');
  const [countdown, setCountdown] = useState<{ when: string; text: string }[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function plan() {
    setBusy(true);
    setError('');
    try {
      const life = await kitchen.life();
      const result = await chefApi.celebrate({ occasion, guests, life, maxMinutes: life.maxMinutes });
      setDishes(result.dishes || []);
      setNote(result.note || '');
      setCountdown(result.countdown || []);
      if (!result.dishes?.length) setError('No recipes with an ingredient list fit this celebration.');
    } catch {
      setError('The celebration plan did not come back. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Plan an occasion" subtitle="Name the celebration yourself. The menu uses recipes that list their ingredients, and it follows the allergies saved in Food and lifestyle.">
      <Field label="Occasion" value={occasion} onChangeText={setOccasion} placeholder="A birthday, Eid, Christmas, or your own words" suggest="any" options={['Birthday', 'Christmas', 'Diwali', 'Easter', 'Eid', 'Family gathering', 'Hanukkah', 'Lunar New Year', 'New Year', 'Thanksgiving', 'Wedding']} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {['Christmas', 'Thanksgiving', 'Eid', 'Diwali', 'Lunar New Year', 'Hanukkah', 'Easter', 'New Year', 'Birthday', 'Wedding', 'Family gathering'].map((name) => (
          <Choice key={name} label={name} selected={occasion === name} onPress={() => setOccasion(name)} />
        ))}
      </View>
      <Field label="Where are you celebrating?" value={place} onChangeText={setPlace} placeholder="A city or a family kitchen. This does not choose a tradition." />
      <Field label="Guests" value={guests} onChangeText={setGuests} placeholder="8" />
      <Button label="Plan the menu" loading={busy} onPress={plan} />
      {error ? <Text style={{ color: colors.error, lineHeight: 20 }}>{error}</Text> : null}
      {place && note ? <Text style={{ color: colors.text, lineHeight: 20 }}>You named {place}. The dishes stay the recipes that list their ingredients.</Text> : null}
      {note ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{note}</Text> : null}
      {dishes.map((dish) => (
        <Pressable key={dish.id} accessibilityRole="button" accessibilityLabel={dish.title} onPress={() => dish.id && router.push(`/home/recipe/${dish.id}`)} style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 14, gap: 4 }}>
          <Text style={{ color: colors.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 22, lineHeight: 28 }}>{dish.title}</Text>
          <Text style={{ color: colors.textMuted }}>{[dish.cuisine, dish.minutes ? `${dish.minutes} min total` : ''].filter(Boolean).join(' · ')}</Text>
          {dish.check ? <Text style={{ color: colors.warning, lineHeight: 20 }}>{dish.check}</Text> : null}
        </Pressable>
      ))}
      {countdown.map((item) => (
        <View key={item.when} style={{ gap: 4 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>{item.when}</Text>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{item.text}</Text>
        </View>
      ))}
      {dishes.length ? <Button label="Add missing ingredients to the shopping list" variant="secondary" onPress={async () => {
        const pantry = await kitchen.pantry();
        const have = pantry.map((item) => item.name.toLowerCase());
        const current = await kitchen.shop();
        const seen = new Set(current.map((item) => item.name.toLowerCase()));
        const staples = new Set(['salt', 'water', 'oil', 'vegetable oil', 'olive oil', 'cooking oil', 'black pepper']);
        const foods = dishes.flatMap((dish) => dish.ingredients || []).filter((item) => item.name && !staples.has(item.name.toLowerCase()) && !have.some((food) => food.includes(item.name.toLowerCase())) && !seen.has(item.name.toLowerCase()));
        const unique = [...new Map(foods.map((item) => [item.name.toLowerCase(), item])).values()];
        await kitchen.saveShop([...current, ...unique.map((item) => ({ id: `${Date.now()}-${item.name}`, name: item.name, amount: [item.amount, item.unit].filter(Boolean).join(' '), done: false }))]);
        setSaved(unique.length ? `Added ${unique.length} items. Amounts stay as written. Prices are not on these recipes.` : 'Those ingredients are already in My Kitchen or on the list.');
      }} /> : null}
      {saved ? <Text style={{ color: colors.accent, lineHeight: 20 }}>{saved}</Text> : null}
      {dishes.length ? <Button label="Cook one of these together" variant="secondary" onPress={() => router.push('/challenges')} /> : null}
    </Page>
  );
}
