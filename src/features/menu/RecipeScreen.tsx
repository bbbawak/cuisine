import { useAuth } from '@/lib/supabase';
import { recordWeekRecipeView } from '@/lib/weekVoice';
import {foodSafetyGuidance} from '../../../shared/food-safety-guidance';
import { dishDescription, genericOrigin, sourceName } from '../../../shared/culinary-copy';
import { recipeNutrition } from '../../../shared/recipe-nutrition';
import { CookTimer, timerSeconds, pauseTimer, resumeTimer, extendTimer, startCookTimer } from '../../../shared/cook-timer';
import { stepCues } from '../../../shared/cook-cues';
import { askTimerNotifications, notifyTimerFinished, previewTimerSound, setTimerSoundEnabled, timerSoundEnabled } from '@/lib/timer-alert';
import { amountLabel, displayQuantity } from '../../../shared/quantity-display';
import { stepIngredients } from '../../../shared/step-uses';
import { techniquesInStep, techniqueSentence } from '../../../shared/techniques';
import { scaleStepText } from '../../../shared/step-text';
import { readStep } from '../../../shared/step-guide';
import { pantryCheck, pantryReadiness, parseQuantity, recipeForServings, sameFood } from '../../../shared/pantry-match';
import { mealExperience } from '../../../shared/recipe-quality';
import { publicationState, recipeDetailNote, recipeSourceLine } from '../../../shared/recipe-provenance';
import { classifications } from '../../../shared/catalog-model';
import { openChloeMode } from '@/features/assistant/openAssistant';
import { ShowChef } from '@/features/voice/ShowChef';
import { useCookCompanion, restoreCompanion, emptyCompanion } from '@/features/voice/useCookCompanion';
import { HandsFree } from '@/features/voice/HandsFree';
import { useWakeLock } from '@/lib/wakeLock';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { discoveryEvent } from '@/lib/discovery';
import { completedPlan, CookPlan, parseCookPlan } from '../../../shared/cook-flow';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { playSoft } from '@/kit/click';
import { Rise } from '@/kit/Motion';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { Button } from '@/kit/Button';
import { Icon, IconName } from '@/kit/Icon';
import { ActionButton } from '@/kit/Premium';
import { Sheet, SheetRow } from '@/kit/Sheet';
import { chefApi, ingredientGap, Recipe } from '@/lib/chefApi';
import { studioYou } from '@/lib/studio';
import { useFocusEffect } from '@react-navigation/native';
import { kitchen, PantryItem } from '@/lib/kitchen';
import { chefMemory } from '@/lib/chefMemory';
import { cookSync, type RemoteCook } from '@/lib/cookSync';
import { useUnitSystem, UNIT_LABELS } from '@/lib/units';
import { addOtherAmounts, addOtherTemperature, convertForDisplay, UNIT_SYSTEMS, type UnitSystem } from '../../../shared/units';
import { deduct, proposals } from '@/lib/pantry';
import { addDays, addToPlan, isoDay, Meal, MEALS, midnight, startOf, todayIn, Week } from '@/lib/plan';
import { scaleAmount, scaleExact } from '@/lib/planGroceries';
import { formatMinutes, stepMinutes } from '@/lib/time';
import { tipsFor } from '@/features/menu/tips';
import { IngredientMark } from '@/lib/marks';
import { Choice, DishPhoto, Page, Status, useLoad } from '@/features/menu/ui';
import { Glass } from '@/kit/Glass';
import { TimerRing } from '@/kit/TimerRing';
import { useRecipePhoto } from '@/features/menu/useRecipePhoto';
import { writtenRecipeById } from '@/lib/catalog';
import { writePublicRecipe } from '@/lib/writeRecipe';
import { SaveSheet } from '@/features/recipes/SaveSheet';
import { publishCookShelf } from '@/lib/publishShelf';
import { mergeGroceries, readAmount } from '../../../shared/grocery-merge';
import { householdNotes, HouseholdNote } from '../../../shared/household-notes';
import { ingredientPhoto } from '../../../shared/ingredient-photos';
import { useTheme } from '@/theme/ThemeProvider';
import { blockedReason, type Life } from '@/lib/safety';

function TimeTile({ label, value, tint }: { label: string; value: string; tint?: string }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  return (
    <View style={[styles.tile, width < 560 ? { flexBasis: 0, flexGrow: 1, minWidth: 0, paddingHorizontal: 10 } : null, { backgroundColor: 'transparent', borderColor: 'transparent' }]}>
      <Text style={[styles.tileLabel, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[styles.tileValue, { color: tint || colors.text }]}>{value}</Text>
    </View>
  );
}

function SoftMark({ on }: { on: boolean }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const seen = useRef(on);
  useEffect(() => {
    if (seen.current === on) return;
    seen.current = on;
    if (reduce) return;
    scale.setValue(0.82);
    Animated.spring(scale, { toValue: 1, friction: 5, useNativeDriver: false }).start();
  }, [on, reduce, scale]);
  return (
    <Animated.View style={[styles.check, { borderColor: on ? colors.accentFill : colors.line, backgroundColor: on ? colors.accentFill : 'transparent', transform: [{ scale }] }]}>
      {on ? <Text style={{ color: colors.onAccent, fontSize: 12, fontFamily: 'Figtree_700Bold' }}>✓</Text> : null}
    </Animated.View>
  );
}

function QuietButton({ label, filled, onPress }: { label: string; filled?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const settle = (to: number) => {
    if (reduce && to !== 1) return;
    Animated.timing(scale, { toValue: to, duration: to === 1 ? 160 : 80, useNativeDriver: false }).start();
  };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { playSoft('confirm'); onPress(); }} onPressIn={() => settle(0.98)} onPressOut={() => settle(1)} style={{ width: '100%', minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: filled ? colors.accentFill : colors.surface, borderWidth: filled ? 0 : 1, borderColor: colors.line }}>
      <Animated.View style={{ transform: [{ scale }] }}>
        <Text style={{ color: filled ? colors.onAccent : colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

const CHECKS: [string, string][] = [
  ['ingredients', 'Ingredients are listed and used'],
  ['quantities', 'Amounts are present'],
  ['instructions', 'Steps name a method'],
  ['timing', 'Times agree'],
  ['safety', 'Food-safety rules'],
  ['culture', 'Regional claims'],
  ['evidence', 'Stored evidence'],
];

function checkWord(value: string) {
  if (value === 'pass') return 'Pass';
  if (value === 'review') return 'Needs attention';
  if (value === 'fail') return 'Failed';
  if (value === 'stored-recipe') return 'Stored Cuisine recipe';
  if (value === 'constraint-only') return 'Ingredient rule only';
  if (value === 'none') return 'No stored source';
  if (value === 'source-supported') return 'A retrieved page ties this dish to the country';
  if (value === 'web-source') return 'Retrieved web page (not a reviewed recipe)';
  if (value === 'unchecked' || value === 'not-checked') return 'Not checked';
  return value;
}

function Chip({ icon, label, onPress, active }: { icon: IconName; label: string; onPress: () => void; active?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.chip, { backgroundColor: active ? colors.accentSoft : colors.surface, borderColor: active ? colors.accentSoft : colors.line }, pressed ? { opacity: 0.7 } : null]}>
      <Icon name={icon} size={17} color={colors.accent} />
      <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

// Units for display only. The written recipe is never changed, and cups are never turned into grams.
function UnitSwitch({ system, onChoose, note }: { system: UnitSystem; onChoose: (next: UnitSystem) => void; note?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Measurement units" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {UNIT_SYSTEMS.map((choice) => {
          const on = choice === system;
          return (
            <Pressable key={choice} accessibilityRole="radio" aria-checked={on} accessibilityState={{ checked: on, selected: on }} accessibilityLabel={`Units: ${UNIT_LABELS[choice]}`} onPress={() => onChoose(choice)} style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center', borderWidth: 1, borderColor: on ? colors.accentFill : colors.line, backgroundColor: on ? colors.accentSoft : colors.surface }}>
              <Text style={{ color: on ? colors.accent : colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{UNIT_LABELS[choice]}</Text>
            </Pressable>
          );
        })}
      </View>
      {note ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 19 }}>{note}</Text> : null}
    </View>
  );
}
const UNIT_NOTE = 'Only volumes and weights convert, and only to the same kind. Spoons, counts and amounts that need a food\'s density stay as written. Temperatures in the steps show both scales.';

export function RecipeScreen() {
  const accountId = useAuth().session?.user.id;
  const recipeParams = useLocalSearchParams<{ id: string; have?: string; servings?: string; planStart?: string; planDay?: string; planMeal?: string; ingredients?: string; returnTo?: string; pantryContext?:string }>();
  const { id, have: haveParam } = recipeParams;
  const [unitSystem, chooseUnits] = useUnitSystem();
  const have = haveParam ? String(haveParam).split(',').filter(Boolean) : [];
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = width >= 960;
  const [saved, setSaved] = useState(false);
  const [viewerId, setViewerId]=useState('');
  const [collecting, setCollecting]=useState(false);
  const [note, setNote] = useState('');
  const [listed, setListed] = useState(false);
  const [ticked, setTicked] = useState<number[]>([]);
  const [stock, setStock] = useState<PantryItem[]>([]);
  const [pantryChecked, setPantryChecked] = useState(false);
  const [assumeStaples, setAssumeStaples]=useState(false);
  const [buy, setBuy] = useState<string[]>([]);
  const [planning, setPlanning] = useState(false);
  const [shopping, setShopping] = useState(false);
  const [shopBusy, setShopBusy] = useState(false);
  const [shopError, setShopError] = useState('');
  const [onList, setOnList] = useState<string[]>([]);
  // Set once this visit's missing ingredients are merged into the list, so a second tap only opens it.
  const mergedHere = useRef(false);
  const listing = useRef(new Set<string>());
  const [reportOpen, setReportOpen] = useState(false);
  const [reportText, setReportText] = useState('');
  const [reportNote, setReportNote] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [meal, setMeal] = useState<Meal>('dinner');
  // Planning asks whose size to cook for when the servings on this page differ from the household's.
  const [household, setHousehold] = useState(0);
  const [planFor, setPlanFor] = useState<'page' | 'household'>('page');
  useEffect(() => { kitchen.planPrefs().then((prefs) => setHousehold(Number(prefs?.servings) || 0)).catch(() => setHousehold(0)); }, []);
  const [week, setWeek] = useState<Week>({});
  const [life, setLife] = useState<unknown>(null);
  const load = React.useCallback(() => chefApi.recipe(String(id)), [id]);
  const { data, error, loading, reload } = useLoad(load);
  useFocusEffect(React.useCallback(()=>{studioYou().then(you=>setViewerId(you.id));kitchen.life().then(setLife).catch(()=>undefined);reload();}, [reload]));

  useEffect(() => {
    kitchen.saved().then((ids) => setSaved(ids.includes(String(id))));
    kitchen.mealPlan().then((stored) => setWeek((stored as Week) || {})).catch(() => undefined);
  }, [id]);

  useFocusEffect(React.useCallback(()=>{let live=true;Promise.all([kitchen.pantry(), kitchen.discoveryPrefs(), recipeParams.pantryContext?kitchen.ingredientSearch(recipeParams.pantryContext):Promise.resolve(null)]).then(([items, prefs, context])=>{if(live){const pantry=context?.inventory||items;setStock(pantry);setPantryChecked(true);setAssumeStaples(context?.assumeStaples??prefs.assumeStaples);if(recipeParams.pantryContext&&!context)setNote('Your ingredient-search selection expired. Comparing your saved pantry instead.');}}).catch(()=>{if(live)setPantryChecked(true);});return()=>{live=false;};}, [recipeParams.pantryContext]));
  const pictured = useRecipePhoto(data?.recipe || writtenRecipeById(String(id || '')) || undefined);
  const recipe = pictured.recipe;
  useEffect(() => {
    if (accountId && recipe?.id) void recordWeekRecipeView(accountId, recipe.id).catch(() => undefined);
  }, [accountId, recipe?.id]);
  useEffect(() => {
    if (!recipe) return undefined;
    let live = true;
    kitchen.shop().then((items) => {
      if (!live) return;
      const names = new Set(items.filter((row) => !row.done).map((row) => row.name.toLowerCase()));
      const listedNames = (recipe.ingredients || []).map((item) => item.name).filter((name) => names.has(name.toLowerCase()));
      const keys = listedNames.map((name) => name.toLowerCase());
      setOnList(keys);
      if (keys.length) setListed(true);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [recipe?.id]);
  useEffect(()=>{if(!recipe)return;if(recipe.source==='historical'){let live=true;writePublicRecipe([recipe.title, recipe.cuisine].filter(Boolean).join(', ').slice(0,120)).then((written)=>{if(live)router.replace(`/home/recipe/${written.id}`);}).catch((error)=>{if(live)setNote(error instanceof Error?error.message:'A recipe could not be written.');});return()=>{live=false;};}void discoveryEvent({id:`recipe:${recipe.id}`, kind:'recipe', recipe, reason:''},'recipe_open').catch(()=>{});if(recipeParams.ingredients==='1')setShopping(true);}, [recipe?.id]);
  const baseServings = recipe?.servings || 1;
  const [servings, setServings] = useState(0);
  useEffect(() => {
    const asked = Math.min(24, Math.max(0, Number(recipeParams.servings) || 0));
    if (asked) setServings(asked);
    else if (recipe?.servings) setServings(recipe.servings);
  }, [recipe?.id, recipe?.servings, recipeParams.servings]);
  const shownServings = servings || baseServings;
  const pantryState = pantryChecked ? pantryCheck(stock) : 'unchecked';
  const pantryConfigured = pantryState === 'checked';
  const review = recipe && pantryConfigured ? pantryReadiness(recipe, stock, {servings:shownServings, assumeStaples}) : null;
  const shownReview = recipe ? pantryReadiness(recipe, pantryConfigured ? stock : [], {servings:shownServings, assumeStaples}) : null;

  const gap = review ? {missing:[...review.missing, ...review.unknown].map(line=>line.name), pantry:review.assumed, used:review.lines.filter(line=>line.state==='available').map(line=>line.name), ready:review.ready} : null;
  useEffect(() => {
    if (!gap) return;
    setBuy(gap.missing);
  }, [recipe?.id, gap?.missing.join('|')]);
  const portion = shownServings / baseServings;

  async function toggleSave(item: Recipe) {
    const ids = await kitchen.saved();
    const next = ids.includes(item.id) ? ids.filter((value) => value !== item.id) : [...ids, item.id];
    await kitchen.saveSaved(next);
    setSaved(next.includes(item.id));
    if(next.includes(item.id))void discoveryEvent({id:`recipe:${item.id}`, kind:'recipe', recipe:item, reason:''},'save').catch(()=>{});
    void publishCookShelf([{ id: item.id, title: item.title }]).catch(() => undefined);
    setNote(next.includes(item.id) ? 'Saved to your recipes. Followers can see it on your profile.' : 'Removed from saved.');
  }
  // One tap saves; the sheet then offers collections. Tapping a saved recipe opens the sheet.
  async function openSave(item: Recipe) {
    if (!saved) await toggleSave(item);
    setCollecting(true);
  }

  // Adds what is still needed, at the amounts for the servings shown on screen.
  async function shop(item: Recipe) {
    const chosen = new Set(buy.map((name) => name.toLowerCase()));
    const wanted = item.ingredients.filter((food) => chosen.has(food.name.toLowerCase()));
    if (!wanted.length) {
      setListed(false);
      setNote(gap?.ready ? 'You can cook this now. Salt, oil, and water stay off the list unless you check them.' : 'Choose the foods to add.');
      return;
    }
    // Amounts come from the pantry review when it found a shortfall, otherwise from the scaled recipe.
    const additions = wanted.map((food) => {
      const line = review?.missing.find((row) => row.name === food.name);
      if (line?.amount != null) return { id: `${item.id}-${food.name}`, name: food.name, recipeRefs:[{id:item.id, title:item.title}], amount: line.amount, unit: line.unit || '' };
      const exact = scaleExact(food.amount, portion);
      const shown = convertForDisplay(exact, food.unit, unitSystem);
      const written = readAmount([shown.amount, shown.unit].filter(Boolean).join(' '));
      return { id: `${item.id}-${food.name}`, name: food.name, recipeRefs:[{id:item.id, title:item.title}], amount: written.amount, unit: written.unit };
    });
    const current = await kitchen.shop();
    const result = mergeGroceries(current, additions);
    if (result.added.length || result.increased.length || result.referencesChanged) await kitchen.saveShop(result.items);
    setListed(true);
    setNote([result.added.length ? `Added ${result.added.join(', ')}.` : '', result.increased.length ? `Increased ${result.increased.join(', ')} on your list.` : '', result.unchanged.length ? `Already on your list: ${result.unchanged.join(', ')}.` : ''].filter(Boolean).join(' '));
  }

  function groceryAddition(name: string) {
    if (recipe?.quality?.status === 'blocked') return null;
    const food = (recipe?.ingredients || []).find((item) => item.name.toLowerCase() === name.toLowerCase());
    if (!food || !recipe) return null;
    const line = shownReview?.missing.find((row) => row.name.toLowerCase() === food.name.toLowerCase());
    if (line?.amount != null) return { id: `${recipe.id}-${food.name}`, name: food.name, recipeRefs: [{ id: recipe.id, title: recipe.title }], amount: line.amount, unit: line.unit || '' };
    const exact = scaleExact(food.amount, portion);
    const shown = convertForDisplay(exact, food.unit, unitSystem);
    const written = readAmount([shown.amount, shown.unit].filter(Boolean).join(' '));
    return { id: `${recipe.id}-${food.name}`, name: food.name, recipeRefs: [{ id: recipe.id, title: recipe.title }], amount: written.amount, unit: written.unit };
  }

  async function toggleGrocery(name: string) {
    if (!recipe) return;
    const key = name.toLowerCase();
    if (listing.current.has(key)) return;
    listing.current.add(key);
    try {
      const current = await kitchen.shop();
      if (onList.includes(key)) {
        const next = current.filter((row) => {
          if (row.done || row.source === 'plan' || row.name.toLowerCase() !== key) return true;
          const refs = row.recipeRefs || [];
          const onlyThis = refs.length ? refs.every((ref) => ref.id === recipe.id) : row.id === `${recipe.id}-${name}`;
          return !onlyThis;
        });
        if (next.length !== current.length) await kitchen.saveShop(next);
        else if (current.some((row) => !row.done && row.name.toLowerCase() === key)) {
          setNote(`${name} stays on your grocery list because another meal uses it.`);
          return;
        }
        setOnList((list) => list.filter((item) => item !== key));
        return;
      }
      const addition = groceryAddition(name);
      if (!addition) return;
      const result = mergeGroceries(current, [addition]);
      if (result.added.length || result.increased.length || result.referencesChanged) await kitchen.saveShop(result.items);
      setOnList((list) => (list.includes(key) ? list : [...list, key]));
      setListed(true);
    } catch {
      setNote('Could not update your grocery list. Please try again.');
    } finally {
      listing.current.delete(key);
    }
  }

  async function openShoppingList() {
    if (!recipe) return;
    try {
      // Something from this recipe may already be listed; the rest still needs adding, and shared items merge.
      if (!mergedHere.current && shownReview) {
        const names = [...shownReview.missing, ...shownReview.unknown].map((line) => line.name);
        const additions = names.map((name) => groceryAddition(name)).filter((item): item is NonNullable<ReturnType<typeof groceryAddition>> => Boolean(item));
        if (additions.length) {
          const current = await kitchen.shop();
          const result = mergeGroceries(current, additions);
          if (result.added.length || result.increased.length || result.referencesChanged) await kitchen.saveShop(result.items);
          mergedHere.current = true;
          setOnList(names.map((name) => name.toLowerCase()));
          setListed(true);
        }
      }
      router.push('/cookbook/shopping');
    } catch {
      setNote('Could not update your shopping list. Please try again.');
    }
  }

  async function plan(index: number) {
    if (!recipe) return;
    const cookFor = planFor === 'page' || !household ? shownServings : household;
    const next = await addToPlan(recipe, index, meal, cookFor);
    setWeek(next);
    setPlanning(false);
    const date = addDays(startOf(next), index);
    setNote(`${recipe.title} is ${MEALS.find((item) => item.id === meal)?.label.toLowerCase()} on ${date.toLocaleDateString(undefined, { weekday: "long" })}, for ${cookFor} ${cookFor === 1 ? "person" : "people"}. Your shopping list was updated for that number.`);
  }



  if (!recipe) {
    return (
      <Page title="Recipe">
        <Status loading={loading} error={error ? "Couldn't load this recipe." : ''} onRetry={reload}>{null}</Status>
      </Page>
    );
  }

  if (recipe.source === 'historical') {
    return (
      <Page title={recipe.title} subtitle={recipe.cuisine || 'Dish name'}>
        <Text style={{ color: colors.textMuted, lineHeight: 23 }}>This is a dish name. Cuisine is writing a recipe for it. The old cookbook text is not the recipe.</Text>
      </Page>
    );
  }

  const sourcePlan = parseCookPlan(recipeParams);
  const cookParams = new URLSearchParams({ servings:String(shownServings), ...(recipe.revision ? { revision: recipe.revision } : {}), ...(have.length ? { have: have.join(',') } : {}), ...(sourcePlan ? { planStart: sourcePlan.start, planDay: String(sourcePlan.day), planMeal: sourcePlan.meal } : {}) });
  const cookHref = `/cook/${recipe.id}${cookParams.toString() ? '?' + cookParams : ''}`;
  const soakFirst = /soak|marinat/i.test(`${recipe.waitNote || ''} ${(recipe.steps || []).slice(0, 1).join(' ')}`);
  const waitLabel = /cool/i.test(recipe.waitNote || '') ? 'Cool' : soakFirst ? 'Soak' : 'Rest';
  const otherNames = recipe.knowledge?.names.filter((name) => name.toLowerCase() !== recipe.title.toLowerCase()) || [];
  const told = (dishDescription(recipe) || '').toLowerCase();
  const eyebrowNames = new Set(classifications(recipe).cuisines.map((name) => name.toLowerCase()));
  const placeLine = Object.values(classifications(recipe)).slice(1).flat().filter((place) => {
    const name = place.toLowerCase();
    if (eyebrowNames.size && /^(africa|asia|europe|oceania|americas|north america|south america|central america)$/i.test(name)) return false;
    return !told.includes(name) && !eyebrowNames.has(name);
  }).join(', ');
  const aliasLine = otherNames.filter((name) => !told.includes(name.toLowerCase()));
  const sourceLine = recipeSourceLine(recipe);
  const facts = [
    mealExperience(recipe).label,
    sourceLine && !told.includes(sourceLine.toLowerCase()) ? sourceLine : '',
    placeLine,
    aliasLine.length ? `Also called ${aliasLine.join(', ')}` : '',
    recipe.knowledge?.method && !told.includes(recipe.knowledge.method.toLowerCase()) ? recipe.knowledge.method : '',
  ].filter(Boolean).join(' · ');
  const planStart = (week.days || []).length ? startOf(week) : midnight();
  const firstOpen = (week.days || []).length ? todayIn(planStart) : 0;
  const family = recipe.family === 'variation'
    ? `Variation${recipe.variation && recipe.variation !== 'simplified' ? ` · ${recipe.variation}` : ''}${recipe.dish ? ` of ${recipe.dish}` : ''}`
    : recipe.family === 'recipe' && recipe.dish ? `${recipe.cuisine || 'One'} way to cook ${recipe.dish}` : '';

  const shoppingChoices = recipe ? (
        <View style={{ gap: 8 }}>
          <Text style={[styles.meta, { color: colors.textMuted }]}>{gap ? `Choose what you need for ${shownServings} servings. Staples you already assume start unchecked.` : 'Your pantry is not set up, so this is the written ingredient list, not foods Cuisine has found missing.'}</Text>
          {(recipe.ingredients || []).filter((item) => !gap || gap.missing.some((name) => name.toLowerCase() === item.name.toLowerCase()) || gap.pantry.some((name) => name.toLowerCase() === item.name.toLowerCase())).map((item) => {
            const assumed = Boolean(gap?.pantry.some((name) => name.toLowerCase() === item.name.toLowerCase()));
            const on = buy.some((name) => name.toLowerCase() === item.name.toLowerCase());
            const shortage=review?.missing.find(line=>line.name===item.name);
            const amount = shortage?.amount!=null?(() => { const shown = convertForDisplay(String(shortage.amount), shortage.unit, unitSystem); return `${shown.converted ? shown.amount : displayQuantity(shortage.amount, shortage.unit)} ${shown.unit}`.trim(); })():(() => { const shown = convertForDisplay(scaleExact(item.amount, portion), item.unit, unitSystem); return [shown.converted ? shown.amount : scaleAmount(item.amount, item.unit, portion), shown.unit].filter(Boolean).join(' '); })();
            const specialty = /egusi|bitterleaf|bitter leaf|eru|waterleaf|crayfish|stockfish|plantain|palm nut|periwinkle|maggi|ndole/i.test(item.name);
            return (
              <Pressable key={`buy-${item.name}`} accessibilityRole="checkbox" aria-checked={on} accessibilityState={{ checked: on }} accessibilityLabel={`${on ? 'Add' : 'Leave off'} ${amount} ${item.name}`} onPress={() => setBuy((list) => (on ? list.filter((name) => name.toLowerCase() !== item.name.toLowerCase()) : [...list, item.name]))} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={[styles.check, { borderColor: on ? colors.accentFill : colors.line, backgroundColor: on ? colors.accentFill : 'transparent' }]}>
                  {on ? <Text style={{ color: colors.onAccent, fontSize: 12, fontFamily: 'Figtree_700Bold' }}>✓</Text> : null}
                </View>
                <Text style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>{amount} {item.name}</Text>
                <Text style={[styles.meta, { color: colors.textMuted }]}>{assumed ? 'Assumed at home' : item.optional ? 'Optional' : gap ? (specialty ? 'Specialty shop' : 'To buy') : 'Written amount'}</Text>
              </Pressable>
            );
          })}
          {shopError ? <Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>{shopError}</Text> : null}
          <Button label={buy.length ? `Add ${buy.length} to my list` : 'Choose foods to add'} loading={shopBusy} disabled={!buy.length || shopBusy} onPress={async () => {
            if (shopBusy) return;
            setShopBusy(true); setShopError('');
            try { await shop(recipe); setShopping(false); } catch { setShopError('Could not update your list. Please try again.'); } finally { setShopBusy(false); }
          }} />
        </View>
  ) : null;

  const ingredients = (
    <Rise index={3}><View style={{ gap: 12 }}>
      <View style={{ gap: 10 }}>
        <View style={styles.sectionHead}>
          <Text style={[styles.section, { color: colors.text }]}>Ingredients</Text>
          <View style={[styles.stepper, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Fewer servings" onPress={() => setServings(Math.max(1, shownServings - 1))} hitSlop={8} style={styles.stepperBtn}>
            <Text style={[styles.stepperSign, { color: colors.accent }]}>−</Text>
          </Pressable>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 14, minWidth: 74, textAlign: 'center' }}>Serves {shownServings}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="More servings" onPress={() => setServings(Math.min(24, shownServings + 1))} hitSlop={8} style={styles.stepperBtn}>
            <Text style={[styles.stepperSign, { color: colors.accent }]}>+</Text>
          </Pressable>
          </View>
        </View>
        {recipe.allergenNotes ? <Text style={[styles.meta, { color: colors.textMuted, fontFamily: 'Figtree_500Medium' }]}>{recipe.allergenNotes}</Text> : null}
        {blockedReason(recipe, life as Life) ? <View accessibilityRole="alert" style={{ width: '100%', gap: 4, padding: 14, borderRadius: 16, backgroundColor: colors.warningSoft, borderWidth: 1, borderColor: colors.warning }}><Text style={[styles.meta, { color: colors.warning }]}>Does not fit your household</Text><Text style={[styles.body, { color: colors.text, fontSize: 15, lineHeight: 22, fontFamily: 'Figtree_600SemiBold' }]}>{blockedReason(recipe, life as Life)}</Text></View> : null}
        <HouseholdBox notes={householdNotes(recipe, life)} />
      </View>
      <UnitSwitch system={unitSystem} onChoose={chooseUnits} note={unitSystem === 'written' ? '' : UNIT_NOTE} />
      {portion !== 1 ? <Text style={[styles.meta, { color: colors.textMuted }]}>Amounts are scaled from the written {baseServings}. Cooking times stay the same; a fuller pot may need a little longer to come to a boil.</Text> : null}
      <View style={[styles.list, { backgroundColor: 'transparent', borderWidth: 0 }]}>
        {recipe.ingredients?.map((item, index) => {
          const basic = gap?.pantry.some((name) => name.toLowerCase() === item.name.toLowerCase());
          const done = ticked.includes(index);
          const exact = scaleExact(item.amount, portion);
          const shownAmount = convertForDisplay(exact, item.unit, unitSystem);
          const printed = shownAmount.converted ? shownAmount.amount : displayQuantity(Number(exact) || exact, item.unit);
          const amount = [printed, /^(pcs?|pieces?)$/i.test(String(item.unit || '').trim()) ? '' : shownAmount.unit].filter(Boolean).join(' ');
          return (
            <Pressable key={`${item.name}-${index}`} accessibilityRole="checkbox" aria-checked={done} accessibilityState={{ checked: done }} accessibilityLabel={`${amount} ${item.name}${item.optional ? ', optional' : ''}${item.alternatives?.length ? `. Alternatives: ${item.alternatives.join('; ')}` : ''}`} onPress={() => { playSoft('tick'); setTicked((list) => (done ? list.filter((value) => value !== index) : [...list, index])); }} style={[styles.ingredient, index > 0 ? { borderTopColor: colors.line, borderTopWidth: 1 } : null]}>
              <View style={{ paddingTop: 2 }}><SoftMark on={done} /></View>
              <View style={{ paddingTop: 1 }}><IngredientMark name={item.name} /></View>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
                  <Text style={[styles.body, { flex: 1, color: done ? colors.textMuted : colors.text, textDecorationLine: done ? 'line-through' : 'none' }]}>{item.name}{item.optional ? ' · optional' : ''}</Text>
                  <Text style={[styles.amount, { color: colors.text }]}>{amount}{basic ? ' · assumed' : ''}</Text>
                </View>
                {item.note ? <Text style={[styles.meta, { color: colors.textMuted, fontFamily: 'Figtree_400Regular' }]}>{item.note}</Text> : null}
                {item.alternatives?.length ? <Text style={[styles.meta, { color: colors.textMuted, fontFamily: 'Figtree_500Medium' }]}>Or: {item.alternatives.join(' · ')}</Text> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <PhotoCredits names={(recipe.ingredients || []).map((item) => item.name)} />
    </View></Rise>
  );

  const method = (
    <Rise index={4}><View style={{ gap: 12 }}>
      <Text style={[styles.section, { color: colors.text }]}>Method</Text>
              {shownServings!==baseServings?<Text style={{color:colors.textMuted, lineHeight:22}}>Amounts in the method are adjusted to {shownServings} servings wherever a step states one. An amount in words, like “a splash”, stays as written. Cooking times, pan size, oven temperature, and seasoning to taste are not scaled. Go by the heat and the signs in each step, and taste as you go.</Text>:null}
      <View style={[styles.list, { backgroundColor: 'transparent', borderWidth: 0 }]}>
      {recipe.steps?.map((step, index) => {
        const time = stepMinutes(step);
        const soak = /\bovernight\b/i.test(step);
        const guide = readStep(step);
        return (
          <View key={`${index}-${step.slice(0, 20)}`} style={[styles.step, index > 0 ? { borderTopWidth: 1, borderTopColor: colors.line } : null]}>
            <View style={[styles.stepNo, { backgroundColor: colors.accentSoft }]}>
              <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>{index + 1}</Text>
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              {time || soak ? (
                <View style={[styles.timeChip, { backgroundColor: soak ? colors.goldSoft : colors.surfaceSoft }]}>
                  <Icon name="clock" size={14} color={soak ? colors.warning : colors.accent} />
                  <Text style={{ color: soak ? colors.warning : colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 12 }}>{soak ? 'Overnight' : formatMinutes(time)}</Text>
                </View>
              ) : null}
              <Text style={[styles.body, { color: colors.text, fontSize: 17, lineHeight: 26 }]}>{scaleStepText(step, recipe.ingredients || [], portion)}</Text>
              {guide.heat || guide.ready ? <Text style={[styles.meta, { color: colors.textMuted, fontFamily: 'Figtree_500Medium' }]}>{[guide.heat && `Heat: ${guide.heat}`, guide.ready && `Ready when: ${guide.ready}`].filter(Boolean).join(' · ')}</Text> : null}
            </View>
          </View>
        );
      })}
      </View>
      {tipsFor(recipe).length ? <Text style={[styles.section, { color: colors.text, marginTop: 8 }]}>{recipe.guidance?.length ? 'Tips for this dish' : 'Good to know'}</Text> : null}
      {tipsFor(recipe).map((tip) => (
        <View key={tip.title} style={[styles.tip, { backgroundColor: colors.surfaceSoft }]}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>{tip.title}</Text>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 }}>{tip.body}</Text>
        </View>
      ))}
    </View></Rise>
  );

  return (
    <View style={{ flex: 1, backgroundColor: Platform.OS === 'web' ? 'transparent' : colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={[styles.hero, styles.heroCard, recipe.image ? { aspectRatio: wide ? 16 / 9 : 5 / 3 } : { height: 132 }, { maxWidth: wide ? 1080 : 760 }]}>
          <DishPhoto priority recipe={recipe} style={StyleSheet.absoluteFill} />
          <LinearGradient colors={['rgba(15,28,22,0.35)', 'rgba(15,28,22,0.05)', 'rgba(15,28,22,0.55)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
          <View style={[styles.heroBar, { paddingTop: Math.max(16, insets.top) }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => {
              const raw = Array.isArray(recipeParams.returnTo) ? recipeParams.returnTo[0] : String(recipeParams.returnTo || '');
              let target = raw;
              for (let pass = 0; pass < 2 && target.includes('%'); pass += 1) {
                try { const next = decodeURIComponent(target); if (next === target) break; target = next; } catch { break; }
              }
              if (!target.startsWith('/explore') && !target.startsWith('/home/')) {
                const stored = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('cuisine:returnTo') || '' : '';
                if (stored.startsWith('/explore') || stored.startsWith('/home/')) target = stored;
              }
              if (target.startsWith('/explore') || target.startsWith('/home/search') || target.startsWith('/home/dish') || target.startsWith('/home/dishes')) {
                if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem('cuisine:returnTo');
                router.replace(target as never);
              }
              else if (router.canGoBack()) router.back();
              else router.replace('/home');
            }} style={[styles.heroBtn, { backgroundColor: colors.clearDark, borderWidth: 1, borderColor: colors.glassLine }, Platform.OS === 'web' ? ({ backdropFilter: 'none', WebkitBackdropFilter: 'none' } as object) : null]}>
              <View style={{ transform: [{ rotate: '180deg' }] }}><Icon name="chev" color="#F6F3EB" /></View>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Remove from saved' : 'Save recipe'} accessibilityState={{ selected: saved }} onPress={() => openSave(recipe)} style={[styles.heroBtn, { backgroundColor: saved ? colors.terracotta : colors.clearDarkStrong, borderWidth: 1, borderColor: colors.glassLine, shadowOpacity: 0 }, Platform.OS === 'web' ? ({ backdropFilter: 'none', WebkitBackdropFilter: 'none' } as object) : null]}>
              <Icon name="bookmark" color={saved ? colors.onCta : '#F6F3EB'} />
            </Pressable>
          </View>
          {/* Clear glass floats on the photo, title and timing stay readable without milky blur. */}
          <View style={styles.heroOverlay}>
            <Glass kind="clear" tone="dark" radius={22} style={styles.heroInfo}>
              <Text accessibilityRole="header" style={[styles.heroTitle, { fontSize: wide ? 34 : 26, lineHeight: wide ? 40 : 32 }]}>{recipe.title}</Text>
              <Text style={styles.heroMeta}>{[...classifications(recipe).cuisines, recipe.difficulty, `Serves ${shownServings}`].filter(Boolean).join(' · ')}</Text>
              <View style={styles.heroStats}>
                {recipe.prepMinutes ? <Text style={styles.heroStat}>{formatMinutes(recipe.prepMinutes)} prep</Text> : null}
                {recipe.cookMinutes ? <Text style={styles.heroStat}>{formatMinutes(recipe.cookMinutes)} cook</Text> : null}
                <Text style={[styles.heroStat, styles.heroStatStrong]}>{formatMinutes(recipe.minutes) ? `${formatMinutes(recipe.minutes)} total` : 'Time not written'}</Text>
              </View>
            </Glass>
          </View>
          {pictured.pending && !recipe.image ? <View accessibilityLiveRegion="polite" style={styles.sourcePill}><Text numberOfLines={1} style={styles.sourcePillText}>Looking for a photograph…</Text></View> : null}
          {!pictured.pending && !recipe.image ? <View accessibilityElementsHidden style={styles.sourcePill}><Text numberOfLines={1} style={styles.sourcePillText}>No photograph on file yet</Text></View> : null}
          {recipe.image ? <View style={styles.sourcePill}><Text numberOfLines={1} style={styles.sourcePillText}>{recipe.imageSource === 'generated' ? 'AI-generated image' : String(recipe.imageCredit || recipe.imageLabel || 'Photo').split(' · ')[0]}</Text></View> : null}

        </View>

        <View style={[styles.body0, { backgroundColor: colors.background }]}>
          <View style={[styles.column, { maxWidth: wide ? 1080 : 760 }]}>
            <Rise index={0}><View style={{ gap: 14 }}>
              {facts ? <Text style={[styles.meta, { color: colors.textMuted, fontFamily: 'Figtree_500Medium' }]}>{facts}</Text> : null}
              {(recipe as { contract?: { status?: string; failed?: { id: string; detail: string }[] } }).contract?.status === 'incomplete' ? <View accessibilityRole="alert" style={{ gap: 4, padding: 14, borderRadius: 16, backgroundColor: colors.warningSoft }}>
                <Text style={{ color: colors.warning, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Incomplete draft</Text>
                <Text style={[styles.meta, { color: colors.text }]}>This AI-assisted recipe has gaps, so read each step before you cook. {((recipe as { contract?: { failed?: { detail: string }[] } }).contract?.failed || []).map((item) => item.detail).filter(Boolean).slice(0, 2).join(' ')}</Text>
              </View> : null}
              {dishDescription(recipe) ? <Text style={[styles.lede, { color: colors.text }]}>{dishDescription(recipe)}</Text> : null}
              {recipe.regional ? <View accessibilityLabel="Regional attribution" style={{ gap: 6, padding: 14, borderRadius: 16, backgroundColor: recipe.regional.state === 'unsupported' ? colors.warningSoft : colors.accentSoft }}>
                <Text accessibilityRole="header" style={[styles.meta, { color: recipe.regional.state === 'unsupported' ? colors.warning : colors.text }]}>{recipe.regional.state === 'unsupported' ? `Regional attribution: ${recipe.regional.place} · flagged for review` : recipe.regional.state === 'attribution-supported-adapted' ? `Regional attribution: ${recipe.regional.place} · source found · adapted` : `Regional attribution: ${recipe.regional.place} · source found`}</Text>
                <Text style={[styles.body, { color: colors.text, fontSize: 15, lineHeight: 22 }]}>{recipe.regional.note}</Text>
                {(recipe.regional.sources || []).map((source) => <Pressable key={source.url} accessibilityRole="link" accessibilityLabel={`Source: ${source.publisher}`} onPress={() => Linking.openURL(source.url)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent }}>{source.publisher} ↗ {source.retrievedAt ? `· read ${source.retrievedAt.slice(0, 10)}` : ''}</Text></Pressable>)}
              </View> : null}
              {recipe.sourceRecipeId?<View style={{padding:14, borderRadius:14, backgroundColor:colors.accentSoft, gap:5}}><Text style={{color:colors.accent, fontFamily:'Figtree_600SemiBold'}}>Adapted from {recipe.sourceRecipeTitle} · {recipe.sourceRecipeAuthor}</Text><Pressable accessibilityRole="button" onPress={()=>router.push(`/home/recipe/${encodeURIComponent(recipe.sourceRecipeId!)}`)} style={{minHeight:36, justifyContent:'center'}}><Text style={{color:colors.accent, fontSize:13}}>Open original recipe →</Text></Pressable></View>:null}
              {recipe.ownerId===viewerId?<View style={{flexDirection:'row', flexWrap:'wrap', gap:8}}><Chip icon="book" label="Edit my recipe" onPress={()=>router.push(`/cookbook/edit/${recipe.id}`)}/></View>:null}
              {recipe.cookingNotes?<View style={{gap:8}}><Text style={[styles.meta, {color:colors.textMuted}]}>Cooking notes</Text><Text style={[styles.lede, {color:colors.text}]}>{recipe.cookingNotes}</Text></View>:null}
              {recipe.equipment?.length ? <Text style={[styles.meta, { color: colors.textMuted }]}>Equipment: {recipe.equipment.join(', ')}</Text> : null}
              {family ? <Text style={[styles.meta, { color: colors.accent }]}>{family}</Text> : null}
            </View></Rise>
            {recipe.timeNote ? <Text style={[styles.meta, { color: colors.textMuted }]}>{recipe.timeNote}</Text> : null}

            {recipe.waitNote ? (
              <View style={[styles.banner, { backgroundColor: colors.goldSoft }]}>
                <Icon name="clock" size={20} color={colors.warning} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Plan ahead</Text>
                  <Text style={{ color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>{recipe.waitNote} The hands-on time is {formatMinutes((recipe.prepMinutes || 0) + (recipe.cookMinutes || 0))}.</Text>
                </View>
              </View>
            ) : null}

            <Rise index={2}><View style={[styles.banner, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }]}>
              <View style={{ flex: 1, gap: 10 }}>
                <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>{recipe.quality?.status === 'blocked' ? 'Recipe quantities need review' : 'Ready to cook?'}</Text>
                {recipe.quality?.status === 'blocked' ? <Text style={[styles.meta, { color: colors.textMuted }]}>Grocery additions and cooking are paused while Cuisine checks this revision.</Text> : !pantryChecked ? <Text style={[styles.meta, { color: colors.textMuted }]}>Checking your pantry.</Text> : shownReview ? (() => {
                  // Three different things, never mixed: what the pantry holds, what is already on the shopping list,
                  // and what is still needed and not listed yet.
                  const rows = [
                    ...shownReview.lines.filter((line) => line.state === 'available').map((line) => ({ name: line.name, detail: line.amount != null ? `${displayQuantity(line.amount, line.unit)} ${line.unit}`.trim() : line.text, kind: 'have' as const })),
                    ...shownReview.missing.map((line) => ({ name: line.name, detail: line.amount != null ? `${displayQuantity(line.amount, line.unit)} ${line.unit}`.trim() : line.text, kind: 'need' as const })),
                    ...shownReview.unknown.map((line) => { const item = (recipe.ingredients || []).find((entry) => entry.name.toLowerCase() === line.name.toLowerCase()); return { name: line.name, detail: item?.amount ? `${item.amount}${item.unit ? ` ${item.unit}` : ''}` : 'Amount not written', kind: 'need' as const }; }),
                    ...shownReview.assumed.map((name) => { const item = (recipe.ingredients || []).find((entry) => entry.name.toLowerCase() === name.toLowerCase()); return { name, detail: item?.amount ? `${item.amount}${item.unit ? ` ${item.unit}` : ''}` : '', kind: 'assumed' as const }; }),
                  ];
                  const toAdd = rows.filter((row) => row.kind === 'need' && !onList.includes(row.name.toLowerCase()));
                  const listedCount = rows.filter((row) => row.kind !== 'have' && onList.includes(row.name.toLowerCase())).length;
                  const have = rows.filter((row) => row.kind === 'have').length;
                  return <>
                    <Text style={[styles.meta, { color: colors.textMuted }]}>{`${(recipe.ingredients || []).length} ingredients. `}{pantryConfigured ? `Your pantry has ${have} of them.` : 'Your pantry: no ingredients added yet.'}{listedCount ? ` Your shopping list already has ${listedCount}.` : ''}</Text>
                    <View style={{ gap: 2 }}>
                      {rows.map((row) => {
                        const key = row.name.toLowerCase();
                        const listedRow = row.kind !== 'have' && onList.includes(key);
                        const status = row.kind === 'have' ? { text: 'Have', fg: colors.success, bg: colors.successSoft }
                          : listedRow ? { text: 'On your list', fg: colors.accent, bg: colors.accentSoft }
                          : row.kind === 'assumed' ? { text: 'Pantry staple', fg: colors.textMuted, bg: colors.surfaceSoft }
                          : { text: 'Need', fg: colors.warning, bg: colors.warningSoft };
                        const label = row.kind === 'have' ? `${row.name}, in your pantry` : listedRow ? `${row.name} is on your grocery list` : `Add ${row.detail} ${row.name} to the grocery list`;
                        return (
                          <Pressable key={row.name} disabled={row.kind === 'have'} accessibilityRole={row.kind === 'have' ? 'text' : 'checkbox'} accessibilityState={row.kind === 'have' ? undefined : { checked: listedRow }} aria-checked={row.kind === 'have' ? undefined : listedRow} accessibilityLabel={label} onPress={() => { playSoft('tick'); toggleGrocery(row.name); }} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                            <Text style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{row.name}{row.detail ? <Text style={[styles.meta, { color: colors.textMuted, fontFamily: 'Figtree_400Regular' }]}>{`  ${row.detail}`}</Text> : null}</Text>
                            <View style={{ borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: status.bg }}><Text style={{ color: status.fg, fontFamily: 'Figtree_600SemiBold', fontSize: 12 }}>{status.text}</Text></View>
                          </Pressable>
                        );
                      })}
                    </View>
                    <Text style={[styles.meta, { color: colors.textMuted }]}>{toAdd.length ? `Adds ${toAdd.length} ${toAdd.length === 1 ? 'item' : 'items'}: ${toAdd.map((row) => row.name).join(', ')}. Items already listed are not added twice.` : listedCount ? 'Required groceries are on your shopping list.' : 'No required groceries to add.'}</Text>
                    {rows.some((row) => row.kind === 'assumed' && !onList.includes(row.name.toLowerCase())) ? <Text style={[styles.meta, { color: colors.textMuted }]}>Tap a pantry staple to add it if you need it.</Text> : null}
                    <View style={{ flexDirection: width < 640 ? 'column' : 'row', gap: 8 }}>
                      <View style={{ flex: 1 }}><QuietButton label="Add to shopping list" filled onPress={openShoppingList} /></View>
                      <View style={{ flex: 1 }}><QuietButton label="Add to plan" onPress={() => setPlanning(true)} /></View>
                    </View>
                  </>;
                })() : null}
              </View>
            </View></Rise>

            {note ? (
              <View style={[styles.note, { backgroundColor: colors.accentSoft }]}>
                <Text style={{ flex: 1, color: colors.accent, fontFamily: 'Figtree_600SemiBold', lineHeight: 20 }}>{note}</Text>
                {listed ? <Pressable accessibilityRole="button" onPress={() => router.push('/cookbook/shopping')} hitSlop={8}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Open list</Text></Pressable> : null}
              </View>
            ) : null}

            {wide ? (
              <View style={{ flexDirection: 'row', gap: 32, alignItems: 'flex-start' }}>
                <View style={{ width: 380 }}>{ingredients}</View>
                <View style={{ flex: 1 }}>{method}</View>
              </View>
            ) : (
              <>
                {ingredients}
                {method}
              </>
            )}

            <View style={{ gap: 8 }}>
              <Text style={[styles.meta, { color: colors.textMuted }]}>More with this recipe</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip icon="book" label="Customize recipe" onPress={() => router.push(`/cookbook/create?source=${encodeURIComponent(recipe.id)}`)} />
                {recipe.privacy !== 'private' ? <Chip icon="users" label="Share in Community" onPress={() => router.push(`/challenges/feed?compose=post&recipe=${encodeURIComponent(recipe.id)}`)} /> : null}
                <Chip icon="users" label="Cook together" onPress={() => router.push(`/studio/host?recipe=${recipe.id}`)} />
                <Chip icon="camera" label="Record a cooking video" onPress={() => router.push(`/studio/create?recipe=${encodeURIComponent(recipe.id)}`)} />
                <Chip icon="leaf" label="Nutrition" onPress={() => router.push(`/explore/nutrition/${recipe.id}?servings=${shownServings}`)} />
              </View>
            </View>
            {recipe.substitutions?.length ? <View style={{ gap: 6 }}><Text style={[styles.section, { color: colors.text, fontSize: 20 }]}>Swaps</Text>{recipe.substitutions.map((line) => <Text key={line} style={[styles.body, { color: colors.text, fontSize: 15, lineHeight: 22 }]}>• {line}</Text>)}</View> : null}
            {foodSafetyGuidance(recipe).map(card=><View key={card.title} style={{gap:8, padding:16, borderRadius:16, backgroundColor:colors.surfaceSoft}}><Text accessibilityRole="header" style={[styles.meta, {color:colors.text}]}>{card.title}</Text><Text style={[styles.lede, {color:colors.textMuted}]}>{card.body}</Text><Pressable accessibilityRole="link" accessibilityLabel={`${sourceName(card.source)} food-safety guidance`} onPress={()=>Linking.openURL(card.source)} style={{minHeight:44, justifyContent:'center'}}><Text style={{color:colors.accent}}>{sourceName(card.source)} guidance ↗</Text></Pressable></View>)}
            {recipe.safetyNotes?.length ? <View style={{ gap: 6, padding: 14, borderRadius: 16, backgroundColor: colors.warningSoft }}><Text style={[styles.meta, { color: colors.warning }]}>Food safety</Text>{recipe.safetyNotes.map((line) => <Text key={line} style={[styles.body, { color: colors.text, fontSize: 15, lineHeight: 22 }]}>{line}</Text>)}</View> : null}
            <View style={{ gap: 14, padding: 18, borderRadius: 20, backgroundColor: colors.surface }}>
              {recipe.storageGuidance?.length ? <View style={{ gap: 4 }}><Text style={[styles.meta, { color: colors.text }]}>Storage</Text>{recipe.storageGuidance.map((line) => <Text key={line} style={[styles.body, { color: colors.textMuted, fontSize: 15, lineHeight: 22 }]}>{line}</Text>)}</View> : null}
              {recipe.preparationStyle || recipe.adaptationNote ? <View style={{ gap: 4 }}><Text style={[styles.meta, { color: colors.text }]}>Preparation</Text><Text style={[styles.body, { color: colors.textMuted, fontSize: 15, lineHeight: 22 }]}>{[recipe.preparationStyle === 'home-adaptation' ? 'Home adaptation' : recipe.preparationStyle === 'light-adaptation' ? 'Light adaptation' : recipe.preparationStyle, recipe.adaptationNote].filter(Boolean).join(', ')}</Text></View> : null}
              {!genericOrigin(recipe.originNote) && recipe.originNote ? <View style={{ gap: 4 }}><Text style={[styles.meta, { color: colors.text }]}>{recipe.source === 'community' ? "Cook's note" : 'About this version'}</Text><Text style={[styles.body, { color: colors.textMuted, fontSize: 15, lineHeight: 22 }]}>{recipe.originNote}</Text>{(recipe.originSources || []).filter((url) => /^https?:\/\//i.test(url)).map((url) => <Pressable accessibilityRole="link" accessibilityLabel={sourceName(url)} key={url} onPress={() => Linking.openURL(url)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent }}>{sourceName(url)} ↗</Text></Pressable>)}</View> : null}
              {recipe.quality && recipe.quality.status !== 'pass' ? <View style={{ gap: 4 }}><Text style={[styles.meta, { color: colors.text }]}>Needs a culinary check</Text><Text style={[styles.meta, { color: colors.textMuted }]}>These are automated checks. They are not a source, and they do not verify a tradition.</Text>{recipe.quality.findings.filter((finding) => finding.severity !== 'minor').slice(0, 3).map((finding) => <Text key={finding.code} style={[styles.meta, { color: colors.textMuted }]}>{finding.message}</Text>)}</View> : null}
              {recipe.validation?.scores ? <View style={{ gap: 4 }}><Text style={[styles.meta, { color: colors.text }]}>Recipe checks · {publicationState(recipe) === 'ai-assisted' ? 'AI-assisted' : publicationState(recipe)}</Text>{CHECKS.filter(([key]) => recipe.validation?.scores?.[key]).map(([key, label]) => <Text key={key} style={[styles.meta, { color: colors.textMuted }]}>{label}: {checkWord(String(recipe.validation?.scores?.[key] || ''))}</Text>)}<Text style={[styles.meta, { color: colors.textMuted }]}>A passing check is not a kitchen test and does not verify a tradition.</Text></View> : null}
              <Text style={{ color: colors.textMuted, lineHeight: 22 }}>{recipeDetailNote(recipe)}</Text>
              <Text style={[styles.meta, { color: colors.textMuted, fontFamily: 'Figtree_500Medium' }]}>Calories and protein are not measured for the finished dish.</Text>
              <Text accessibilityLabel="Photo credit" style={[styles.meta, { color: colors.textMuted, fontFamily: 'Figtree_500Medium' }]}>
                {recipe.image ? `${recipe.imageSource === 'generated' ? 'Image' : 'Photo credit'}. ${recipe.imageLabel || 'Photo'}${recipe.imageCredit && recipe.imageSource !== 'generated' ? `. ${recipe.imageCredit}` : ''}` : pictured.pending ? 'Loading a photograph of this dish. The recipe is ready to read.' : 'No photograph is on file yet. A generated picture is never shown as a real photo.'}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Report an inaccuracy" onPress={() => setReportOpen((open) => !open)} style={{ minHeight: 36, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>Report an inaccuracy</Text></Pressable>
              {reportOpen ? <View style={{ gap: 8 }}><TextInput accessibilityLabel="What looks wrong" value={reportText} onChangeText={setReportText} placeholder="What looks wrong in this recipe?" placeholderTextColor={colors.textMuted} multiline style={{ minHeight: 72, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, color: colors.text, backgroundColor: colors.background }} />{reportNote ? <Text style={[styles.meta, { color: colors.textMuted }]}>{reportNote}</Text> : null}<Pressable accessibilityRole="button" accessibilityLabel="Send report" disabled={reportBusy} onPress={() => { const text = reportText.trim(); if (text.length < 8) { setReportNote('Say what looks wrong, in a few words.'); return; } setReportBusy(true); chefApi.reportRecipe(recipe.id, text, recipe.revision, shownServings).then(() => { setReportNote('Saved for review. The recipe text was not changed.'); setReportText(''); }).catch((error) => setReportNote(error instanceof Error ? error.message : 'The report could not be saved.')).finally(() => setReportBusy(false)); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>{reportBusy ? 'Sending…' : 'Send report'}</Text></Pressable></View> : null}
            </View>
          </View>
        </View>
      </ScrollView>

      {recipe.quality?.status !== 'blocked' ? <View style={[styles.dock, { backgroundColor: colors.surface, borderTopColor: colors.line, paddingBottom: Math.max(12, insets.bottom) }]}>
        <View style={[styles.dockInner, { maxWidth: wide ? 1080 : 760 }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }} numberOfLines={1}>{recipe.steps?.length || 0} steps · {formatMinutes(recipe.minutes) || 'time not written'}</Text>
            <Text style={[styles.meta, { color: colors.textMuted }]} numberOfLines={1}>{soakFirst ? 'Start the soak first' : `Serves ${shownServings}`}</Text>
          </View>
          <View style={{ flexGrow: 1, flexBasis: 180, maxWidth: 240, gap: 6 }}>
            <ActionButton label="Start cooking" icon="arrowOut" onPress={() => router.push(cookHref)} />
            <ActionButton
              label="Cook hands-free"
              variant="secondary"
              icon="mic"
              compact
              onPress={() => router.push(`${cookHref}${cookHref.includes('?') ? '&' : '?'}handsfree=1`)}
            />
          </View>
        </View>
      </View> : null}

      <SaveSheet recipe={recipe} visible={collecting} onClose={()=>setCollecting(false)} onSaved={setSaved} />
      <Sheet visible={shopping} onClose={() => setShopping(false)} title="Add to grocery list">{shoppingChoices}</Sheet>
      <Sheet visible={planning} onClose={() => setPlanning(false)} title="Add to your plan">
        {household && household !== shownServings ? <View style={{ gap: 8, marginBottom: 10 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>How many people is this meal for?</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Choice label={`${shownServings} (this page)`} selected={planFor === 'page'} onPress={() => setPlanFor('page')} />
            <Choice label={`${household} (your household)`} selected={planFor === 'household'} onPress={() => setPlanFor('household')} />
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>The shopping list uses this number for this meal.</Text>
        </View> : null}
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
          {MEALS.map((item) => (
            <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: meal === item.id }} onPress={() => setMeal(item.id)} style={[styles.mealTab, { backgroundColor: meal === item.id ? colors.accentFill : colors.surfaceSoft }]}>
              <Text style={{ color: meal === item.id ? colors.onAccent : colors.text, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
        {[0, 1, 2, 3, 4, 5, 6].map((index) => {
          const date = addDays(planStart, index);
          const taken = (week.days || []).find((day) => day.day === index + 1 && (day.meal || 'dinner') === meal);
          const tooSoon = index < firstOpen || (soakFirst && index === firstOpen);
          return (
            <SheetRow
              key={index}
              icon="cal"
              disabled={tooSoon}
              label={date.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
              detail={tooSoon && index >= firstOpen ? 'Needs soaking the night before' : taken ? `Replaces ${taken.title}` : 'Open'}
              onPress={() => plan(index)}
            />
          );
        })}
      </Sheet>
    </View>
  );
}

// Age and pregnancy notes for the people saved in Food and lifestyle. They read the written recipe only.
function HouseholdBox({ notes }: { notes: HouseholdNote[] }) {
  const { colors } = useTheme();
  const router = useRouter();
  if (!notes.length) return null;
  return (
    <View style={{ width: '100%', gap: 8, padding: 14, borderRadius: 16, backgroundColor: colors.warningSoft }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name="users" size={16} color={colors.warning} /><Text style={[styles.meta, { color: colors.warning }]}>For your household</Text></View>
      {notes.map((note) => <Text key={note.text} style={[styles.body, { color: colors.text, fontSize: 15, lineHeight: 22, fontFamily: note.level === 'warning' ? 'Figtree_600SemiBold' : undefined }]}>{note.text}</Text>)}
      <Pressable accessibilityRole="link" onPress={() => router.push('/profile/life')}><Text style={[styles.meta, { color: colors.textMuted, textDecorationLine: 'underline' }]}>Based on the ages in Food and lifestyle · general public-health advice, not medical advice</Text></Pressable>
    </View>
  );
}

// Commons licences ask for credit; the small ingredient photos list theirs here on request.
function PhotoCredits({ names }: { names: string[] }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const credits = [...new Map(names.map(ingredientPhoto).filter((photo) => photo).map((photo) => [photo!.name, photo!.credit])).entries()];
  if (!credits.length) return null;
  return (
    <View style={{ gap: 4 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} hitSlop={6}><Text style={[styles.meta, { color: colors.textMuted, textDecorationLine: 'underline' }]}>{open ? 'Hide ingredient photo credits' : 'Ingredient photos: Wikimedia Commons · credits'}</Text></Pressable>
      {open ? credits.map(([name, credit]) => <Text key={name} style={[styles.meta, { color: colors.textMuted }]}>{name}, {credit}</Text>) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { width: '100%', overflow: 'hidden', justifyContent: 'space-between' },
  heroCard: { width: 'auto' as unknown as number, alignSelf: 'stretch', marginHorizontal: 16, marginTop: 12, borderRadius: 24 },
  sourcePill: { position: 'absolute', left: 14, top: 72, maxWidth: '70%', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: 'rgba(15,28,22,0.28)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  sourcePillText: { color: '#FFFFFF', fontFamily: 'Figtree_500Medium', fontSize: 13, textShadowColor: 'rgba(0,0,0,0.45)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
  metaLine: { fontFamily: 'Figtree_500Medium', fontSize: 16, lineHeight: 22 },
  timeRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 8 },
  timeFact: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timeText: { fontFamily: 'Figtree_500Medium', fontSize: 15 },
  heroBar: { flexDirection: 'row', justifyContent: 'space-between', padding: 16, paddingTop: 20 },
  heroBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  heroOverlay: { position: 'absolute', left: 14, right: 14, bottom: 14 },
  heroInfo: { paddingHorizontal: 16, paddingVertical: 14, gap: 6 },
  heroTitle: { color: '#F6F3EB', fontFamily: 'Fraunces_600SemiBold', letterSpacing: -0.6, textShadowColor: 'rgba(0,0,0,0.45)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 8 },
  heroMeta: { color: 'rgba(246,243,235,0.82)', fontFamily: 'Figtree_500Medium', fontSize: 14 },
  heroStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 2 },
  heroStat: { color: 'rgba(246,243,235,0.88)', fontFamily: 'Figtree_600SemiBold', fontSize: 13 },
  heroStatStrong: { color: '#F6F3EB' },
  photoOffer: { alignSelf: 'flex-start', marginHorizontal: 16, marginBottom: 44, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  body0: { paddingHorizontal: 20, marginTop: 18, paddingTop: 0, alignItems: 'center' },
  column: { width: '100%', gap: 28, paddingTop: 4 },
  eyebrow: { fontFamily: 'Figtree_600SemiBold', fontSize: 14, letterSpacing: 0 },
  title: { fontFamily: 'Figtree_700Bold', letterSpacing: -0.6 },
  lede: { fontFamily: 'Figtree_400Regular', fontSize: 17, lineHeight: 27 },
  tiles: { flexDirection: 'row', borderWidth: 0, borderRadius: 18, overflow: 'hidden' },
  tile: { flex: 1, paddingVertical: 14, paddingHorizontal: 12, gap: 3 },
  tileLabel: { fontFamily: 'Figtree_600SemiBold', fontSize: 13, letterSpacing: 0 },
  tileValue: { fontFamily: 'Figtree_700Bold', fontSize: 17 },
  banner: { flexDirection: 'row', gap: 12, borderRadius: 18, padding: 14, alignItems: 'flex-start' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 0 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, padding: 12 },
  body: { fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 24 },
  meta: { fontFamily: 'Figtree_600SemiBold', fontSize: 13, lineHeight: 19 },
  amount: { fontFamily: 'Figtree_700Bold', fontSize: 14 },
  section: { fontFamily: 'Fraunces_600SemiBold', fontSize: 26, lineHeight: 32 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  stepper: { flexDirection: 'row', alignItems: 'center', borderWidth: 0, borderRadius: 999, paddingHorizontal: 2, height: 44 },
  stepperBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stepperSign: { fontFamily: 'Figtree_700Bold', fontSize: 20, lineHeight: 22 },
  list: { borderWidth: 1, borderRadius: 20, overflow: 'hidden' },
  ingredient: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 16, paddingVertical: 14, minHeight: 52 },
  check: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderStyle: 'dashed', borderRadius: 16, height: 48 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, padding: 16 },
  stepNo: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  timeChip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  tip: { borderRadius: 18, padding: 16, gap: 6 },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: 1, paddingHorizontal: 20, paddingVertical: 12, alignItems: 'center' },
  dockInner: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 14 },
  mealTab: { flex: 1, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  cookTop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 10 },
  progress: { height: 4, borderRadius: 2, marginHorizontal: 64, overflow: 'hidden' },
  progressFill: { height: 4, borderRadius: 2 },
  cookIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stepTip: { flexDirection: 'row', gap: 12, padding: 16, borderRadius: 18, alignItems: 'flex-start' },
  timerRow: { flexDirection: 'row', alignItems: 'center', gap: 14, width: '100%' },
  stepButton: { minHeight: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 18 },
  stepButtonText: { fontFamily: 'Figtree_600SemiBold', fontSize: 16 },
  cookBody: { padding: 20, paddingTop: 28, alignItems: 'center' },
  stepText: { fontFamily: 'Figtree_600SemiBold', fontSize: 27, lineHeight: 35, letterSpacing: -0.2 },
  stepPhoto: { width: 'auto' as unknown as number, alignSelf: 'stretch', height: 260, marginHorizontal: -20, marginTop: -28, overflow: 'hidden' },
  currentInstruction: { width: '100%', padding: 20, borderRadius: 24, borderWidth: 1 },
  timer: { borderWidth: 1, borderRadius: 22, padding: 18, alignItems: 'flex-start', gap: 2 },
  timerValue: { fontFamily: 'Figtree_700Bold', fontSize: 34, lineHeight: 40 },
  doneMark: { width: 80, height: 80, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  need: { borderRadius: 18, padding: 14, gap: 4 },
  stat: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 4 },
});

function clock(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = String(seconds % 60).padStart(2, '0');
  return hours ? `${hours}:${String(mins).padStart(2, '0')}:${secs}` : `${mins}:${secs}`;
}

export function CookScreen() {
  const params = useLocalSearchParams<{ id: string; have?: string; servings?: string; planStart?: string; planDay?: string; planMeal?: string; handsfree?: string; revision?: string; chloe?: string }>();
  const { id, have: haveParam } = params;
  const [targetServings, setTargetServings]=useState(Math.min(24, Math.max(0, Number(params.servings)||0)));
  useEffect(()=>{setTargetServings(Math.min(24, Math.max(0, Number(params.servings)||0)));}, [params.id, params.servings]);
  const [planContext, setPlanContext] = useState<CookPlan | undefined>(() => parseCookPlan(params));
  const [completionError, setCompletionError] = useState('');
  const sessionWrites = React.useRef(Promise.resolve());
  const completing = React.useRef(false);
  const restoring = React.useRef(true);
  const have = haveParam ? String(haveParam).split(',').filter(Boolean) : [];
  const { colors } = useTheme();
  const router = useRouter();
  const [unitSystem, chooseUnits] = useUnitSystem();
  const [elsewhere, setElsewhere] = useState<CookTimer[]>([]);
  const [step, setStep] = useState(0);const [handsFreeOpen, setHandsFreeOpen]=useState(params.handsfree==='1');const [keepAwake, setKeepAwake]=useState(true);const [textSize, setTextSize]=useState(1);const manualCount=React.useRef(0);
  const [note, setNote] = useState('');
  const [uses, setUses] = useState<{ name: string; quantity: string; unit: string; checked: boolean }[] | null>(null);
  // One timer per step. Timers keep running when the cook moves to another step, and stay pinned under the header.
  const [timers, setTimers] = useState<CookTimer[]>([]);
  const [repeatLine, setRepeatLine] = useState('');
  const timerState = timers.find((item) => item.step === step && !item.manual) || null;
  const setTimerState = (next: CookTimer | null | ((value: CookTimer | null) => CookTimer | null)) => setTimers((list) => {
    const current = list.find((item) => item.step === step && !item.manual) || null;
    const value = typeof next === 'function' ? next(current) : next;
    const rest = list.filter((item) => item.step !== step || item.manual);
    return value ? [...rest, { ...value, step }].sort((a, b) => a.step - b.step) : rest;
  });
  const [clockTick, tick] = useState(0);
  const left = timerSeconds(timerState);
  const running = timerState?.endsAt != null;
  const anyRunning = timers.some((item) => item.endsAt != null) || elsewhere.some((item) => item.endsAt != null);
  const [overview, setOverview] = useState(false);
  const [prepared, setPrepared] = useState<string[]>([]);
  const [prepOpen, setPrepOpen] = useState(true);
  useEffect(() => { if (step > 0) setPrepOpen(false); }, [step]);
  const [openTechnique, setOpenTechnique] = useState<string | null>(null);
  const [stock, setStock] = useState<PantryItem[]>([]);
  const [restored, setRestored] = useState(false);
  // A signed-in cook can resume on another device. This copy stays the source of truth, and the other copy is only offered.
  const [remoteCook, setRemoteCook] = useState<RemoteCook | null>(null);
  const [remoteLeft, setRemoteLeft] = useState(false);
  const syncVersion = React.useRef(0);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const finished = React.useRef(false);
  const cookKey = React.useRef('');
  const savingCook = React.useRef(false);
  const [offlineCopy, setOfflineCopy] = useState(false);
  // The recipe being cooked is kept on this device, so a lost connection in the middle of a meal does not end it.
  const load = React.useCallback(async () => {
    try {
      const value = await chefApi.recipe(String(id), params.revision);
      AsyncStorage.setItem('cuisine.cookRecipe', JSON.stringify({ id: String(id), savedAt: Date.now(), value })).catch(() => undefined);
      setOfflineCopy(false);
      return value;
    } catch (reason) {
      const raw = await AsyncStorage.getItem('cuisine.cookRecipe').catch(() => null);
      if (raw) {
        try {
          const saved = JSON.parse(raw) as { id?: string; value?: { recipe?: { revision?: string } } };
          if (saved.id === String(id) && saved.value?.recipe && (!params.revision || saved.value.recipe.revision === params.revision)) { setOfflineCopy(true); return saved.value as Awaited<ReturnType<typeof chefApi.recipe>>; }
        } catch { /* a damaged copy is not used */ }
      }
      throw reason;
    }
  }, [id, params.revision]);
  const { data, error, loading, reload } = useLoad(load);
  const recipe = useMemo(()=>{const original=data?.recipe;if(!original||!targetServings||targetServings===original.servings)return original;return recipeForServings(original, targetServings);}, [data?.recipe, targetServings]);
  useEffect(()=>{if(recipe)void discoveryEvent({id:`recipe:${recipe.id}`, kind:'recipe', recipe, reason:''},'cook_start').catch(()=>{});}, [recipe?.id]);
  const steps = recipe?.steps || [];
  const current = steps[step];
  // What the cook reads and what voice speaks: the step as written, with the other scale added in brackets when they chose one.
  const shownSteps = React.useMemo(() => steps.map((text) => addOtherAmounts(addOtherTemperature(text, unitSystem), unitSystem)), [steps, unitSystem]);
  const gap = recipe && have.length ? ingredientGap(recipe, have) : null;
  const minutes = current ? stepMinutes(current) : null;
  // Only ingredients this step names explicitly. Tomato paste is not tomato, and a splash is not the whole stock.
  const needed = recipe ? stepIngredients(recipe, step) : [];
  const voicePantry = React.useMemo(() => {
    if (!recipe) return null;
    if (!stock.length) return { on: false, label: '' };
    const review = pantryReadiness(recipe, stock, { servings: recipe.servings, assumeStaples: false });
    const cutoff = Date.now() - 14 * 86400000;
    const old = stock.filter((row) => { const at = Date.parse(row.updatedAt || row.purchased || ''); return Number.isFinite(at) && at < cutoff && (recipe.ingredients || []).some((item) => sameFood(row.name, item.name)); }).map((row) => row.name);
    return { on: true, label: review.label, lines: review.lines.map((line) => ({ name: line.name, state: line.state, text: line.text })), stale: old };
  }, [recipe, stock]);
  const [soundOn, setSoundOn] = useState(true);
  const [soundNote, setSoundNote] = useState('');
  const alertedIds = React.useRef(new Set<string>());
  const cues = current ? stepCues(current) : [];
  function patchTimer(id: string, next: CookTimer | null) {
    setTimers((list) => {
      const rest = list.filter((item) => (item.id || `${item.step}:${item.cue ?? 0}`) !== id);
      return next ? [...rest, next].sort((a, b) => a.step - b.step || (a.cue ?? 0) - (b.cue ?? 0)) : rest;
    });
  }
  function beginCue(index: number, cue: { minutes: number; purpose: string }) {
    if (!recipe) return;
    const key = `${recipe.id}:${step}:${index}`;
    alertedIds.current.delete(key);
    const now = Date.now();
    setTimers(list => startCookTimer(list, { id: key, step, cue: index, purpose: cue.purpose, recipeId: recipe.id, recipeTitle: recipe.title, duration: cue.minutes * 60, remaining: cue.minutes * 60, endsAt: now + cue.minutes * 60000, alerted: false }, now));
  }
  // Timers that belong to the cook, not to a step: "set a timer for the rice". They run, pause, rename, and cancel on their own.
  function addManualTimer(seconds: number, label: string) {
    if (!recipe || !(seconds > 0)) return;
    const cueIndex = cues.findIndex(cue => cue.minutes * 60 === seconds && label.toLowerCase() === cue.purpose.toLowerCase());
    if (cueIndex >= 0) { beginCue(cueIndex, cues[cueIndex]); return; }
    const purpose = (label || `${Math.max(1, Math.round(seconds / 60))} min`).trim();
    const name = purpose.charAt(0).toUpperCase() + purpose.slice(1);
    // Stable id so a retried voice/chip timer keeps one deadline instead of stacking copies.
    const key = `manual:${recipe.id}:${step}:${seconds}:${name.toLowerCase()}`;
    const now = Date.now();
    setTimers(list => startCookTimer(list, { id: key, manual: true, step, purpose: name, recipeId: recipe.id, recipeTitle: recipe.title, duration: seconds, remaining: seconds, endsAt: now + seconds * 1000, alerted: false }, now));
  }
  function cancelTimers(id: string) {
    setTimers((list) => id === 'all' ? [] : list.filter((item) => (item.id || `${item.step}:${item.cue ?? 0}`) !== id));
  }
  // What the voice layer and the live tools both see: every timer with its time left, worked out from the stored end time.
  const timersView = timers.map((item) => ({ id: item.id || `${item.step}:${item.cue ?? 0}`, label: item.purpose || `Step ${item.step + 1} timer`, seconds: timerSeconds(item) ?? 0, running: item.endsAt != null, step: item.step, manual: item.manual }));
  const [finishAsk, setFinishAsk] = useState(false);
  const mate = useCookCompanion({ recipe: (recipe as never) || null, shownSteps, step, stepIngredients: needed, timers: timersView, cancelTimer: cancelTimers, setStep, askFinish: () => setFinishAsk(true) });
  const startedFor = React.useRef<number | null>(null);
  // A new step starts its own clock, so "how long has this been going" is about this step. A restored session keeps its own.
  useEffect(() => {
    if (!restored || startedFor.current === step) return;
    if (startedFor.current !== null) mate.startStepClock();
    startedFor.current = step;
  }, [step, restored]);
  const wake = useWakeLock(keepAwake && !done);
  useEffect(() => { AsyncStorage.getItem('cuisine.cookText').then((value) => { const size = Number(value); if (value !== null && Number.isInteger(size) && size >= 0 && size <= 3) setTextSize(size); }).catch(() => undefined); }, []);
  const changeText = (delta: number) => setTextSize((value) => { const next = Math.min(3, Math.max(0, value + delta)); AsyncStorage.setItem('cuisine.cookText', String(next)).catch(() => undefined); return next; });
  const stepFont = [22, 27, 33, 40][textSize];
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  useEffect(() => { timerSoundEnabled().then(setSoundOn).catch(() => undefined); }, []);
  useEffect(() => { kitchen.pantry().then((rows) => setStock(Array.isArray(rows) ? rows : [])).catch(() => setStock([])); }, []);

  useEffect(() => {
    if (!recipe) return;
    let live = true;
    restoring.current = true;
    setRestored(false); setStep(0); setDone(false); finished.current = false;
    mate.replace(emptyCompanion()); startedFor.current = null;
    setPlanContext(parseCookPlan(params));
    kitchen.cook().then((saved) => {
      if (!live) return;
      const savedTimers: CookTimer[] = Array.isArray((saved as { timers?: CookTimer[] } | null)?.timers) ? (saved as { timers: CookTimer[] }).timers : saved?.timer ? [saved.timer] : [];
      const requested = parseCookPlan(params);
      const samePlan = !requested || (saved?.plan?.start === requested.start && saved.plan.day === requested.day && saved.plan.meal === requested.meal);
      if (saved && !saved.timersOnly && saved.recipeId === recipe.id && samePlan) {
        setCompletedSteps((saved.completedSteps || []).filter(value => Number.isInteger(value) && value >= 0 && value < (recipe.steps?.length || 0)));
        if (!requested) setPlanContext(saved.plan);
        if(!params.servings&&saved.servings)setTargetServings(saved.servings);
        const last = Math.max(0, (recipe.steps?.length || 1) - 1);
        setStep(Math.min(saved.step, last));
        startedFor.current = Math.min(saved.step, last);
        mate.replace(restoreCompanion(saved.companion));
        setTimers(savedTimers.filter((item) => !item.recipeId || item.recipeId === recipe.id));
        setPrepared(Array.isArray(saved.prepared) ? saved.prepared.filter((key) => typeof key === 'string').slice(0, 80) : []);
      } else if (saved) {
        setCompletedSteps([]);
        mate.replace(emptyCompanion()); startedFor.current = null;
        setPrepared([]);
        // Another recipe was being cooked. Its timers keep running here, and this recipe gets back any timers it had.
        setTimers(savedTimers.filter((item) => item.recipeId === recipe.id));
      }
      setElsewhere(savedTimers.filter((item) => item.recipeId && item.recipeId !== recipe.id));
      restoring.current = false;
      setRestored(true);
      setRemoteCook(null); setRemoteLeft(false); syncVersion.current = 0;
      void cookSync.fetchOne(recipe.id).then((remote) => { if (live && remote && remote.status === 'active') { syncVersion.current = remote.version; setRemoteCook(remote); } });
    });
    return () => {
      live = false;
    };
  }, [recipe, params.planStart, params.planDay, params.planMeal]);

  const showRemote = Boolean(remoteCook && !remoteLeft && remoteCook.step !== step);
  useEffect(() => {
    if (!recipe || !restored || finished.current || showRemote) return;
    const handle = setTimeout(() => {
      void cookSync.push({ recipeId: recipe.id, title: recipe.title, status: done ? 'completed' : 'active', step, completedSteps, servings: targetServings || recipe.servings, prepared, timers: [...timers, ...elsewhere].filter((item) => !item.recipeId || item.recipeId === recipe.id).map((item) => ({ id: item.id || `${item.step}:${item.cue ?? 0}`, label: item.purpose || `Step ${item.step + 1} timer`, endsAt: item.endsAt, remaining: item.remaining, running: item.endsAt != null })), preferences: { units: unitSystem },
        // The cook's own reports, thermometer readings, mode and warnings. Never a photo, and never free text.
        mode: mate.companion.mode, guidancePaused: mate.companion.guidancePaused, observations: mate.companion.observations, temperatures: mate.companion.temperatures, substitutions: mate.companion.substitutions, adjustments: mate.companion.adjustments, warnings: mate.companion.warnings, history: mate.companion.history }, syncVersion.current).then((out) => {
        if (!out) return;
        if (out.ok) syncVersion.current = out.version;
        else if (out.conflict) { syncVersion.current = out.conflict.version; setRemoteCook(out.conflict); setRemoteLeft(false); }
      });
    }, 2500);
    return () => clearTimeout(handle);
  }, [step, completedSteps, prepared, timers, restored, recipe, showRemote, unitSystem, targetServings, mate.companion]);

  useEffect(() => {
    if (!recipe || !restored || restoring.current || finished.current) return;
    const session = { recipeId: recipe.id, title: recipe.title, revision: recipe.revision, updatedAt: Date.now(), servings:recipe.servings, step, completedSteps, prepared, timer:timers[0] || null, timers: [...timers, ...elsewhere], companion: mate.companion, ...(planContext ? { plan: planContext } : {}) };
    sessionWrites.current = sessionWrites.current.catch(() => undefined).then(() => kitchen.saveCook(session)).catch(() => { setNote('Cooking progress could not be saved on this device.'); });
  }, [step, completedSteps, restored, recipe, planContext, timers, elsewhere, prepared, mate.companion]);

  useEffect(() => {
    if (!anyRunning) return;
    const interval = setInterval(() => tick(value => value + 1), 250);
    return () => clearInterval(interval);
  }, [anyRunning]);

  useEffect(() => {
    const due = timers.filter((item) => item.endsAt != null && timerSeconds(item) === 0 && !item.alerted);
    if (!due.length) return;
    setTimers((list) => list.map((item) => due.some((done) => (done.id || done.step) === (item.id || item.step) && done.step === item.step && (done.cue ?? 0) === (item.cue ?? 0)) ? { ...pauseTimer(item)!, alerted: true } : item));
    for (const item of due) {
      const key = item.id || `${item.step}:${item.cue ?? 0}`;
      if (alertedIds.current.has(key)) continue;
      alertedIds.current.add(key);
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.([200, 100, 200]);
      if (soundOn) {
        const heard = previewTimerSound();
        if (heard === 'blocked') setSoundNote('The browser blocked the sound until you tap Preview sound. The timer still shows Timer finished on this page.');
      }
      const notice = notifyTimerFinished(`${item.purpose || 'Timer finished'}`, `${item.recipeTitle || 'This recipe'}. Check that it is ready. Closing the browser stops this alert.`);
      if (notice === 'denied') setSoundNote('Notifications are off in this browser. The timer still shows Timer finished on this page. Closing the browser stops the alert.');
    }
  // A timer ends with the passing of time, not with a change to the timer list, so every clock tick checks again.
  }, [timers, soundOn, clockTick]);

  // Timers from another recipe still finish out loud. They are a reminder, and they do not move this recipe.
  useEffect(() => {
    const due = elsewhere.filter((item) => item.endsAt != null && timerSeconds(item) === 0 && !item.alerted);
    if (!due.length) return;
    setElsewhere((list) => list.map((item) => due.includes(item) ? { ...pauseTimer(item)!, alerted: true } : item));
    for (const item of due) {
      const key = item.id || `${item.recipeId}:${item.step}:${item.cue ?? 0}`;
      if (alertedIds.current.has(key)) continue;
      alertedIds.current.add(key);
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.([200, 100, 200]);
      if (soundOn) previewTimerSound();
      notifyTimerFinished(`${item.purpose || 'Timer finished'}`, `${item.recipeTitle || 'Another recipe'}. Check that it is ready. Closing the browser stops this alert.`);
    }
  }, [elsewhere, soundOn, clockTick]);

  async function finishCooking(status: 'finished' | 'ended' = 'finished') {
    if (!recipe || completing.current) return false;
    completing.current = true;
    finished.current = true;
    setDone(true); setTimers([]); setCompletionError('');
    try {
      await sessionWrites.current;
      let message = status === 'finished' ? 'Cooking complete.' : 'Cook ended early.';
      if (status === 'finished' && planContext) {
        const stored = ((await kitchen.mealPlan()) as Week) || {};
        const current = { ...stored, start: stored.start || isoDay(startOf(stored)) };
        const next = completedPlan(current, planContext, recipe.id);
        if (next) { if (next !== current) await kitchen.saveMealPlan(next); message = 'Marked as cooked in your plan.'; }
        else message = 'Your plan has changed. This cook was finished without changing another meal.';
      }
      const keep = elsewhere.filter((item) => item.endsAt != null || (item.remaining ?? 0) > 0);
      await kitchen.saveCookOutcome({ title: recipe.title, recipeId: recipe.id, revision: recipe.revision, servings: recipe.servings, status, lastStep: step, at: Date.now() });
      await kitchen.saveCook(keep.length && keep[0].recipeId ? { recipeId: keep[0].recipeId, title: keep[0].recipeTitle || 'Recipe', step: 0, timers: keep, timersOnly: true } : null);
      if (status === 'finished') {
        void discoveryEvent({id:`recipe:${recipe.id}`, kind:'recipe', recipe, reason:''},'cook_complete').catch(()=>{});
        void chefMemory.recordCook(recipe.id);
      }
      void cookSync.drop(recipe.id);
      setNote(message);
      if (status === 'finished' && !cookKey.current) {
        cookKey.current = `cook:${recipe.id}:${Date.now()}`;
        const rows = proposals(recipe, await kitchen.pantry().catch(() => []));
        if (rows.length) setUses(rows);
      }
      return true;
    } catch { setCompletionError('Could not save completion. Try again.'); return false; }
    finally { completing.current = false; }
  }

  function go(next: number) {
    if (next >= steps.length) { setFinishAsk(true); return; }
    setStep(Math.max(0, next));
  }

  function markCookStep() {
    setCompletedSteps(previous => previous.includes(step) ? previous : [...previous, step]);
    go(step + 1);
  }

  // Arrow keys move between steps when cooking from a laptop.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement)?.tagName === 'INPUT') return;
      if (event.key === 'ArrowRight') go(step + 1);
      if (event.key === 'ArrowLeft') go(step - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  async function addMissing() {
    if (!recipe || !gap || gap.ready) return;
    const currentList = await kitchen.shop();
    const wanted = recipe.ingredients.filter((item) => gap.missing.some((name) => name.toLowerCase() === item.name.toLowerCase()));
    const extras = wanted
      .filter((item) => !currentList.some((row) => row.name.toLowerCase() === item.name.toLowerCase()))
      .map((item) => ({ id: `${recipe.id}-${item.name}`, name: item.name, amount: [item.amount, item.unit].filter(Boolean).join(' '), done: false }));
    if (extras.length) await kitchen.saveShop([...currentList, ...extras]);
    setNote(extras.length ? `Added ${extras.map((item) => item.name).join(', ')} to your list.` : `Already on your list: ${wanted.map((item) => item.name).join(', ')}.`);
  }

  const cookView = { title: recipe?.title || '', step, total: shownSteps.length, instruction: shownSteps[step] || '', timers: timersView };
  const liveCooking = React.useRef({ step, advance: mate.cooking.advance, run: mate.cooking.run, addManualTimer, cookView, finishCooking, markCookStep });
  liveCooking.current = { step, advance: mate.cooking.advance, run: mate.cooking.run, addManualTimer, cookView, finishCooking, markCookStep };

  const talkToChloe = (text?: string) => {
    if (!recipe) return;
    openChloeMode({
      recipeId: recipe.id,
      recipeRevision: recipe.revision,
      servings: targetServings || recipe.servings,
      getStep: () => liveCooking.current.step,
      getCookView: () => liveCooking.current.cookView,
      markCookStep: () => liveCooking.current.markCookStep(),
      finishCook: status => liveCooking.current.finishCooking(status),
      text,
      cooking: {
        advance: (direction, fromStep) => liveCooking.current.advance(direction, fromStep),
        run: (name, args) => liveCooking.current.run(name, args),
        timer: (seconds, label) => {
          liveCooking.current.addManualTimer(seconds, label);
          return { ok: true, seconds, label: label || 'Timer' };
        },
      },
    });
  };

  const openedChloe = React.useRef('');
  const talkToChloeRef = React.useRef(talkToChloe);
  talkToChloeRef.current = talkToChloe;
  useEffect(() => {
    if (params.chloe !== '1' || !recipe || !restored || done || recipe.quality?.status === 'blocked') return;
    const key = recipe.id + ':' + (recipe.revision || '');
    if (openedChloe.current === key) return;
    openedChloe.current = key;
    talkToChloeRef.current();
  }, [params.chloe, recipe, restored, done]);

  if (!recipe) {
    return (
      <Page title="Cooking">
        <Status loading={loading} error={error ? "Couldn't load this recipe." : ''} onRetry={reload}>{null}</Status>
      </Page>
    );
  }

  if (recipe.quality?.status === 'blocked') {
    return <Page title="Recipe needs review"><Text style={{ color: colors.text }}>Cooking is paused for this revision.</Text></Page>;
  }

  const chefOpen = handsFreeOpen && !done;
  // Phone and chef-open: hide the step photo so Guided / Ask Chef stay reachable (known 390 px cover bug).
  const phone = windowWidth < 480;
  const hideStepPhoto = chefOpen || (phone && windowHeight < 780);
  const tight = chefOpen && (phone || windowHeight < 900);
  const panelHeight = Math.max(220, Math.min(phone ? 320 : 380, Math.round(windowHeight * (phone ? 0.38 : 0.45))));
  const stepPhotoHeight = phone ? 160 : 260;


  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.cookTop, { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line, paddingTop: Math.max(12, insets.top) }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Leave cooking mode" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/home/recipe/${recipe.id}`))} style={styles.cookIcon}>
          <Icon name="close" color={colors.text} size={22} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 16 }}>{done ? 'Finished' : `Step ${step + 1} of ${steps.length}`}</Text>
          <Text numberOfLines={1} style={[styles.meta, { color: colors.textMuted }]}>{recipe.title} · {recipe.servings} servings</Text>
        </View>
        {!done ? <>
          <Pressable accessibilityRole="button" accessibilityLabel="Talk with Chloe about this recipe" onPress={() => talkToChloe()} style={styles.cookIcon}>
            <Icon name="sparkle" color={colors.accent} size={22} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Cooking controls" accessibilityState={{ expanded: handsFreeOpen }} onPress={() => setHandsFreeOpen((value) => !value)} style={styles.cookIcon}>
            <Icon name="pen" color={handsFreeOpen ? colors.terracotta : colors.accent} size={20} />
          </Pressable>
        </> : null}
      </View>
      {recipe.servings!==data?.recipe.servings?<Text style={{color:colors.warning, lineHeight:22, paddingHorizontal:20}}>Amounts are adjusted to {recipe.servings} servings, in the ingredients and wherever a step states one. An amount in words, like “a splash”, stays as written. Cooking times, pan size, oven temperature, and seasoning to taste are not scaled. Go by the heat and the signs in each step, and taste as you go.</Text>:null}
      <View accessibilityRole="progressbar" accessibilityLabel={`Step ${done ? steps.length : step + 1} of ${steps.length}`} accessibilityValue={{ min: 0, max: steps.length, now: done ? steps.length : step + 1 }} style={[styles.progress, { backgroundColor: colors.surfaceSoft }]}>
        <View style={[styles.progressFill, { backgroundColor: colors.accentFill, width: `${steps.length ? Math.round(((done ? steps.length : step + 1) / steps.length) * 100) : 0}%` }]} />
      </View>
      {!done && !tight ? <View style={{ paddingHorizontal: 20, paddingTop: 10, gap: 8 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: overview }} onPress={() => setOverview((open) => !open)} style={{ minHeight: 44, justifyContent: 'center', paddingRight: 8 }}>
            <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{overview ? 'Hide all steps' : 'All steps'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Smaller step text" disabled={textSize === 0} onPress={() => changeText(-1)} style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', opacity: textSize === 0 ? 0.4 : 1 }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>A−</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Larger step text" disabled={textSize === 3} onPress={() => changeText(1)} style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', opacity: textSize === 3 ? 0.4 : 1 }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 20 }}>A+</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Units: ${UNIT_LABELS[unitSystem]}. Tap to change.`} onPress={() => chooseUnits(UNIT_SYSTEMS[(UNIT_SYSTEMS.indexOf(unitSystem) + 1) % UNIT_SYSTEMS.length])} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 }}>
            <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>Units: {UNIT_LABELS[unitSystem]}</Text>
          </Pressable>
          <Pressable accessibilityRole="switch" aria-checked={keepAwake} accessibilityState={{ checked: keepAwake }} accessibilityLabel="Keep the screen on while cooking" onPress={() => setKeepAwake((value) => !value)} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: keepAwake && wake === 'on' ? colors.success : colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>{!keepAwake ? 'Screen may sleep' : wake === 'on' ? 'Screen stays on' : wake === 'unsupported' ? 'This browser may let the screen sleep' : wake === 'blocked' ? 'Screen may sleep (blocked)' : 'Screen stays on…'}</Text>
          </Pressable>
        </View>
        {overview ? <View style={{ gap: 4, paddingBottom: 8 }}>
          {steps.map((text, index) => <Pressable key={index} accessibilityRole="button" accessibilityState={{ selected: index === step }} onPress={() => { setStep(index); setOverview(false); }} style={{ flexDirection: 'row', gap: 10, padding: 10, borderRadius: 12, backgroundColor: index === step ? colors.accentSoft : colors.surface }}>
            <Text style={{ color: index < step ? colors.textMuted : colors.text, fontFamily: 'Figtree_700Bold', width: 22 }}>{index < step ? '✓' : index + 1}</Text>
            <Text numberOfLines={2} style={{ flex: 1, color: index < step ? colors.textMuted : colors.text, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>{text}</Text>
            {timers.some((item) => item.step === index) ? <Icon name="clock" size={14} color={colors.accent} /> : null}
          </Pressable>)}
        </View> : null}
      </View> : null}

      <ScrollView style={{ flex: 1, minHeight: 0 }} contentContainerStyle={[styles.cookBody, chefOpen ? { paddingBottom: 16 } : null]}>
        <View style={[styles.column, { maxWidth: 720 }]}>
          {gap && !gap.ready && step === 0 && !done ? (
            <View style={[styles.banner, { backgroundColor: colors.warningSoft }]}>
              <Icon name="basket" size={20} color={colors.warning} />
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>{gap.used.length ? `You have ${gap.used.join(', ')}.` : 'Nothing from this recipe is in your pantry yet.'} Still need {gap.missing.join(', ')}.</Text>
                <Pressable accessibilityRole="button" onPress={addMissing} hitSlop={8}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Add them to my list</Text></Pressable>
              </View>
            </View>
          ) : null}
          {showRemote && remoteCook ? <View accessibilityRole="alert" style={{ gap: 8, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>You were on step {remoteCook.step + 1} of this recipe on another device.</Text>
            <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Last saved {new Date(remoteCook.updatedAt).toLocaleString()}. Timers are not carried over, so check anything on the stove yourself.</Text>
            <Button label={`Continue from step ${remoteCook.step + 1}`} onPress={() => { const last = Math.max(0, (recipe.steps?.length || 1) - 1); setStep(Math.min(remoteCook.step, last)); startedFor.current = Math.min(remoteCook.step, last); mate.replace(restoreCompanion(remoteCook as never)); setPrepared(remoteCook.prepared.slice(0, 80)); setCompletedSteps(remoteCook.completedSteps || []); if (remoteCook.servings) setTargetServings(remoteCook.servings); setRemoteLeft(true); }} />
            <Button label="Keep this device's place" variant="secondary" onPress={() => setRemoteLeft(true)} />
          </View> : null}
          {offlineCopy ? <Text accessibilityLiveRegion="polite" style={{ color: colors.warning, lineHeight: 22 }}>You are offline. This is the copy saved on this device. Steps and timers work. Voice recognition and the live coach need the internet.</Text> : null}
          {elsewhere.length ? <View style={{ gap: 8 }}>
            <Text style={[styles.tileLabel, { color: colors.textMuted }]}>Timers from another recipe</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {elsewhere.map((item) => { const seconds = timerSeconds(item) ?? 0; const finishedTimer = seconds === 0; const key = item.id || `${item.recipeId}:${item.step}:${item.cue ?? 0}`; return <View key={key} style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: finishedTimer ? colors.accentFill : colors.surface }}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.recipeTitle || 'that recipe'}. ${item.purpose || 'Timer'}. ${finishedTimer ? 'Timer finished' : clock(seconds)}`} onPress={() => router.push(`/cook/${item.recipeId}`)} style={{ minHeight: 44, paddingLeft: 14, paddingRight: 8, justifyContent: 'center' }}>
                  <Text style={{ color: finishedTimer ? colors.onAccent : colors.text, fontFamily: 'Figtree_700Bold', fontSize: 13 }}>{`${item.recipeTitle || 'Recipe'} · ${item.purpose || 'Timer'} · ${finishedTimer ? 'Timer finished' : clock(seconds)}`}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Dismiss ${item.purpose || 'timer'} from ${item.recipeTitle || 'that recipe'}`} onPress={() => setElsewhere((list) => list.filter((entry) => entry !== item))} style={{ minHeight: 44, minWidth: 40, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: finishedTimer ? colors.onAccent : colors.textMuted, fontSize: 18 }}>×</Text>
                </Pressable>
              </View>; })}
            </View>
          </View> : null}
          {timers.some((item) => item.step !== step && !item.manual) ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {timers.filter((item) => item.step !== step && !item.manual).map((item) => { const seconds = timerSeconds(item) ?? 0; const finishedTimer = seconds === 0; return <Pressable key={item.id || `${item.step}:${item.cue ?? 0}`} accessibilityRole="button" accessibilityLabel={`Timer for step ${item.step + 1}: ${item.purpose || 'this step'}. ${finishedTimer ? 'Timer finished' : clock(seconds)}. ${item.recipeTitle || ''}`} onPress={() => setStep(item.step)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 999, backgroundColor: finishedTimer ? colors.accentFill : colors.surface, borderWidth: 1, borderColor: colors.line }}>
              <Icon name="clock" size={14} color={finishedTimer ? colors.onAccent : colors.text} />
              <Text style={{ color: finishedTimer ? colors.onAccent : colors.text, fontFamily: 'Figtree_700Bold', fontSize: 13 }}>{`${item.recipeTitle ? `${item.recipeTitle} · ` : ''}Step ${item.step + 1}${item.purpose ? ` · ${item.purpose}` : ''} · ${finishedTimer ? 'Timer finished' : clock(seconds)}${item.endsAt == null && seconds ? ' · paused' : ''}`}</Text>
            </Pressable>; })}
          </View> : null}
          {timers.some((item) => item.manual) ? <View style={{ gap: 8 }}>
            <Text style={[styles.tileLabel, { color: colors.textMuted }]}>Your timers</Text>
            {timers.filter((item) => item.manual).map((item) => {
              const seconds = timerSeconds(item) ?? 0;
              const finishedTimer = seconds === 0;
              const active = item.endsAt != null;
              const id = item.id || '';
              const ink = finishedTimer ? colors.onAccent : colors.text;
              return <View key={id} style={{ gap: 6, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: finishedTimer ? colors.accentFill : colors.surface }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Icon name="clock" size={22} color={finishedTimer ? colors.onAccent : colors.accent} />
                  <Text accessibilityRole={finishedTimer ? 'alert' : 'text'} accessibilityLiveRegion={finishedTimer ? 'assertive' : 'none'} style={{ color: ink, fontFamily: 'Figtree_700Bold', fontSize: 26, lineHeight: 32 }}>{finishedTimer ? 'Timer finished' : clock(seconds)}{!active && !finishedTimer ? ' · paused' : ''}</Text>
                  <TextInput accessibilityLabel="Timer name" value={item.purpose || ''} onChangeText={(value) => patchTimer(id, { ...item, purpose: value.slice(0, 40) })} placeholder="Name this timer" placeholderTextColor={colors.textMuted} style={{ flex: 1, minWidth: 90, color: ink, fontFamily: 'Figtree_600SemiBold', fontSize: 15, minHeight: 36, paddingVertical: 4, textAlign: 'right' }} />
                </View>
                {finishedTimer ? <Text style={[styles.meta, { color: colors.onAccent }]}>A finished timer is a reminder to check the food. It does not mean the food is done.</Text> : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {finishedTimer ? <>
                    <Chip icon="plus" label="1 more minute" onPress={() => patchTimer(id, { ...item, remaining: 60, endsAt: Date.now() + 60000, alerted: false })} />
                    <Chip icon="close" label="Dismiss" onPress={() => patchTimer(id, null)} />
                  </> : <>
                    <Chip icon="clock" label={active ? 'Pause' : 'Resume'} onPress={() => patchTimer(id, active ? pauseTimer(item) : resumeTimer(item))} />
                    <Chip icon="plus" label="1 min" onPress={() => patchTimer(id, extendTimer(item, 60))} />
                    <Chip icon="close" label="Cancel" onPress={() => patchTimer(id, null)} />
                  </>}
                </View>
              </View>;
            })}
          </View> : null}
      {done ? (
            <View style={{ alignItems: 'center', gap: 12, paddingTop: 24 }}>
              <View style={[styles.doneMark, { backgroundColor: colors.accentSoft }]}><Icon name="sparkle" size={36} color={colors.accent} /></View>
              <Text style={[styles.title, { color: colors.text, fontSize: 30, textAlign: 'center' }]}>Enjoy your {recipe.title}!</Text>
              <Text style={[styles.lede, { color: colors.textMuted, textAlign: 'center' }]}>That's every step. Take a photo or share it with your cooking friends.</Text>
              {uses ? (
                <View style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.line, width: '100%', padding: 16, gap: 10 }]}>
                  <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>What did you use from your pantry?</Text>
                  <Text style={[styles.meta, { color: colors.textMuted }]}>Adjust the scaled recipe amounts to match what you actually used. Uncheck anything you bought separately or skipped.</Text>
                  {uses.map((row, index) => (
                    <View key={`${row.name}-${index}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Pressable accessibilityLabel={`Used ${row.name} from pantry`} accessibilityRole="checkbox" aria-checked={row.checked} accessibilityState={{ checked: row.checked }} onPress={() => setUses((list) => list?.map((item, place) => (place === index ? { ...item, checked: !item.checked } : item)) || null)} style={{ flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={[styles.check, { borderColor: row.checked ? colors.accentFill : colors.line, backgroundColor: row.checked ? colors.accentFill : 'transparent' }]}>
                        {row.checked ? <Text style={{ color: colors.onAccent, fontSize: 12, fontFamily: 'Figtree_700Bold' }}>✓</Text> : null}
                      </View>
                      <Text style={{ color: colors.text, fontFamily: 'Figtree_500Medium', fontSize: 15 }}>{row.name}</Text>
                    </Pressable>
                    <TextInput accessibilityLabel={`Amount used of ${row.name}`} value={row.quantity} editable={row.checked} keyboardType="decimal-pad"
                      onChangeText={(quantity) => setUses((list) => list?.map((item, place) => place === index ? { ...item, quantity } : item) || null)}
                      style={{ minHeight: 44, minWidth: 60, paddingHorizontal: 8, color: colors.text, backgroundColor: colors.surfaceSoft, borderRadius: 8 }} />
                    <Text style={[styles.meta, { color: colors.textMuted }]}>{row.unit}</Text>
                    </View>
                  ))}
                  <Button label="Update pantry" disabled={!uses.some((row) => row.checked) || uses.some((row) => row.checked && !(parseQuantity(row.quantity) > 0))} onPress={async () => {
                    if (savingCook.current) return;
                    savingCook.current = true;
                    try {
                      const stock = await kitchen.pantry();
                      const result = deduct(stock, (uses || []).filter((row) => row.checked));
                      const saved = await kitchen.commitPantry(result.items, `Cooked ${recipe.title}`, cookKey.current);
                      cookKey.current = ''; setUses(null);
                      setNote(saved ? (result.notes.join(' ') || 'My Kitchen was updated. You can undo that on My Kitchen.') : 'This cook was already taken out of My Kitchen.');
                    } catch { setNote('Could not update My Kitchen. Your quantities have not been confirmed; please try again.'); }
                    finally { savingCook.current = false; }
                  }} />
                  <Button label="Skip pantry update" variant="secondary" onPress={() => { if (!savingCook.current) setUses(null); }} />
                </View>
              ) : null}
              {completionError ? <View style={{ width: '100%', gap: 10 }}><Text style={{ color: colors.error }}>{completionError}</Text><Button label="Retry saving completion" onPress={() => void finishCooking()} /></View> : null}
              {note && note !== 'Cooking complete.' ? <Text style={[styles.meta, { color: colors.success, textAlign: 'center' }]}>{note}</Text> : null}
              {/* One clear way out; everything else is a quiet follow-up. */}
              <View style={{ width: '100%', gap: 12 }}>
                <Button label="Return home" onPress={() => router.replace('/home')} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
                  {[
                    { label: 'View recipe', go: () => router.push(`/home/recipe/${recipe.id}`) },
                    { label: 'Save result', go: async () => { try { const ids = await kitchen.saved(); if (!ids.includes(recipe.id)) await kitchen.saveSaved([...ids, recipe.id]); setNote('Saved in your cookbook. The public recipe was not changed.'); } catch { setNote('Could not save this recipe on this device.'); } } },
                    { label: 'Share cooking experience', go: () => router.push(`/challenges/feed?compose=post&recipe=${encodeURIComponent(recipe.id)}`) },
                    { label: 'Start another recipe', go: () => router.push('/explore') },
                    { label: 'Make a video of this', go: () => router.push(`/studio/create?recipe=${encodeURIComponent(recipe.id)}`) },
                  ].map((action) => <Pressable key={action.label} accessibilityRole="button" onPress={action.go} style={({ pressed }) => ({ minHeight: 44, borderRadius: 22, paddingHorizontal: 14, justifyContent: 'center', borderWidth: 1, borderColor: colors.line, backgroundColor: pressed ? colors.surfaceSoft : colors.surface })}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{action.label}</Text></Pressable>)}
                </View>
              </View>
            </View>
          ) : current ? (
            <>
              {hideStepPhoto ? null : <View style={[styles.stepPhoto, { height: stepPhotoHeight, backgroundColor: colors.surfaceSoft }]}><DishPhoto recipe={recipe} style={[styles.stepPhoto, { height: stepPhotoHeight, marginHorizontal: 0, marginTop: 0 }]} /></View>}
              <View style={[styles.currentInstruction, { backgroundColor: colors.surface, borderColor: colors.line }]}>
                <Text accessibilityRole="header" style={[styles.stepText, { color: colors.text, fontSize: stepFont, lineHeight: Math.round(stepFont * 1.3) }]}>{addOtherAmounts(addOtherTemperature(scaleStepText(current, recipe.ingredients || [], 1), unitSystem), unitSystem)}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Repeat this step" onPress={() => setRepeatLine(`Step ${step + 1}. ${shownSteps[step] || ''}`)} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 24, borderWidth: 1, borderColor: colors.line }}>
                    <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>Repeat this step</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="Help with this step" onPress={() => talkToChloe(`I'm on step ${step + 1} of ${recipe.title}, for ${recipe.servings} servings. The step says: ${shownSteps[step] || ''}. Start with that instruction, in one or two short sentences.`)} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 24, backgroundColor: colors.accentFill }}>
                    <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>Help with this step</Text>
                  </Pressable>
                </View>
                {repeatLine ? <Text accessibilityLiveRegion="polite" style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 16, lineHeight: 24, marginTop: 10 }}>{repeatLine}</Text> : null}
              </View>
              {(() => {
                // The tip only repeats what this step itself says about heat and doneness. Nothing is invented.
                const guide = readStep(current);
                if (!guide.heat && !guide.ready) return null;
                return <View style={[styles.stepTip, { backgroundColor: colors.accentSoft }]}>
                  <Icon name="bulb" size={20} color={colors.accent} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>Tip</Text>
                    <Text style={{ color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 }}>{[guide.heat && `Heat: ${guide.heat}.`, guide.ready && `Ready when ${guide.ready}.`].filter(Boolean).join(' ')}</Text>
                  </View>
                </View>;
              })()}
              {techniquesInStep(current).slice(0, 3).map((technique) => (
                <View key={technique.id} style={{ gap: 6 }}>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: openTechnique === technique.id }} onPress={() => setOpenTechnique((value) => (value === technique.id ? null : technique.id))} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
                    <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>{openTechnique === technique.id ? `Hide: how to ${technique.name}` : `How to ${technique.name}`}</Text>
                  </Pressable>
                  {openTechnique === technique.id ? <View style={{ gap: 6, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
                    <Text style={{ color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 23 }}>{technique.how}</Text>
                    {technique.ready ? <Text style={{ color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 23 }}>Ready when: {technique.ready}</Text> : null}
                    {technique.safety ? <Text style={{ color: colors.warning, fontFamily: 'Figtree_600SemiBold', fontSize: 14, lineHeight: 21 }}>Safety: {technique.safety}</Text> : null}
                    <Text style={{ color: colors.textMuted, fontSize: 13 }}>Written guide. Cuisine has no approved video for this technique.</Text>
                  </View> : null}
                </View>
              ))}
              {needed.length ? (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.tileLabel, { color: colors.textMuted }]}>In this step</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {needed.map((item) => (
                      <View key={`${item.name}-${item.note}`} style={[styles.chip, { backgroundColor: colors.surface, borderColor: colors.line }]}>
                        <IngredientMark name={item.name} />
                        <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{(() => { const shown = convertForDisplay(item.amount, item.unit, unitSystem); return [amountLabel(shown.amount, shown.unit, item.name), item.note].filter(Boolean).join(' · '); })()}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : <Text style={{ color: colors.textMuted, lineHeight: 22 }}>Use the ingredient list for measured amounts and follow this step’s instructions.</Text>}
              {(recipe.ingredients || []).length ? (() => {
                const list = recipe.ingredients || [];
                const key = (index: number) => `${index}`;
                const doneCount = list.filter((_, index) => prepared.includes(key(index))).length;
                const open = prepOpen;
                return (
                  <View style={{ gap: 8 }}>
                    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`Get ready. ${doneCount} of ${list.length} ingredients prepared.`} onPress={() => setPrepOpen((value) => !value)} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
                      <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>{open ? `Hide get-ready list · ${doneCount} of ${list.length} prepared` : `Get ready · ${doneCount} of ${list.length} prepared`}</Text>
                    </Pressable>
                    {open ? <View style={{ gap: 4, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
                      <Text style={{ color: colors.textMuted, fontSize: 13, lineHeight: 19 }}>Tick each one as it is measured and prepared. This is a help, not a gate: you can start cooking at any point.</Text>
                      {list.map((item, index) => {
                        const on = prepared.includes(key(index));
                        const shown = convertForDisplay(item.amount, item.unit, unitSystem);
                        const label = [amountLabel(shown.amount, shown.unit, item.name), item.note].filter(Boolean).join(' · ');
                        return (
                          <Pressable key={`${item.name}-${index}`} accessibilityRole="checkbox" aria-checked={on} accessibilityState={{ checked: on }} accessibilityLabel={`${label}${item.optional ? ', optional' : ''}`} onPress={() => setPrepared((value) => (value.includes(key(index)) ? value.filter((entry) => entry !== key(index)) : [...value, key(index)]))} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                            <SoftMark on={on} />
                            <Text style={{ flex: 1, color: on ? colors.textMuted : colors.text, textDecorationLine: on ? 'line-through' : 'none', fontFamily: 'Figtree_500Medium', fontSize: 15 }}>{label}{item.optional ? ' · optional' : ''}</Text>
                          </Pressable>
                        );
                      })}
                    </View> : null}
                  </View>
                );
              })() : null}
              {!cues.length && (minutes || timerState) ? (
                <View style={[styles.timer, { backgroundColor: left === 0 ? colors.accentFill : colors.surface, borderColor: colors.line }]}>
                  <View style={styles.timerRow}>
                    <Icon name="clock" size={26} color={left === 0 ? colors.onAccent : colors.accent} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.timerValue, { color: left === 0 ? colors.onAccent : colors.text }]}>{left === null ? clock((minutes || 0) * 60) : left === 0 ? "Time's up" : clock(left)}</Text>
                      <Text style={[styles.meta, { color: left === 0 ? colors.onAccent : colors.textMuted }]}>{left === 0 ? 'Check it is ready before moving on.' : timerState ? `Timer${timerState.step !== step ? ` for step ${timerState.step + 1} · continues while you cook` : ''}` : 'Timer'}</Text>
                    </View>
                    <TimerRing progress={left === null || !minutes ? 0 : 1 - left / (minutes * 60)} color={left === 0 ? colors.onAccent : colors.accentFill} track={left === 0 ? 'rgba(255,255,255,0.3)' : colors.surfaceSoft} />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                    {left === null ? (
                      <Chip icon="clock" label="Start timer" onPress={() => { setTimerState({step, remaining:(minutes || 0)*60, endsAt:Date.now()+(minutes || 0)*60000}); }} />
                    ) : left > 0 ? (
                      <>
                        <Chip icon="clock" label={running ? 'Pause' : 'Resume'} onPress={() => setTimerState(value => running ? pauseTimer(value) : resumeTimer(value))} />
                        <Chip icon="plus" label="1 min" onPress={() => setTimerState(value => extendTimer(value, 60))} />
                        <Chip icon="box" label="Reset" onPress={() => { setTimerState(null); }} />
                      </>
                    ) : (
                      <Chip icon="plus" label="1 more minute" onPress={() => { setTimerState({step:timerState?.step ?? step, remaining:60, endsAt:Date.now()+60000}); }} />
                    )}
                  </View>
                </View>
              ) : null}
              {cues.map((cue, index) => {
                const item = timers.find((timer) => !timer.manual && timer.step === step && (timer.cue ?? 0) === index) || null;
                const seconds = timerSeconds(item);
                const active = item?.endsAt != null;
                const span = item?.duration || cue.minutes * 60;
                const progress = seconds == null ? 0 : Math.min(1, Math.max(0, 1 - seconds / span));
                const finishedTimer = seconds === 0;
                return <View key={`${step}:${index}`} style={[styles.timer, { backgroundColor: finishedTimer ? colors.accentFill : colors.surface, borderColor: colors.line }]}>
                  <View style={styles.timerRow}>
                    <Icon name="clock" size={26} color={finishedTimer ? colors.onAccent : colors.accent} />
                    <View style={{ flex: 1 }}>
                      <Text accessibilityRole={finishedTimer ? 'alert' : 'text'} accessibilityLiveRegion={finishedTimer ? 'assertive' : 'none'} style={[styles.timerValue, { color: finishedTimer ? colors.onAccent : colors.text }]}>{seconds == null ? formatMinutes(cue.minutes) : finishedTimer ? 'Timer finished' : clock(seconds)}</Text>
                      <Text style={[styles.meta, { color: finishedTimer ? colors.onAccent : colors.textMuted }]}>Timer · {cue.purpose}</Text>
                    </View>
                    <TimerRing progress={progress} color={finishedTimer ? colors.onAccent : colors.accentFill} track={finishedTimer ? 'rgba(255,255,255,0.3)' : colors.surfaceSoft} />
                  </View>
                  <Text style={[styles.meta, { color: finishedTimer ? colors.onAccent : colors.textMuted }]}>{finishedTimer ? cue.check : cue.check}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                    {seconds == null ? <Chip icon="clock" label={index === 0 ? 'Start timer' : `Start ${cue.purpose}`} onPress={() => beginCue(index, cue)} /> : seconds > 0 ? <>
                      <Chip icon="clock" label={active ? 'Pause' : 'Resume'} onPress={() => item && patchTimer(item.id || `${step}:${index}`, active ? pauseTimer(item) : resumeTimer(item))} />
                      <Chip icon="plus" label="1 min" onPress={() => item && patchTimer(item.id || `${step}:${index}`, extendTimer(item, 60))} />
                      <Chip icon="box" label="Reset" onPress={() => item && patchTimer(item.id || `${step}:${index}`, null)} />
                    </> : <>
                      <Chip icon="plus" label="1 more minute" onPress={() => item && patchTimer(item.id || `${step}:${index}`, { ...item, remaining: 60, duration: item.duration, endsAt: Date.now() + 60000, alerted: false })} />
                      <Chip icon="clock" label="Restart" onPress={() => beginCue(index, cue)} />
                      <Chip icon="close" label="Dismiss" onPress={() => item && patchTimer(item.id || `${step}:${index}`, null)} />
                    </>}
                  </View>
                </View>;
              })}
              {!done ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {[5, 10, 15].map((value) => <Chip key={`add-${value}`} icon="plus" label={`${value} min timer`} onPress={() => addManualTimer(value * 60, '')} />)}
                <Chip icon="mic" label={soundOn ? 'Mute sound' : 'Enable sound'} onPress={() => { const next = !soundOn; setSoundOn(next); void setTimerSoundEnabled(next); setSoundNote(next ? '' : 'Sound is muted. The timer still shows Timer finished on this page.'); }} />
                <Chip icon="play" label="Preview sound" onPress={() => { const heard = previewTimerSound(); setSoundNote(heard === 'played' ? 'Sound preview played.' : heard === 'blocked' ? 'The browser blocked the sound. Tap the page, then preview again. Closing the browser stops alerts.' : 'This device has no timer sound.'); }} />
                <Chip icon="bell" label="Timer notifications" onPress={() => { void askTimerNotifications().then((result) => setSoundNote(result === 'granted' ? 'Notifications are allowed while this page is open. Closing the browser stops them.' : result === 'denied' ? 'Notifications are blocked in this browser. The timer still shows Timer finished here.' : 'This browser does not offer timer notifications. The timer still shows Timer finished here.')); }} />
              </View> : null}
              {soundNote ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted, lineHeight: 22 }}>{soundNote}</Text> : null}
            </>
          ) : null}
        </View>
      </ScrollView>

      {mate.advice && !done ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ maxHeight: Math.round(windowHeight * 0.32), borderTopWidth: 1, borderTopColor: mate.advice.urgent ? colors.error : colors.line, backgroundColor: mate.advice.urgent ? colors.errorSoft : colors.surface }}>
          <ScrollView contentContainerStyle={{ padding: 12, gap: 6 }}>
            <Text style={{ color: mate.advice.urgent ? colors.error : colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{mate.advice.urgent ? 'Safety first' : 'What to do'}</Text>
            {mate.advice.steps.map((line) => <Text key={line} style={{ color: colors.text, lineHeight: 21 }}>{line}</Text>)}
            <Button label={mate.advice.urgent ? 'I am safe, dismiss' : 'Got it'} variant="secondary" onPress={mate.dismissAdvice} />
          </ScrollView>
        </View>
      ) : null}
      {finishAsk && !done ? (
        <View accessibilityRole="alert" style={{ gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Chef asks to finish cooking {recipe.title}.</Text>
          <Text style={{ color: colors.textMuted }}>Nothing ends until you confirm. Your timers stay as they are.</Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Button label="Finish cooking" onPress={() => { setFinishAsk(false); void finishCooking(); }} />
            <Button label="Not now" variant="secondary" onPress={() => setFinishAsk(false)} />
          </View>
        </View>
      ) : null}
      {handsFreeOpen && !done ? <View style={{ height: panelHeight, flexGrow: 0, flexShrink: 0, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface, zIndex: 4 }}>
        <View style={{ padding: 8, flex: 1, minHeight: 0 }}>
            <HandsFree
              steps={shownSteps}
              step={step}
              ingredients={recipe.ingredients || []}
              stepIngredients={needed}
              substitutions={recipe.substitutions}
              pantry={voicePantry}
              timers={timers.map((item) => ({ id: item.id || `${item.step}:${item.cue ?? 0}`, label: item.purpose || `Step ${item.step + 1} timer`, seconds: timerSeconds(item) ?? 0, running: item.endsAt != null }))}
              cue={(() => { const index = cues.findIndex((cue, place) => !timers.some((item) => item.id === `${recipe.id}:${step}:${place}`)); return index >= 0 ? { minutes: cues[index].minutes, purpose: cues[index].purpose } : null; })()}
              recipe={{ title: recipe.title, ingredients: recipe.ingredients || [], steps: shownSteps }}
              criteria={mate.criteria}
              evidence={mate.stepEvidence}
              stepStartedAt={mate.companion.stepStartedAt}
              timerFinished={mate.timerFinished}
              mode={mate.companion.mode}
              guidancePaused={mate.companion.guidancePaused}
              expandKey={mate.expandKey}
              onMode={mate.setMode}
              onGuidance={mate.setPaused}
              onEffect={(effect) => mate.apply(effect)}
              onAnswerCheck={mate.answerCheck}
              onTemperature={mate.readTemperature}
              onShowChef={mate.requestShow}
              onGoto={(next) => go(next)}
              onAddTimer={addManualTimer}
              onCancelTimer={cancelTimers}
              onFinish={() => { void finishCooking(); }}
              onCoach={talkToChloe}
              liveMic
              onClose={() => setHandsFreeOpen(false)}
            >
              <ShowChef
                open={mate.showOpen} onOpenChange={mate.setShowOpen} subject={mate.showSubject}
                recipeId={recipe.id} title={recipe.title} stepIndex={step} stepText={steps[step] || ''} criteria={mate.criteria}
                evidence={mate.stepEvidence} elapsedSeconds={() => Math.max(0, Math.round((Date.now() - mate.companion.stepStartedAt) / 1000))}
                timerFinished={mate.timerFinished} onResult={mate.photoResult}
              />
            </HandsFree>
        </View>
      </View> : null}
      {!done ? (
        <View style={[styles.dock, { position: 'relative', backgroundColor: colors.surface, borderTopColor: colors.line, zIndex: 5, paddingBottom: Math.max(12, insets.bottom) }]}>
          <View style={[styles.dockInner, { maxWidth: 720 }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous" accessibilityState={{ disabled: step === 0 }} disabled={step === 0} onPress={() => go(step - 1)} style={({ pressed }) => [styles.stepButton, { flex: 1, borderWidth: 1, borderColor: colors.line, backgroundColor: pressed ? colors.surfaceSoft : colors.background, opacity: step === 0 ? 0.45 : 1 }]}>
              <View style={{ transform: [{ rotate: '180deg' }] }}><Icon name="chev" size={18} color={colors.text} /></View>
              <Text style={[styles.stepButtonText, { color: colors.text }]}>Previous</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Mark step done" disabled={!steps.length} onPress={markCookStep} style={({ pressed }) => [styles.stepButton, { flex: 1.3, backgroundColor: colors.cta, opacity: pressed ? 0.9 : 1 }]}>
              <Text style={[styles.stepButtonText, { color: colors.onCta }]}>Mark step done</Text>
              <Icon name="chev" size={18} color={colors.onCta} />
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function NutritionScreen() {
  const { id, servings } = useLocalSearchParams<{ id: string; servings?: string }>();
  const { colors } = useTheme();
  const [showReferences, setShowReferences]=useState(false);
  const load = React.useCallback(() => chefApi.recipe(String(id)), [id]);
  const { data, error, loading, reload } = useLoad(load);
  const estimate=recipeNutrition(data?.recipe, servings?Number(servings):data?.recipe.servings);
  return <Page title="Recipe nutrition" subtitle={data?.recipe.title}>
    <Status loading={loading} error={error?"Couldn't load this recipe.":''} onRetry={reload}>
      {estimate.available?<View style={{gap:10, padding:18, borderRadius:18, borderWidth:1, borderColor:colors.line, backgroundColor:colors.surface}}>
        <Text accessibilityRole="header" style={[styles.body, {color:colors.text, fontFamily:'Figtree_700Bold'}]}>Estimated per serving · {estimate.servings} servings</Text>
        <Text style={[styles.body, {color:colors.text}]}>{Math.round(estimate.perServing.calories)} kcal · {estimate.perServing.protein.toFixed(1)} g protein · {estimate.perServing.carbs.toFixed(1)} g carbohydrate · {estimate.perServing.fat.toFixed(1)} g fat</Text>
        <Text style={[styles.meta, {color:colors.textMuted}]}>Calculated from ingredient reference data and written weights, not measured in the finished dish. Assumes the measured ingredients are eaten; cooking losses and optional ingredients are not included.</Text>
      </View>:data?<View style={{gap:8}}>
        <Text accessibilityRole="header" style={[styles.body, {color:colors.text, fontFamily:'Figtree_700Bold'}]}>Per-serving estimate unavailable</Text>
        <Text style={[styles.meta, {color:colors.textMuted}]}>A complete estimate needs a weight and nutrition reference for every required ingredient. Cuisine does not guess weights for pieces, cups, or packages, or display incomplete totals.</Text>
        <Text style={[styles.meta, {color:colors.textMuted}]}>Needs review: {estimate.missing.join(', ')}.</Text>
      </View>:null}
      <Pressable accessibilityRole="button" accessibilityState={{expanded:showReferences}} onPress={()=>setShowReferences(value=>!value)} style={{minHeight:44, justifyContent:'center'}}><Text style={{color:colors.accent, fontFamily:'Figtree_600SemiBold'}}>{showReferences?'Hide ingredient references':'View ingredient references'}</Text></Pressable>
      {showReferences?<View style={{gap:12}}><Text style={[styles.meta, {color:colors.textMuted}]}>The references below are for 100 g of each listed food, not a serving of this dish.</Text>
      {(data?.recipe.ingredients||[]).filter(item=>item.composition).map(item=><View key={item.name} style={[styles.stat, {backgroundColor:colors.surface, borderColor:colors.line}]}><Text style={[styles.body, {color:colors.text}]}>{item.name}</Text><Text style={[styles.meta, {color:colors.textMuted}]}>{item.composition?.description} · per 100 g: {item.composition?.per100g.calories} kcal, {item.composition?.per100g.protein} g protein. USDA FoodData Central {item.composition?.fdcId}.</Text></View>)}
      {!(data?.recipe.ingredients||[]).some(item=>item.composition)?<Text style={[styles.meta, {color:colors.textMuted}]}>No ingredient nutrition references are attached to this recipe.</Text>:null}</View>:null}
    </Status>
  </Page>;
}
