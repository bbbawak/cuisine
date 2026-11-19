/**
 * Chloe ↔ Week Plan bridge. Writes the same chefbuddy.mealPlan / shop records the Plan UI uses.
 */
import { requestJson } from '@/lib/http';
import { kitchen } from '@/lib/kitchen';
import { Meal, Week, isoDay, midnight, scaler, startOf } from '@/lib/plan';
import { syncPlanGroceries } from '@/lib/planGroceries';
import type { Recipe } from '@/lib/chefApi';
import { getApiUrl } from '@/utils/api';
import {
  applyPlanMove,
  applyPlanPlacements,
  findPlanMeal,
  formatGroceryReadout,
  groceryLinesForMeal,
  parseWeekPlanMove,
  parseWeekPlanQuery,
  parseWeekPlanSave,
  planDayToName,
} from '../../shared/week-plan-agent.js';

type Found = { recipes?: Recipe[] };

async function resolveRecipe(dish: string): Promise<Recipe | null> {
  const q = String(dish || '').trim();
  if (!q) return null;
  const params = new URLSearchParams({ q, mode: 'all', limit: '6' });
  if (/\bcameroon|eru|ndole|ndolé|koki|jollof\b/i.test(q)) params.set('country', 'CM');
  const found = await requestJson<Found>(`${getApiUrl()}/api/catalog/search?${params.toString()}`, {}, 'Cuisine could not search just now.', 20000).catch(() => null);
  const recipes = found?.recipes || [];
  if (!recipes.length) return null;
  const needle = q.toLowerCase();
  const exact = recipes.find((recipe) => (recipe.title || '').toLowerCase() === needle)
    || recipes.find((recipe) => (recipe.title || '').toLowerCase().includes(needle.split(/\s+/).slice(-1)[0] || needle));
  return exact || recipes[0];
}

async function loadWeek(): Promise<Week> {
  const saved = ((await kitchen.mealPlan()) as Week) || {};
  const start = saved.start || isoDay(startOf(saved));
  return { ...saved, start, days: saved.days || [], cooked: saved.cooked || [] };
}

async function persistWeek(week: Week) {
  await kitchen.saveMealPlan(week);
  await syncPlanGroceries(week.days || [], await scaler()).catch(() => null);
  return week;
}

export async function chloeSaveWeekPlan(asked: string) {
  const parsed = parseWeekPlanSave(asked);
  if (!parsed?.placements?.length) return null;

  const resolved = [];
  const missing: string[] = [];
  for (const place of parsed.placements) {
    const recipe = await resolveRecipe(place.dish);
    if (!recipe) {
      missing.push(place.dish);
      continue;
    }
    resolved.push({
      planDay: place.planDay,
      meal: (place.meal || 'dinner') as Meal,
      cookFor: place.cookFor,
      recipe,
      weekday: place.weekday,
    });
  }
  if (!resolved.length) {
    return { ok: false as const, missing, line: `I couldn’t find recipes for ${missing.join(', ')}. Name the exact dishes and I’ll try again.` };
  }

  let week = await loadWeek();
  if (!week.start) week = { ...week, start: isoDay(midnight()) };
  week = applyPlanPlacements(week, resolved.map((row) => ({
    planDay: row.planDay,
    meal: row.meal,
    cookFor: row.cookFor,
    recipe: row.recipe,
  })));
  await persistWeek(week);

  if (parsed.saveRecipes) {
    const saved = await kitchen.saved();
    const ids = [...saved, ...resolved.map((row) => row.recipe.id)];
    await kitchen.saveSaved(ids);
  }

  const bits = resolved.map((row) => `${row.recipe.title} on ${planDayToName(row.planDay)}${row.cookFor === 1 ? ' (for one)' : row.cookFor ? ` (for ${row.cookFor})` : ''}`);
  const missBit = missing.length ? ` I still need a match for ${missing.join(', ')}.` : '';
  const line = `I saved ${bits.length === 1 ? bits[0] : `all ${bits.length} dinners`} to your Week Plan${bits.length > 1 ? `: ${bits.join('; ')}` : ''}.${missBit} The grocery list is updated.`;

  return {
    ok: true as const,
    week,
    placements: resolved,
    missing,
    line,
    decideActions: [
      { label: 'View week', ask: 'OPEN_WEEK_PLAN' },
      { label: 'Open shopping list', ask: 'OPEN_SHOP' },
      { label: 'What should I cook tonight?', ask: 'What should I cook?' },
    ],
  };
}

export async function chloeMoveWeekPlan(asked: string, focusTitle?: string) {
  const parsed = parseWeekPlanMove(asked);
  if (!parsed) return null;
  const week = await loadWeek();
  const dish = parsed.dish || focusTitle || '';
  const current = findPlanMeal(week, { dish: dish || undefined, meal: parsed.meal });
  if (!current && parsed.focus && !dish) {
    return { ok: false as const, line: 'Which dish should I move — name it, or open it first.' };
  }
  if (!current) {
    return { ok: false as const, line: `I don’t see ${dish || 'that meal'} on your Week Plan yet. Add it first, or open Week Plan.` };
  }
  const fromPlanDay = Number(current.day);
  const next = applyPlanMove(week, { fromPlanDay, toPlanDay: parsed.toPlanDay, meal: (current.meal || 'dinner') as Meal });
  await persistWeek(next);
  const line = `${current.title} is on ${planDayToName(parsed.toPlanDay)} now. I updated the grocery list.`;
  return {
    ok: true as const,
    week: next,
    meal: findPlanMeal(next, { planDay: parsed.toPlanDay, meal: current.meal || 'dinner' }),
    line,
    decideActions: [
      { label: 'View week', ask: 'OPEN_WEEK_PLAN' },
      { label: 'Open shopping list', ask: 'OPEN_SHOP' },
    ],
  };
}

export async function chloeQueryWeekPlan(asked: string) {
  const parsed = parseWeekPlanQuery(asked);
  if (!parsed) return null;
  const week = await loadWeek();

  if (parsed.kind === 'when') {
    const meal = findPlanMeal(week, { dish: parsed.dish });
    if (!meal) return { ok: false as const, line: `I don’t see ${parsed.dish} on your Week Plan.` };
    return {
      ok: true as const,
      meal,
      line: `${meal.title} is on ${planDayToName(meal.day)}${meal.cookFor === 1 ? ', for one' : meal.cookFor ? `, for ${meal.cookFor}` : ''}.`,
      decideActions: [
        { label: 'View week', ask: 'OPEN_WEEK_PLAN' },
        { label: 'Start cooking', ask: `Walk through ${meal.title}` },
      ],
    };
  }

  if (parsed.kind === 'day') {
    const meal = findPlanMeal(week, { planDay: parsed.planDay!, meal: 'dinner' });
    if (!meal) return { ok: true as const, line: `Nothing planned for ${planDayToName(parsed.planDay)} dinner yet.`, decideActions: [{ label: 'View week', ask: 'OPEN_WEEK_PLAN' }] };
    return {
      ok: true as const,
      meal,
      line: `${planDayToName(parsed.planDay)} dinner is ${meal.title}${meal.cookFor === 1 ? ' for one' : ''}.`,
      decideActions: [
        { label: 'View week', ask: 'OPEN_WEEK_PLAN' },
        { label: 'Start cooking', ask: `Walk through ${meal.title}` },
      ],
    };
  }

  if (parsed.kind === 'buy_for') {
    const meal = findPlanMeal(week, { dish: parsed.dish });
    if (!meal) return { ok: false as const, line: `I don’t see ${parsed.dish} on your Week Plan, so I can’t pull its grocery lines.` };
    const shop = await kitchen.shop();
    const lines = groceryLinesForMeal(shop, meal);
    return {
      ok: true as const,
      meal,
      line: `${meal.title} is on ${planDayToName(meal.day)}. Here’s what you still need: ${formatGroceryReadout(lines)}`,
      decideActions: [
        { label: 'Open shopping list', ask: 'OPEN_SHOP' },
        { label: 'View week', ask: 'OPEN_WEEK_PLAN' },
      ],
    };
  }

  return null;
}

/** Confirm tortillas (or another food) on hand and refresh plan groceries. */
export async function chloeConfirmPantryAmount(name: string, amount: string) {
  const pantry = await kitchen.pantry();
  const want = name.toLowerCase();
  const existing = pantry.find((item) => (item.name || '').toLowerCase().includes(want));
  const next = existing
    ? pantry.map((item) => (item === existing ? { ...item, amount: String(amount), uncertain: false, purchased: item.purchased || undefined } : item))
    : [...pantry, {
      id: `chloe-${Date.now()}`,
      name: name.replace(/^\w/, (c) => c.toUpperCase()),
      amount: String(amount),
      unit: 'pcs',
      uncertain: false,
      updatedAt: new Date().toISOString(),
    }];
  await kitchen.commitPantry(next, `Confirmed ${amount} ${name}`);
  const week = await loadWeek();
  await syncPlanGroceries(week.days || [], await scaler()).catch(() => null);
  return next;
}

export {
  parseWeekPlanSave,
  parseWeekPlanMove,
  parseWeekPlanQuery,
  findPlanMeal,
  planDayToName,
};
