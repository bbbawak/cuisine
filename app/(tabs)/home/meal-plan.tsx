import { previewPlanWeek, archiveOnWeekActivation } from '../../../shared/week-browse.js';
import { MotionScroll } from '@/kit/ScrollMotion';
import { DestinationHeading, HeroAction } from '@/kit/DestinationHeading';
import { useWindowDimensions } from '@/kit/appWindow';
import { pantryReadiness } from '../../../shared/pantry-match';
import { weekGroceryChanges } from '../../../shared/week-groceries';
import { pantryExpiries } from '../../../shared/pantry-expiry';
import { watchVoiceWeek } from '@/lib/weekVoice';
import { openChloeMode } from '@/features/assistant/openAssistant';
import { clearMealCompletion, cookHref } from '../../../shared/cook-flow';
import { loadPublishedCatalog } from '@/lib/catalog';
import { selectedPlanDays } from '../../../shared/plan-days';
import { ResultPager, useResultPage } from '@/kit/ResultPager';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/kit/Button';
import { Icon, IconName } from '@/kit/Icon';
import { Sheet, SheetRow } from '@/kit/Sheet';
import { chefApi, PlanDay, Recipe } from '@/lib/chefApi';
import { kitchen, PlanPrefs, ShopItem, PantryItem } from '@/lib/kitchen';
import { addDays, asDay, isoDay, Meal, MEALS, mealOf, midnight, slotKey, startOf, todayIn, Week } from '@/lib/plan';
import { leftoverServings, previewPlanGroceries, syncPlanGroceries } from '@/lib/planGroceries';
import { ALLERGENS, blockedReason, DIETS, Life } from '@/lib/safety';
import { cardTime, formatMinutes } from '@/lib/time';
import { Choice, DishPhoto, FadeImage } from '@/features/menu/ui';
import { RecipeLookup } from '@/features/search/RecipeLookup';
import { useTheme } from '@/theme/ThemeProvider';

type Tab = 'week' | 'preferences';

const GOALS: { id: string; label: string; words: string; life: string }[] = [
  { id: 'balanced', label: 'Variety', words: 'balanced', life: 'balanced' },
  { id: 'protein', label: 'Protein ingredients', words: 'protein muscle', life: 'increase-protein' },
  { id: 'quick', label: 'Quick cooking', words: 'quick', life: 'cook-faster' },
  { id: 'budget', label: 'Fewer ingredients', words: 'budget', life: 'save-money' },
  { id: 'family', label: 'Easy methods', words: 'family', life: 'family' },
  { id: 'prep', label: 'Cook ahead guidance', words: 'meal-prep', life: 'meal-prep' },
  { id: 'explore', label: 'Explore world cuisines', words: 'explore', life: 'explore' },
];
const TIMES = [
  { value: 15, label: '15 min or less' },
  { value: 30, label: '30 min or less' },
  { value: 45, label: '45 min or less' },
  { value: 60, label: '60 min or less' },
  { value: 0, label: 'Flexible' },
];
const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'XAF', 'NGN', 'GHS', 'KES', 'ZAR', 'INR'];
const STEPS = ['Household', 'Goals', 'Diet & allergies', 'Time', 'Finishing touches'];


function cookedKeys(week: Week) {
  return new Set((week.cooked || []).map((item) => (typeof item === 'number' ? slotKey(item, 'dinner') : String(item))));
}

// Writes the wizard's diet and allergy answers into the shared household profile, so search and the
// assistant respect them too. Allergies chosen here belong to the main person; other people's rules stay.
function lifeWith(life: Life, prefs: PlanPrefs): Life {
  const people = life.people.length ? life.people : [{ id: 'you', name: 'You', child: false, age: '', rules: [] }];
  const [first, ...rest] = people;
  const kept = first.rules.filter((rule) => rule.kind !== 'allergy' || !ALLERGENS.some((item) => item.id === rule.id));
  const allergies = prefs.allergies.map((id) => ({ id, kind: 'allergy' as const, severity: 'unknown' as const }));
  const goals = [...new Set([...life.goals.filter((goal) => !GOALS.some((item) => item.life === goal)), ...prefs.goals.map((id) => GOALS.find((item) => item.id === id)?.life || id)])];
  return { ...life, people: [{ ...first, rules: [...kept, ...allergies] }, ...rest], diets: prefs.diets, maxMinutes: prefs.maxMinutes, goals };
}

export default function MealPlanScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('week');
  const [week, setWeek] = useState<Week>({});
  const [previewWeek, setPreviewWeek] = useState<Week | null>(null);
  const [prefs, setPrefs] = useState<PlanPrefs | null>(null);
  const [life, setLife] = useState<Life | null>(null);
  const [catalog, setCatalog] = useState<Recipe[]>([]);
  const [history, setHistory] = useState<Week[]>([]);
  const [shop, setShop] = useState<ShopItem[]>([]);
  const [pantry, setPantry] = useState<PantryItem[]>([]);
  const [displayMeal, setDisplayMeal] = useState<Meal>('dinner');
  const [linkedMove, setLinkedMove] = useState<{ next: Week; to: number } | null>(null);
  const [swap, setSwap] = useState<{ next: Week; base: string; changes: ReturnType<typeof weekGroceryChanges>; title: string } | null>(null);
  const operation = React.useRef(false);
  const desktop = useWindowDimensions().width >= 1024;
  const [selected, setSelected] = useState(0);
  const [slot, setSlot] = useState<Meal>('dinner');
  const [wizard, setWizard] = useState(false);
  const [sheet, setSheet] = useState<'meal' | 'pick' | 'saved' | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadedStart = React.useRef('');
  useFocusEffect(useCallback(() => {
    let live = true;
    const reload = () => Promise.all([kitchen.mealPlan(), kitchen.planPrefs(), kitchen.life(), kitchen.planHistory(), kitchen.shop(), kitchen.pantry()]).then(([stored, preferences, household, saved, groceries, stock]) => {
      if (!live) return;
      const loaded = (stored as Week) || {};
      setWeek(loaded);
      setPreviewWeek(null);
      const anchor = isoDay(startOf(loaded));
      if (loadedStart.current !== anchor) setSelected(todayIn(startOf(loaded)));
      loadedStart.current = anchor; setPrefs(preferences); setLife(household); setHistory(saved as Week[]); setShop(groceries); setPantry(stock);
    }).catch(() => { if (live) setError('Could not refresh your plan. Your saved meals are unchanged.'); });
    void reload();
    const unsubscribe = watchVoiceWeek(() => { void reload(); });
    loadPublishedCatalog().then((body) => { if (live) setCatalog(body.recipes); }).catch(() => undefined);
    return () => { live = false; unsubscribe(); };
  }, []));

  const byId = useMemo(() => new Map(catalog.map((recipe) => [recipe.id, recipe])), [catalog]);
  const start = startOf(week);
  const dateAt = (index: number) => addDays(start, index);
  const dayName = (index: number) => dateAt(index).toLocaleDateString(undefined, { weekday: 'short' });
  const days = week.days || [];
  const at = (index: number, meal: Meal) => days.find((day) => day.day === index + 1 && mealOf(day) === meal) || null;
  // The slots shown are the meals the person plans, plus any meal already in the plan.
  const slots = MEALS.filter((item) => item.id === displayMeal || (item.id !== 'dinner' && days.some((day) => day.day === selected + 1 && mealOf(day) === item.id)));
  const cooked = cookedKeys(week);
  const servings = prefs?.servings || 2;
  const currency = prefs?.currency || 'USD';
  const scaleFor = useCallback((day: PlanDay) => {
    const written = Number(day.recipeServings) || Number(byId.get(day.id)?.servings) || 0;
    return written ? (Number(day.cookFor) || servings) / written : 1;
  }, [byId, servings]);

  async function persist(next: Week, message = '', people = servings) {
    try { await kitchen.saveMealPlan(next); }
    catch { setError('Could not save your changes. Your week is unchanged.'); return false; }
    setWeek(next);
    {
      const synced = await syncPlanGroceries(next.days || [], day => { const base = Number(day.recipeServings) || Number(byId.get(day.id)?.servings); return base ? (Number(day.cookFor) || people) / base : 1; }).catch(() => { setError("Your meals were saved, but the shopping list could not update. Try saving the plan again."); return null; });
      if (synced) setShop(synced.items);
    }
    setNotice(message);
    return true;
  }

  async function archive() {
    if (!days.length) return;
    const next = [{ ...week, savedAt: new Date().toISOString() }, ...history].slice(0, 6);
    await kitchen.savePlanHistory(next);
    setHistory(next);
  }

  async function savePrefs(next: PlanPrefs) {
    setPrefs(next);
    await kitchen.savePlanPrefs(next);
  }

  async function generate(answers: PlanPrefs) {
    setBusy(true);
    setError('');
    setWizard(false);
    try {
      const saved = { ...answers, done: true };
      const nextLife = lifeWith(life || (await kitchen.life()), saved);
      await Promise.all([kitchen.savePlanPrefs(saved), kitchen.saveLife(nextLife)]);
      setPrefs(saved);
      setLife(nextLife);
      await archive();
      const words = saved.goals.map((id) => GOALS.find((item) => item.id === id)?.words || '').join(' ');
      const notes = await kitchen.notes();
      // Map chosen calendar weekdays to the actual start of this plan.
      const first = start;
      const weekendDays = selectedPlanDays(isoDay(first), saved.flexibleDays ?? [0, 6], saved.days);
      const result = await chefApi.mealPlan({
        goals: words,
        days: String(saved.days),
        preferences: saved.craving,
        notes,
        life: nextLife,
        maxMinutes: saved.maxMinutes,
        weekendMinutes: saved.weekendMinutes ?? undefined,
        weekendDays,
        meals: saved.meals,
        prep: saved.goals.includes('prep') ? 'batch' : 'fresh',
      });
      if (!result.days?.length) {
        setError(result.note || 'No meals fit every preference you chose.');
        setWeek({ ...week, excluded: result.excluded || [] });
        return;
      }
      const kept = days.filter((item) => item.locked || item.kind || days.some((row) => row.kind === 'leftovers' && row.cooksAfter === item.day && mealOf(row) === mealOf(item)));
      const keptSlots = new Set(kept.map((item) => slotKey(item.day, mealOf(item))));
      const generated = [...kept, ...result.days.filter((item) => !keptSlots.has(slotKey(item.day, mealOf(item))))];
      await persist({ start: isoDay(first), days: generated, bench: result.bench || [], note: result.note, excluded: result.excluded || [], cooked: [...cooked].filter((key) => keptSlots.has(key)) }, (() => { const wanted = Number(saved.days) * Math.max(1, (saved.meals || ['dinner']).length); const got = result.days.length; const limits = [saved.diets?.length ? saved.diets.join(', ') : '', saved.maxMinutes ? `${saved.maxMinutes} minutes or less` : '', saved.allergies?.length ? 'your allergies' : ''].filter(Boolean).join(', '); return got >= wanted ? `Your ${saved.days}-day plan is ready with ${got} ${got === 1 ? 'meal' : 'meals'}. Review your shopping list for the ingredients.` : `Partly planned: ${got} of ${wanted} ${wanted === 1 ? 'meal' : 'meals'}. Only ${got === 1 ? 'one published recipe fits' : `${got} published recipes fit`}${limits ? ` ${limits}` : ' your choices'}. Nothing was loosened to fill the rest. Repeat a meal, choose a longer time, or change the diet in Preferences.`; })() , saved.servings);
      setSelected(0);
      setTab('week');
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not build your plan. Your saved meals are unchanged.");
    } finally {
      setBusy(false);
    }
  }

  async function setMeal(index: number, meal: Meal, item: PlanDay | null, message: string, preview = false) {
    if (operation.current) return;
    const old = at(index, meal);
    if (old?.locked && (!item || item.id !== old.id)) { setError('Unlock this meal before changing it.'); return; }
    if (old && (!item || item.id !== old.id) && days.some((entry) => entry.kind === 'leftovers' && entry.cooksAfter === old.day && mealOf(entry) === meal)) {
      setError('A leftover meal depends on this one. Change that leftover night first.');
      return;
    }
    const rest = days.filter((day) => !(day.day === index + 1 && mealOf(day) === meal));
    const nextDays = item ? [...rest, { ...item, day: index + 1, meal }].sort((a, b) => a.day - b.day) : rest;
    const next = { ...week, start: isoDay(start), days: nextDays, cooked: clearMealCompletion(week, index + 1, meal).cooked };
    if (!preview) { await persist(next, message); return; }
    setSheet(null);
    setError('');
    operation.current = true;
    try {
      const [before, after] = await Promise.all([previewPlanGroceries(days, scaleFor), previewPlanGroceries(nextDays, scaleFor)]);
      setSwap({ next, changes: weekGroceryChanges(before.items, after.items), base: JSON.stringify(week), title: item?.title || '' });
    } catch { setError('Could not preview the grocery changes. Your week is unchanged.'); }
    finally { operation.current = false; }
  }

  async function applySwap() {
    if (!swap || operation.current) return;
    operation.current = true;
    try {
      const stored = await kitchen.mealPlan();
      if (JSON.stringify(stored || {}) !== swap.base) {
        setError('The calendar changed. Choose a meal again to review fresh grocery changes.');
        setSwap(null);
        return;
      }
      const [before, after] = await Promise.all([previewPlanGroceries(days, scaleFor), previewPlanGroceries(swap.next.days || [], scaleFor)]);
      const changes = weekGroceryChanges(before.items, after.items);
      if (JSON.stringify(changes) !== JSON.stringify(swap.changes)) {
        setSwap({ ...swap, changes });
        setError('Your pantry or list changed. Review the updated preview.');
        return;
      }
      if (await persist(swap.next, `${swap.title} is on your calendar.`)) setSwap(null);
    } catch { setError('Could not apply this update. Please try again.'); }
    finally { operation.current = false; }
  }

  function changeWeek(direction: number) {
    if (operation.current) return;
    const target = isoDay(addDays(previewWeek ? startOf(previewWeek) : start, direction * 7));
    if (target === isoDay(start)) { setPreviewWeek(null); return; }
    setError('');
    setPreviewWeek(previewPlanWeek(target, { ...week, start: isoDay(start) }, history) as Week);
  }

  async function activatePreviewWeek() {
    if (operation.current || !previewWeek?.start) return;
    operation.current = true;
    setBusy(true);
    setError('');
    const target = previewWeek.start;
    const archive = archiveOnWeekActivation({ ...week, start: isoDay(start) }, target, history, new Date().toISOString()) as Week[];
    try {
      await kitchen.savePlanHistory(archive);
      if (await persist(previewWeek, 'Active week changed.')) {
        setHistory(archive);
        setSelected(todayIn(startOf({ start: target })));
        setPreviewWeek(null);
      } else {
        // Keep the previous archive available if the active write failed.
        await kitchen.savePlanHistory(history).catch(() => undefined);
      }
    } catch { setError('Could not switch weeks. Review the saved plan before trying again.'); setPreviewWeek(null); }
    finally { operation.current = false; setBusy(false); }
  }

  function move(from: number, to: number, meal: Meal) {
    const a = at(from, meal);
    const b = at(to, meal);
    if (!a || from === to) return;
    if (a.locked || b?.locked) { setError('Unlock the meal before moving it.'); return; }
    const linked = days.filter((day) => day.kind === 'leftovers' && mealOf(day) === meal && day.cooksAfter === a.day && day !== b);
    const targetLinked = b && (b.kind === 'leftovers' || days.some((day) => day.kind === 'leftovers' && mealOf(day) === meal && day.cooksAfter === b.day));
    if (linked.length && !b) {
      const delta = to - from;
      const carried = linked.map((item) => ({ ...item, day: item.day + delta, cooksAfter: to + 1 }));
      const others = days.filter((item) => item !== a && !linked.includes(item));
      if (carried.every((item) => item.day >= 1 && item.day <= 7 && !item.locked && !others.some((existing) => existing.day === item.day && mealOf(existing) === meal))) {
        let next: Week = week;
        for (const index of [from + 1, to + 1, ...linked.map((item) => item.day), ...carried.map((item) => item.day)]) next = clearMealCompletion(next, index, meal);
        setSheet(null);
        setLinkedMove({ next: { ...next, days: [...others, { ...a, day: to + 1 }, ...carried].sort((x, y) => x.day - y.day) }, to });
        return;
      }
    }
    if (targetLinked || linked.length || (a.kind === 'leftovers' && (a.cooksAfter || 0) >= to + 1)) {
      setError('Moving this meal would affect a linked leftover night. Choose another day or adjust the leftover night first.');
      return;
    }
    const others = days.filter((day) => !((day.day === from + 1 || day.day === to + 1) && mealOf(day) === meal));
    const next = [...others, { ...a, day: to + 1 }, ...(b ? [{ ...b, day: from + 1 }] : [])].sort((x, y) => x.day - y.day);
    persist({ ...clearMealCompletion(clearMealCompletion(week, from + 1, meal), to + 1, meal), days: next }, b ? `Swapped ${dayName(from)} and ${dayName(to)}.` : `Moved to ${dayName(to)}.`);
    setSelected(to);
    setSheet(null);
  }

  function toggleCooked(index: number, meal: Meal) {
    const list = new Set(cooked);
    const key = slotKey(index + 1, meal);
    if (list.has(key)) list.delete(key);
    else list.add(key);
    const next = { ...week, cooked: [...list] };
    setWeek(next);
    kitchen.saveMealPlan(next).catch(() => undefined);
    setSheet(null);
  }

  async function clearWeek() {
    await archive();
    await persist({ start: isoDay(midnight()), days: [], bench: week.bench || [], cooked: [] }, 'This week is clear. The earlier plan is under saved plans.');
  }

  async function restore(item: Week) {
    await archive();
    await persist({ ...item, start: isoDay(midnight()), cooked: [] }, 'That plan starts again today.');
    setSelected(0);
    setSheet(null);
  }


  const meal = at(selected, slot);
  const slotLabel = MEALS.find((item) => item.id === slot)?.label || 'Dinner';
  // Soaking and resting are not time at the stove, so they stay out of the week's cooking total.
  const minutes = days.filter((day) => day.day >= 1 && day.day <= 7).reduce((sum, day) => sum + Math.max(0, (day.minutes || 0) - (day.waitMinutes || 0)), 0);
  const soakTonight = selected < 6 ? days.find((day) => day.day === selected + 2 && (day.waitMinutes || 0) >= 120) || null : null;
  const toBuy = shop.filter((item) => !item.done).length;
  const useFirst = pantryExpiries(pantry, new Date(), 5).filter((item) => item.days >= 0).slice(0, 4);
  const dinners = days.filter((item) => mealOf(item) === 'dinner');
  const mealStatus = (entry: PlanDay) => {
    if (entry.kind === 'out') return 'No groceries needed';
    if (entry.kind === 'open') return 'Intentionally open';
    if (entry.kind === 'leftovers') return `Leftovers from ${dayName((entry.cooksAfter || 1) - 1)}`;
    if (!entry.ingredients?.length) return 'Check recipe ingredients';
    const checked = pantryReadiness({
      servings: Number(entry.recipeServings) || servings,
      ingredients: entry.ingredients,
    }, pantry, { servings: (entry.cookFor || servings) + leftoverServings(days, entry, servings), assumeStaples: false });
    return checked.unknown.length ? 'Check pantry' : checked.missing.length ? `${checked.missing.length} items missing` : 'You have everything';
  };
  const startCooking = (entry: PlanDay) => {
    const forCook = Math.min(24, (entry.cookFor || servings) + leftoverServings(days, entry, servings));
    router.push(cookHref(entry.id, { start: isoDay(start), day: entry.day, meal: mealOf(entry) }, forCook) as never);
  };
  const agenda = (compact: boolean) => (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.surface, paddingVertical: 2 }]}>
      {[0, 1, 2, 3, 4, 5, 6].filter((index) => !compact || index !== selected).map((index) => {
        const entry = at(index, displayMeal);
        const photo = entry && entry.kind !== 'out' && entry.kind !== 'open' ? byId.get(entry.id) : undefined;
        return <Pressable key={index} accessibilityRole="button"
          accessibilityLabel={`${dayName(index)} ${dateAt(index).getDate()}, ${entry?.title || 'add meal'}`}
          onPress={() => { setSelected(index); setSlot(displayMeal); if (!compact) setSheet(entry ? 'meal' : 'pick'); }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: compact ? 50 : 79, borderBottomWidth: index === 6 ? 0 : 1, borderColor: colors.line, paddingVertical: 8 }}>
          <Text style={{ width: 58, color: colors.text, fontFamily: 'Inter_700Bold' }}>{dayName(index)} {dateAt(index).getDate()}</Text>
          {!compact && (photo ? <DishPhoto recipe={photo} decorative small style={{ width: 86, height: 56, borderRadius: 12 }} />
            : <View style={{ width: 60, height: 48, borderRadius: 12, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name={entry ? 'cal' : 'plus'} color={colors.accent} size={18} /></View>)}
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ color: colors.text, fontFamily: 'Inter_700Bold', fontSize: compact ? 14 : 16 }}>{entry?.title || 'Add a meal'}{entry?.locked ? ' · Kept' : ''}</Text>
            {entry ? <Text style={[styles.meta, { color: colors.textMuted }]}>{[entry.kind ? '' : cardTime(entry), mealStatus(entry), entry.assignedCook ? `Cook: ${entry.assignedCook}` : ''].filter(Boolean).join(' · ')}</Text> : null}
          </View>
          <Icon name="chev" size={16} color={colors.accent} />
        </Pressable>;
      })}
    </View>
  );
  const groceries = (
    <View style={{ gap: 12, ...(desktop ? { width: 300 } : {}) }}>
      <View style={[styles.card, { backgroundColor: colors.accentSoft, borderColor: colors.line, gap: 10 }]}>
        <Text accessibilityRole="header" style={[styles.mealTitle, { color: colors.text }]}>Groceries</Text>
        <Text style={{ color: colors.text }}>{dinners.filter((entry) => !entry.kind).length} dinners to cook · {dinners.filter((entry) => entry.kind === 'leftovers').length} leftover nights · {toBuy} items to buy</Text>
        <Button label="View grocery list" onPress={() => router.push('/cookbook/shopping')} />
      </View>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.surface, gap: 8 }]}>
        <Text accessibilityRole="header" style={[styles.mealTitle, { color: colors.text }]}>Use first</Text>
        {useFirst.length ? useFirst.map((item) => <Text key={item.id} style={{ color: colors.text }}>{item.name} · {item.days ? `saved date in ${item.days} days` : 'saved date today'}</Text>)
          : <Text style={{ color: colors.textMuted }}>No pantry dates coming up.</Text>}
      </View>
    </View>
  );
  const range = `${dateAt(0).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} to ${dateAt(6).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;

  return (
    <View style={{ flex: 1 }}>
      <MotionScroll style={{ flex: 1, backgroundColor: Platform.OS === 'web' ? 'transparent' : colors.background }} contentContainerStyle={[styles.page, { paddingTop: Math.max(20, insets.top + 8) }]}>
        <View style={styles.column}>
          <DestinationHeading tone="feature" kicker={midnight().getTime() >= start.getTime() && midnight().getTime() < addDays(start, 7).getTime() ? 'This week' : 'Selected week'} title="Plan Week" detail={`${range} · cooking for ${servings} ${servings === 1 ? 'person' : 'people'}`}>
            <HeroAction primary icon="mic" label="Plan with Chloe" onPress={() => openChloeMode({ text: 'Help me plan my week. Ask about my schedule, servings, and what I want to use up.' })} />
            <HeroAction icon="cart" label="Groceries" accessibilityLabel="Grocery list" onPress={() => router.push('/cookbook/shopping' as never)} />
          </DestinationHeading>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Button label="‹" accessibilityLabel="Previous week" variant="secondary" fill={false} onPress={() => void changeWeek(-1)} />
            <Text style={{ color: colors.text, fontFamily: 'Inter_700Bold' }}>{range}</Text>
            <Button label="›" accessibilityLabel="Next week" variant="secondary" fill={false} onPress={() => void changeWeek(1)} />
          </View>

          <View accessibilityRole="tablist" style={[styles.segment, { backgroundColor: colors.surfaceSoft }]}>
            {([['week', 'My week'], ['preferences', 'Preferences']] as [Tab, string][]).map(([id, text]) => (
              <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} aria-selected={tab===id} onPress={() => setTab(id)} style={[styles.segmentItem, tab === id ? { backgroundColor: colors.surface, shadowOpacity: 0.08 } : null]}>
                <Text style={{ color: tab === id ? colors.text : colors.textMuted, fontFamily: 'Inter_700Bold', fontSize: 14 }}>{text}</Text>
              </Pressable>
            ))}
          </View>

          {notice ? <Text style={[styles.notice, { color: colors.accent, backgroundColor: colors.accentSoft }]}>{notice}</Text> : null}
          {error ? (
            <View style={[styles.card, { backgroundColor: colors.errorSoft, borderColor: colors.errorSoft, gap: 10 }]}>
              <Text style={{ color: colors.error, fontFamily: 'Inter_600SemiBold', lineHeight: 20 }}>{error}</Text>
              {week.excluded?.length ? <Text style={{ color: colors.text, lineHeight: 20 }}>{week.excluded.length} dishes were left out by your allergies or diet. Allergies are never relaxed, but you can loosen the time limit or goals.</Text> : null}
              <Button label="Adjust preferences" variant="secondary" onPress={() => setWizard(true)} />
            </View>
          ) : null}

          {tab === 'week' ? (
            <View style={{ gap: 14 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {MEALS.map(({ id, label }) => <Choice key={id} label={label} selected={id === displayMeal} onPress={() => setDisplayMeal(id)} />)}
              </View>
              {desktop ? <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 16 }}>
                <View style={{ flex: 1 }}>{agenda(false)}</View>{groceries}
              </View> : <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {[0, 1, 2, 3, 4, 5, 6].map((index) => <Pressable key={index} accessibilityRole="button"
                    accessibilityLabel={`${dayName(index)} ${dateAt(index).getDate()}`} accessibilityState={{ selected: index === selected }} onPress={() => setSelected(index)}
                    style={[styles.day, { backgroundColor: index === selected ? colors.accentFill : colors.surface, borderColor: colors.line }]}>
                    <Text style={{ color: index === selected ? colors.onAccent : colors.text }}>{dayName(index)}</Text>
                    <Text style={{ color: index === selected ? colors.onAccent : colors.text, fontFamily: 'Inter_700Bold' }}>{dateAt(index).getDate()}</Text>
                  </Pressable>)}
                </ScrollView>
                {slots.map((item) => {
                  const entry = at(selected, item.id);
                  const photo = entry && byId.get(entry.id);
                  return <View key={item.id} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.surface, gap: 10 }]}>
                    {photo?.image ? <FadeImage uri={photo.image} label={photo.title} decorative priority slot={720} style={{ height: 240, width: '100%', borderRadius: 22 }} /> : null}
                    <Text style={[styles.mealTitle, { color: colors.text }]}>{entry?.title || `Add ${item.label.toLowerCase()}`}</Text>
                    {entry ? <Text style={[styles.meta, { color: colors.textMuted }]}>{[!entry.kind && cardTime(entry), !entry.kind && `for ${entry.cookFor || servings}`, mealStatus(entry), entry.assignedCook ? `Cook: ${entry.assignedCook}` : ''].filter(Boolean).join(' · ')}</Text> : null}
                    {entry && !entry.kind && leftoverServings(days, entry, servings) > 0 ? <Text style={{ color: colors.text }}>
                      Cook {(entry.cookFor || servings) + leftoverServings(days, entry, servings)} · Eat {entry.cookFor || servings} · Save {leftoverServings(days, entry, servings)}
                    </Text> : null}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {entry && !entry.kind ? <Button label="Start cooking" onPress={() => startCooking(entry)} /> : null}
                      <Button label={entry ? 'Swap' : 'Add a meal'} variant="secondary" onPress={() => { setSlot(item.id); setSheet('pick'); }} />
                      {entry ? <Button label="Meal options" variant="secondary" onPress={() => { setSlot(item.id); setSheet('meal'); }} /> : null}
                    </View>
                  </View>;
                })}
                {groceries}
                {agenda(true)}
              </>}
              {soakTonight ? <Text style={{ color: colors.warning }}>For {dayName(selected + 1)}: {soakTonight.waitNote || 'Allow time to soak.'}</Text> : null}
              <View style={styles.actions}>
                <Action icon="sparkle" label="Generate week" onPress={() => setWizard(true)} />
                <Action icon="leaf" label="Prepare ahead" onPress={() => router.push('/home/prep')} />
                {history.length ? <Action icon="list" label="Saved plans" onPress={() => setSheet('saved')} /> : null}
              </View>
            </View>
          ) : null}

          {tab === 'preferences' ? (
            <View style={{ gap: 12 }}>
              <PrefRow icon="users" label="Cooking for" value={`${servings} ${servings === 1 ? 'person' : 'people'}`} />
              <PrefRow icon="cal" label="Meals" value={(prefs?.meals || ['dinner']).map((id) => MEALS.find((item) => item.id === id)?.label).join(', ')} />
              <PrefRow icon="star" label="Goals" value={prefs?.goals.length ? prefs.goals.map((id) => GOALS.find((item) => item.id === id)?.label).join(', ') : 'None yet'} />
              <PrefRow icon="leaf" label="Diet" value={prefs?.diets.length ? prefs.diets.map((id) => DIETS.find((item) => item[0] === id)?.[1]).join(', ') : 'No restrictions'} />
              <PrefRow icon="heart" label="Allergies" value={prefs?.allergies.length ? prefs.allergies.map((id) => ALLERGENS.find((item) => item.id === id)?.label).join(', ') : 'None'} />
              <PrefRow icon="clock" label="Everyday cooking time" value={TIMES.find((item) => item.value === (prefs?.maxMinutes || 0))?.label || 'Flexible'} />
              <PrefRow icon="cal" label="Flexible-day time" value={prefs?.weekendMinutes == null ? 'Same each day' : `${(prefs.flexibleDays ?? [0, 6]).map((day) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day]).join(', ') || 'No days'} · ${TIMES.find((item) => item.value === prefs.weekendMinutes)?.label || 'Flexible'}`} />
              <Text style={[styles.label, { color: colors.textMuted, marginTop: 4 }]}>Currency for grocery prices</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {CURRENCIES.map((code) => <Choice key={code} label={code} selected={currency === code} onPress={() => prefs && savePrefs({ ...prefs, currency: code })} />)}
              </ScrollView>
              <Button label="Edit preferences" onPress={() => setWizard(true)} />
              <Button label="Household, health, and more allergies" variant="secondary" onPress={() => router.push('/profile/life')} />
            </View>
          ) : null}
        </View>
      </MotionScroll>

      {prefs ? <Wizard visible={wizard} initial={prefs} onClose={() => setWizard(false)} onDone={generate} /> : null}

      <Sheet visible={Boolean(previewWeek)} onClose={() => { if (!operation.current) setPreviewWeek(null); }} title="Preview week">
        {previewWeek ? <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Button label="‹" accessibilityLabel="Preview previous week" variant="secondary" fill={false} onPress={() => changeWeek(-1)} />
            <Text style={{ color: colors.text, fontFamily: 'Inter_700Bold' }}>{startOf(previewWeek).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – {addDays(startOf(previewWeek), 6).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</Text>
            <Button label="›" accessibilityLabel="Preview next week" variant="secondary" fill={false} onPress={() => changeWeek(1)} />
          </View>
          <Text style={{ color: colors.textMuted }}>Browsing does not change your active plan or grocery list.</Text>
          {(previewWeek.days || []).length ? (previewWeek.days || []).map((entry, index) => <Text key={entry.id + ':' + index} style={{ color: colors.text }}>{addDays(startOf(previewWeek), entry.day - 1).toLocaleDateString(undefined, { weekday: 'short' })} · {mealOf(entry)} · {entry.title}</Text>) : <Text style={{ color: colors.textMuted }}>No saved meals for this week.</Text>}
          <Text style={{ color: colors.textMuted }}>To edit this week, make it the active plan. This will update the plan-generated grocery list.</Text>
          {error ? <Text style={{ color: colors.error }}>{error}</Text> : null}
          <Button label="Make this week active" disabled={busy} onPress={() => void activatePreviewWeek()} />
          <Button label="Keep my active week" variant="secondary" disabled={busy} onPress={() => setPreviewWeek(null)} />
        </View> : null}
      </Sheet>

      <Sheet visible={sheet === 'meal' && Boolean(meal)} onClose={() => setSheet(null)} title={meal?.title || ''}>
        {meal ? (
          <>
            {!meal.kind ? <SheetRow icon="flame" label="Start cooking" onPress={() => { setSheet(null); startCooking(meal); }} /> : null}
            {!meal.kind ? <SheetRow icon="search" label="Open recipe" onPress={() => { setSheet(null); router.push(`/home/recipe/${meal.id}`); }} /> : null}
            <SheetRow icon="bookmark" label={meal.locked ? 'Unlock meal' : 'Keep this meal'} onPress={() => {
              void persist({ ...week, days: days.map((row) => row === meal ? { ...row, locked: !row.locked } : row) }, meal.locked ? 'Meal unlocked.' : 'Meal kept.');
              setSheet(null);
            }} />
            {!meal.kind ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[1, 2, 3, 4, 5, 6].map((value) => <Choice key={value} label={`For ${value}`} selected={(meal.cookFor || servings) === value}
                onPress={() => void setMeal(selected, slot, { ...meal, cookFor: value }, 'Servings updated.', true)} />)}
            </View> : null}
            <SheetRow icon="search" label="Choose a different dish" onPress={() => setSheet('pick')} />
            <SheetRow icon="star" label={cooked.has(slotKey(selected + 1, slot)) ? 'Mark as not cooked' : 'Mark as cooked'} onPress={() => toggleCooked(selected, slot)} />
            <Text style={[styles.label, { color: colors.textMuted, marginTop: 8 }]}>Move {slotLabel.toLowerCase()} to</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[0, 1, 2, 3, 4, 5, 6].map((index) => index === selected ? null : (
                <Choice key={index} label={at(index, slot) ? `${dayName(index)} ⇄` : dayName(index)} selected={false} onPress={() => move(selected, index, slot)} />
              ))}
            </View>
            {life?.people.length && !meal.kind ? <>
              <Text style={[styles.label, { color: colors.textMuted }]}>Assign cook</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {life.people.map((person) => <Choice key={person.id} label={person.name} selected={meal.assignedCook === person.name} onPress={() => {
                  void persist({ ...week, days: days.map((row) => row === meal ? { ...row, assignedCook: row.assignedCook === person.name ? undefined : person.name } : row) });
                  setSheet(null);
                }} />)}
              </View>
            </> : null}
            <SheetRow icon="box" label="Remove from this day" danger onPress={() => { setMeal(selected, slot, null, `${meal.title} was removed.`); setSheet(null); }} />
          </>
        ) : null}
      </Sheet>

      <Sheet visible={sheet === 'pick'} onClose={() => setSheet(null)} title={`${slotLabel} for ${dayName(selected)}`}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Choice label={`${slotLabel} out`} selected={false} onPress={() => {
            void setMeal(selected, slot, { id: `out-${selected}-${slot}`, title: `${slotLabel} out`, day: selected + 1, meal: slot, kind: 'out', cuisine: '', minutes: 0, why: '' }, '', true);
          }} />
          <Choice label="Leave open" selected={false} onPress={() => {
            void setMeal(selected, slot, { id: `open-${selected}-${slot}`, title: 'Left open', day: selected + 1, meal: slot, kind: 'open', cuisine: '', minutes: 0, why: '' }, '', true);
          }} />
        </View>
        {days.filter((entry) => !entry.kind && entry.day < selected + 1 && mealOf(entry) === slot).slice(-4).map((entry) => (
          <SheetRow key={entry.day} icon="leaf" label={`Leftovers from ${dayName(entry.day - 1)}`} detail={entry.title} onPress={() => {
            void setMeal(selected, slot, { ...entry, title: `Leftover ${entry.title}`, kind: 'leftovers', cooksAfter: entry.day, ingredients: [], locked: false }, '', true);
          }} />
        ))}
        <Picker catalog={catalog} meal={slot} life={life} bench={(week.bench || []).filter((item) => mealOf(item) === slot)}
          taken={days.map((day) => day.id)} onPick={(recipe) => void setMeal(selected, slot, {
            ...asDay(recipe, selected + 1, slot), cookFor: at(selected, slot)?.cookFor,
          }, '', true)} />
      </Sheet>

      <Sheet visible={Boolean(linkedMove)} onClose={() => setLinkedMove(null)} title="Move both meals?">
        {linkedMove ? <View style={{ gap: 10 }}>
          <Text style={{ color: colors.text }}>This meal supplies a leftover night. Both can move together without replacing another meal.</Text>
          <Button label="Move both" onPress={() => {
            void persist(linkedMove.next, 'Moved the meal and its leftover night.').then((ok) => {
              if (ok) { setSelected(linkedMove.to); setLinkedMove(null); }
            });
          }} />
          <Button label="Keep both dates" variant="secondary" onPress={() => setLinkedMove(null)} />
        </View> : null}
      </Sheet>

      <Sheet visible={Boolean(swap)} onClose={() => setSwap(null)} title="Review grocery changes">
        {swap ? <View style={{ gap: 12 }}>
          <Text style={{ color: colors.text, fontFamily: 'Inter_700Bold' }}>{swap.title}</Text>
          {!swap.changes.add.length && !swap.changes.remove.length && !swap.changes.adjust.length ? <Text style={{ color: colors.textMuted }}>No changes to your grocery list.</Text> : null}
          {swap.changes.add.map((item, index) => <Text key={`add${index}`} style={{ color: colors.text }}>Add · {item.name} · {item.amount}</Text>)}
          {swap.changes.adjust.map((item, index) => <Text key={`adjust${index}`} style={{ color: colors.text }}>Change · {item.name} · {item.before} → {item.amount}</Text>)}
          {swap.changes.remove.map((item, index) => <Text key={`remove${index}`} style={{ color: colors.textMuted }}>Remove from plan list · {item.name}</Text>)}
          <Button label="Apply meal change" onPress={() => void applySwap()} />
          <Button label="Keep this meal" variant="secondary" onPress={() => setSwap(null)} />
        </View> : null}
      </Sheet>

      <Sheet visible={sheet === 'saved'} onClose={() => setSheet(null)} title="Saved plans">
        {history.map((item) => (
          <SheetRow key={item.savedAt || item.days?.[0]?.title} icon="cal" label={`${item.days?.length || 0} meals · ${item.days?.slice(0, 2).map((day) => day.title).join(', ')}${(item.days?.length || 0) > 2 ? '…' : ''}`} detail={item.savedAt ? `Saved ${new Date(item.savedAt).toLocaleDateString()}` : undefined} onPress={() => restore(item)} />
        ))}
      </Sheet>
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.text, fontFamily: 'Inter_700Bold', fontSize: 20 }}>{value}</Text>
      <Text style={[styles.meta, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
}

function Action({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.action, { backgroundColor: colors.clearLightStrong, borderColor: colors.glassLine }]}>
      <Icon name={icon} size={18} color={colors.accent} />
      <Text style={{ color: colors.text, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

function PrefRow({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.prefRow, { backgroundColor: colors.clearLight, borderColor: colors.glassLine }]}>
      <View style={[styles.prefIcon, { backgroundColor: colors.clearLightStrong, borderWidth: 1, borderColor: colors.glassLine }]}><Icon name={icon} size={18} color={colors.accent} /></View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.meta, { color: colors.textMuted }]}>{label}</Text>
        <Text style={{ color: colors.text, fontFamily: 'Inter_600SemiBold', fontSize: 15, marginTop: 2 }}>{value}</Text>
      </View>
    </View>
  );
}

function Picker({ catalog, meal, life, bench, taken, onPick }: { catalog: Recipe[]; meal: Meal; life: Life | null; bench: PlanDay[]; taken: string[]; onPick: (recipe: Recipe) => void }) {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const suggested = new Set(bench.map((item) => item.id));
  // Allergies and diets are hard limits: blocked dishes are not offered at all.
  // Dishes written for this meal come first; anything else can still be chosen.
  const fitsMeal = (recipe: Recipe) => (recipe.meals?.length ? recipe.meals : ['dinner']).includes(meal);
  const safe = catalog.filter((recipe) => !blockedReason(recipe, life));
  const hidden = catalog.length - safe.length;
  const text = query.trim().toLowerCase();
  const shown = safe
    .filter((recipe) => !text || `${recipe.title} ${recipe.cuisine}`.toLowerCase().includes(text))
    .sort((a, b) => Number(fitsMeal(b)) - Number(fitsMeal(a)) || Number(suggested.has(b.id)) - Number(suggested.has(a.id)));
  const page = useResultPage(shown, 12, `${meal}:${query}`);
  return (
    <View style={{ gap: 10 }}>
      <TextInput value={query} onChangeText={setQuery} placeholder="Search dishes or cuisines" placeholderTextColor={colors.textMuted} style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceSoft }]} />
      {hidden ? <Text style={[styles.meta, { color: colors.textMuted }]}>{hidden} {hidden === 1 ? 'dish is' : 'dishes are'} hidden by your allergies or diet.</Text> : null}
      {text.length >= 2 && !shown.length ? <RecipeLookup query={query} onQuery={setQuery} onPick={onPick} actionLabel="Add" label="Recipes" /> : null}
      {page.items.map((recipe) => (
        <Pressable key={recipe.id} accessibilityRole="button" accessibilityLabel={recipe.title} onPress={() => onPick(recipe)} style={styles.pickRow}>
          <DishPhoto small recipe={recipe} style={styles.pickThumb} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontFamily: 'Inter_700Bold' }}>{recipe.title}</Text>
            <Text style={[styles.meta, { color: colors.textMuted }]}>{[cardTime(recipe), recipe.cuisine, taken.includes(recipe.id) ? 'already this week' : suggested.has(recipe.id) ? 'suggested' : ''].filter(Boolean).join(' · ')}</Text>
          </View>
          <Icon name="plus" size={18} color={colors.accent} />
        </Pressable>
      ))}
      <ResultPager page={page} label="meal choices" />
    </View>
  );
}

function Wizard({ visible, initial, onClose, onDone }: { visible: boolean; initial: PlanPrefs; onClose: () => void; onDone: (prefs: PlanPrefs) => void }) {
  const { colors } = useTheme();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState(initial);
  useEffect(() => {
    if (visible) {
      setDraft(initial);
      setStep(0);
    }
  }, [visible, initial]);
  const toggle = (key: 'goals' | 'diets' | 'allergies', id: string) => setDraft((prev) => ({ ...prev, [key]: prev[key].includes(id) ? prev[key].filter((item) => item !== id) : [...prev[key], id] }));
  const last = step === STEPS.length - 1;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={styles.wizardTop}>
          <Pressable accessibilityRole="button" accessibilityLabel={step ? 'Back' : 'Close'} onPress={() => (step ? setStep(step - 1) : onClose())} hitSlop={10}>
            <Text style={{ color: colors.textMuted, fontFamily: 'Inter_700Bold' }}>{step ? 'Back' : 'Cancel'}</Text>
          </Pressable>
          <Text style={[styles.meta, { color: colors.textMuted }]}>Step {step + 1} of {STEPS.length}</Text>
          <Pressable accessibilityRole="button" onPress={() => (last ? onDone(draft) : setStep(step + 1))} hitSlop={10}>
            <Text style={{ color: colors.accent, fontFamily: 'Inter_700Bold' }}>{last ? '' : 'Skip'}</Text>
          </Pressable>
        </View>
        <View style={[styles.progress, { backgroundColor: colors.surfaceSoft }]}>
          <View style={{ width: `${((step + 1) / STEPS.length) * 100}%`, height: '100%', backgroundColor: colors.accentFill, borderRadius: 4 }} />
        </View>
        <ScrollView contentContainerStyle={styles.wizardBody}>
          <View style={styles.column}>
            {step === 0 ? (
              <>
                <Text style={[styles.title, { color: colors.text }]}>Who are you cooking for?</Text>
                <Text style={[styles.sub, { color: colors.textMuted }]}>Grocery amounts are scaled to this.</Text>
                <View style={styles.stepper}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Fewer people" onPress={() => setDraft({ ...draft, servings: Math.max(1, draft.servings - 1) })} style={[styles.stepBtn, { borderColor: colors.surface, backgroundColor: colors.surface }]}><Text style={[styles.stepSign, { color: colors.text }]}>−</Text></Pressable>
                  <View style={{ alignItems: 'center', minWidth: 90 }}>
                    <Text style={{ color: colors.text, fontFamily: 'Inter_700Bold', fontSize: 48 }}>{draft.servings}</Text>
                    <Text style={[styles.meta, { color: colors.textMuted }]}>{draft.servings === 1 ? 'person' : 'people'}</Text>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel="More people" onPress={() => setDraft({ ...draft, servings: Math.min(12, draft.servings + 1) })} style={[styles.stepBtn, { borderColor: colors.surface, backgroundColor: colors.surface }]}><Text style={[styles.stepSign, { color: colors.text }]}>+</Text></Pressable>
                </View>
              </>
            ) : null}
            {step === 1 ? (
              <>
                <Text style={[styles.title, { color: colors.text }]}>What matters this week?</Text>
                <Text style={[styles.sub, { color: colors.textMuted }]}>Choose what helps this week. Protein means listed protein ingredients, not verified protein grams. Fewer ingredients is a simplicity preference, not a price estimate. Portions follow your household size.</Text>
                <View style={styles.wrap}>{GOALS.map((goal) => <Choice key={goal.id} label={goal.label} selected={draft.goals.includes(goal.id)} onPress={() => toggle('goals', goal.id)} />)}</View>
              </>
            ) : null}
            {step === 2 ? (
              <>
                <Text style={[styles.title, { color: colors.text }]}>Diet and allergies</Text>
                <Text style={[styles.label, { color: colors.textMuted }]}>Diet</Text>
                <View style={styles.wrap}>{DIETS.map(([id, text]) => <Choice key={id} label={text} selected={draft.diets.includes(id)} onPress={() => toggle('diets', id)} />)}</View>
                <Text style={[styles.label, { color: colors.textMuted }]}>Allergies to screen ingredients for</Text>
                <View style={styles.wrap}>{ALLERGENS.map((item) => <Choice key={item.id} label={item.label} selected={draft.allergies.includes(item.id)} onPress={() => toggle('allergies', item.id)} />)}</View>
                <Text style={[styles.meta, { color: colors.textMuted, lineHeight: 19 }]}>Dishes are checked against their ingredient names. Packaged foods and shared equipment can still carry traces, so check labels yourself.</Text>
              </>
            ) : null}
            {step === 3 ? (
              <>
                <Text style={[styles.title, { color: colors.text }]}>How much cooking time do you have?</Text>
                <Text style={[styles.sub, { color: colors.textMuted }]}>The full time: prep, cooking, and any soaking or resting.</Text>
                <Text style={[styles.label, { color: colors.textMuted }]}>Everyday cooking time</Text>
                <View style={styles.wrap}>{TIMES.map((item) => <Choice key={item.value} label={item.label} selected={draft.maxMinutes === item.value} onPress={() => setDraft({ ...draft, maxMinutes: item.value })} />)}</View>
                <Text style={[styles.label, { color: colors.textMuted }]}>Days with a different limit</Text>
                <View style={styles.wrap}>
                  <Choice label="Same each day" selected={draft.weekendMinutes == null} onPress={() => setDraft({ ...draft, weekendMinutes: null })} />
                  {TIMES.map((item) => <Choice key={item.value} label={item.label} selected={draft.weekendMinutes === item.value} onPress={() => setDraft({ ...draft, weekendMinutes: item.value })} />)}
                </View>
                {draft.weekendMinutes != null ? <View style={{ gap: 10 }}>
                  <Text style={[styles.meta, { color: colors.textMuted }]}>Choose the days this limit applies. It can follow your own work and family schedule.</Text>
                  <View style={styles.wrap}>{[['Mon', 1], ['Tue', 2], ['Wed', 3], ['Thu', 4], ['Fri', 5], ['Sat', 6], ['Sun', 0]].map(([label, day]) => {
                    const selected = draft.flexibleDays ?? [0, 6]; const value = Number(day);
                    return <Choice key={String(label)} label={String(label)} selected={selected.includes(value)} onPress={() => setDraft({ ...draft, flexibleDays: selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value] })} />;
                  })}</View>
                  {draft.flexibleDays?.length === 0 ? <Text style={[styles.meta, { color: colors.textMuted }]}>No days selected. Your everyday limit applies throughout the plan.</Text> : null}
                </View> : null}
              </>
            ) : null}
            {step === 4 ? (
              <>
                <Text style={[styles.title, { color: colors.text }]}>Anything you're craving?</Text>
                <Text style={[styles.sub, { color: colors.textMuted }]}>Optional. A dish you name comes first; the rest of the week stays varied.</Text>
                <TextInput value={draft.craving} onChangeText={(craving) => setDraft({ ...draft, craving })} placeholder="Any dish, ingredient, or cuisine you feel like" placeholderTextColor={colors.textMuted} style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceSoft }]} />
                <Text style={[styles.label, { color: colors.textMuted }]}>Which meals?</Text>
                <View style={styles.wrap}>{MEALS.map((item) => <Choice key={item.id} label={item.label} selected={draft.meals.includes(item.id)} onPress={() => setDraft({ ...draft, meals: draft.meals.includes(item.id) ? (draft.meals.length > 1 ? draft.meals.filter((value) => value !== item.id) : draft.meals) : [...draft.meals, item.id] })} />)}</View>
                <Text style={[styles.label, { color: colors.textMuted }]}>How many days?</Text>
                <View style={styles.wrap}>{[3, 5, 7].map((count) => <Choice key={count} label={`${count} days`} selected={draft.days === count} onPress={() => setDraft({ ...draft, days: count })} />)}</View>
              </>
            ) : null}
          </View>
        </ScrollView>
        <View style={[styles.wizardFoot, { borderTopColor: colors.line }]}>
          <View style={styles.column}>
            <Button label={last ? 'Generate my week' : 'Continue'} onPress={() => (last ? onDone(draft) : setStep(step + 1))} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 60, alignItems: 'center' },
  column: { width: '100%', maxWidth: 1160, gap: 18 },
  eyebrow: { fontFamily: 'Inter_700Bold', fontSize: 12, letterSpacing: 0, textTransform: 'none' },
  title: { fontFamily: 'Inter_700Bold', fontSize: 30, lineHeight: 36, letterSpacing: -0.6, marginTop: 4 },
  sub: { fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 22, marginTop: 4 },
  label: { fontFamily: 'Inter_700Bold', fontSize: 12, letterSpacing: 0, textTransform: 'none' },
  meta: { fontFamily: 'Inter_500Medium', fontSize: 13 },
  notice: { fontFamily: 'Inter_600SemiBold', borderRadius: 14, padding: 12, lineHeight: 20, overflow: 'hidden' },
  segment: { flexDirection: 'row', borderRadius: 14, padding: 4 },
  segmentItem: { flex: 1, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0 },
  day: { width: 54, height: 74, borderRadius: 18, borderWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 2 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 2 },
  meal: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderRadius: 20, padding: 10 },
  thumb: { width: 76, height: 76, borderRadius: 14 },
  slot: { fontFamily: 'Inter_700Bold', fontSize: 11, letterSpacing: 0, textTransform: 'none' },
  price: { width: 76, height: 36, borderRadius: 10, paddingHorizontal: 10, marginLeft: 10, fontFamily: 'Inter_600SemiBold', fontSize: 14, textAlign: 'right' },
  mealTitle: { fontFamily: 'Inter_700Bold', fontSize: 19, lineHeight: 24 },
  more: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  reminder: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 12 },
  empty: { height: 64, flexDirection: 'row', borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 6 },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 12 },
  stats: { flexDirection: 'row', gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1 },
  hero: { borderWidth: 1, borderRadius: 24, padding: 22, alignItems: 'center', gap: 10 },
  heroIcon: { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontFamily: 'Inter_700Bold', fontSize: 22, lineHeight: 28, textAlign: 'center' },
  prefRow: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderRadius: 18, padding: 14 },
  prefIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  list: { borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 52 },
  check: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  input: { height: 48, borderRadius: 14, paddingHorizontal: 14, fontFamily: 'Inter_400Regular', fontSize: 15 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  pickThumb: { width: 56, height: 56, borderRadius: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wizardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12 },
  progress: { height: 4, marginHorizontal: 20, borderRadius: 4, overflow: 'hidden' },
  wizardBody: { padding: 20, paddingTop: 28, alignItems: 'center' },
  wizardFoot: { borderTopWidth: 1, padding: 16, paddingBottom: 24, alignItems: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 24, marginTop: 24 },
  stepBtn: { width: 56, height: 56, borderRadius: 28, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepSign: { fontSize: 28, fontFamily: 'Inter_500Medium', lineHeight: 30 },
});
