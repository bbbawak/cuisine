import AsyncStorage from '@react-native-async-storage/async-storage';
import { kitchen } from '@/lib/kitchen';
import { chefApi, type Recipe } from '@/lib/chefApi';
import { loadPublishedCatalog } from '@/lib/catalog';
import { addDays, asDay, isoDay, mealOf, midnight, scaler, startOf, type Meal, type Week } from '@/lib/plan';
import { syncPlanGroceries } from '@/lib/planGroceries';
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

export async function suggestVoiceWeek(mode: string, meal: Meal, account?: string) {
  const [{ recipes }, saved, viewed, settings, life, active] = await Promise.all([
    loadPublishedCatalog(), kitchen.saved(), recent(account), kitchen.planPrefs(), kitchen.life(), readVoiceWeek(),
  ]);
  const savedSet = new Set(saved);
  const viewedSet = new Set(viewed);
  const planned = new Set(active.meals.map((entry) => entry.recipe_id));
  const eligible = recipes.filter((recipe) => recipe.ingredients?.length && recipe.steps?.length
    && (!recipe.meals?.length || recipe.meals.includes(meal))
    && (!settings.maxMinutes || (recipe.minutes > 0 && recipe.minutes <= settings.maxMinutes))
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
  start: string; signature: string; expired: boolean; saveRecipes: boolean;
  placements: { planDay: number; date: string; meal: Meal; cookFor: number; recipe: Recipe; replaces?: string }[];
};
const signature = (week: Week) => JSON.stringify([week.start, week.days, week.cooked]);

export async function draftVoiceWeek(items: { recipe_id: string; weekday: string; meal: Meal; servings: number }[], saveRecipes: boolean) {
  const { week, start, today, expired } = await readWeek();
  const life = await kitchen.life();
  const seen = new Set<string>();
  const placements: WeekDraft['placements'] = [];
  for (const item of items) {
    const slot = resolveWeekSlot(start, today, item.weekday);
    if (!slot) throw Error(`There is no upcoming ${item.weekday} in the displayed week. Choose a day in that calendar.`);
    const key = `${slot.day}:${item.meal}`;
    if (seen.has(key)) throw Error('Choose one recipe per meal slot.');
    seen.add(key);
    const { recipe } = await chefApi.recipe(item.recipe_id);
    if (!recipe?.ingredients?.length || !recipe.steps?.length || blockedReason(recipe, life)) {
      throw Error('A recipe is incomplete or conflicts with your household settings. Choose a different recipe.');
    }
    const current = expired ? undefined : week.days?.find((day) => day.day === slot.day && mealOf(day) === item.meal);
    if (current && week.days?.some((entry) => entry.kind === 'leftovers' && entry.cooksAfter === slot.day && mealOf(entry) === item.meal)) {
      throw Error('Another day depends on these leftovers. Update the linked leftover night before replacing this meal.');
    }
    placements.push({ planDay: slot.day, date: slot.date, meal: item.meal, cookFor: item.servings, recipe, replaces: current?.title });
  }
  return { start, signature: signature(week), expired, saveRecipes, placements };
}

export async function saveVoiceWeek(draft: WeekDraft) {
  const { week, start, today, expired } = await readWeek();
  if (signature(week) !== draft.signature || expired !== draft.expired || start !== draft.start || draft.placements.some((item) => item.date < today)) {
    throw Error('Your week changed. Ask Chloe to prepare a fresh preview.');
  }
  const life = await kitchen.life();
  if (draft.placements.some(({ recipe }) => blockedReason(recipe, life))) throw Error('Your household settings changed. Ask Chloe to review the meals again.');
  if (expired && week.days?.length) {
    const history = await kitchen.planHistory();
    await kitchen.savePlanHistory([{ ...week, savedAt: new Date().toISOString() }, ...history]);
  }
  const next = applyPlanPlacements(expired ? { start } : { ...week, start }, draft.placements) as Week;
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
