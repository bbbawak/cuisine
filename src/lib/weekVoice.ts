import { foodKey } from '../../shared/pantry-match';
import { weekGroceryChanges } from '../../shared/week-groceries';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { kitchen } from '@/lib/kitchen';
import { chefApi, type Recipe } from '@/lib/chefApi';
import { loadPublishedCatalog, writtenHomeMeals } from '@/lib/catalog';
import { addDays, asDay, isoDay, mealOf, midnight, scaler, startOf, type Meal, type Week } from '@/lib/plan';
import { previewPlanGroceries, syncPlanGroceries } from '@/lib/planGroceries';
import { blockedReason } from '@/lib/safety';
import { applyPlanPlacements } from '../../shared/week-plan-agent.js';
import { resolveWeekSlot } from '../../shared/week-calendar';

const listeners = new Set<() => void>();
export function watchVoiceWeek(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const viewKey = (account: string) => `cuisine.recent-recipes.v1.${account}`;
async function recent(account?: string): Promise<string[]> {
  if (!account) return [];
  try {
    const parsed = JSON.parse(await AsyncStorage.getItem(viewKey(account)) || '[]');
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string').slice(0, 40) : [];
  } catch { return []; }
}
export async function recordWeekRecipeView(account: string, id: string) {
  const ids = await recent(account);
  await AsyncStorage.setItem(viewKey(account), JSON.stringify([id, ...ids.filter((value) => value !== id)].slice(0, 40)));
}

async function readWeek() {
  const week = (await kitchen.mealPlan() as Week | null) || {};
  const today = midnight();
  const start = week.start || week.days?.length ? startOf(week) : today;
  const expired = Boolean((week.start || week.days?.length) && addDays(start, 6) < today);
  return { week, start: isoDay(expired ? today : start), today: isoDay(today), expired };
}

export async function readVoiceWeek() {
  const { week, start, today, expired } = await readWeek();
  return {
    ok: true, today, start, end: isoDay(addDays(startOf({ start }), 6)),
    meals: expired ? [] : (week.days || []).map((entry) => ({
      title: entry.title, kind: entry.kind || 'recipe', recipe_id: entry.kind ? undefined : entry.id, date: isoDay(addDays(startOf({ start }), entry.day - 1)), meal: mealOf(entry), servings: entry.cookFor,
    })),
  };
}

// The whole catalog is dozens of requests. A cook waiting for a plan gets the app's own written meals instead.
const CATALOG_WAIT_MS = 6000;
async function planningRecipes(meal: Meal, narrow: boolean): Promise<Recipe[]> {
  const written = narrow || !['breakfast', 'lunch', 'dinner'].includes(meal) ? [] : writtenHomeMeals(meal as 'breakfast' | 'lunch' | 'dinner');
  const whole = loadPublishedCatalog().then(({ recipes }) => recipes);
  if (written.length < 9) return whole;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wait = new Promise<Recipe[]>((done) => { timer = setTimeout(() => done(written), CATALOG_WAIT_MS); });
  return Promise.race([whole.catch(() => written), wait]).finally(() => clearTimeout(timer));
}

/** Up to nine written dinners that fit the household, one per cuisine first, in a new order each time. Prices are checked against these. */
export async function budgetDinnerIds(fitsChat: (recipe: Recipe) => boolean = () => true) {
  const [life, settings] = await Promise.all([kitchen.life(), kitchen.planPrefs()]);
  const fits = writtenHomeMeals('dinner').filter((recipe) => recipe.ingredients?.length && recipe.steps?.length
    && (!settings.maxMinutes || recipe.minutes <= settings.maxMinutes) && !blockedReason(recipe, life) && fitsChat(recipe));
  for (let at = fits.length - 1; at > 0; at -= 1) {
    const other = Math.floor(Math.random() * (at + 1));
    [fits[at], fits[other]] = [fits[other], fits[at]];
  }
  const varied = new Map<string, Recipe>();
  for (const recipe of fits) if (!varied.has(recipe.cuisine)) varied.set(recipe.cuisine, recipe);
  return [...new Set([...varied.values(), ...fits])].slice(0, 9).map((recipe) => recipe.id);
}

export async function suggestVoiceWeek(mode: string, meal: Meal, account?: string, limits: { maxMinutes?: number; cuisine?: string; pantryFocus?: string } = {}) {
  const [recipes, saved, viewed, settings, life, active] = await Promise.all([
    planningRecipes(meal, Boolean(limits.cuisine || limits.pantryFocus)), kitchen.saved(), recent(account), kitchen.planPrefs(), kitchen.life(), readVoiceWeek(),
  ]);
  const savedSet = new Set(saved);
  const viewedSet = new Set(viewed);
  const planned = new Set(active.meals.map((entry) => entry.recipe_id));
  const timeLimits = [settings.maxMinutes, limits.maxMinutes || 0].filter((value) => value > 0);
  const maxMinutes = timeLimits.length ? Math.min(...timeLimits) : 0;
  const cuisine = limits.cuisine?.trim().toLowerCase();
  const focus = limits.pantryFocus?.trim();
  const eligible = recipes.filter((recipe) => recipe.ingredients?.length && recipe.steps?.length
    && (!recipe.meals?.length || recipe.meals.includes(meal))
    && (!maxMinutes || (recipe.minutes > 0 && recipe.minutes <= maxMinutes))
    && (!cuisine || [recipe.cuisine, ...(recipe.cuisines || []), ...(recipe.countries || [])].some((name) => name.toLowerCase().includes(cuisine)))
    && (!focus || recipe.ingredients.some((item) => foodKey(item.name) === foodKey(focus)))
    && !planned.has(recipe.id) && !blockedReason(recipe, life));
  const preferred = new Map([...saved, ...viewed].map((id, index) => [id, index]));
  const familiar = eligible.filter((recipe) => preferred.has(recipe.id)).sort((a, b) => preferred.get(a.id)! - preferred.get(b.id)!);
  const fresh = eligible.filter((recipe) => !preferred.has(recipe.id)).sort((a, b) => a.title.localeCompare(b.title));
  const diverse = new Map<string, Recipe>();
  for (const recipe of fresh) if (!diverse.has(recipe.cuisine || recipe.title)) diverse.set(recipe.cuisine || recipe.title, recipe);
  const discoveries = [...new Set([...diverse.values(), ...fresh])];
  const candidates = mode === 'new' ? discoveries.slice(0, 9) : mode === 'favorites' ? familiar.slice(0, 9) : [...familiar.slice(0, 4), ...discoveries.slice(0, 9 - Math.min(familiar.length, 4))];
  return { ok: true, recipes: candidates.map((recipe) => ({
    id: recipe.id, title: recipe.title, minutes: recipe.minutes, servings: recipe.servings,
    reason: savedSet.has(recipe.id) ? 'Saved recipe' : viewedSet.has(recipe.id) ? 'Recently viewed' : 'New idea for this plan',
  })) };
}

export type WeekDraft = {
  changes: ReturnType<typeof weekGroceryChanges>;
  start: string; signature: string; expired: boolean; saveRecipes: boolean;
  placements: { planDay: number; date: string; meal: Meal; cookFor: number; recipe: Recipe; replaces?: string }[];
};
const signature = (week: Week) => JSON.stringify([week.start, week.days, week.cooked]);

export async function draftVoiceWeek(items: { recipe_id: string; weekday: string; meal: Meal; servings: number }[], saveRecipes: boolean, startOverride = '') {
  const { week, start, today, expired } = await readWeek();
  const anchor = startOverride || start;
  const future = Boolean(startOverride && startOverride !== start);
  const life = await kitchen.life();
  const seen = new Set<string>();
  const placements: WeekDraft['placements'] = [];
  for (const item of items) {
    const slot = resolveWeekSlot(anchor, today, item.weekday);
    if (!slot) throw Error(`There is no upcoming ${item.weekday} in the displayed week. Choose a day in that calendar.`);
    const key = `${slot.day}:${item.meal}`;
    if (seen.has(key)) throw Error('Choose one recipe per meal slot.');
    seen.add(key);
    const { recipe } = await chefApi.recipe(item.recipe_id);
    if (!recipe?.ingredients?.length || !recipe.steps?.length || blockedReason(recipe, life)) {
      throw Error('A recipe is incomplete or conflicts with your household settings. Choose a different recipe.');
    }
    const current = future || expired ? undefined : week.days?.find((day) => day.day === slot.day && mealOf(day) === item.meal);
    if (current?.locked) throw Error('That meal is marked Keep. Unlock it in Plan Week before replacing it.');
    if (current && week.days?.some((entry) => entry.kind === 'leftovers' && entry.cooksAfter === slot.day && mealOf(entry) === item.meal)) {
      throw Error('Another day depends on these leftovers. Update the linked leftover night before replacing this meal.');
    }
    placements.push({ planDay: slot.day, date: slot.date, meal: item.meal, cookFor: item.servings, recipe, replaces: current?.title });
  }
  const base = future ? { start: anchor, days: [], cooked: [] } : (expired ? { start } : { ...week, start });
  const next = applyPlanPlacements(base, placements) as Week;
  const scale = await scaler();
  const [before, after] = await Promise.all([previewPlanGroceries(week.days || [], scale), previewPlanGroceries(next.days || [], scale)]);
  return { start: anchor, signature: signature(week), expired, saveRecipes, placements, changes: weekGroceryChanges(before.items, after.items) };
}

export async function saveVoiceWeek(draft: WeekDraft) {
  const { week, start, today, expired } = await readWeek();
  const future = draft.start !== start && draft.placements.every((item) => item.date >= today);
  if (signature(week) !== draft.signature || expired !== draft.expired || (!future && start !== draft.start) || draft.placements.some((item) => item.date < today)) {
    throw Error('Your week changed. Ask Chloe to prepare a fresh preview.');
  }
  const life = await kitchen.life();
  if (draft.placements.some(({ recipe }) => blockedReason(recipe, life))) throw Error('Your household settings changed. Ask Chloe to review the meals again.');
  const base = future ? { start: draft.start, days: [], cooked: [] } : (expired ? { start } : { ...week, start });
  const next = applyPlanPlacements(base, draft.placements) as Week;
  const scale = await scaler();
  const [before, after] = await Promise.all([previewPlanGroceries(week.days || [], scale), previewPlanGroceries(next.days || [], scale)]);
  if (JSON.stringify(weekGroceryChanges(before.items, after.items)) !== JSON.stringify(draft.changes)) {
    throw Error('Your pantry or shopping list changed. Ask Chloe for an updated preview.');
  }
  if (expired && week.days?.length) {
    const history = await kitchen.planHistory();
    await kitchen.savePlanHistory([{ ...week, savedAt: new Date().toISOString() }, ...history]);
  }
  await kitchen.saveMealPlan(next);
  let grocery = true;
  let saved = !draft.saveRecipes;
  if (draft.saveRecipes) {
    try { await kitchen.saveSaved([...(await kitchen.saved()), ...draft.placements.map(({ recipe }) => recipe.id)]); saved = true; } catch { /* the calendar write succeeded */ }
  }
  try { await syncPlanGroceries(next.days || [], await scaler()); } catch { grocery = false; }
  for (const listener of listeners) listener();
  return { grocery, saved };
}

export async function scheduleConfirmedLeftovers(title: string, servings: number, meal: Meal) {
  const { week, start, expired } = await readWeek();
  const tomorrow = isoDay(addDays(midnight(), 1));
  const first = startOf({ start });
  const day = Array.from({ length: 7 }, (_, index) => isoDay(addDays(first, index))).indexOf(tomorrow) + 1;
  if (!day) throw Error('Tomorrow is outside the displayed week. Open Plan Week to choose that date.');
  const days = expired ? [] : week.days || [];
  if (days.some(entry => entry.day === day && mealOf(entry) === meal)) {
    throw Error(`Tomorrow’s ${meal} already has a plan. Open Plan Week to review it first.`);
  }
  await kitchen.saveMealPlan({
    ...week, start, days: [...days, {
      kind: 'leftovers', day, meal, id: `stored-leftovers-${tomorrow}-${meal}`,
      title: `Leftover ${title}`, cookFor: servings, cuisine: '', minutes: 0,
      why: 'Portions already set aside',
    }],
  });
  listeners.forEach(listener => listener());
}
