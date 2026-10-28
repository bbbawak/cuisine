import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi, PlanDay, PlanFood, PlanProtein } from '@/lib/chefApi';
import { kitchen } from '@/lib/kitchen';
import { Choice, Field, Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

const DAYS = ['3', '5', '7'];

type Heard = {
  lang: string;
  start: () => void;
  onresult: ((event: { results: { 0?: { 0?: { transcript?: string } } } }) => void) | null;
  onerror: (() => void) | null;
};
const STAPLES = new Set(['salt', 'water', 'oil', 'vegetable oil', 'olive oil', 'cooking oil', 'black pepper']);

type Week = { days?: PlanDay[]; bench?: PlanDay[]; note?: string; preferences?: string; goals?: string; dayCount?: string; savedAt?: string };

function stem(word: string) {
  if (word.endsWith('oes') && word.length > 4) return word.slice(0, -2);
  if (word.endsWith('s') && word.length > 3) return word.slice(0, -1);
  return word;
}

function words(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((word) => word.length > 2);
}

function inKitchen(name: string, pantry: string[]) {
  const wanted = words(name).map(stem);
  if (!wanted.length) return false;
  return pantry.some((food) => {
    const have = words(food).map(stem);
    return wanted.every((word) => have.includes(word)) || have.every((word) => wanted.includes(word));
  });
}

function missingFoods(plan: PlanDay[], pantry: string[]) {
  const rows = new Map<string, PlanFood>();
  plan.forEach((day) => {
    (day.ingredients || []).forEach((item) => {
      if (STAPLES.has(item.name.toLowerCase()) || inKitchen(item.name, pantry)) return;
      const key = `${item.name.toLowerCase()}|${item.unit}`;
      const current = rows.get(key);
      const amount = Number(item.amount);
      if (current && Number.isFinite(amount) && Number.isFinite(Number(current.amount)) && current.unit === item.unit) {
        rows.set(key, { ...current, amount: String(Math.round((Number(current.amount) + amount) * 10) / 10) });
      } else if (!current) rows.set(key, item);
    });
  });
  return [...rows.values()];
}

export default function MealPlanScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [meal, setMeal] = useState('');
  const [hearing, setHearing] = useState(false);
  const [days, setDays] = useState('5');
  const [plan, setPlan] = useState<PlanDay[]>([]);
  const [, setBench] = useState<PlanDay[]>([]);
  const [pantry, setPantry] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);
  const [maxMinutes, setMaxMinutes] = useState(0);
  const [protein, setProtein] = useState<PlanProtein | null>(null);
  const [excluded, setExcluded] = useState<{ title: string; reason: string }[]>([]);
  const [history, setHistory] = useState<Week[]>([]);

  React.useEffect(() => {
    kitchen.mealPlan().then((stored) => {
      const body = stored as { days?: PlanDay[]; bench?: PlanDay[]; note?: string; preferences?: string; goals?: string; dayCount?: string } | null;
      if (!body?.days?.length) return;
      setPlan(body.days);
      setBench(body.bench || []);
      setNote(body.note || '');
      if (body.preferences) setMeal(body.preferences);
      if (body.dayCount) setDays(body.dayCount);
    }).catch(() => undefined);
    kitchen.pantry().then((items) => setPantry(items.map((item) => item.name))).catch(() => undefined);
    kitchen.planHistory().then((rows) => setHistory(rows as Week[])).catch(() => undefined);
    kitchen.life().then((life) => {
      if (life.maxMinutes) setMaxMinutes(life.maxMinutes);
    }).catch(() => undefined);
  }, []);

  async function archive(current: Week | null) {
    if (!current?.days?.length) return;
    const previous = await kitchen.planHistory();
    const next = [{ ...current, savedAt: new Date().toISOString() }, ...previous].slice(0, 6);
    await kitchen.savePlanHistory(next);
    setHistory(next as Week[]);
  }

  async function generate() {
    setBusy(true);
    setError('');
    setSaved('');
    try {
      const current = await kitchen.mealPlan();
      await archive(current as Week | null);
      const notes = await kitchen.notes();
      const life = await kitchen.life();
      const result = await chefApi.mealPlan({ goals: '', days, preferences: meal, notes, life, maxMinutes });
      const next = result.days || [];
      const extra = result.bench || [];
      setPlan(next);
      setBench(extra);
      setNote(result.note || '');
      setProtein(result.protein || null);
      setExcluded(result.excluded || []);
      if (!next.length) setError('No dinners with an ingredient list matched that plan.');
      else await kitchen.saveMealPlan({ days: next, bench: extra, note: result.note || '', preferences: meal, goals: '', dayCount: days });
    } catch {
      setError('The meal plan did not come back. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function clearWeek() {
    const current = await kitchen.mealPlan();
    await archive(current as Week | null);
    setPlan([]);
    setBench([]);
    setNote('');
    setMeal('');
    setSaved('This week is clear.');
    await kitchen.saveMealPlan({ days: [], bench: [], note: '', preferences: '', goals: '', dayCount: days });
  }

  function restore(item: Week) {
    setPlan(item.days || []);
    setBench(item.bench || []);
    setNote(item.note || '');
    setMeal(item.preferences || '');
    if (item.dayCount) setDays(item.dayCount);
    kitchen.saveMealPlan(item).catch(() => undefined);
  }

  async function shop() {
    const foods = missingFoods(plan, pantry);
    if (!foods.length) {
      setSaved('My Kitchen already covers this plan. Oil, salt, and water are assumed.');
      return;
    }
    const current = await kitchen.shop();
    const seen = new Set(current.map((item) => item.name.toLowerCase()));
    const added = foods.filter((item) => !seen.has(item.name.toLowerCase())).map((item) => ({
      id: `${Date.now()}-${item.name}`,
      name: item.name,
      amount: [item.amount, item.unit].filter(Boolean).join(' '),
      done: false,
    }));
    await kitchen.saveShop([...current, ...added]);
    setSaved(added.length ? `Added ${added.length} missing ${added.length === 1 ? 'item' : 'items'} to the shopping list.` : 'Those missing items are already on the shopping list.');
  }

  function speak() {
    if (Platform.OS !== 'web') {
      setError('Voice typing is available in the browser.');
      return;
    }
    const recognition = window as unknown as { SpeechRecognition?: new () => Heard; webkitSpeechRecognition?: new () => Heard };
    const Ctor = recognition.SpeechRecognition || recognition.webkitSpeechRecognition;
    if (!Ctor) {
      setError('This browser cannot hear you. Type the meal instead.');
      return;
    }
    const heard = new Ctor();
    heard.lang = 'en-US';
    heard.onresult = (event) => {
      const said = event.results[0]?.[0]?.transcript || '';
      setHearing(false);
      if (said) setMeal(said);
    };
    heard.onerror = () => {
      setHearing(false);
      setError('The microphone did not catch that. Type the meal instead.');
    };
    setHearing(true);
    setError('');
    heard.start();
  }

  return (
    <Page title="Meal plan" subtitle="Name a meal from anywhere. That dinner comes first.">
      <Field label="Meal" value={meal} onChangeText={setMeal} placeholder="Kati Kati, ramen, jollof" suggest="food" />
      <Button label={hearing ? 'Listening…' : 'Speak the meal'} variant="secondary" disabled={hearing || busy} onPress={speak} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {DAYS.map((item) => (
          <Choice key={item} label={`${item} days`} selected={days === item} onPress={() => setDays(item)} />
        ))}
      </View>
      <Button label="Plan the week" loading={busy} onPress={generate} />
      {error ? <Text style={{ color: colors.error }}>{error}</Text> : null}
      {plan[0] && meal.trim() ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{plan[0].title} is first. The other days are different.</Text> : null}
      {protein?.note ? <Text style={{ color: colors.text, lineHeight: 20 }}>{protein.note}</Text> : null}
      {excluded.length ? <Text style={{ color: colors.warning, lineHeight: 20 }}>{excluded.slice(0, 4).map((item) => `${item.title}: ${item.reason}`).join(' ')}</Text> : null}
      {plan.map((item) => {
        const missing = (item.ingredients || []).filter((food) => !STAPLES.has(food.name.toLowerCase()) && !inKitchen(food.name, pantry));
        const have = (item.ingredients || []).filter((food) => inKitchen(food.name, pantry));
        return (
          <Pressable key={`${item.day}-${item.id}`} accessibilityRole="button" accessibilityLabel={`Day ${item.day}, ${item.title}`} onPress={() => item.id && router.push(`/home/recipe/${item.id}`)} style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 14, gap: 4 }}>
            <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold' }}>Day {item.day}</Text>
            <Text style={{ color: colors.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 22, lineHeight: 28 }}>{item.title}</Text>
            <Text style={{ color: colors.textMuted }}>{[item.cuisine, item.minutes ? `${item.minutes} min` : ''].filter(Boolean).join(' · ')}</Text>
            <Text style={{ color: colors.text, lineHeight: 20 }}>Missing {missing.length}{have.length ? ` · In your kitchen: ${have.map((food) => food.name).join(', ')}` : ''}</Text>
          </Pressable>
        );
      })}
      {plan.length ? <Button label="Add missing items to the shopping list" variant="secondary" onPress={shop} /> : null}
      {plan.length ? <Button label="Clear this week" variant="secondary" onPress={clearWeek} /> : null}
      {history.length ? <Text style={{ color: colors.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 22 }}>Earlier weeks</Text> : null}
      {history.map((item) => {
        const title = item.preferences || item.days?.[0]?.title || 'A week';
        const when = item.savedAt ? new Date(item.savedAt).toLocaleDateString() : '';
        return (
          <Pressable key={item.savedAt || title} accessibilityRole="button" accessibilityLabel={`Open ${title}`} onPress={() => restore(item)} style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 14 }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>{title}</Text>
            <Text style={{ color: colors.textMuted }}>{[when, item.days?.length ? `${item.days.length} dinners` : ''].filter(Boolean).join(' · ')}</Text>
          </Pressable>
        );
      })}
      {saved ? <Text style={{ color: colors.accent, lineHeight: 20 }}>{saved}</Text> : null}
    </Page>
  );
}
