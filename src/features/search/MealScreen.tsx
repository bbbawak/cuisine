import { cookHref } from '../../../shared/cook-flow';
import { mergeGroceries } from '../../../shared/grocery-merge';
import { mealPairing, combineIngredients, mealTiming } from '../../../shared/meal-pairing';
import { foodKey, pantryReadiness, parseQuantity } from '../../../shared/pantry-match';
import { fitsDiet } from '../../../shared/recipe-filters';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Button } from '@/kit/Button';
import { Icon } from '@/kit/Icon';
import { kitchen } from '@/lib/kitchen';
import { addToPlan, isoDay, mealOf, midnight, startOf, todayIn, type Meal, type Week } from '@/lib/plan';
import { requestJson } from '@/lib/http';
import { writePublicRecipe } from '@/lib/writeRecipe';
import { getApiUrl } from '@/utils/api';
import { Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

type MealRecipe = {
  id: string;
  title: string;
  description?: string;
  cuisine?: string;
  minutes?: number;
  prepMinutes?: number;
  cookMinutes?: number;
  servings?: number;
  difficulty?: string;
  source?: string;
  image?: string;
  imageSource?: string;
  imageCredit?: string;
  ingredients?: { name: string; amount?: string | number; unit?: string; optional?: boolean }[];
  steps?: string[];
};

type MealBody = {
  meal: {
    id: string;
    title: string;
    summary: string;
    dishes: { q: string; label: string; recipe: MealRecipe | null }[];
    ingredients: { key: string; name: string; amount: number | null; unit: string; from: string[] }[];
    timing: { together: number; oneAfterAnother: number };
  } | null;
};

function isStaple(name: string) {
  const key = foodKey(name);
  return key === 'salt' || key === 'water' || key === 'oil' || key.endsWith(' oil');
}

function amountText(amount: number | null, unit: string) {
  if (amount === null) return '';
  const text = String(Number(amount.toPrecision(4)));
  return [text, unit].filter(Boolean).join(' ');
}

function photoLabel(recipe: MealRecipe) {
  if (recipe.imageSource === 'generated' || recipe.source === 'generated') return 'AI image';
  return recipe.imageCredit || '';
}

export function MealScreen() {
  const { q = '' } = useLocalSearchParams<{ q?: string }>();
  const asked = String(q || '');
  const pairing = mealPairing(asked);
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 800;
  const [body, setBody] = useState<MealBody['meal']>(null);
  const [status, setStatus] = useState(pairing ? 'Loading both recipes.' : '');
  const [note, setNote] = useState('');
  const [checked, setChecked] = useState<string[]>([]);
  const [busy, setBusy] = useState('');
  const [servings, setServings] = useState(0);
  const [followUp, setFollowUp] = useState('');

  useEffect(() => {
    if (!pairing) return;
    let gone = false;
    setStatus('Loading both recipes.');
    requestJson<MealBody>(`${getApiUrl()}/api/meals?q=${encodeURIComponent(asked)}`, {}, 'The meal could not be loaded.', 20000)
      .then(async (found) => {
        if (gone || !found.meal) return;
        const missing = found.meal.dishes.filter((dish) => !dish.recipe);
        if (!missing.length) { setBody(found.meal); setServings(found.meal.dishes.find((dish) => dish.recipe?.servings)?.recipe?.servings || 4); setStatus(''); return; }
        const dishes = [...found.meal.dishes];
        for (const dish of missing) {
          if (gone) return;
          setStatus(`Writing ${dish.label}. This usually takes under a minute.`);
          const written = await writePublicRecipe(dish.q, { servings: 4 });
          const loaded = await requestJson<{ recipe: MealRecipe }>(`${getApiUrl()}/api/recipes/${written.id}`, {}, 'The recipe could not be opened.', 20000);
          const index = dishes.findIndex((item) => item.q === dish.q);
          if (index >= 0) dishes[index] = { ...dishes[index], recipe: loaded.recipe };
          if (!gone) setBody({ ...found.meal, dishes });
        }
        if (!gone) { setServings(dishes.find((dish) => dish.recipe?.servings)?.recipe?.servings || 4); setStatus(''); }
      })
      .catch((error) => { if (!gone) setStatus(error instanceof Error ? error.message : 'The meal could not be loaded.'); });
    return () => { gone = true; };
  }, [asked]);

  if (!pairing) {
    return <Page title="Meal"><Text style={{ color: colors.textMuted, fontSize: 16, lineHeight: 24 }}>Type two dishes, such as soup and grilled cheese.</Text></Page>;
  }

  const written = (body?.dishes || []).map((dish) => dish.recipe).filter((recipe): recipe is MealRecipe => Boolean(recipe));
  const target = servings || written[0]?.servings || 4;
  const recipes = written.map((recipe) => {
    const base = Number(recipe.servings) || target;
    const factor = base > 0 ? target / base : 1;
    return { ...recipe, servings: target, ingredients: (recipe.ingredients || []).map((item) => ({ ...item, amount: Number.isFinite(parseQuantity(item.amount)) ? parseQuantity(item.amount) * factor : item.amount })) };
  });
  const ingredients = combineIngredients(recipes);
  const timing = mealTiming(written);
  const ink = { color: colors.text, fontFamily: 'Figtree_700Bold' as const };
  const muted = { color: colors.textMuted, fontFamily: 'Figtree_400Regular' as const, fontSize: 15, lineHeight: 23 };

  const shop = async () => {
    if (busy) return;
    setBusy('shop');
    try {
      const pantry = await kitchen.pantry();
      const wanted = pantry.length ? recipes.flatMap((recipe) => pantryReadiness({...recipe,ingredients:(recipe.ingredients||[]).map(item=>({...item,amount:String(item.amount??''),unit:item.unit||''})),servings:recipe.servings||2}, pantry, { servings: target, assumeStaples: false }).missing.filter((line) => line.amount && line.amount > 0 && !isStaple(line.name))) : ingredients.filter((item) => item.amount && item.amount > 0 && !isStaple(item.name));
      const additions = wanted.map((item) => ({ id: `meal:${body?.id}:${foodKey(item.name)}:${item.unit || ''}`, name: item.name, amount: item.amount, unit: item.unit || '' }));
      const result = mergeGroceries(await kitchen.shop(), additions);
      if (result.added.length || result.increased.length) await kitchen.saveShop(result.items);
      const assumed = ingredients.filter((item) => isStaple(item.name)).map((item) => item.name);
      setNote(`${result.added.length || result.increased.length ? 'Grocery list updated.' : 'No new items added.'}${pantry.length ? ' Checked against the saved pantry.' : ' Pantry is not set up, so this is the recipe list.'}${assumed.length ? ` Left off the list: ${[...new Set(assumed)].join(', ')}.` : ''}`.trim());
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'The grocery list was not changed.');
    } finally { setBusy(''); }
  };

  const plan = async () => {
    if (busy || !recipes.length) return;
    setBusy('plan');
    try {
      const week = (await kitchen.mealPlan()) as Week | null;
      const currentWeek: Week = week || {};
      const index = todayIn(startOf(currentWeek.start ? currentWeek : { start: isoDay(midnight()) }));
      const slots: Meal[] = ['dinner', 'lunch'];
      const taken = new Set((currentWeek.days || []).filter((day) => day.day === index + 1).map((day) => mealOf(day)));
      const lines: string[] = [];
      for (const recipe of recipes) {
        const slot = slots.find((meal) => !taken.has(meal));
        if (!slot) { lines.push(`${recipe.title} was not added. Today’s lunch and dinner already have recipes.`); continue; }
        await addToPlan(recipe as never, index, slot);
        taken.add(slot);
        lines.push(`${recipe.title} is on today’s ${slot}.`);
      }
      setNote(lines.join(' '));
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'The meal plan was not changed.');
    } finally { setBusy(''); }
  };

  const rewriteDiet = async (diet: 'vegan' | 'vegetarian') => {
    if (!pairing || busy) return;
    setBusy('rewrite');
    setStatus(`Writing ${diet} drafts. The recipes already saved stay available.`);
    try {
      const dishes = pairing.dishes.map((dish) => ({ ...dish, recipe: body?.dishes.find((item) => item.q === dish.q)?.recipe || null }));
      for (const dish of dishes) {
        const written = await writePublicRecipe(dish.q, { diet, servings: target });
        const loaded = await requestJson<{ recipe: MealRecipe }>(`${getApiUrl()}/api/recipes/${written.id}`, {}, 'The recipe could not be opened.', 70000);
        dish.recipe = loaded.recipe;
      }
      setBody({ id: pairing.id, title: pairing.title, summary: pairing.summary, dishes, ingredients: [], timing });
      setNote(`${diet === 'vegan' ? 'Vegan' : 'Vegetarian'} drafts are showing. They are AI-assisted and have not been kitchen-tested.`);
      setStatus('');
    } catch (error) {
      setStatus('');
      setNote(error instanceof Error ? error.message : 'The drafts were not written.');
    } finally { setBusy(''); }
  };

  const applyFollowUp = (text: string) => {
    const lower = text.toLowerCase();
    const people = lower.match(/\b(\d{1,2})\s*(?:people|servings?)\b/) || lower.match(/\b(?:serve|for)\s+(\d{1,2})\b/);
    if (people) { const count = Math.min(12, Math.max(1, Number(people[1]))); setServings(count); setNote(`Amounts are scaled for ${count} servings.`); }
    if (/20\s*min/.test(lower) && timing.together > 20) setNote(`Together these take about ${timing.together} minutes. Shortening the steps would not make them a 20 minute meal.`);
    if (/\bvegan\b/.test(lower)) { void rewriteDiet('vegan'); return; }
    if (/\bvegetarian\b/.test(lower) && written.some((recipe) => !fitsDiet(recipe, 'vegetarian'))) { void rewriteDiet('vegetarian'); return; }
    if (/missing|grocery/.test(lower)) void shop();
  };

  return <Page title={body?.title || pairing.title} subtitle={pairing.summary}>
    <View style={{ gap: 22, paddingBottom: 40 }}>
      {status ? <Text accessibilityLiveRegion="polite" style={muted}>{status}</Text> : null}
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16 }}>
        {(body?.dishes || pairing.dishes.map((dish) => ({ ...dish, recipe: null }))).map((dish) => {
          const recipe = dish.recipe;
          return <View key={dish.q} style={{ flex: 1, gap: 10, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
            {recipe?.image ? <Image source={{ uri: recipe.image.startsWith('/media/') ? `${getApiUrl()}${recipe.image}` : recipe.image }} accessibilityLabel={recipe.title} style={{ width: '100%', height: 190, borderRadius: 14 }} /> : <View style={{ height: 140, borderRadius: 14, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center', gap: 6 }}><Icon name="utensils" color={colors.textMuted} /><Text style={muted}>No photograph on file</Text></View>}
            {recipe?.image && photoLabel(recipe) ? <Text style={{ ...muted, fontSize: 12 }}>{photoLabel(recipe)}</Text> : null}
            <Text accessibilityRole="header" style={{ ...ink, fontSize: 22 }}>{recipe?.title || dish.label}</Text>
            {recipe ? <Text style={muted}>{recipe.description}</Text> : <Text style={muted}>This recipe is not in the catalog yet.</Text>}
            {recipe ? <Text style={{ ...muted, fontSize: 13 }}>{[recipe.cuisine, recipe.difficulty, recipe.prepMinutes ? `${recipe.prepMinutes} min prep` : '', recipe.cookMinutes ? `${recipe.cookMinutes} min cook` : '', recipe.minutes ? `${recipe.minutes} min total` : '', `Serves ${target}`, fitsDiet(recipe, 'vegetarian') ? 'Vegetarian' : '', recipe.source === 'generated' ? 'AI-assisted · Not kitchen-tested' : 'Not kitchen-tested'].filter(Boolean).join(' · ')}</Text> : null}
            {recipe ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
              <Pressable accessibilityRole="button" onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Open recipe</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => router.push(cookHref(recipe.id) as never)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Start cooking</Text></Pressable>
            </View> : null}
          </View>;
        })}
      </View>
      {recipes.length > 1 ? <View style={{ gap: 8 }}>
        <Text accessibilityRole="header" style={{ ...ink, fontSize: 20 }}>Cooking them together</Text>
        <Text style={muted}>If you make the shorter recipe while the longer one cooks, plan about {timing.together} minutes. One after the other is about {timing.oneAfterAnother} minutes. The recipes keep their own steps.</Text>
      </View> : null}
      {ingredients.length ? <View style={{ gap: 8 }}>
        <Text accessibilityRole="header" style={{ ...ink, fontSize: 20 }}>Ingredients for both</Text>
        <Text style={muted}>{checked.length} of {ingredients.length} checked</Text>
        {ingredients.map((item) => {
          const on = checked.includes(item.key);
          return <Pressable key={item.key} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setChecked((current) => on ? current.filter((key) => key !== item.key) : [...current, item.key])} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accent : 'transparent' }} />
            <Text style={{ color: colors.text, fontSize: 16, flex: 1 }}>{item.name}{amountText(item.amount, item.unit) ? `  ${amountText(item.amount, item.unit)}` : ''}</Text>
            <Text style={{ ...muted, fontSize: 12 }}>{item.from.join(', ')}</Text>
          </Pressable>;
        })}
      </View> : null}
      {recipes.length ? <View style={{ gap: 10 }}>
        <Text style={muted}>Servings · {target}. Amounts scale from the written recipes. The steps still describe the original method.</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Fewer servings" onPress={() => setServings((value) => Math.max(1, (value || target) - 1))} style={{ minHeight: 44, minWidth: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}><Text style={ink}>−</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="More servings" onPress={() => setServings((value) => Math.min(12, (value || target) + 1))} style={{ minHeight: 44, minWidth: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}><Text style={ink}>+</Text></Pressable>
        </View>
        <TextInput accessibilityLabel="Ask a follow-up about this meal" value={followUp} onChangeText={setFollowUp} onSubmitEditing={() => applyFollowUp(followUp)} placeholder="Serve 4, or add what is missing" placeholderTextColor={colors.textMuted} returnKeyType="send" style={{ minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, color: colors.text, backgroundColor: colors.surface }} />
        <Button label={busy === 'shop' ? 'Adding…' : 'Add missing ingredients to grocery list'} loading={busy === 'shop'} onPress={shop} />
        <Button label={busy === 'plan' ? 'Adding…' : 'Add both to today'} variant="secondary" loading={busy === 'plan'} onPress={plan} />
        <Button label="Ask Cuisine" variant="secondary" onPress={() => router.push({ pathname: '/home/ask', params: { q: followUp ? `${pairing.title}. ${followUp}` : pairing.title } })} />
      </View> : null}
      {note ? <Text accessibilityLiveRegion="polite" style={{ color: colors.text, fontFamily: 'Figtree_500Medium' }}>{note}</Text> : null}
    </View>
  </Page>;
}
