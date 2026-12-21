const MEALS = ['breakfast', 'lunch', 'dinner'];
const mealOf = (entry) => entry.meal || 'dinner';
const cooked = (week) => new Set((week.cooked || []).map((key) => typeof key === 'number' ? `${key}:dinner` : key));

export function parseCookPlan(params = {}) {
  const start = String(params.planStart || '');
  const day = Number(params.planDay);
  const meal = String(params.planMeal || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !Number.isInteger(day) || day < 1 || day > 7 || !MEALS.includes(meal)) return undefined;
  const date = new Date(`${start}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== start) return undefined;
  return { start, day, meal };
}

export function cookHref(recipeId, plan, servings, revision) {
  const path = `/cook/${encodeURIComponent(recipeId)}`;
  const query = new URLSearchParams();
  if (plan) { query.set('planStart', plan.start); query.set('planDay', String(plan.day)); query.set('planMeal', plan.meal); }
  if (Number(servings)>0&&Number(servings)<=24) query.set('servings',String(servings));
  if (revision) query.set('revision', revision);
  const encoded=query.toString();
  return encoded ? `${path}?${encoded}` : path;
}

export function pendingPlanMeals(week, today) {
  if (!week.start) return [];
  const offset = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${week.start}T00:00:00Z`)) / 86400000);
  if (!Number.isInteger(offset) || offset < 0 || offset > 6) return [];
  const marks = cooked(week);
  return (week.days || []).filter((entry) => entry.day === offset + 1 && !marks.has(`${entry.day}:${mealOf(entry)}`)).sort((a, b) => MEALS.indexOf(mealOf(a)) - MEALS.indexOf(mealOf(b)));
}

// Never mark a different slot, a replaced recipe, or a later replacement plan as cooked.
export function completedPlan(week, plan, recipeId) {
  if (!plan || week.start !== plan.start || !(week.days || []).some((entry) => entry.day === plan.day && mealOf(entry) === plan.meal && entry.id === recipeId)) return null;
  const marks = cooked(week);
  const key = `${plan.day}:${plan.meal}`;
  if (marks.has(key)) return week;
  return { ...week, cooked: [...marks, key] };
}

export function clearMealCompletion(week, day, meal) {
  return {...week,cooked:(week.cooked||[]).filter(mark=>typeof mark==='number'?!(mark===day&&meal==='dinner'):mark!==`${day}:${meal}`)};
}
