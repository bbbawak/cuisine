import { pantryReadiness } from '../../../shared/pantry-match';
import { ReadinessBadge } from '@/kit/ReadinessBadge';
import { loadPublishedCatalog } from '@/lib/catalog';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, Text, TextInput, View } from 'react-native';
import { useDiscover } from '@/features/menu/PlaceSearch';
import { Choice, Page, Status, useLoad } from '@/features/menu/ui';
import { Button } from '@/kit/Button';
import { chefApi, Recipe, savedRecipes } from '@/lib/chefApi';
import { kitchen, PantryItem } from '@/lib/kitchen';
import { blockedReason, Life } from '@/lib/safety';
import { useTheme } from '@/theme/ThemeProvider';
import { cardTime } from '@/lib/time';

const SIZE = 280;
const MARKS = 12;

function cuisineOf(recipe: Recipe) {
  return (recipe.cuisine || '').trim() || 'Home cooking';
}

function cookable(recipe: Recipe) {
 return (recipe.ingredients||[]).some(item=>item.name?.trim()&&String(item.amount||'').trim())&&(recipe.steps||[]).some(step=>step.trim().length>=2);
}
function reviewOf(recipe:Recipe,pantry:PantryItem[]){return pantryReadiness(recipe,pantry,{assumeStaples:false,servings:recipe.servings});}
function missingOf(recipe:Recipe,pantry:PantryItem[]){return reviewOf(recipe,pantry).missing.map(item=>item.name);}
function shoppingDistance(recipe:Recipe,pantry:PantryItem[]){const review=reviewOf(recipe,pantry);return review.missing.length+review.unknown.length;}

export default function SpinScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const spin = useRef(new Animated.Value(0)).current;
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'comfort' | 'different' | 'world'>('world');
  const [meal, setMeal] = useState<'' | 'breakfast' | 'lunch' | 'dinner'>('');
  const [tastes, setTastes] = useState<string[]>([]);
  const [pantry, setPantry] = useState<PantryItem[]>([]);
  const [life, setLife] = useState<Life | null>(null);
  const [tasteQuery, setTasteQuery] = useState('');
  const places = useDiscover(query, '');
  const tastePlaces = useDiscover(tasteQuery, '');
  const [pick, setPick] = useState<Recipe | null>(null);
  const [scopeLine, setScopeLine] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [reduced, setReduced] = useState(false);
  const load = React.useCallback(async () => {
    const [catalog, saved] = await Promise.all([loadPublishedCatalog(), savedRecipes()]);
    const byId = new Map<string, Recipe>();
    for (const recipe of [...saved, ...(catalog.recipes || [])]) {
      if (recipe?.id) byId.set(recipe.id, recipe);
    }
    return { recipes: [...byId.values()] };
  }, []);
  const { data, error, loading, reload } = useLoad(load);
  const recipes = data?.recipes || [];
  useEffect(() => {
    kitchen.tastes().then((stored) => {
      setTastes(stored.cuisines);
      if (stored.cuisines.length) setMode('comfort');
    }).catch(() => undefined);
    kitchen.pantry().then((items) => setPantry(items)).catch(() => undefined);
    kitchen.life().then(setLife).catch(() => undefined);
  }, []);

  const countries = useMemo(() => {
    const names = new Set(recipes.map(cuisineOf));
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [recipes]);

  const needle = query.trim().toLowerCase();
  const liked = tastes.map((name) => name.toLowerCase());
  const ready = useMemo(() => recipes.filter((recipe) => cookable(recipe) && !blockedReason(recipe, life)), [recipes, life]);
  const matchedCountries = needle ? countries.filter((name) => name.toLowerCase().includes(needle)) : countries;
  const pool = useMemo(() => {
    const allowed = new Set(matchedCountries);
    const scoped = needle ? ready.filter((recipe) => allowed.has(cuisineOf(recipe))) : ready;
    const likedMatch = (recipe: Recipe) => {
      const name = cuisineOf(recipe).toLowerCase();
      return liked.some((taste) => name.includes(taste) || taste.includes(name));
    };
    const byMode = mode === 'comfort' && liked.length
      ? scoped.filter(likedMatch)
      : mode === 'different' && liked.length
        ? scoped.filter((recipe) => !likedMatch(recipe))
        : scoped;
    const cap = Number(life?.maxMinutes) || 0;
    const timed = cap ? byMode.filter((recipe) => recipe.minutes && recipe.minutes <= cap) : byMode;
    const forMeal = meal ? timed.filter((recipe) => (recipe.meals || []).includes(meal)) : timed;
    return forMeal.sort((a, b) => a.title.localeCompare(b.title));
  }, [ready, matchedCountries, needle, mode, liked, life?.maxMinutes, meal]);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => setReduced(false));
  }, []);

  function clearSpin() {
    setPick(null);
    setScopeLine('');
    setNote('');
  }

  async function turn() {
    let spinning = pool;
    let where = matchedCountries.length === countries.length
      ? `${pool.length} complete recipes`
      : `${pool.length} ${pool.length === 1 ? 'recipe' : 'recipes'} in this country`;
    if (needle && !matchedCountries.length) {
      setPick(null);
      setScopeLine('');
      setNote(`No complete recipe is saved for ${query.trim()}. The wheel does not invent one.`);
      return;
    }
    if (pool.length < 2) {
      const only = pool[0];
      setPick(only || null);
      setScopeLine('');
      setNote(only ? `${only.title} is the only complete recipe in this spin.` : 'This spin needs at least two complete recipes. A saved allergy or the cuisines you marked can leave a recipe out.');
      return;
    }
    const winner = Math.floor(Math.random() * spinning.length);
    const turns = 5 + Math.floor(Math.random() * 3);
    const landing = 360 * turns + Math.random() * 360;
    setPick(null);
    setScopeLine('');
    setNote('');
    setBusy(true);
    spin.setValue(0);
    Animated.timing(spin, {
      toValue: landing,
      duration: reduced ? 0 : 2400,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(() => {
      setPick(spinning[winner]);
      setScopeLine(`Chosen at random from ${where}.`);
      setBusy(false);
    });
  }

  const showNames = pool.length > 0 && pool.length <= 6;
  const radius = SIZE / 2 - 62;
  async function toggleTaste(name: string) {
    const next = tastes.some((item) => item.toLowerCase() === name.toLowerCase())
      ? tastes.filter((item) => item.toLowerCase() !== name.toLowerCase())
      : [...tastes, name];
    setTastes(next);
    const stored = await kitchen.tastes();
    await kitchen.saveTastes({ ...stored, cuisines: next });
    clearSpin();
  }

  function withoutIngredients() {
    if (!pick) return;
    const current = shoppingDistance(pick, pantry);
    const better = pool
      .filter((recipe) => recipe.id !== pick.id)
      .sort((a, b) => shoppingDistance(a, pantry) - shoppingDistance(b, pantry))[0];
    if (!better || shoppingDistance(better, pantry) >= current) {
      setNote('No other recipe in this spin is closer to My Kitchen.');
      return;
    }
    setPick(better);
    setScopeLine(`${better.title} is closer to My Kitchen than ${pick.title}.`);
  }

  async function openPick() {
    if (!pick) return;
    const cuisine = cuisineOf(pick);
    const stored = await kitchen.tastes();
    const opened = { ...stored.opened, [cuisine]: (stored.opened[cuisine] || 0) + 1 };
    let cuisines = stored.cuisines;
    if (opened[cuisine] >= 2 && !cuisines.some((item) => item.toLowerCase() === cuisine.toLowerCase())) {
      cuisines = [...cuisines, cuisine];
      setNote(`${cuisine} was added to cuisines you enjoy because you opened it more than once. You can remove it.`);
    }
    await kitchen.saveTastes({ cuisines, opened });
    setTastes(cuisines);
    router.push(`/home/recipe/${pick.id}`);
  }

  const slices = [colors.accentFill, colors.accentSoft, colors.orange, colors.surface, colors.accentFill, colors.goldSoft, colors.success, colors.surfaceSoft];
  const slice = 360 / slices.length;
  const wheelFace = `conic-gradient(${slices.map((color, index) => `${color} ${index * slice}deg ${(index + 1) * slice}deg`).join(', ')})`;

  return (
    <Page title="Spin to cook" subtitle="One spin picks a recipe idea. Check ingredients and quantities before cooking.">
      <Status loading={loading} error={error ? "Couldn't load recipes." : ''} onRetry={reload}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <View style={{ width: 0, height: 0, borderLeftWidth: 10, borderRightWidth: 10, borderTopWidth: 16, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: colors.orange }} />
          <View style={{ width: SIZE, height: SIZE }}>
            <Animated.View
              style={{
                width: SIZE,
                height: SIZE,
                borderRadius: SIZE / 2,
                backgroundColor: colors.surface,
                // @ts-expect-error web-only painted wedges
                backgroundImage: wheelFace,
                borderWidth: 8,
                borderColor: colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
                transform: [{ rotate: spin.interpolate({ inputRange: [0, 3600], outputRange: ['0deg', '3600deg'] }) }],
              }}
            >
              {(showNames ? pool : Array.from({ length: MARKS }, (_, index) => index)).map((item, index) => {
                const count = showNames ? pool.length : MARKS;
                const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
                if (!showNames) return null;
                const recipe = item as Recipe;
                const labelWidth = Math.max(56, Math.min(88, 2 * radius * Math.sin(Math.PI / count) - 8));
                return (
                  <Text
                    key={recipe.id}
                    numberOfLines={2}
                    style={{
                      position: 'absolute',
                      width: labelWidth,
                      textAlign: 'center',
                      color: colors.text,
                      fontFamily: 'Figtree_700Bold',
                      fontSize: 12,
                      lineHeight: 15,
                      left: SIZE / 2 + Math.cos(angle) * radius - labelWidth / 2,
                      top: SIZE / 2 + Math.sin(angle) * radius - 14,
                    }}
                  >
                    {recipe.title}
                  </Text>
                );
              })}
            </Animated.View>
            <View pointerEvents="none" style={{ position: 'absolute', width: 92, height: 92, borderRadius: 46, backgroundColor: colors.background, borderWidth: 6, borderColor: colors.surface, left: SIZE / 2 - 46, top: SIZE / 2 - 46 }} />
          </View>
        </View>
        <Button label={busy ? 'Spinning' : 'Spin'} loading={busy} accessibilityLabel={busy ? 'Spinning' : 'Spin'} onPress={turn} />
        {/* The settings that narrow the wheel are shown before spinning, with the count and a way to change them. */}
        {(() => {
          const limits = [...(life?.diets || []), life?.maxMinutes ? `${life.maxMinutes} minutes or less` : '', (life?.people || []).some((person) => (person.rules || []).length) ? 'household allergies and dislikes' : ''].filter(Boolean);
          return <View style={{ alignItems: 'center', gap: 4 }}>
            <Text style={{ color: pool.length < 2 ? colors.warning : colors.textMuted, textAlign: 'center', fontFamily: pool.length < 2 ? 'Figtree_600SemiBold' : 'Figtree_400Regular' }}>{pool.length === 0 ? 'No recipe fits right now' : pool.length === 1 ? '1 recipe fits · spinning picks it' : `${pool.length} recipes`}{limits.length ? ` · using ${limits.join(', ')}` : ''}</Text>
            {limits.length && pool.length < 2 ? <Pressable accessibilityRole="button" onPress={() => router.push('/profile/life')} style={{ minHeight: 40, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>Change food and lifestyle settings</Text></Pressable> : null}
          </View>;
        })()}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
          {([['', 'Any'], ['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner']] as const).map(([id, label]) => (
            <Choice key={label} label={label} selected={meal === id} onPress={() => { setMeal(id); clearSpin(); }} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
          <Choice label="Comfort" selected={mode === 'comfort'} onPress={() => { setMode('comfort'); clearSpin(); }} />
          <Choice label="Different" selected={mode === 'different'} onPress={() => { setMode('different'); clearSpin(); }} />
          <Choice label="World" selected={mode === 'world'} onPress={() => { setMode('world'); clearSpin(); }} />
        </View>
        <TextInput
          value={query}
          onChangeText={(value) => { setQuery(value); clearSpin(); }}
          placeholder="Any country"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Country, or leave blank for any country"
          style={{ color: colors.text, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 14, fontFamily: 'Figtree_500Medium', fontSize: 16, paddingHorizontal: 12, paddingVertical: 12 }}
        />
        {query.trim() ? places.countries.slice(0, 6).map((place) => (
          <Pressable key={place.code} accessibilityRole="button" accessibilityLabel={`${place.name}, country`} onPress={() => { setQuery(place.name); clearSpin(); }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 16 }}>{place.name}</Text>
          </Pressable>
        )) : null}
        {tastes.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            {tastes.map((name) => <Choice key={name} label={name} selected onPress={() => toggleTaste(name)} />)}
          </View>
        ) : null}
        <TextInput
          value={tasteQuery}
          onChangeText={setTasteQuery}
          placeholder="Add a cuisine you enjoy"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Add a cuisine you enjoy"
          style={{ color: colors.text, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 14, fontFamily: 'Figtree_500Medium', fontSize: 16, paddingHorizontal: 12, paddingVertical: 12 }}
        />
        {tasteQuery.trim() ? tastePlaces.countries.slice(0, 6).map((place) => (
          <Pressable key={place.code} accessibilityRole="button" accessibilityLabel={`Add ${place.name}`} onPress={() => { toggleTaste(place.name); setTasteQuery(''); }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 16 }}>{place.name}</Text>
          </Pressable>
        )) : null}
        {note ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{note}</Text> : null}
        {scopeLine ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{scopeLine}</Text> : null}
        {needle && !matchedCountries.length ? (
          <Button label={`Open ${query.trim()} in Recipes`} variant="secondary" onPress={() => router.push(`/explore?q=${encodeURIComponent(query.trim())}`)} />
        ) : null}
        {pick ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={pick.title}
            onPress={openPick}
            style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 22, padding: 18, gap: 6 }}
          >
            <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold' }}>{cuisineOf(pick)}</Text>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 28, lineHeight: 34 }}>{pick.title}</Text>
            <Text style={{ color: colors.textMuted }}>{[cuisineOf(pick), cardTime(pick)].filter(Boolean).join(' · ')}</Text>
            <ReadinessBadge review={reviewOf(pick,pantry)} />
            {[...reviewOf(pick,pantry).missing,...reviewOf(pick,pantry).unknown].slice(0,6).map(line=><Text key={line.name+line.unit} style={{color:colors.textMuted,lineHeight:22}}>{line.text}</Text>)}
            <Text style={{color:colors.textMuted,lineHeight:20}}>Checked for the recipe’s written servings. Staples are not assumed.</Text>
            <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Open recipe</Text>
          </Pressable>
        ) : null}
        {pick && !reviewOf(pick,pantry).ready ? <Button label="Find an option closer to my pantry" variant="secondary" onPress={withoutIngredients} /> : null}
      </Status>
    </Page>
  );
}
