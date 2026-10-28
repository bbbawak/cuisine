import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi, ingredientGap, Recipe } from '@/lib/chefApi';
import { kitchen } from '@/lib/kitchen';
import { deduct, proposals } from '@/lib/pantry';
import { tipsFor } from '@/features/menu/tips';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export function RecipeScreen() {
  const { id, have: haveParam } = useLocalSearchParams<{ id: string; have?: string }>();
  const have = haveParam ? String(haveParam).split(',').filter(Boolean) : [];
  const { colors } = useTheme();
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState('');
  const [listed, setListed] = useState(false);
  const load = React.useCallback(() => chefApi.recipe(String(id)), [id]);
  const { data, error, loading, reload } = useLoad(load);

  React.useEffect(() => {
    kitchen.saved().then((ids) => setSaved(ids.includes(String(id))));
  }, [id]);

  async function toggleSave(recipe: Recipe) {
    const ids = await kitchen.saved();
    const next = ids.includes(recipe.id) ? ids.filter((item) => item !== recipe.id) : [...ids, recipe.id];
    await kitchen.saveSaved(next);
    setSaved(next.includes(recipe.id));
    setNote(next.includes(recipe.id) ? 'Saved.' : 'Removed from saved.');
  }

  async function shop(recipe: Recipe) {
    const gapNow = have.length ? ingredientGap(recipe, have) : null;
    const wanted = gapNow
      ? recipe.ingredients.filter((item) => gapNow.missing.some((name) => name.toLowerCase() === item.name.toLowerCase()))
      : recipe.ingredients;
    if (!wanted.length) {
      setListed(false);
      setNote('You can cook this now.');
      return;
    }
    const current = await kitchen.shop();
    const extras = wanted
      .filter((item) => !current.some((row) => row.name.toLowerCase() === item.name.toLowerCase()))
      .map((item) => ({ id: `${recipe.id}-${item.name}`, name: item.name, amount: [item.amount, item.unit].filter(Boolean).join(' '), done: false }));
    const names = wanted.map((item) => item.name).join(', ');
    if (!extras.length) {
      setListed(true);
      setNote(`Already on your list: ${names}.`);
      return;
    }
    await kitchen.saveShop([...current, ...extras]);
    setListed(true);
    setNote(`Added ${extras.map((item) => item.name).join(', ')}.`);
  }

  async function offerPhoto(imageId: string) {
    if (Platform.OS !== 'web') {
      setNote('A photo can be added from the browser.');
      return;
    }
    const file = await new Promise<File | null>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/jpeg,image/png,image/webp';
      input.onchange = () => resolve(input.files?.[0] || null);
      input.click();
    });
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 4 * 1024 * 1024) {
      setNote('Choose a JPEG, PNG, or WebP photo under 4 MB.');
      return;
    }
    try {
      const image = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('read'));
        reader.readAsDataURL(file);
      });
      await chefApi.reviewImage(imageId, 'offer', image);
      setNote('Your photo is waiting for review. Cooks do not see it yet.');
    } catch {
      setNote('The photo could not be sent.');
    }
  }

  const recipe = data?.recipe;
  const gap = recipe && have.length ? ingredientGap(recipe, have) : null;
  const baseServings = recipe?.servings || 1;
  const [servings, setServings] = useState(baseServings);
  React.useEffect(() => {
    if (recipe?.servings) setServings(recipe.servings);
  }, [recipe?.id, recipe?.servings]);
  const portion = (servings || baseServings) / baseServings;
  const actions = recipe
    ? [
        { label: saved ? 'Saved' : 'Save', icon: saved ? 'bookmark' : 'bookmark-outline', onPress: () => toggleSave(recipe) },
        { label: 'Cook', icon: 'flame', onPress: () => router.push(have.length ? `/cook/${recipe.id}?have=${encodeURIComponent(have.join(','))}` : `/cook/${recipe.id}`), primary: true },
        { label: 'Together', icon: 'people-outline', onPress: () => router.push(`/studio/host?recipe=${recipe.id}`) },
        { label: 'Nutrition', icon: 'nutrition-outline', onPress: () => router.push(`/explore/nutrition/${recipe.id}`) },
        { label: gap && !gap.ready ? 'Buy' : 'Shop', icon: 'cart-outline', onPress: () => shop(recipe) },
      ]
    : [];

  return (
    <Page title={recipe?.title || 'Recipe'}>
      <Status loading={loading} error={error ? "Couldn't load recipes." : ''} onRetry={reload}>
        {recipe ? (
          <View style={{ gap: 14 }}>
            {recipe.image ? <Image source={{ uri: recipe.image }} style={styles.hero} /> : (
              <View style={[styles.hero, styles.heroEmpty, { backgroundColor: colors.accentSoft, gap: 8 }]}>
                <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>No photo yet</Text>
                {recipe.imageId ? <Pressable accessibilityRole="button" accessibilityLabel="Be the first to add a real photo" onPress={() => offerPhoto(recipe.imageId || '')}><Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Be the first to add a real photo</Text></Pressable> : null}
              </View>
            )}
            <Text style={[styles.meta, { color: colors.textMuted }]}>
              {recipe.imageLabel || 'No photograph is on file. A generated picture is not shown as a real photo.'}
              {recipe.imageCredit ? ` · ${recipe.imageCredit}` : ''}
            </Text>
            {recipe.family === 'variation' ? (
              <Text style={[styles.meta, { color: colors.accent }]}>
                {`Variation${recipe.variation && recipe.variation !== 'simplified' ? ` · ${recipe.variation}` : ''}${recipe.dish ? ` of ${recipe.dish}` : ''}`}
              </Text>
            ) : recipe.family === 'recipe' && recipe.dish ? (
              <Text style={[styles.meta, { color: colors.accent }]}>{`${recipe.cuisine || 'One'} way to cook ${recipe.dish}`}</Text>
            ) : recipe.family === 'dish' ? (
              <Text style={[styles.meta, { color: colors.accent }]}>The dish</Text>
            ) : null}
            <Text style={[styles.body, { color: colors.textMuted }]}>{recipe.description}</Text>
            <Text style={[styles.meta, { color: colors.textMuted }]}>
              {[recipe.cuisine, recipe.minutes ? `${recipe.minutes} min` : '', recipe.difficulty, recipe.servings ? `Serves ${recipe.servings}` : ''].filter(Boolean).join(' · ')}
            </Text>
            {recipe.nutrition ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {[
                  ['Calories', recipe.nutrition.calories],
                  ['Protein', `${recipe.nutrition.protein} g`],
                  ['Carbs', `${recipe.nutrition.carbs} g`],
                  ['Fat', `${recipe.nutrition.fat} g`],
                ].map(([label, value]) => (
                  <View key={label} style={[styles.stat, { flex: 1, backgroundColor: colors.surface, borderColor: colors.line }]}>
                    <Text style={[styles.meta, { color: colors.textMuted }]}>{label}</Text>
                    <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 16 }}>{value}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            {gap ? (
              <View style={[styles.need, { backgroundColor: gap.ready ? colors.successSoft : colors.accentSoft }]}>
                <Text style={{ color: gap.ready ? colors.success : colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>
                  {gap.ready ? 'You can cook this now.' : `Still need ${gap.missing.join(', ')}`}
                </Text>
                {gap.pantry.length ? <Text style={[styles.meta, { color: colors.textMuted }]}>Use {gap.pantry.join(', ')} from the pantry.</Text> : null}
                {!gap.ready ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Add missing ingredients to your shopping list" onPress={() => shop(recipe)} hitSlop={8}>
                    <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Add the missing items</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            <View style={styles.actions}>
              {actions.map((action) => (
                <Pressable key={action.label} accessibilityRole="button" accessibilityLabel={action.label === 'Buy' ? 'Add missing ingredients' : action.label} onPress={action.onPress} style={styles.action}>
                  <View style={[styles.actionIcon, { backgroundColor: action.primary ? colors.accentFill : colors.surface, borderColor: action.primary ? colors.accentFill : colors.line }]}>
                    <Ionicons name={action.icon as keyof typeof Ionicons.glyphMap} size={22} color={action.primary || action.icon === 'heart' ? (action.primary ? colors.onAccent : colors.accent) : colors.text} />
                  </View>
                  <Text style={[styles.actionLabel, { color: colors.textMuted }]}>{action.label}</Text>
                </Pressable>
              ))}
            </View>
            {note ? <Text style={[styles.meta, { color: colors.success }]}>{note}</Text> : null}
            {listed ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Open shopping list" onPress={() => router.push('/cookbook/shopping')} hitSlop={8}>
                <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Open shopping list</Text>
              </Pressable>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <Text style={[styles.section, { color: colors.text, marginTop: 0 }]}>Ingredients</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Pressable accessibilityRole="button" accessibilityLabel="Fewer servings" onPress={() => setServings((value) => Math.max(1, (value || baseServings) - 1))} hitSlop={8}>
                  <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 20 }}>−</Text>
                </Pressable>
                <Text style={[styles.meta, { color: colors.text }]}>Serves {servings || baseServings}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="More servings" onPress={() => setServings((value) => (value || baseServings) + 1)} hitSlop={8}>
                  <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 20 }}>+</Text>
                </Pressable>
              </View>
            </View>
            <View style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              {recipe.ingredients?.map((item, index) => {
                const needed = gap?.missing.some((name) => name.toLowerCase() === item.name.toLowerCase());
                const basic = gap?.pantry.some((name) => name.toLowerCase() === item.name.toLowerCase());
                const amount = [scaleAmount(item.amount, portion), item.unit].filter(Boolean).join(' ');
                const mark = needed ? 'Need' : basic ? 'Pantry' : '';
                return (
                  <View key={`${item.name}-${index}`} style={[styles.ingredient, index > 0 ? { borderTopColor: colors.line, borderTopWidth: 1 } : null, needed ? { backgroundColor: colors.accentSoft } : null]}>
                    <Text style={[styles.body, { color: colors.text, flex: 1 }]}>{item.name}</Text>
                    <Text style={[styles.meta, { color: needed ? colors.accent : colors.textMuted }]}>{[amount, mark].filter(Boolean).join(' · ')}</Text>
                  </View>
                );
              })}
            </View>
            <Text style={[styles.section, { color: colors.text }]}>Steps</Text>
            {recipe.steps?.map((step, index) => (
              <View key={step} style={[styles.step, { backgroundColor: colors.surface, borderColor: colors.line }]}>
                <View style={[styles.stepNo, { backgroundColor: colors.accentFill }]}>
                  <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>{index + 1}</Text>
                </View>
                <Text style={[styles.body, { color: colors.text, flex: 1 }]}>{step}</Text>
              </View>
            ))}
            <Text style={[styles.section, { color: colors.text }]}>Cooking tips</Text>
            {tipsFor(recipe).map((tip) => (
              <View key={tip.title} style={{ backgroundColor: colors.accentSoft, borderRadius: 18, padding: 16, gap: 6 }}>
                <Text style={{ color: colors.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 20 }}>{tip.title}</Text>
                <Text style={{ color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 }}>{tip.body}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </Status>
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { width: '100%', aspectRatio: 16 / 9, borderRadius: 22 },
  heroEmpty: { alignItems: 'center', justifyContent: 'center' },
  body: { fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 22 },
  meta: { fontFamily: 'Figtree_600SemiBold', fontSize: 13 },
  section: { fontFamily: 'Fraunces_600SemiBold', fontSize: 22, marginTop: 8 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  action: { flex: 1, alignItems: 'center', gap: 6 },
  actionIcon: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontFamily: 'Figtree_600SemiBold', fontSize: 11, textAlign: 'center' },
  need: { borderRadius: 18, padding: 14, gap: 4 },
  stat: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 4 },
  list: { borderWidth: 1, borderRadius: 22, overflow: 'hidden' },
  ingredient: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderWidth: 1, borderRadius: 18, padding: 14 },
  stepNo: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
});

function scaleAmount(amount: string, factor: number) {
  if (!amount || factor === 1) return amount;
  return amount.replace(/^(\d+(?:\.\d+)?)/, (_, raw: string) => {
    const next = Math.round(Number(raw) * factor * 100) / 100;
    return String(next);
  });
}

function minutesIn(text: string) {
  const match = text.match(/(\d+)\s*(?:min|mins|minute|minutes)\b/i);
  return match ? Number(match[1]) : null;
}

function clock(seconds: number) {
  const mins = Math.floor(seconds / 60);
  return `${mins}:${String(seconds % 60).padStart(2, '0')}`;
}

export function CookScreen() {
  const { id, have: haveParam } = useLocalSearchParams<{ id: string; have?: string }>();
  const have = haveParam ? String(haveParam).split(',').filter(Boolean) : [];
  const { colors } = useTheme();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [note, setNote] = useState('');
  const [uses, setUses] = useState<{ name: string; quantity: string; unit: string; checked: boolean }[] | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [restored, setRestored] = useState(false);
  const finished = React.useRef(false);
  const cookKey = React.useRef('');
  const savingCook = React.useRef(false);
  const load = React.useCallback(() => chefApi.recipe(String(id)), [id]);
  const { data, error, loading, reload } = useLoad(load);
  const steps = data?.recipe.steps || [];
  const current = steps[step];
  const gap = data?.recipe && have.length ? ingredientGap(data.recipe, have) : null;
  const minutes = current ? minutesIn(current) : null;

  React.useEffect(() => {
    const recipe = data?.recipe;
    if (!recipe) return;
    let live = true;
    kitchen.cook().then((saved) => {
      if (!live) return;
      if (saved && saved.recipeId === recipe.id) {
        const last = Math.max(0, (recipe.steps?.length || 1) - 1);
        setStep(Math.min(saved.step, last));
      }
      setRestored(true);
    });
    return () => {
      live = false;
    };
  }, [data?.recipe]);

  React.useEffect(() => {
    const recipe = data?.recipe;
    if (!recipe || !restored || finished.current) return;
    kitchen.saveCook({ recipeId: recipe.id, title: recipe.title, step });
  }, [step, restored, data?.recipe]);

  React.useEffect(() => {
    if (left === null || left <= 0) return;
    const timer = setTimeout(() => setLeft((value) => (value === null ? null : value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [left]);

  function go(next: number) {
    setLeft(null);
    if (next >= steps.length) {
      finished.current = true;
      kitchen.saveCook(null);
      const recipe = data?.recipe;
      if (!recipe) {
        setNote('This cook is finished.');
        return;
      }
      if (cookKey.current) return;
      cookKey.current = `cook:${recipe.id}:${Date.now()}`;
      kitchen.pantry().then((stock) => {
        const rows = proposals(recipe, stock);
        if (rows.length) setUses(rows);
        else setNote('This cook is finished.');
      });
      return;
    }
    setStep(next);
  }

  async function addMissing() {
    const recipe = data?.recipe;
    if (!recipe || !gap || gap.ready) return;
    const currentList = await kitchen.shop();
    const wanted = recipe.ingredients.filter((item) => gap.missing.some((name) => name.toLowerCase() === item.name.toLowerCase()));
    const extras = wanted
      .filter((item) => !currentList.some((row) => row.name.toLowerCase() === item.name.toLowerCase()))
      .map((item) => ({ id: `${recipe.id}-${item.name}`, name: item.name, amount: [item.amount, item.unit].filter(Boolean).join(' '), done: false }));
    if (extras.length) await kitchen.saveShop([...currentList, ...extras]);
    setNote(extras.length ? `Added ${extras.map((item) => item.name).join(', ')}.` : `Already on your list: ${wanted.map((item) => item.name).join(', ')}.`);
  }

  return (
    <Page title={data?.recipe.title || 'Cooking'} subtitle={steps.length ? `Step ${step + 1} of ${steps.length}` : undefined}>
      <Status loading={loading} error={error ? "Couldn't load recipes." : ''} onRetry={reload}>
        {gap && !gap.ready ? (
          <View style={[styles.need, { backgroundColor: colors.accentSoft }]}>
            <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Before you start, you still need {gap.missing.join(', ')}.</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Add missing ingredients to your shopping list" onPress={addMissing} hitSlop={8}>
              <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Add the missing items</Text>
            </Pressable>
            {note ? <Text style={[styles.meta, { color: colors.success }]}>{note}</Text> : null}
            {note ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Open shopping list" onPress={() => router.push('/cookbook/shopping')} hitSlop={8}>
                <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Open shopping list</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {current ? (
          <View style={[styles.step, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Text style={{ fontFamily: 'Figtree_600SemiBold', fontSize: 20, lineHeight: 28, color: colors.text, flex: 1 }}>{current}</Text>
          </View>
        ) : null}
        {minutes && left === null ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Start a ${minutes} minute timer`} onPress={() => setLeft(minutes * 60)} hitSlop={8}>
            <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>Start a {minutes} minute timer</Text>
          </Pressable>
        ) : null}
        {left !== null ? (
          <Text style={{ color: left === 0 ? colors.accent : colors.text, fontFamily: 'Figtree_700Bold', fontSize: 28 }}>{left === 0 ? 'Time is up.' : clock(left)}</Text>
        ) : null}
        {uses ? (
          <View style={[styles.need, { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1 }]}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>Did you use these amounts?</Text>
            <Text style={[styles.meta, { color: colors.textMuted }]}>These are the amounts written in the recipe. Nothing is removed until you confirm.</Text>
            {uses.map((row, index) => (
              <Pressable key={`${row.name}-${index}`} accessibilityRole="checkbox" accessibilityState={{ checked: row.checked }} onPress={() => setUses((current) => current?.map((item, place) => place === index ? { ...item, checked: !item.checked } : item) || null)}>
                <Text style={{ color: colors.text, fontFamily: 'Figtree_500Medium', fontSize: 16 }}>{row.checked ? 'Use' : 'Skip'} · {row.quantity} {row.unit} {row.name}</Text>
              </Pressable>
            ))}
            <Button label="Update My Kitchen" onPress={async () => {
              if (savingCook.current) return;
              savingCook.current = true;
              const stock = await kitchen.pantry();
              const result = deduct(stock, (uses || []).filter((row) => row.checked));
              const saved = await kitchen.commitPantry(result.items, `Cooked ${data?.recipe.title || 'a recipe'}`, cookKey.current);
              savingCook.current = false;
              cookKey.current = '';
              setUses(null);
              setNote(saved ? (result.notes.join(' ') || 'My Kitchen was updated. You can undo that on My Kitchen.') : 'This cook was already taken out of My Kitchen.');
            }} />
          </View>
        ) : null}
        {note && !(gap && !gap.ready) ? <Text style={[styles.meta, { color: colors.success }]}>{note}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Button label="Back" variant="secondary" disabled={step === 0} onPress={() => go(Math.max(0, step - 1))} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label={step >= steps.length - 1 ? 'Done' : 'Next'} disabled={!steps.length} onPress={() => go(step + 1)} />
          </View>
        </View>
      </Status>
    </Page>
  );
}

export function NutritionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const load = React.useCallback(() => chefApi.recipe(String(id)), [id]);
  const { data, error, loading, reload } = useLoad(load);
  const food = data?.recipe.nutrition;
  const rows = food
    ? [
        ['Calories', `${food.calories}`],
        ['Protein', `${food.protein} g`],
        ['Carbs', `${food.carbs} g`],
        ['Fat', `${food.fat} g`],
      ]
    : [];
  return (
    <Page title="Nutrition" subtitle={data?.recipe.title}>
      <Status loading={loading} error={error ? "Couldn't load recipes." : ''} onRetry={reload}>
        {rows.map(([label, value]) => (
          <View key={label} style={[styles.stat, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Text style={[styles.body, { color: colors.textMuted }]}>{label}</Text>
            <Text style={[styles.section, { color: colors.text }]}>{value}</Text>
          </View>
        ))}
        <Text style={[styles.meta, { color: colors.textMuted }]}>Per serving.</Text>
      </Status>
    </Page>
  );
}
