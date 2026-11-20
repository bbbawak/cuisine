import { watchVoiceWeek } from '@/lib/weekVoice';
import { openChloeMode } from '@/features/assistant/openAssistant';
import { clearMealCompletion } from '../../../shared/cook-flow';
import { loadPublishedCatalog } from '@/lib/catalog';
import { selectedPlanDays } from '../../../shared/plan-days';
import { ResultPager, useResultPage } from '@/kit/ResultPager';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '@/kit/Button';
import { Icon, IconName } from '@/kit/Icon';
import { Rise } from '@/kit/Motion';
import { Sheet, SheetRow } from '@/kit/Sheet';
import { chefApi, PlanDay, Recipe } from '@/lib/chefApi';
import { kitchen, PlanPrefs, ShopItem } from '@/lib/kitchen';
import { addDays, asDay, isoDay, Meal, MEALS, mealOf, midnight, slotKey, startOf, todayIn, Week } from '@/lib/plan';
import { syncPlanGroceries } from '@/lib/planGroceries';
import { ALLERGENS, blockedReason, DIETS, Life } from '@/lib/safety';
import { cardTime, formatMinutes } from '@/lib/time';
import { Choice, DishPhoto } from '@/features/menu/ui';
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
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('week');
  const [week, setWeek] = useState<Week>({});
  const [prefs, setPrefs] = useState<PlanPrefs | null>(null);
  const [life, setLife] = useState<Life | null>(null);
  const [catalog, setCatalog] = useState<Recipe[]>([]);
  const [history, setHistory] = useState<Week[]>([]);
  const [shop, setShop] = useState<ShopItem[]>([]);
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
    const reload = () => Promise.all([kitchen.mealPlan(), kitchen.planPrefs(), kitchen.life(), kitchen.planHistory(), kitchen.shop()]).then(([stored, preferences, household, saved, groceries]) => {
      if (!live) return;
      const loaded = (stored as Week) || {};
      setWeek(loaded);
      const anchor = isoDay(startOf(loaded));
      if (loadedStart.current !== anchor) setSelected(todayIn(startOf(loaded)));
      loadedStart.current = anchor; setPrefs(preferences); setLife(household); setHistory(saved as Week[]); setShop(groceries);
    }).catch(() => { if (live) setError('Could not refresh your plan. Your saved meals are unchanged.'); });
    void reload();
    const unsubscribe = watchVoiceWeek(() => { void reload(); });
    loadPublishedCatalog().then((body) => { if (live) setCatalog(body.recipes); }).catch(() => undefined);
    return () => { live = false; unsubscribe(); };
  }, []));

  const byId = useMemo(() => new Map(catalog.map((recipe) => [recipe.id, recipe])), [catalog]);
  const start = (week.days || []).length ? startOf(week) : midnight();
  const dateAt = (index: number) => addDays(start, index);
  const dayName = (index: number) => dateAt(index).toLocaleDateString(undefined, { weekday: 'short' });
  const days = week.days || [];
  const at = (index: number, meal: Meal) => days.find((day) => day.day === index + 1 && mealOf(day) === meal) || null;
  // The slots shown are the meals the person plans, plus any meal already in the plan.
  const slots = MEALS.filter((item) => (prefs?.meals || ['dinner']).includes(item.id) || days.some((day) => mealOf(day) === item.id));
  const cooked = cookedKeys(week);
  const servings = prefs?.servings || 2;
  const currency = prefs?.currency || 'USD';
  const scaleFor = useCallback((day: PlanDay) => {
    const written = Number(day.recipeServings) || Number(byId.get(day.id)?.servings) || 0;
    return written ? (Number(day.cookFor) || servings) / written : 1;
  }, [byId, servings]);

  async function persist(next: Week, message = '', people = servings) {
    try { await kitchen.saveMealPlan(next); }
    catch { setError('Could not save your changes. Your week is unchanged.'); return; }
    setWeek(next);
    {
      const synced = await syncPlanGroceries(next.days || [], day => { const base = Number(day.recipeServings) || Number(byId.get(day.id)?.servings); return base ? (Number(day.cookFor) || people) / base : 1; }).catch(() => { setError("Your meals were saved, but the shopping list could not update. Try saving the plan again."); return null; });
      if (synced) setShop(synced.items);
    }
    setNotice(message);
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
      const first = midnight();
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
      await persist({ start: isoDay(first), days: result.days, bench: result.bench || [], note: result.note, excluded: result.excluded || [], cooked: [] }, (() => { const wanted = Number(saved.days) * Math.max(1, (saved.meals || ['dinner']).length); const got = result.days.length; const limits = [saved.diets?.length ? saved.diets.join(', ') : '', saved.maxMinutes ? `${saved.maxMinutes} minutes or less` : '', saved.allergies?.length ? 'your allergies' : ''].filter(Boolean).join(', '); return got >= wanted ? `Your ${saved.days}-day plan is ready with ${got} ${got === 1 ? 'meal' : 'meals'}. Review your shopping list for the ingredients.` : `Partly planned: ${got} of ${wanted} ${wanted === 1 ? 'meal' : 'meals'}. Only ${got === 1 ? 'one published recipe fits' : `${got} published recipes fit`}${limits ? ` ${limits}` : ' your choices'}. Nothing was loosened to fill the rest. Repeat a meal, choose a longer time, or change the diet in Preferences.`; })() , saved.servings);
      setSelected(0);
      setTab('week');
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not build your plan. Your saved meals are unchanged.");
    } finally {
      setBusy(false);
    }
  }

  function setMeal(index: number, meal: Meal, item: PlanDay | null, message: string) {
    const rest = days.filter((day) => !(day.day === index + 1 && mealOf(day) === meal));
    const next = item ? [...rest, { ...item, day: index + 1, meal }].sort((a, b) => a.day - b.day) : rest;
    const done = [...cooked].filter((key) => key !== slotKey(index + 1, meal));
    persist({ ...week, start: days.length ? week.start : isoDay(midnight()), days: next, cooked: done }, message);
  }

  function swapSuggestion(index: number, meal: Meal) {
    const current = at(index, meal);
    const bench = week.bench || [];
    const replacement = bench.find((item) => mealOf(item) === meal && !days.some((day) => day.id === item.id));
    if (!current || !replacement) return;
    const nextBench = [...bench.filter((item) => item.id !== replacement.id), { ...current, day: 0 }];
    const nextDays = days.map((day) => (day.day === index + 1 && mealOf(day) === meal ? { ...replacement, day: index + 1, meal } : day));
    persist({ ...clearMealCompletion(week,index+1,meal), days: nextDays, bench: nextBench }, `${replacement.title} replaced ${current.title}.`);
    setSheet(null);
  }

  function move(from: number, to: number, meal: Meal) {
    const a = at(from, meal);
    const b = at(to, meal);
    if (!a || from === to) return;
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
  const range = `${dateAt(0).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${dateAt(6).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1, backgroundColor: Platform.OS === 'web' ? 'transparent' : colors.background }} contentContainerStyle={styles.page}>
        <View style={styles.column}>
          <Rise>
            <Text style={[styles.eyebrow, { color: colors.textMuted }]}>{range}</Text>
            <Text style={[styles.title, { color: colors.text }]}>Plan your week</Text>
            <Text style={[styles.sub, { color: colors.textMuted }]}>Choose your meals, then shop and prepare ahead.</Text>
          </Rise>

          <View style={{ backgroundColor: colors.accentSoft, borderRadius: 24, padding: 18, gap: 10 }}>
            <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 21 }}>Plan with Chloe</Text>
            <Text style={{ color: colors.text, lineHeight: 21 }}>“Put butternut squash soup on Sunday for two.”</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Button label="Talk through my week" onPress={() => openChloeMode({ text: 'Help me plan my week. First ask if I have a meal in mind or want ideas.' })} />
              <Button label="Find new dinners" variant="secondary" onPress={() => openChloeMode({ text: 'Suggest new dinner ideas for my week.' })} />
            </View>
          </View>

          <View accessibilityRole="tablist" style={[styles.segment, { backgroundColor: colors.surfaceSoft }]}>
            {([['week', 'My week'], ['preferences', 'Preferences']] as [Tab, string][]).map(([id, text]) => (
              <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} aria-selected={tab===id} onPress={() => setTab(id)} style={[styles.segmentItem, tab === id ? { backgroundColor: colors.surface, shadowOpacity: 0.08 } : null]}>
                <Text style={{ color: tab === id ? colors.text : colors.textMuted, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>{text}</Text>
              </Pressable>
            ))}
          </View>

          {notice ? <Text style={[styles.notice, { color: colors.accent, backgroundColor: colors.accentSoft }]}>{notice}</Text> : null}
          {error ? (
            <View style={[styles.card, { backgroundColor: colors.errorSoft, borderColor: colors.errorSoft, gap: 10 }]}>
              <Text style={{ color: colors.error, fontFamily: 'Figtree_600SemiBold', lineHeight: 20 }}>{error}</Text>
              {week.excluded?.length ? <Text style={{ color: colors.text, lineHeight: 20 }}>{week.excluded.length} dishes were left out by your allergies or diet. Allergies are never relaxed, but you can loosen the time limit or goals.</Text> : null}
              <Button label="Adjust preferences" variant="secondary" onPress={() => setWizard(true)} />
            </View>
          ) : null}

          {tab === 'week' ? (
            days.length ? (
              <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {[0, 1, 2, 3, 4, 5, 6].map((index) => {
                    const name = dayName(index);
                    const on = index === selected;
                    const count = days.filter((day) => day.day === index + 1).length;
                    const allCooked = count > 0 && days.filter((day) => day.day === index + 1).every((day) => cooked.has(slotKey(index + 1, mealOf(day))));
                    return (
                      <Pressable key={index} accessibilityRole="button" accessibilityLabel={`${name} ${dateAt(index).getDate()}, ${count ? `${count} planned` : 'nothing planned'}`} accessibilityState={{ selected: on }} onPress={() => setSelected(index)} style={[styles.day, { backgroundColor: on ? colors.accentFill : colors.accentSoft, borderColor: 'transparent' }]}>
                        <Text style={{ color: on ? colors.onAccent : colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 12 }}>{name}</Text>
                        <Text style={{ color: on ? colors.onAccent : colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>{dateAt(index).getDate()}</Text>
                        <View style={{ flexDirection: 'row', gap: 3, marginTop: 2 }}>
                          {Array.from({ length: Math.min(count, 3) }).map((_, dot) => (
                            <View key={dot} style={[styles.dot, { backgroundColor: on ? colors.onAccent : allCooked ? colors.gold : colors.orange }]} />
                          ))}
                          {!count ? <View style={[styles.dot, { backgroundColor: 'transparent' }]} /> : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {soakTonight ? (
                  <Pressable accessibilityRole="button" onPress={() => setSelected(selected + 1)} style={[styles.reminder, { backgroundColor: colors.goldSoft }]}>
                    <Icon name="clock" size={18} color={colors.warning} />
                    <Text style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_600SemiBold', lineHeight: 20 }}>Tonight, for {dayName(selected + 1)}'s {soakTonight.title}: {soakTonight.waitNote || `allow ${formatMinutes(soakTonight.waitMinutes)} of soaking`}</Text>
                  </Pressable>
                ) : null}

                <Text style={[styles.label, { color: colors.textMuted }]}>{dateAt(selected).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</Text>
                <View style={{ gap: 10 }}>
                  {slots.map((item) => {
                    const entry = at(selected, item.id);
                    const done = cooked.has(slotKey(selected + 1, item.id));
                    if (!entry) {
                      return (
                        <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Add ${item.label.toLowerCase()}`} onPress={() => { setSlot(item.id); setSheet('pick'); }} style={[styles.empty, { borderColor: colors.line }]}>
                          <Icon name="plus" size={18} color={colors.accent} />
                          <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Add {item.label.toLowerCase()}</Text>
                        </Pressable>
                      );
                    }
                    return (
                      <View key={item.id} style={[styles.meal, { backgroundColor: colors.surface, borderColor: colors.line, opacity: done ? 0.7 : 1 }]}>
                        <Pressable accessibilityRole="button" accessibilityLabel={`${item.label}: ${entry.title}. Open recipe`} onPress={() => router.push({ pathname: `/home/recipe/${entry.id}`, params: { planStart: isoDay(start), planDay: String(entry.day), planMeal: item.id } })} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                        <DishPhoto small recipe={byId.get(entry.id) || ({ title: entry.title, cuisine: entry.cuisine } as Recipe)} style={styles.thumb} />
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={[styles.slot, { color: colors.accent }]}>{item.label}{done ? ' · cooked ✓' : ''}</Text>
                          <Text numberOfLines={2} style={[styles.mealTitle, { color: colors.text }]}>{entry.title}</Text>
                          <Text style={[styles.meta, { color: colors.textMuted }]}>{[cardTime(entry), entry.cuisine, `for ${Number(entry.cookFor) || servings}`].filter(Boolean).join(' · ')}</Text>
                          {(entry.waitMinutes || 0) >= 120 && entry.waitNote ? <Text style={[styles.meta, { color: colors.warning }]}>Start the day before: {entry.waitNote}</Text> : null}
                        </View>
                        </Pressable>
                        <Pressable accessibilityRole="button" accessibilityLabel={`${entry.title}, options`} onPress={() => { setSlot(item.id); setSheet('meal'); }} hitSlop={8} style={[styles.more, { backgroundColor: colors.surfaceSoft }]}>
                          <Text style={{ color: colors.text, fontSize: 16, lineHeight: 16 }}>•••</Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>

                <View style={[styles.card, { backgroundColor: colors.clearLight, borderWidth: 1, borderColor: colors.glassLine }]}>
                  <View style={styles.stats}>
                    <Stat value={`${days.length}`} label="meals" />
                    <Stat value={minutes ? formatMinutes(minutes) : '–'} label="prep & cooking" />
                    <Stat value={`${toBuy}`} label="to buy" />
                  </View>
                  <Text style={[styles.meta, { color: colors.textMuted, lineHeight: 18 }]}>Times include prep. Soaking and resting are shown on each meal but not counted here. Groceries are scaled for {servings} {servings === 1 ? 'person' : 'people'} and skip what's in My Kitchen.</Text>
                </View>

                <View style={styles.actions}>
                  <Action icon="sparkle" label="Regenerate" onPress={() => setWizard(true)} />
                  <Action icon="cart" label="Shopping list" onPress={() => router.push('/cookbook/shopping')} />
                  <Action icon="leaf" label="Prepare ahead" onPress={() => router.push('/home/prep')} />
                  {history.length ? <Action icon="list" label="Saved plans" onPress={() => setSheet('saved')} /> : null}
                  <Action icon="box" label="Clear week" onPress={clearWeek} />
                </View>
              </>
            ) : (
              <View style={[styles.hero, { backgroundColor: colors.clearLight, borderWidth: 1, borderColor: colors.glassLine }]}>
                <View style={[styles.heroIcon, { backgroundColor: colors.clearLightStrong, borderWidth: 1, borderColor: colors.glassLine }]}><Icon name="cal" size={28} color={colors.accent} /></View>
                <Text style={[styles.heroTitle, { color: colors.text }]}>Your week is ready for something delicious.</Text>
                <Text style={[styles.sub, { color: colors.textMuted, textAlign: 'center' }]}>Build around your household, schedule, and food preferences. Review the ingredients before cooking.</Text>
                {/* The assumptions a generated week uses, visible and editable before generating. */}
                <View style={{ width: '100%', padding: 12, borderRadius: 14, backgroundColor: colors.surfaceSoft, gap: 4 }}>
                  <Text style={[styles.sub, { color: colors.text }]}>{[`For ${servings} ${servings === 1 ? 'person' : 'people'}`, (prefs?.meals || ['dinner']).map((id) => MEALS.find((item) => item.id === id)?.label).join(', '), prefs?.diets.length ? prefs.diets.map((id) => DIETS.find((item) => item[0] === id)?.[1]).join(', ') : 'no diet set', prefs?.allergies.length ? `avoiding ${prefs.allergies.map((id) => ALLERGENS.find((item) => item.id === id)?.label).join(', ')}` : 'no allergies set', TIMES.find((item) => item.value === (prefs?.maxMinutes || 0))?.label || 'any cooking time'].join(' · ')}</Text>
                  <Pressable accessibilityRole="button" onPress={() => setTab('preferences')} style={{ minHeight: 36, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>Change these</Text></Pressable>
                </View>
                <View style={{ width: '100%', gap: 10, marginTop: 6 }}>
                  <Button label={busy ? 'Planning…' : 'Generate my week'} loading={busy} onPress={() => setWizard(true)} />
                  <Button label="Build it myself" variant="secondary" onPress={() => { setSelected(0); setSlot('dinner'); setSheet('pick'); }} />
                  {history.length ? <Button label="Use a saved plan" variant="secondary" onPress={() => setSheet('saved')} /> : null}
                </View>
              </View>
            )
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
      </ScrollView>

      {prefs ? <Wizard visible={wizard} initial={prefs} onClose={() => setWizard(false)} onDone={generate} /> : null}

      <Sheet visible={sheet === 'meal' && Boolean(meal)} onClose={() => setSheet(null)} title={meal?.title || ''}>
        {meal ? (
          <>
            <SheetRow icon="flame" label="Open in Cook" onPress={() => { setSheet(null); router.push({ pathname: '/home/cook-with', params: { recipe: meal.id, planStart: isoDay(start), planDay: String(meal.day), planMeal: slot } }); }} />
            {(week.bench || []).some((item) => mealOf(item) === slot && !days.some((day) => day.id === item.id)) ? <SheetRow icon="sparkle" label="Swap for a suggestion" onPress={() => swapSuggestion(selected, slot)} /> : null}
            <SheetRow icon="search" label="Choose a different dish" onPress={() => setSheet('pick')} />
            <SheetRow icon="star" label={cooked.has(slotKey(selected + 1, slot)) ? 'Mark as not cooked' : 'Mark as cooked'} onPress={() => toggleCooked(selected, slot)} />
            <Text style={[styles.label, { color: colors.textMuted, marginTop: 8 }]}>Move {slotLabel.toLowerCase()} to</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[0, 1, 2, 3, 4, 5, 6].map((index) => index === selected ? null : (
                <Choice key={index} label={at(index, slot) ? `${dayName(index)} ⇄` : dayName(index)} selected={false} onPress={() => move(selected, index, slot)} />
              ))}
            </View>
            <SheetRow icon="box" label="Remove from this day" danger onPress={() => { setMeal(selected, slot, null, `${meal.title} was removed.`); setSheet(null); }} />
          </>
        ) : null}
      </Sheet>

      <Sheet visible={sheet === 'pick'} onClose={() => setSheet(null)} title={`${slotLabel} for ${dayName(selected)}`}>
        <Picker catalog={catalog} meal={slot} life={life} bench={(week.bench || []).filter((item) => mealOf(item) === slot)} taken={days.map((day) => day.id)} onPick={(recipe) => { setMeal(selected, slot, asDay(recipe, selected + 1, slot), `${recipe.title} is ${slotLabel.toLowerCase()} on ${dayName(selected)}.`); setSheet(null); }} />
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
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 20 }}>{value}</Text>
      <Text style={[styles.meta, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
}

function Action({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.action, { backgroundColor: colors.clearLightStrong, borderColor: colors.glassLine }]}>
      <Icon name={icon} size={18} color={colors.accent} />
      <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>{label}</Text>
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
        <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15, marginTop: 2 }}>{value}</Text>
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
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>{recipe.title}</Text>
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
            <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_700Bold' }}>{step ? 'Back' : 'Cancel'}</Text>
          </Pressable>
          <Text style={[styles.meta, { color: colors.textMuted }]}>Step {step + 1} of {STEPS.length}</Text>
          <Pressable accessibilityRole="button" onPress={() => (last ? onDone(draft) : setStep(step + 1))} hitSlop={10}>
            <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>{last ? '' : 'Skip'}</Text>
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
                  <Pressable accessibilityRole="button" accessibilityLabel="Fewer people" onPress={() => setDraft({ ...draft, servings: Math.max(1, draft.servings - 1) })} style={[styles.stepBtn, { borderColor: colors.line, backgroundColor: colors.surface }]}><Text style={[styles.stepSign, { color: colors.text }]}>−</Text></Pressable>
                  <View style={{ alignItems: 'center', minWidth: 90 }}>
                    <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 48 }}>{draft.servings}</Text>
                    <Text style={[styles.meta, { color: colors.textMuted }]}>{draft.servings === 1 ? 'person' : 'people'}</Text>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel="More people" onPress={() => setDraft({ ...draft, servings: Math.min(12, draft.servings + 1) })} style={[styles.stepBtn, { borderColor: colors.line, backgroundColor: colors.surface }]}><Text style={[styles.stepSign, { color: colors.text }]}>+</Text></Pressable>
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
                <TextInput value={draft.craving} onChangeText={(craving) => setDraft({ ...draft, craving })} placeholder="Any dish, ingredient, or cuisine you feel like" placeholderTextColor={colors.textMuted} style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }]} />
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
  column: { width: '100%', maxWidth: 760, gap: 18 },
  eyebrow: { fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 0, textTransform: 'none' },
  title: { fontFamily: 'Figtree_700Bold', fontSize: 30, lineHeight: 36, letterSpacing: -0.6, marginTop: 4 },
  sub: { fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22, marginTop: 4 },
  label: { fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 0, textTransform: 'none' },
  meta: { fontFamily: 'Figtree_500Medium', fontSize: 13 },
  notice: { fontFamily: 'Figtree_600SemiBold', borderRadius: 14, padding: 12, lineHeight: 20, overflow: 'hidden' },
  segment: { flexDirection: 'row', borderRadius: 14, padding: 4 },
  segmentItem: { flex: 1, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0 },
  day: { width: 54, height: 74, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 2 },
  meal: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderRadius: 20, padding: 10 },
  thumb: { width: 76, height: 76, borderRadius: 14 },
  slot: { fontFamily: 'Figtree_700Bold', fontSize: 11, letterSpacing: 0, textTransform: 'none' },
  price: { width: 76, height: 36, borderRadius: 10, paddingHorizontal: 10, marginLeft: 10, fontFamily: 'Figtree_600SemiBold', fontSize: 14, textAlign: 'right' },
  mealTitle: { fontFamily: 'Figtree_700Bold', fontSize: 19, lineHeight: 24 },
  more: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  reminder: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 12 },
  empty: { height: 64, flexDirection: 'row', borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 6 },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 12 },
  stats: { flexDirection: 'row', gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1 },
  hero: { borderWidth: 1, borderRadius: 24, padding: 22, alignItems: 'center', gap: 10 },
  heroIcon: { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontFamily: 'Figtree_700Bold', fontSize: 22, lineHeight: 28, textAlign: 'center' },
  prefRow: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderRadius: 18, padding: 14 },
  prefIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  list: { borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 52 },
  check: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  input: { height: 48, borderRadius: 14, paddingHorizontal: 14, fontFamily: 'Figtree_400Regular', fontSize: 15 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  pickThumb: { width: 56, height: 56, borderRadius: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wizardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12 },
  progress: { height: 4, marginHorizontal: 20, borderRadius: 4, overflow: 'hidden' },
  wizardBody: { padding: 20, paddingTop: 28, alignItems: 'center' },
  wizardFoot: { borderTopWidth: 1, padding: 16, paddingBottom: 24, alignItems: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 24, marginTop: 24 },
  stepBtn: { width: 56, height: 56, borderRadius: 28, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepSign: { fontSize: 28, fontFamily: 'Figtree_500Medium', lineHeight: 30 },
});
