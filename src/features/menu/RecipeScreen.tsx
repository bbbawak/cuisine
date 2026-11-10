import {foodSafetyGuidance} from '../../../shared/food-safety-guidance';
import { recipeNutrition } from '../../../shared/recipe-nutrition';
import { CookTimer, timerSeconds, pauseTimer, resumeTimer, extendTimer, resetTimer } from '../../../shared/cook-timer';
import { stepCues } from '../../../shared/cook-cues';
import { askTimerNotifications, notifyTimerFinished, previewTimerSound, setTimerSoundEnabled, timerSoundEnabled } from '@/lib/timer-alert';
import { amountLabel, displayQuantity } from '../../../shared/quantity-display';
import { stepIngredients } from '../../../shared/step-uses';
import { scaleStepText } from '../../../shared/step-text';
import { pantryCheck, pantryReadiness, recipeForServings } from '../../../shared/pantry-match';
import { mealExperience } from '../../../shared/recipe-quality';
import { provenanceLine, publicationState, recipeDetailNote, recipeSourceLine } from '../../../shared/recipe-provenance';
import { classifications } from '../../../shared/catalog-model';
import { LiveVoiceCoach } from '@/features/voice/LiveVoiceCoach';
import { discoveryEvent } from '@/lib/discovery';
import { completedPlan, CookPlan, parseCookPlan } from '../../../shared/cook-flow';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Image, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Button } from '@/kit/Button';
import { Icon, IconName } from '@/kit/Icon';
import { Sheet, SheetRow } from '@/kit/Sheet';
import { chefApi, ingredientGap, Recipe } from '@/lib/chefApi';
import { studioYou } from '@/lib/studio';
import { useFocusEffect } from '@react-navigation/native';
import { kitchen, PantryItem } from '@/lib/kitchen';
import { deduct, proposals } from '@/lib/pantry';
import { addDays, addToPlan, isoDay, Meal, MEALS, midnight, startOf, todayIn, Week } from '@/lib/plan';
import { scaleAmount } from '@/lib/planGroceries';
import { formatMinutes, stepMinutes } from '@/lib/time';
import { tipsFor } from '@/features/menu/tips';
import { IngredientMark } from '@/lib/marks';
import { Choice, DishPhoto, FadeImage, Page, Status, useLoad } from '@/features/menu/ui';
import { useRecipePhoto } from '@/features/menu/useRecipePhoto';
import { writePublicRecipe } from '@/lib/writeRecipe';
import { SaveSheet } from '@/features/recipes/SaveSheet';
import { mergeGroceries, readAmount } from '../../../shared/grocery-merge';
import { householdNotes, HouseholdNote } from '../../../shared/household-notes';
import { ingredientPhoto } from '../../../shared/ingredient-photos';
import { useTheme } from '@/theme/ThemeProvider';
import { blockedReason, type Life } from '@/lib/safety';

function TimeTile({ label, value, tint }: { label: string; value: string; tint?: string }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  return (
    <View style={[styles.tile, width < 560 ? { flexBasis: 0, flexGrow: 1, minWidth: 0, paddingHorizontal: 10 } : null, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <Text style={[styles.tileLabel, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[styles.tileValue, { color: tint || colors.text }]}>{value}</Text>
    </View>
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

export function RecipeScreen() {
  const recipeParams = useLocalSearchParams<{ id: string; have?: string; servings?: string; planStart?: string; planDay?: string; planMeal?: string; ingredients?: string; pantryContext?:string }>();
  const { id, have: haveParam } = recipeParams;
  const have = haveParam ? String(haveParam).split(',').filter(Boolean) : [];
  const { colors } = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = width >= 960;
  const [saved, setSaved] = useState(false);
  const [viewerId,setViewerId]=useState('');
  const [collecting,setCollecting]=useState(false);
  const [note, setNote] = useState('');
  const [listed, setListed] = useState(false);
  const [ticked, setTicked] = useState<number[]>([]);
  const [stock, setStock] = useState<PantryItem[]>([]);
  const [pantryChecked, setPantryChecked] = useState(false);
  const [more, setMore] = useState(false);
  const [assumeStaples,setAssumeStaples]=useState(false);
  const [adapting,setAdapting]=useState(false);
  const [buy, setBuy] = useState<string[]>([]);
  const [planning, setPlanning] = useState(false);
  const [shopping, setShopping] = useState(false);
  const [shopBusy, setShopBusy] = useState(false);
  const [shopError, setShopError] = useState('');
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
  useFocusEffect(React.useCallback(()=>{studioYou().then(you=>setViewerId(you.id));kitchen.life().then(setLife).catch(()=>undefined);reload();},[reload]));

  useEffect(() => {
    kitchen.saved().then((ids) => setSaved(ids.includes(String(id))));
    kitchen.mealPlan().then((stored) => setWeek((stored as Week) || {})).catch(() => undefined);

  }, [id]);

  useFocusEffect(React.useCallback(()=>{let live=true;Promise.all([kitchen.pantry(),kitchen.discoveryPrefs(),recipeParams.pantryContext?kitchen.ingredientSearch(recipeParams.pantryContext):Promise.resolve(null)]).then(([items,prefs,context])=>{if(live){const pantry=context?.inventory||items;setStock(pantry);setPantryChecked(true);setAssumeStaples(context?.assumeStaples??prefs.assumeStaples);if(recipeParams.pantryContext&&!context)setNote('Your ingredient-search selection expired. Comparing your saved pantry instead.');}}).catch(()=>{if(live)setPantryChecked(true);});return()=>{live=false;};},[recipeParams.pantryContext]));
  const pictured = useRecipePhoto(data?.recipe);
  const recipe = pictured.recipe;
  useEffect(()=>{if(!recipe)return;if(recipe.source==='historical'){let live=true;writePublicRecipe([recipe.title,recipe.cuisine].filter(Boolean).join(', ').slice(0,120)).then((written)=>{if(live)router.replace(`/home/recipe/${written.id}`);}).catch((error)=>{if(live)setNote(error instanceof Error?error.message:'A recipe could not be written.');});return()=>{live=false;};}void discoveryEvent({id:`recipe:${recipe.id}`,kind:'recipe',recipe,reason:''},'recipe_open').catch(()=>{});if(recipeParams.ingredients==='1')setShopping(true);},[recipe?.id]);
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
  const review = recipe && pantryConfigured ? pantryReadiness(recipe, stock, {servings:shownServings,assumeStaples}) : null;

  function openGrocery() {
    setShopError('');
    if (!pantryConfigured) {
      setBuy((recipe?.ingredients || []).filter((item) => !item.optional && !/^(salt|water|oil|vegetable oil|cooking oil)$/i.test(item.name)).map((item) => item.name));
    }
    setShopping(true);
  }
  const gap = review ? {missing:[...review.missing,...review.unknown].map(line=>line.name),pantry:review.assumed,used:review.lines.filter(line=>line.state==='available').map(line=>line.name),ready:review.ready} : null;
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
    if(next.includes(item.id))void discoveryEvent({id:`recipe:${item.id}`,kind:'recipe',recipe:item,reason:''},'save').catch(()=>{});
    setNote(next.includes(item.id) ? 'Saved to your recipes.' : 'Removed from saved.');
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
      if (line?.amount != null) return { id: `${item.id}-${food.name}`, name: food.name, recipeRefs:[{id:item.id,title:item.title}], amount: line.amount, unit: line.unit || '' };
      const written = readAmount([scaleAmount(food.amount, food.unit, portion), food.unit].filter(Boolean).join(' '));
      return { id: `${item.id}-${food.name}`, name: food.name, recipeRefs:[{id:item.id,title:item.title}], amount: written.amount, unit: written.unit };
    });
    const current = await kitchen.shop();
    const result = mergeGroceries(current, additions);
    if (result.added.length || result.increased.length || result.referencesChanged) await kitchen.saveShop(result.items);
    setListed(true);
    setNote([result.added.length ? `Added ${result.added.join(', ')}.` : '', result.increased.length ? `Increased ${result.increased.join(', ')} on your list.` : '', result.unchanged.length ? `Already on your list: ${result.unchanged.join(', ')}.` : ''].filter(Boolean).join(' '));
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
  const cookParams = new URLSearchParams({ servings:String(shownServings), ...(have.length ? { have: have.join(',') } : {}), ...(sourcePlan ? { planStart: sourcePlan.start, planDay: String(sourcePlan.day), planMeal: sourcePlan.meal } : {}) });
  const cookHref = `/cook/${recipe.id}${cookParams.toString() ? '?' + cookParams : ''}`;
  const waits = (recipe.waitMinutes || 0) >= 120;
  const otherNames = recipe.knowledge?.names.filter((name) => name.toLowerCase() !== recipe.title.toLowerCase()) || [];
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
            const amount = shortage?.amount!=null?`${displayQuantity(shortage.amount, shortage.unit)} ${shortage.unit}`.trim():[scaleAmount(item.amount,item.unit,portion),item.unit].filter(Boolean).join(' ');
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
    <View style={{ gap: 12 }}>
      <View style={styles.sectionHead}>
        <Text style={[styles.section, { color: colors.text }]}>Ingredients</Text>
        {recipe.allergenNotes ? <Text style={[styles.meta, { color: colors.textMuted }]}>{recipe.allergenNotes}</Text> : null}
        {blockedReason(recipe, life as Life) ? <View accessibilityRole="alert" style={{ width: '100%', gap: 4, padding: 14, borderRadius: 16, backgroundColor: colors.warningSoft, borderWidth: 1, borderColor: colors.warning }}><Text style={[styles.meta, { color: colors.warning }]}>Does not fit your household</Text><Text style={[styles.body, { color: colors.text, fontSize: 15, lineHeight: 22, fontFamily: 'Figtree_600SemiBold' }]}>{blockedReason(recipe, life as Life)}</Text></View> : null}
        <HouseholdBox notes={householdNotes(recipe, life)} />
        <View style={[styles.stepper, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Fewer servings" onPress={() => setServings(Math.max(1, shownServings - 1))} hitSlop={8} style={styles.stepperBtn}>
            <Text style={[styles.stepperSign, { color: colors.accent }]}>−</Text>
          </Pressable>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 14, minWidth: 74, textAlign: 'center' }}>Serves {shownServings}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="More servings" onPress={() => setServings(shownServings + 1)} hitSlop={8} style={styles.stepperBtn}>
            <Text style={[styles.stepperSign, { color: colors.accent }]}>+</Text>
          </Pressable>
        </View>
      </View>
      {portion !== 1 ? <Text style={[styles.meta, { color: colors.textMuted }]}>Amounts are scaled from the written {baseServings}. Cooking times stay the same; a fuller pot may need a little longer to come to a boil.</Text> : null}
      <View style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        {recipe.ingredients?.map((item, index) => {
          const basic = gap?.pantry.some((name) => name.toLowerCase() === item.name.toLowerCase());
          const done = ticked.includes(index);
          const amount = [scaleAmount(item.amount, item.unit, portion), /^(pcs?|pieces?)$/i.test(String(item.unit || '').trim()) ? '' : item.unit].filter(Boolean).join(' ');
          return (
            <Pressable key={`${item.name}-${index}`} accessibilityRole="checkbox" aria-checked={done} accessibilityState={{ checked: done }} accessibilityLabel={`${amount} ${item.name}${item.optional ? ', optional' : ''}${item.alternatives?.length ? `. Alternatives: ${item.alternatives.join('; ')}` : ''}`} onPress={() => setTicked((list) => (done ? list.filter((value) => value !== index) : [...list, index]))} style={[styles.ingredient, index > 0 ? { borderTopColor: colors.line, borderTopWidth: 1 } : null]}>
              <View style={[styles.check, { borderColor: done ? colors.accentFill : colors.line, backgroundColor: done ? colors.accentFill : 'transparent' }]}>
                {done ? <Text style={{ color: colors.onAccent, fontSize: 12, fontFamily: 'Figtree_700Bold' }}>✓</Text> : null}
              </View>
              <IngredientMark name={item.name} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.body, { color: done ? colors.textMuted : colors.text, textDecorationLine: done ? 'line-through' : 'none' }]}>{item.name}{item.optional ? ' · optional' : ''}</Text>
                {item.note ? <Text style={[styles.meta, { color: colors.textMuted }]}>{item.note}</Text> : null}
                {item.alternatives?.length ? <Text style={[styles.meta, { color: colors.textMuted, fontFamily: 'Figtree_500Medium' }]}>Or: {item.alternatives.join(' · ')}</Text> : null}
              </View>
              <Text style={[styles.amount, { color: colors.text }]}>{amount}{basic ? ' · assumed' : ''}</Text>
            </Pressable>
          );
        })}
      </View>
      <PhotoCredits names={(recipe.ingredients || []).map((item) => item.name)} />
    </View>
  );

  const method = (
    <View style={{ gap: 12 }}>
      <Text style={[styles.section, { color: colors.text }]}>Method</Text>
              {shownServings!==baseServings?<Text style={{color:colors.textMuted,lineHeight:22}}>Amounts in the method are adjusted to {shownServings} servings wherever a step states one. An amount in words, like “a splash”, stays as written.</Text>:null}
      {recipe.steps?.map((step, index) => {
        const time = stepMinutes(step);
        const soak = /\bovernight\b/i.test(step);
        return (
          <View key={`${index}-${step.slice(0, 20)}`} style={[styles.step, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <View style={[styles.stepNo, { backgroundColor: colors.accentSoft }]}>
              <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{index + 1}</Text>
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              <Text style={[styles.body, { color: colors.text }]}>{scaleStepText(step, recipe.ingredients || [], portion)}</Text>
              {time || soak ? (
                <View style={[styles.timeChip, { backgroundColor: soak ? colors.goldSoft : colors.surfaceSoft }]}>
                  <Icon name="clock" size={14} color={soak ? colors.warning : colors.accent} />
                  <Text style={{ color: soak ? colors.warning : colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 12 }}>{soak ? 'Overnight' : formatMinutes(time)}</Text>
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
      {tipsFor(recipe).length ? <Text style={[styles.section, { color: colors.text, marginTop: 8 }]}>{recipe.guidance?.length ? 'Tips for this dish' : 'Good to know'}</Text> : null}
      {tipsFor(recipe).map((tip) => (
        <View key={tip.title} style={[styles.tip, { backgroundColor: colors.surfaceSoft }]}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>{tip.title}</Text>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 }}>{tip.body}</Text>
        </View>
      ))}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: Platform.OS === 'web' ? 'transparent' : colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={[styles.hero, { height: wide ? 280 : 240 }]}>
          {recipe.image ? <FadeImage label={recipe.imageSource === 'generated' ? `${recipe.title}. AI-generated image, not a photograph of this dish.` : recipe.imageLabel ? `${recipe.title}. ${recipe.imageLabel}` : recipe.title} uri={recipe.image} style={StyleSheet.absoluteFill} /> : <DishPhoto recipe={recipe} style={StyleSheet.absoluteFill} />}
          <LinearGradient colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.55)']} style={StyleSheet.absoluteFill} />
          <View style={styles.heroBar}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} style={[styles.heroBtn, { backgroundColor: colors.surface }]}>
              <View style={{ transform: [{ rotate: '180deg' }] }}><Icon name="chev" color={colors.text} /></View>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Remove from saved' : 'Save recipe'} accessibilityState={{ selected: saved }} onPress={() => openSave(recipe)} style={[styles.heroBtn, { backgroundColor: saved ? colors.accentFill : colors.surface }]}>
              <Icon name="bookmark" color={saved ? colors.onAccent : colors.text} />
            </Pressable>
          </View>

        </View>

        <View style={[styles.body0, { backgroundColor: colors.background }]}>
          <View style={[styles.column, { maxWidth: wide ? 1080 : 760 }]}>
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[styles.eyebrow, { color: colors.accent }]}>{[...classifications(recipe).cuisines, recipe.difficulty].filter(Boolean).join(' · ')}</Text>
              </View>
              <Text accessibilityRole="header" style={[styles.title, { color: colors.text, fontSize: wide ? 40 : 32, lineHeight: wide ? 46 : 38 }]}>{recipe.title}</Text>
              {recipe.description ? <Text style={[styles.lede, { color: colors.textMuted }]}>{recipe.description}</Text> : null}
              <Text style={[styles.meta, { color: colors.textMuted }]}>{[mealExperience(recipe).label, recipeSourceLine(recipe), Object.values(classifications(recipe)).slice(1).flat().join(', '), otherNames.length ? `Also called ${otherNames.join(', ')}` : '', recipe.knowledge?.method].filter(Boolean).join(' · ')}</Text>
              <Text style={[styles.meta, { color: colors.textMuted }]}>{provenanceLine(recipe)}</Text>
              {recipe.sourceRecipeId?<View style={{padding:14,borderRadius:14,backgroundColor:colors.accentSoft,gap:5}}><Text style={{color:colors.accent,fontFamily:'Figtree_600SemiBold'}}>Adapted from {recipe.sourceRecipeTitle} · {recipe.sourceRecipeAuthor}</Text><Pressable accessibilityRole="button" onPress={()=>router.push(`/home/recipe/${encodeURIComponent(recipe.sourceRecipeId!)}`)} style={{minHeight:36,justifyContent:'center'}}><Text style={{color:colors.accent,fontSize:13}}>Open original recipe →</Text></Pressable></View>:null}
              {recipe.ownerId===viewerId?<View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}><Chip icon="book" label="Edit my recipe" onPress={()=>router.push(`/cookbook/edit/${recipe.id}`)}/></View>:null}
              {recipe.cookingNotes?<View style={{gap:8}}><Text style={[styles.meta,{color:colors.textMuted}]}>Cooking notes</Text><Text style={[styles.lede,{color:colors.text}]}>{recipe.cookingNotes}</Text></View>:null}
              {foodSafetyGuidance(recipe).map(card=><View key={card.title} style={{gap:8,padding:16,borderRadius:16,backgroundColor:colors.surfaceSoft}}><Text accessibilityRole="header" style={[styles.meta,{color:colors.text}]}>{card.title}</Text><Text style={[styles.lede,{color:colors.textMuted}]}>{card.body}</Text><Pressable accessibilityRole="link" onPress={()=>Linking.openURL(card.source)} style={{minHeight:44,justifyContent:'center'}}><Text style={{color:colors.accent}}>Read the food-safety guidance ↗</Text></Pressable></View>)}
              {recipe.originNote ? <View style={{ gap: 8 }}><Text style={[styles.meta, { color: colors.textMuted }]}>{recipe.source === 'community' ? "Cook's note" : 'What this version is'}</Text><Text style={[styles.lede, { color: colors.textMuted }]}>{recipe.originNote}</Text>{(recipe.originSources || []).filter((url) => /^https?:\/\//i.test(url)).map((url, index) => <Pressable accessibilityRole="link" key={url} onPress={() => Linking.openURL(url)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent }}>Read source {index + 1} ↗</Text></Pressable>)}</View> : null}
              {recipe.equipment?.length ? <Text style={[styles.meta, { color: colors.textMuted }]}>Equipment: {recipe.equipment.join(', ')}</Text> : null}
              {family ? <Text style={[styles.meta, { color: colors.accent }]}>{family}</Text> : null}
              {recipe.quality && recipe.quality.status !== 'pass' ? <View style={{ gap: 4 }}><Text style={[styles.meta, { color: colors.text }]}>Needs a culinary check</Text><Text style={[styles.meta, { color: colors.textMuted }]}>These are automated checks. They are not a source, and they do not verify a tradition.</Text>{recipe.quality.findings.filter((finding) => finding.severity !== 'minor').slice(0, 3).map((finding) => <Text key={finding.code} style={[styles.meta, { color: colors.textMuted }]}>{finding.message}</Text>)}</View> : null}
              {recipe.validation?.scores ? <View style={{ gap: 4 }}><Text style={[styles.meta, { color: colors.text }]}>Recipe checks · {publicationState(recipe) === 'ai-assisted' ? 'AI-assisted' : publicationState(recipe)}</Text>{CHECKS.filter(([key]) => recipe.validation?.scores?.[key]).map(([key, label]) => <Text key={key} style={[styles.meta, { color: colors.textMuted }]}>{label}: {checkWord(String(recipe.validation?.scores?.[key] || ''))}</Text>)}<Text style={[styles.meta, { color: colors.textMuted }]}>A passing check is not a kitchen test and does not verify a tradition.</Text></View> : null}
              <Pressable accessibilityRole="button" accessibilityLabel="Report an inaccuracy" onPress={() => setReportOpen((open) => !open)} style={{ minHeight: 36, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>Report an inaccuracy</Text></Pressable>
              {reportOpen ? <View style={{ gap: 8 }}><TextInput accessibilityLabel="What looks wrong" value={reportText} onChangeText={setReportText} placeholder="What looks wrong in this recipe?" placeholderTextColor={colors.textMuted} multiline style={{ minHeight: 72, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, color: colors.text, backgroundColor: colors.surface }} />{reportNote ? <Text style={[styles.meta, { color: colors.textMuted }]}>{reportNote}</Text> : null}<Pressable accessibilityRole="button" accessibilityLabel="Send report" disabled={reportBusy} onPress={() => { const text = reportText.trim(); if (text.length < 8) { setReportNote('Say what looks wrong, in a few words.'); return; } setReportBusy(true); chefApi.reportRecipe(recipe.id, text).then(() => { setReportNote('Saved for review. The recipe text was not changed.'); setReportText(''); }).catch((error) => setReportNote(error instanceof Error ? error.message : 'The report could not be saved.')).finally(() => setReportBusy(false)); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>{reportBusy ? 'Sending…' : 'Send report'}</Text></Pressable></View> : null}
            </View>

            <View style={styles.tiles}>
              {recipe.prepMinutes ? <TimeTile label="Prep" value={formatMinutes(recipe.prepMinutes)} /> : null}
              {recipe.cookMinutes ? <TimeTile label="Cook" value={formatMinutes(recipe.cookMinutes)} /> : null}
              {recipe.waitMinutes ? <TimeTile label={waits ? 'Soak / rest' : 'Rest'} value={formatMinutes(recipe.waitMinutes)} tint={waits ? colors.warning : undefined} /> : null}
              <TimeTile label="Total" value={formatMinutes(recipe.minutes) || 'Not written'} tint={colors.accent} />
            </View>
            {recipe.timeNote ? <Text style={[styles.meta, { color: colors.textMuted }]}>{recipe.timeNote}</Text> : null}

            {waits && recipe.waitNote ? (
              <View style={[styles.banner, { backgroundColor: colors.goldSoft }]}>
                <Icon name="clock" size={20} color={colors.warning} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Plan ahead</Text>
                  <Text style={{ color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>{recipe.waitNote} The hands-on time is {formatMinutes((recipe.prepMinutes || 0) + (recipe.cookMinutes || 0))}.</Text>
                </View>
              </View>
            ) : null}

            {pantryChecked && !pantryConfigured ? <Pressable accessibilityRole="button" onPress={() => router.push('/profile/pantry')} style={({ pressed }) => [styles.banner, { backgroundColor: pressed ? colors.accentSoft : colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center' }]}>
              <Icon name="basket" size={20} color={colors.accent} />
              <Text style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>Add your pantry to see what's missing</Text>
              <Icon name="chev" size={18} color={colors.textMuted} />
            </Pressable> : <View style={[styles.banner, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }]}>
              <Icon name="basket" size={20} color={colors.accent} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Your pantry</Text>
                {!pantryChecked ? <Text style={[styles.meta, { color: colors.textMuted }]}>Checking your pantry.</Text> : !pantryConfigured ? <Text style={[styles.meta, { color: colors.textMuted }]}>No pantry is saved on this device, so Cuisine is not marking ingredients as missing.</Text> : review ? <>
                  <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{review.label}</Text>
                  <Text style={[styles.meta, { color: colors.textMuted }]}>{review.missing.length ? `You need ${review.missing.length} more ${review.missing.length === 1 ? 'ingredient' : 'ingredients'} to make this version of ${recipe.title}.` : `You have the recorded ingredients for this version of ${recipe.title}.`}</Text>
                  {review.unknown.length ? <Text style={[styles.meta, { color: colors.textMuted }]}>Check {review.unknown.length} {review.unknown.length === 1 ? 'quantity' : 'quantities'} before treating {review.unknown.length === 1 ? 'it' : 'them'} as missing.</Text> : null}
                  {gap?.pantry.length ? <Text style={[styles.meta, { color: colors.textMuted }]}>Assumed at home: {gap.pantry.join(', ')}. They stay off the grocery list unless you check them.</Text> : null}
                </> : null}
                <Text style={[styles.meta, { color: colors.textMuted }]}>See the ingredient list below for quantities.</Text>
                {!pantryConfigured && pantryChecked ? <Pressable accessibilityRole="button" onPress={() => router.push('/profile/pantry')} style={{ minHeight: 36, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Set up pantry</Text></Pressable> : null}
              </View>
            </View>}

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              
              <Chip icon="cal" label="Add to plan" onPress={() => setPlanning(true)} />
              <Chip icon="cart" label={review?.missing.length ? 'Add missing to grocery list' : 'Add to grocery list'} onPress={openGrocery} active={listed} />
              <Chip icon="sparkle" label="Ask about this recipe" onPress={() => router.push({ pathname: '/home/ask', params: { recipe: recipe.id } })} />
              <Chip icon="plus" label="More" onPress={() => setMore(true)} />
            </View>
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

            {recipe.substitutions?.length ? <View style={{ gap: 6 }}><Text style={[styles.section, { color: colors.text, fontSize: 20 }]}>Swaps</Text>{recipe.substitutions.map((line) => <Text key={line} style={[styles.body, { color: colors.text, fontSize: 15, lineHeight: 22 }]}>• {line}</Text>)}</View> : null}
            {recipe.safetyNotes?.length ? <View style={{ gap: 6, padding: 14, borderRadius: 16, backgroundColor: colors.warningSoft }}><Text style={[styles.meta, { color: colors.warning }]}>Food safety</Text>{recipe.safetyNotes.map((line) => <Text key={line} style={[styles.body, { color: colors.text, fontSize: 15, lineHeight: 22 }]}>{line}</Text>)}</View> : null}
            <Text style={{color:colors.textMuted,lineHeight:22}}>{recipeDetailNote(recipe)}</Text>
            <Text style={[styles.meta, { color: colors.textMuted, fontFamily: 'Figtree_500Medium' }]}>
              {recipe.image ? `${recipe.imageLabel || 'Photo'}${recipe.imageCredit && recipe.imageSource !== 'generated' ? ` · ${recipe.imageCredit}` : ''}` : pictured.pending ? 'Loading a photograph of this dish. The recipe is ready to read.' : 'No photograph is on file yet; a generated picture is never shown as a real photo.'} Calories and protein are not measured for the finished dish.
            </Text>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.dock, { backgroundColor: colors.background, borderTopColor: colors.line }]}>
        <View style={[styles.dockInner, { maxWidth: wide ? 1080 : 760 }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }} numberOfLines={1}>{recipe.steps?.length || 0} steps · {formatMinutes(recipe.minutes) || 'time not written'}</Text>
            <Text style={[styles.meta, { color: colors.textMuted }]} numberOfLines={1}>{waits ? 'Start the soak first' : `Serves ${shownServings}`}</Text>
          </View>
          <View style={{ width: 190 }}>
            <Button label="Start cooking" onPress={() => router.push(cookHref)} />
          </View>
        </View>
      </View>

      <SaveSheet recipe={recipe} visible={collecting} onClose={()=>setCollecting(false)} onSaved={setSaved} />
      <Sheet visible={adapting} onClose={()=>setAdapting(false)} title="Use what you have"><View style={{gap:16}}><Text style={{color:colors.textMuted,lineHeight:23}}>Compare your pantry for {shownServings} servings. Your original recipe stays available while you explore.</Text>{(()=>{let possible=0;for(let count=1;count<shownServings;count++)if(pantryReadiness(recipe,stock,{servings:count,assumeStaples}).ready)possible=count;return possible?<Button label={`Use verified amounts for ${possible} ${possible===1?'serving':'servings'}`} onPress={()=>{setServings(possible);setAdapting(false);}}/>:<Text style={{color:colors.textMuted}}>A smaller portion cannot yet be verified from your recorded quantities.</Text>;})()}<Button label="Find alternative recipes with my ingredients" onPress={async()=>{try{const context=await kitchen.saveIngredientSearch(stock,assumeStaples);setAdapting(false);router.push(`/home/ingredients-discovery?pantryContext=${context}`);}catch{setNote('Could not preserve your ingredient selection.');}}}/><Text style={{color:colors.text,fontFamily:'Figtree_600SemiBold'}}>Discuss a substitution</Text><Text style={{color:colors.textMuted,lineHeight:22}}>Ask the voice coach about the written recipe. Mention your ingredients, portions, and dietary needs before changing it.</Text>{adapting?<LiveVoiceCoach context={{recipeId:recipe.id}}/>:null}<Button label="Add ingredients to your grocery list" onPress={()=>{setAdapting(false);openGrocery();}}/><Text style={{color:colors.textMuted,lineHeight:22}}>Ingredient swaps need review for this dish and your dietary needs. Reducing servings does not replace a defining ingredient.</Text></View></Sheet>
      <Sheet visible={shopping} onClose={() => setShopping(false)} title="Add to grocery list">{shoppingChoices}</Sheet>
      <Sheet visible={more} onClose={() => setMore(false)} title="More">
        <View style={{ gap: 10 }}>
          <Text style={[styles.meta, { color: colors.textMuted }]}>Customize recipe copies this into your cookbook as a private edit. Sharing it in Community is a separate step, and it is not published for you.</Text>
          <Button label="Customize recipe" variant="secondary" onPress={() => { setMore(false); router.push(`/cookbook/create?source=${encodeURIComponent(recipe.id)}`); }} />
          {recipe.source === 'catalog' || recipe.privacy === 'public' ? <Button label="Share in Community" variant="secondary" onPress={() => { setMore(false); router.push(`/challenges/feed?compose=post&recipe=${encodeURIComponent(recipe.id)}`); }} /> : null}
          <Button label="Use what I have" variant="secondary" onPress={() => { setMore(false); setAdapting(true); }} />
          <Button label="Cook together" variant="secondary" onPress={() => { setMore(false); router.push(`/studio/host?recipe=${recipe.id}`); }} />
          <Button label="Record a cooking video" variant="secondary" onPress={() => { setMore(false); router.push(`/studio/create?recipe=${encodeURIComponent(recipe.id)}`); }} />
          <Button label="Nutrition" variant="secondary" onPress={() => { setMore(false); router.push(`/explore/nutrition/${recipe.id}?servings=${shownServings}`); }} />
        </View>
      </Sheet>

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
          const tooSoon = index < firstOpen || (waits && index === firstOpen);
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
      {open ? credits.map(([name, credit]) => <Text key={name} style={[styles.meta, { color: colors.textMuted }]}>{name} — {credit}</Text>) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { width: '100%', overflow: 'hidden', justifyContent: 'space-between' },
  heroBar: { flexDirection: 'row', justifyContent: 'space-between', padding: 16, paddingTop: 20 },
  heroBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  photoOffer: { alignSelf: 'flex-start', marginHorizontal: 16, marginBottom: 44, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  body0: { paddingHorizontal: 20, marginTop: -28, paddingTop: 24, borderTopLeftRadius: 28, borderTopRightRadius: 28, alignItems: 'center' },
  column: { width: '100%', gap: 20, paddingTop: 4 },
  eyebrow: { fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' },
  title: { fontFamily: 'Figtree_700Bold', letterSpacing: -0.6 },
  lede: { fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 24 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flex: 1, borderWidth: 1, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 10, gap: 2 },
  tileLabel: { fontFamily: 'Figtree_600SemiBold', fontSize: 11, letterSpacing: 0.5, textTransform: 'uppercase' },
  tileValue: { fontFamily: 'Figtree_700Bold', fontSize: 17 },
  banner: { flexDirection: 'row', gap: 12, borderRadius: 18, padding: 14, alignItems: 'flex-start' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingHorizontal: 14, borderRadius: 21, borderWidth: 1 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, padding: 12 },
  body: { fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 24 },
  meta: { fontFamily: 'Figtree_600SemiBold', fontSize: 13, lineHeight: 19 },
  amount: { fontFamily: 'Figtree_700Bold', fontSize: 14 },
  section: { fontFamily: 'Figtree_700Bold', fontSize: 24 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  stepper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: 2, height: 44 },
  stepperBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stepperSign: { fontFamily: 'Figtree_700Bold', fontSize: 20, lineHeight: 22 },
  list: { borderWidth: 1, borderRadius: 20, overflow: 'hidden' },
  ingredient: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, minHeight: 52 },
  check: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderStyle: 'dashed', borderRadius: 16, height: 48 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, borderWidth: 1, borderRadius: 20, padding: 16 },
  stepNo: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  timeChip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  tip: { borderRadius: 18, padding: 16, gap: 6 },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: 1, paddingHorizontal: 20, paddingVertical: 12, alignItems: 'center' },
  dockInner: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 14 },
  mealTab: { flex: 1, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  cookTop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 10 },
  progress: { flexDirection: 'row', gap: 4, paddingHorizontal: 16 },
  progressBit: { flex: 1, height: 4, borderRadius: 2 },
  cookBody: { padding: 20, paddingTop: 28, alignItems: 'center' },
  stepText: { fontFamily: 'Figtree_500Medium', fontSize: 24, lineHeight: 34 },
  timer: { borderWidth: 1, borderRadius: 22, padding: 18, alignItems: 'flex-start', gap: 2 },
  timerValue: { fontFamily: 'Figtree_700Bold', fontSize: 40, lineHeight: 46 },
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
  const params = useLocalSearchParams<{ id: string; have?: string; servings?: string; planStart?: string; planDay?: string; planMeal?: string }>();
  const { id, have: haveParam } = params;
  const [targetServings,setTargetServings]=useState(Math.min(24,Math.max(0,Number(params.servings)||0)));
  useEffect(()=>{setTargetServings(Math.min(24,Math.max(0,Number(params.servings)||0)));},[params.id,params.servings]);
  const [planContext, setPlanContext] = useState<CookPlan | undefined>(() => parseCookPlan(params));
  const [completionError, setCompletionError] = useState('');
  const sessionWrites = React.useRef(Promise.resolve());
  const completing = React.useRef(false);
  const restoring = React.useRef(true);
  const have = haveParam ? String(haveParam).split(',').filter(Boolean) : [];
  const { colors } = useTheme();
  const router = useRouter();
  const [step, setStep] = useState(0);const [voiceOpen,setVoiceOpen]=useState(false);
  const [note, setNote] = useState('');
  const [uses, setUses] = useState<{ name: string; quantity: string; unit: string; checked: boolean }[] | null>(null);
  // One timer per step. Timers keep running when the cook moves to another step, and stay pinned under the header.
  const [timers, setTimers] = useState<CookTimer[]>([]);
  const timerState = timers.find((item) => item.step === step) || null;
  const setTimerState = (next: CookTimer | null | ((value: CookTimer | null) => CookTimer | null)) => setTimers((list) => {
    const current = list.find((item) => item.step === step) || null;
    const value = typeof next === 'function' ? next(current) : next;
    const rest = list.filter((item) => item.step !== step);
    return value ? [...rest, { ...value, step }].sort((a, b) => a.step - b.step) : rest;
  });
  const [clockTick, tick] = useState(0);
  const left = timerSeconds(timerState);
  const running = timerState?.endsAt != null;
  const anyRunning = timers.some((item) => item.endsAt != null);
  const [overview, setOverview] = useState(false);
  const [restored, setRestored] = useState(false);
  const [done, setDone] = useState(false);
  const finished = React.useRef(false);
  const cookKey = React.useRef('');
  const savingCook = React.useRef(false);
  const load = React.useCallback(() => chefApi.recipe(String(id)), [id]);
  const { data, error, loading, reload } = useLoad(load);
  const recipe = useMemo(()=>{const original=data?.recipe;if(!original||!targetServings||targetServings===original.servings)return original;return recipeForServings(original,targetServings);},[data?.recipe,targetServings]);
  useEffect(()=>{if(recipe)void discoveryEvent({id:`recipe:${recipe.id}`,kind:'recipe',recipe,reason:''},'cook_start').catch(()=>{});},[recipe?.id]);
  const steps = recipe?.steps || [];
  const current = steps[step];
  const gap = recipe && have.length ? ingredientGap(recipe, have) : null;
  const minutes = current ? stepMinutes(current) : null;
  // Only ingredients this step names explicitly. Tomato paste is not tomato, and a splash is not the whole stock.
  const needed = recipe ? stepIngredients(recipe, step) : [];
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
    patchTimer(key, { id: key, step, cue: index, purpose: cue.purpose, recipeId: recipe.id, recipeTitle: recipe.title, duration: cue.minutes * 60, remaining: cue.minutes * 60, endsAt: now + cue.minutes * 60000, alerted: false });
  }
  useEffect(() => { timerSoundEnabled().then(setSoundOn).catch(() => undefined); }, []);

  useEffect(() => {
    if (!recipe) return;
    let live = true;
    restoring.current = true;
    setRestored(false); setStep(0); setDone(false); finished.current = false;
    setPlanContext(parseCookPlan(params));
    kitchen.cook().then((saved) => {
      if (!live) return;
      const requested = parseCookPlan(params);
      const samePlan = !requested || (saved?.plan?.start === requested.start && saved.plan.day === requested.day && saved.plan.meal === requested.meal);
      if (saved && saved.recipeId === recipe.id && samePlan) {
        if (!requested) setPlanContext(saved.plan);
        if(!params.servings&&saved.servings)setTargetServings(saved.servings);
        const last = Math.max(0, (recipe.steps?.length || 1) - 1);
        setStep(Math.min(saved.step, last));
        setTimers(Array.isArray((saved as { timers?: CookTimer[] }).timers) ? (saved as { timers: CookTimer[] }).timers : saved.timer ? [saved.timer] : []);
      }
      restoring.current = false;
      setRestored(true);
    });
    return () => {
      live = false;
    };
  }, [recipe, params.planStart, params.planDay, params.planMeal]);

  useEffect(() => {
    if (!recipe || !restored || restoring.current || finished.current) return;
    const session = { recipeId: recipe.id, title: recipe.title, servings:recipe.servings, step, timer:timers[0] || null, timers, ...(planContext ? { plan: planContext } : {}) };
    sessionWrites.current = sessionWrites.current.catch(() => undefined).then(() => kitchen.saveCook(session)).catch(() => { setNote('Cooking progress could not be saved on this device.'); });
  }, [step, restored, recipe, planContext, timers]);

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

  async function finishCooking() {
    if (!recipe || completing.current) return;
    completing.current = true;
    finished.current = true;
    setDone(true);setVoiceOpen(false); setTimers([]); setCompletionError('');
    try {
      await sessionWrites.current;
      let message = 'Cooking complete.';
      if (planContext) {
        const stored = ((await kitchen.mealPlan()) as Week) || {};
        const current = { ...stored, start: stored.start || isoDay(startOf(stored)) };
        const next = completedPlan(current, planContext, recipe.id);
        if (next) { if (next !== current) await kitchen.saveMealPlan(next); message = 'Marked as cooked in your plan.'; }
        else message = 'Your plan has changed. This cook was finished without changing another meal.';
      }
      await kitchen.saveCook(null);
      void discoveryEvent({id:`recipe:${recipe.id}`,kind:'recipe',recipe,reason:''},'cook_complete').catch(()=>{});
      setNote(message);
      if (!cookKey.current) {
        cookKey.current = `cook:${recipe.id}:${Date.now()}`;
        const rows = proposals(recipe, await kitchen.pantry().catch(() => []));
        if (rows.length) setUses(rows);
      }
    } catch { setCompletionError('Could not save completion. Your session is kept so you can try again.'); }
    finally { completing.current = false; }
  }

  function go(next: number) {
    if (next >= steps.length) { finishCooking(); return; }
    setStep(Math.max(0, next));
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

  if (!recipe) {
    return (
      <Page title="Cooking">
        <Status loading={loading} error={error ? "Couldn't load this recipe." : ''} onRetry={reload}>{null}</Status>
      </Page>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.cookTop}>
        <Pressable accessibilityRole="button" accessibilityLabel="Leave cooking mode" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/home/recipe/${recipe.id}`))} style={[styles.heroBtn, { backgroundColor: colors.surface, shadowOpacity: 0 }]}>
          <Text style={{ color: colors.text, fontSize: 18, fontFamily: 'Figtree_700Bold' }}>✕</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>{recipe.title}</Text>
          <Text style={[styles.meta, { color: colors.textMuted }]}>{done ? 'Finished' : `Step ${step + 1} of ${steps.length} · ${recipe.servings} servings`}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Open live voice coach for this step" onPress={()=>setVoiceOpen(value=>!value)} style={[styles.heroBtn, { backgroundColor: colors.accentSoft, shadowOpacity: 0 }]}>
          <Icon name="mic" color={colors.accent} />
        </Pressable>
      </View>
      {recipe.servings!==data?.recipe.servings?<Text style={{color:colors.warning,lineHeight:22,paddingHorizontal:20}}>Amounts are adjusted to {recipe.servings} servings, in the ingredients and wherever a step states one. An amount in words, like “a splash”, stays as written.</Text>:null}
      <View style={styles.progress}>
        {steps.map((_, index) => (
          <View key={index} style={[styles.progressBit, { backgroundColor: done || index <= step ? colors.accentFill : colors.surfaceSoft }]} />
        ))}
      </View>
      {!done ? <View style={{ paddingHorizontal: 20, paddingTop: 10, gap: 8 }}>
        {/* Timers from other steps stay in sight: tap one to go back to its step. */}
        {timers.filter((item) => item.step !== step).length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {timers.filter((item) => item.step !== step).map((item) => { const seconds = timerSeconds(item) ?? 0; return <Pressable key={item.step} accessibilityRole="button" accessibilityLabel={`Timer for step ${item.step + 1}: ${seconds ? clock(seconds) : 'time is up'}. Go to that step.`} onPress={() => setStep(item.step)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 999, backgroundColor: seconds ? colors.surface : colors.accentFill, borderWidth: 1, borderColor: colors.line }}>
            <Icon name="clock" size={14} color={seconds ? colors.text : colors.onAccent} />
            <Text style={{ color: seconds ? colors.text : colors.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 13 }}>{`Step ${item.step + 1} · ${seconds ? clock(seconds) : "time's up"}${item.endsAt == null && seconds ? ' · paused' : ''}`}</Text>
          </Pressable>; })}
        </View> : null}
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: overview }} onPress={() => setOverview((open) => !open)} style={{ minHeight: 36, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{overview ? 'Hide all steps' : 'All steps'}</Text>
        </Pressable>
        {overview ? <View style={{ gap: 4, paddingBottom: 8 }}>
          {steps.map((text, index) => <Pressable key={index} accessibilityRole="button" accessibilityState={{ selected: index === step }} onPress={() => { setStep(index); setOverview(false); }} style={{ flexDirection: 'row', gap: 10, padding: 10, borderRadius: 12, backgroundColor: index === step ? colors.accentSoft : colors.surface }}>
            <Text style={{ color: index < step ? colors.textMuted : colors.text, fontFamily: 'Figtree_700Bold', width: 22 }}>{index < step ? '✓' : index + 1}</Text>
            <Text numberOfLines={2} style={{ flex: 1, color: index < step ? colors.textMuted : colors.text, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>{text}</Text>
            {timers.some((item) => item.step === index) ? <Icon name="clock" size={14} color={colors.accent} /> : null}
          </Pressable>)}
        </View> : null}
      </View> : null}

      <ScrollView contentContainerStyle={styles.cookBody}>
        <View style={[styles.column, { maxWidth: 720 }]}>
          {gap && !gap.ready && step === 0 && !done ? (
            <View style={[styles.banner, { backgroundColor: colors.warningSoft }]}>
              <Icon name="basket" size={20} color={colors.warning} />
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Before you start, you still need {gap.missing.join(', ')}.</Text>
                <Pressable accessibilityRole="button" onPress={addMissing} hitSlop={8}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Add them to my list</Text></Pressable>
              </View>
            </View>
          ) : null}
          {timers.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {timers.map((item) => { const seconds = timerSeconds(item) ?? 0; const finishedTimer = seconds === 0; return <Pressable key={item.id || `${item.step}:${item.cue ?? 0}`} accessibilityRole="button" accessibilityLabel={`Timer for step ${item.step + 1}: ${item.purpose || 'this step'}. ${finishedTimer ? 'Timer finished' : clock(seconds)}. ${item.recipeTitle || ''}`} onPress={() => setStep(item.step)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 999, backgroundColor: finishedTimer ? colors.accentFill : colors.surface, borderWidth: 1, borderColor: colors.line }}>
              <Icon name="clock" size={14} color={finishedTimer ? colors.onAccent : colors.text} />
              <Text style={{ color: finishedTimer ? colors.onAccent : colors.text, fontFamily: 'Figtree_700Bold', fontSize: 13 }}>{`${item.recipeTitle ? `${item.recipeTitle} · ` : ''}Step ${item.step + 1}${item.purpose ? ` · ${item.purpose}` : ''} · ${finishedTimer ? 'Timer finished' : clock(seconds)}${item.endsAt == null && seconds ? ' · paused' : ''}`}</Text>
            </Pressable>; })}
          </View> : null}
          {voiceOpen&&recipe?<View style={{padding:16}}><LiveVoiceCoach context={{recipeId:recipe.id,step}}/></View>:null}
      {done ? (
            <View style={{ alignItems: 'center', gap: 12, paddingTop: 24 }}>
              <View style={[styles.doneMark, { backgroundColor: colors.accentSoft }]}><Icon name="sparkle" size={36} color={colors.accent} /></View>
              <Text style={[styles.title, { color: colors.text, fontSize: 30, textAlign: 'center' }]}>Enjoy your {recipe.title}!</Text>
              <Text style={[styles.lede, { color: colors.textMuted, textAlign: 'center' }]}>That's every step. Take a photo or share it with your cooking friends.</Text>
              {uses ? (
                <View style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.line, width: '100%', padding: 16, gap: 10 }]}>
                  <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>Take these out of My Kitchen?</Text>
                  <Text style={[styles.meta, { color: colors.textMuted }]}>Amounts as written in the recipe. Nothing changes until you confirm.</Text>
                  {uses.map((row, index) => (
                    <Pressable key={`${row.name}-${index}`} accessibilityRole="checkbox" aria-checked={row.checked} accessibilityState={{ checked: row.checked }} onPress={() => setUses((list) => list?.map((item, place) => (place === index ? { ...item, checked: !item.checked } : item)) || null)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={[styles.check, { borderColor: row.checked ? colors.accentFill : colors.line, backgroundColor: row.checked ? colors.accentFill : 'transparent' }]}>
                        {row.checked ? <Text style={{ color: colors.onAccent, fontSize: 12, fontFamily: 'Figtree_700Bold' }}>✓</Text> : null}
                      </View>
                      <Text style={{ color: colors.text, fontFamily: 'Figtree_500Medium', fontSize: 15 }}>{[displayQuantity(row.quantity, row.unit), /^(pcs?|pieces?)$/i.test(String(row.unit || '').trim()) ? '' : row.unit, row.name].filter(Boolean).join(' ')}</Text>
                    </Pressable>
                  ))}
                  <Button label="Update My Kitchen" onPress={async () => {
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
                </View>
              ) : null}
              {completionError ? <View style={{ width: '100%', gap: 10 }}><Text style={{ color: colors.error }}>{completionError}</Text><Button label="Retry saving completion" onPress={finishCooking} /></View> : null}
              {note && note !== 'Cooking complete.' ? <Text style={[styles.meta, { color: colors.success, textAlign: 'center' }]}>{note}</Text> : null}
              {/* One clear way out; everything else is a quiet follow-up. */}
              <View style={{ width: '100%', gap: 12 }}>
                <Button label="Done" onPress={() => router.replace('/home')} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
                  {[
                    { label: 'Share what I cooked', go: () => router.push(`/challenges/feed?compose=post&recipe=${encodeURIComponent(recipe.id)}`) },
                    { label: 'Make a video of this', go: () => router.push(`/studio/create?recipe=${encodeURIComponent(recipe.id)}`) },
                  ].map((action) => <Pressable key={action.label} accessibilityRole="button" onPress={action.go} style={({ pressed }) => ({ minHeight: 40, borderRadius: 20, paddingHorizontal: 14, justifyContent: 'center', borderWidth: 1, borderColor: colors.line, backgroundColor: pressed ? colors.surfaceSoft : colors.surface })}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{action.label}</Text></Pressable>)}
                </View>
              </View>
            </View>
          ) : current ? (
            <>
              <Text style={[styles.stepText, { color: colors.text }]}>{scaleStepText(current, recipe.ingredients || [], 1)}</Text>
              {needed.length ? (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.tileLabel, { color: colors.textMuted }]}>In this step</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {needed.map((item) => (
                      <View key={`${item.name}-${item.note}`} style={[styles.chip, { backgroundColor: colors.surface, borderColor: colors.line }]}>
                        <IngredientMark name={item.name} />
                        <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{[amountLabel(item.amount, item.unit, item.name), item.note].filter(Boolean).join(' · ')}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : <Text style={{ color: colors.textMuted, lineHeight: 22 }}>This step states no amount. Follow the written instruction, using the ingredient list for amounts.</Text>}
              {minutes || timerState ? (
                <View style={[styles.timer, { backgroundColor: left === 0 ? colors.accentFill : colors.surface, borderColor: colors.line }]}>
                  <Text style={[styles.timerValue, { color: left === 0 ? colors.onAccent : colors.text }]}>{left === null ? formatMinutes(minutes) : left === 0 ? "Time's up" : clock(left)}</Text>
                  <Text style={[styles.meta, { color: left === 0 ? colors.onAccent : colors.textMuted }]}>{left === 0 ? 'Check it is ready before moving on.' : timerState ? `Timer for step ${timerState.step + 1}${timerState.step !== step ? ' · continues while you cook' : ''}` : 'Timer for this step'}</Text>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                    {left === null ? (
                      <Chip icon="clock" label="Start timer" onPress={() => { setTimerState({step,remaining:(minutes || 0)*60,endsAt:Date.now()+(minutes || 0)*60000}); }} />
                    ) : left > 0 ? (
                      <>
                        <Chip icon="clock" label={running ? 'Pause' : 'Resume'} onPress={() => setTimerState(value => running ? pauseTimer(value) : resumeTimer(value))} />
                        <Chip icon="plus" label="1 min" onPress={() => setTimerState(value => extendTimer(value, 60))} />
                        <Chip icon="box" label="Reset" onPress={() => { setTimerState(null); }} />
                      </>
                    ) : (
                      <Chip icon="plus" label="1 more minute" onPress={() => { setTimerState({step:timerState?.step ?? step,remaining:60,endsAt:Date.now()+60000}); }} />
                    )}
                  </View>
                </View>
              ) : null}
              {cues.map((cue, index) => {
                const item = timers.find((timer) => timer.step === step && (timer.cue ?? 0) === index) || null;
                const seconds = timerSeconds(item);
                const active = item?.endsAt != null;
                const span = item?.duration || cue.minutes * 60;
                const progress = seconds == null ? 0 : Math.min(1, Math.max(0, 1 - seconds / span));
                const finishedTimer = seconds === 0;
                return <View key={`${step}:${index}`} style={[styles.timer, { backgroundColor: finishedTimer ? colors.accentFill : colors.surface, borderColor: colors.line }]}>
                  <Text style={{ color: finishedTimer ? colors.onAccent : colors.textMuted, fontFamily: 'Figtree_600SemiBold' }}>{recipe.title} · Step {step + 1} · {cue.purpose}</Text>
                  <Text accessibilityRole={finishedTimer ? 'alert' : 'text'} accessibilityLiveRegion={finishedTimer ? 'assertive' : 'none'} style={[styles.timerValue, { color: finishedTimer ? colors.onAccent : colors.text }]}>{seconds == null ? formatMinutes(cue.minutes) : finishedTimer ? 'Timer finished' : clock(seconds)}</Text>
                  <View style={{ height: 6, borderRadius: 99, backgroundColor: finishedTimer ? 'rgba(255,255,255,0.35)' : colors.surfaceSoft, width: '100%', overflow: 'hidden' }}><View style={{ width: `${Math.round(progress * 100)}%`, height: 6, backgroundColor: finishedTimer ? colors.onAccent : colors.accentFill }} /></View>
                  <Text style={[styles.meta, { color: finishedTimer ? colors.onAccent : colors.textMuted }]}>{finishedTimer ? cue.check : cue.check}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                    {seconds == null ? <Chip icon="clock" label={index === 0 ? 'Start timer' : `Start ${cue.purpose}`} onPress={() => beginCue(index, cue)} /> : seconds > 0 ? <>
                      <Chip icon="clock" label={active ? 'Pause' : 'Resume'} onPress={() => item && patchTimer(item.id || `${step}:${index}`, active ? pauseTimer(item) : resumeTimer(item))} />
                      <Chip icon="plus" label="1 min" onPress={() => item && patchTimer(item.id || `${step}:${index}`, extendTimer(item, 60))} />
                      <Chip icon="box" label="Reset" onPress={() => item && patchTimer(item.id || `${step}:${index}`, resetTimer(item))} />
                    </> : <>
                      <Chip icon="plus" label="1 more minute" onPress={() => item && patchTimer(item.id || `${step}:${index}`, { ...item, remaining: 60, duration: item.duration, endsAt: Date.now() + 60000, alerted: false })} />
                      <Chip icon="clock" label="Restart" onPress={() => beginCue(index, cue)} />
                      <Chip icon="close" label="Dismiss" onPress={() => item && patchTimer(item.id || `${step}:${index}`, null)} />
                    </>}
                  </View>
                </View>;
              })}
              {cues.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip icon="mic" label={soundOn ? 'Mute sound' : 'Enable sound'} onPress={() => { const next = !soundOn; setSoundOn(next); void setTimerSoundEnabled(next); setSoundNote(next ? '' : 'Sound is muted. The timer still shows Timer finished on this page.'); }} />
                <Chip icon="play" label="Preview sound" onPress={() => { const heard = previewTimerSound(); setSoundNote(heard === 'played' ? 'Sound preview played.' : heard === 'blocked' ? 'The browser blocked the sound. Tap the page, then preview again. Closing the browser stops alerts.' : 'This device has no timer sound.'); }} />
                <Chip icon="bell" label="Timer notifications" onPress={() => { void askTimerNotifications().then((result) => setSoundNote(result === 'granted' ? 'Notifications are allowed while this page is open. Closing the browser stops them.' : result === 'denied' ? 'Notifications are blocked in this browser. The timer still shows Timer finished here.' : 'This browser does not offer timer notifications. The timer still shows Timer finished here.')); }} />
              </View> : null}
              {soundNote ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted, lineHeight: 22 }}>{soundNote}</Text> : null}
            </>
          ) : null}
        </View>
      </ScrollView>

      {!done ? (
        <View style={[styles.dock, { position: 'relative', backgroundColor: colors.background, borderTopColor: colors.line }]}>
          <View style={[styles.dockInner, { maxWidth: 720 }]}>
            <View style={{ flex: 1 }}>
              <Button label="Back" variant="secondary" disabled={step === 0} onPress={() => go(step - 1)} />
            </View>
            <View style={{ flex: 2 }}>
              <Button label={step >= steps.length - 1 ? 'Finish' : 'Next step'} disabled={!steps.length} onPress={() => go(step + 1)} />
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function NutritionScreen() {
  const { id, servings } = useLocalSearchParams<{ id: string; servings?: string }>();
  const { colors } = useTheme();
  const [showReferences,setShowReferences]=useState(false);
  const load = React.useCallback(() => chefApi.recipe(String(id)), [id]);
  const { data, error, loading, reload } = useLoad(load);
  const estimate=recipeNutrition(data?.recipe,servings?Number(servings):data?.recipe.servings);
  return <Page title="Recipe nutrition" subtitle={data?.recipe.title}>
    <Status loading={loading} error={error?"Couldn't load this recipe.":''} onRetry={reload}>
      {estimate.available?<View style={{gap:10,padding:18,borderRadius:18,borderWidth:1,borderColor:colors.line,backgroundColor:colors.surface}}>
        <Text accessibilityRole="header" style={[styles.body,{color:colors.text,fontFamily:'Figtree_700Bold'}]}>Estimated per serving · {estimate.servings} servings</Text>
        <Text style={[styles.body,{color:colors.text}]}>{Math.round(estimate.perServing.calories)} kcal · {estimate.perServing.protein.toFixed(1)} g protein · {estimate.perServing.carbs.toFixed(1)} g carbohydrate · {estimate.perServing.fat.toFixed(1)} g fat</Text>
        <Text style={[styles.meta,{color:colors.textMuted}]}>Calculated from ingredient reference data and written weights, not measured in the finished dish. Assumes the measured ingredients are eaten; cooking losses and optional ingredients are not included.</Text>
      </View>:data?<View style={{gap:8}}>
        <Text accessibilityRole="header" style={[styles.body,{color:colors.text,fontFamily:'Figtree_700Bold'}]}>Per-serving estimate unavailable</Text>
        <Text style={[styles.meta,{color:colors.textMuted}]}>A complete estimate needs a weight and nutrition reference for every required ingredient. Cuisine does not guess weights for pieces, cups, or packages, or display incomplete totals.</Text>
        <Text style={[styles.meta,{color:colors.textMuted}]}>Needs review: {estimate.missing.join(', ')}.</Text>
      </View>:null}
      <Pressable accessibilityRole="button" accessibilityState={{expanded:showReferences}} onPress={()=>setShowReferences(value=>!value)} style={{minHeight:44,justifyContent:'center'}}><Text style={{color:colors.accent,fontFamily:'Figtree_600SemiBold'}}>{showReferences?'Hide ingredient references':'View ingredient references'}</Text></Pressable>
      {showReferences?<View style={{gap:12}}><Text style={[styles.meta,{color:colors.textMuted}]}>The references below are for 100 g of each listed food, not a serving of this dish.</Text>
      {(data?.recipe.ingredients||[]).filter(item=>item.composition).map(item=><View key={item.name} style={[styles.stat,{backgroundColor:colors.surface,borderColor:colors.line}]}><Text style={[styles.body,{color:colors.text}]}>{item.name}</Text><Text style={[styles.meta,{color:colors.textMuted}]}>{item.composition?.description} · per 100 g: {item.composition?.per100g.calories} kcal, {item.composition?.per100g.protein} g protein. USDA FoodData Central {item.composition?.fdcId}.</Text></View>)}
      {!(data?.recipe.ingredients||[]).some(item=>item.composition)?<Text style={[styles.meta,{color:colors.textMuted}]}>No ingredient nutrition references are attached to this recipe.</Text>:null}</View>:null}
    </Status>
  </Page>;
}
