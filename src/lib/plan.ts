import { mealExperience } from '../../shared/recipe-quality';
import { clearMealCompletion } from '../../shared/cook-flow';
import { chefApi, PlanDay, Recipe } from '@/lib/chefApi';
import { kitchen } from '@/lib/kitchen';
import { syncPlanGroceries } from '@/lib/planGroceries';

export type Meal = 'breakfast' | 'lunch' | 'dinner';
export const MEALS: { id: Meal; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
];

// start is the plan's first day (YYYY-MM-DD). Older saved plans have none and begin on Monday.
export type Week = { start?: string; days?: PlanDay[]; bench?: PlanDay[]; note?: string; cooked?: (string | number)[]; excluded?: { title: string; reason: string }[]; savedAt?: string; preferences?: string };

export function midnight(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, count: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + count);
  return next;
}

export function isoDay(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function startOf(week: Week) {
  if (week.start) return new Date(`${week.start}T00:00:00`);
  const today = midnight();
  return addDays(today, -((today.getDay() + 6) % 7));
}

export function todayIn(start: Date) {
  return Math.min(6, Math.max(0, Math.round((midnight().getTime() - start.getTime()) / 86400000)));
}

export function mealOf(day: PlanDay): Meal {
  return day.meal || 'dinner';
}

// A cooked mark names the day and the meal, so lunch can be cooked while dinner is not.
export function slotKey(day: number, meal: Meal) {
  return `${day}:${meal}`;
}

export function asDay(recipe: Recipe, day: number, meal: Meal): PlanDay {
  const plate = mealExperience(recipe);
  return { day, meal, recipeServings: recipe.servings, recipeUpdatedAt: recipe.updatedAt, id: recipe.id, title: recipe.title, cuisine: recipe.cuisine || '', minutes: recipe.minutes || 0, prepMinutes: recipe.prepMinutes, cookMinutes: recipe.cookMinutes, waitMinutes: recipe.waitMinutes, waitNote: recipe.waitNote, why: plate.label, experience: plate.label, ingredients: (recipe.ingredients || []).map(item => ({ ...item })) };
}

export async function scaler() {
  const [prefs, catalog] = await Promise.all([kitchen.planPrefs(), chefApi.recipes().catch(() => ({ recipes: [] as Recipe[] }))]);
  const servingsOf = new Map(catalog.recipes.map((recipe) => [recipe.id, Number(recipe.servings) || 0]));
  return (day: PlanDay) => {
    const written = Number(day.recipeServings) || servingsOf.get(day.id) || 0;
    // A meal planned for a chosen number of people keeps it; otherwise the household size is used.
    return written ? (Number(day.cookFor) || prefs.servings) / written : 1;
  };
}

// Puts a recipe into one meal of one day of the current plan, replacing what was there,
// then brings the shopping list in step. Used from the recipe page.
export async function addToPlan(recipe: Recipe, index: number, meal: Meal, cookFor?: number) {
  const week = ((await kitchen.mealPlan()) as Week) || {};
  const days = week.days || [];
  const start = days.length ? week.start || isoDay(startOf(week)) : isoDay(midnight());
  const rest = days.filter((day) => !(day.day === index + 1 && mealOf(day) === meal));
  const cooked = clearMealCompletion(week,index+1,meal).cooked;
  const next: Week = { ...week, start, cooked, days: [...rest, { ...asDay(recipe, index + 1, meal), ...(cookFor ? { cookFor } : {}) }].sort((a, b) => a.day - b.day) };
  await kitchen.saveMealPlan(next);
  await syncPlanGroceries(next.days || [], await scaler()).catch(() => null);
  return next;
}
