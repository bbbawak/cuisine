/**
 * Chloe Week Plan intents — pure parsing and in-memory plan mutations.
 * Client applies results through the same kitchen.mealPlan records the Plan UI uses.
 */

const WEEKDAYS = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PLAN_DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Calendar weekday (0=Sun) → plan day number when the week starts Monday (1=Mon … 7=Sun). */
export function calendarToPlanDay(calendarWeekday) {
  if (!Number.isInteger(calendarWeekday) || calendarWeekday < 0 || calendarWeekday > 6) return null;
  return ((calendarWeekday + 6) % 7) + 1;
}

export function weekdayNameToPlanDay(name) {
  const key = String(name || '').toLowerCase();
  if (!(key in WEEKDAYS)) return null;
  return calendarToPlanDay(WEEKDAYS[key]);
}

export function planDayToName(planDay) {
  const index = Number(planDay) - 1;
  return PLAN_DAY_NAMES[index] || `Day ${planDay}`;
}

function fold(text) {
  return String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function tidyDish(text) {
  return String(text || '')
    .replace(/^(?:add|put|schedule|plan|make|cook|have|save)\s+/i, '')
    .replace(/^(?:and|,|;)\s+/i, '')
    .replace(/^(?:the|a|an)\s+/i, '')
    .replace(/\b(?:dinner|lunch|breakfast|tonight|this week)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[,.;:]+$/, '')
    .replace(/\s+(?:on|for)$/i, '');
}

function parseDefaultServings(text) {
  const spoken = fold(text);
  if (/\bjust (?:me|myself|for me)\b/.test(spoken) && !/\bexcept\b/.test(spoken) && !/\btwo|2\b/.test(spoken)) return 1;
  const two = spoken.match(/\b(?:for\s+)?(?:two|2)\s*(?:people|persons|servings?)?\b/);
  if (two) return 2;
  const n = spoken.match(/\b(?:for\s+)?(\d+)\s*(?:people|persons|servings?)\b/);
  if (n) return Number(n[1]);
  return null;
}

function parseDayServings(text) {
  const out = {};
  const justMe = [...String(text || '').matchAll(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b[^.]*?\b(?:just me|for (?:one|1)|serves? (?:one|1)|is (?:just )?me)\b/gi)];
  for (const match of justMe) {
    const day = weekdayNameToPlanDay(match[1]);
    if (day) out[day] = 1;
  }
  const forN = [...String(text || '').matchAll(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b[^.]*?\b(?:for|serves?)\s+(\d+)\b/gi)];
  for (const match of forN) {
    const day = weekdayNameToPlanDay(match[1]);
    if (day) out[day] = Number(match[2]);
  }
  return out;
}

/**
 * Parse “Put tacos on Monday, Eru Wednesday, salmon Friday”.
 * @returns {{ placements: { dish: string, planDay: number, weekday: string, meal: string, cookFor: number|null }[], defaultServings: number|null, saveRecipes: boolean, makeGrocery: boolean } | null}
 */
export function parseWeekPlanSave(text) {
  const original = String(text || '').trim();
  if (!original) return null;
  const spoken = fold(original);
  const dayHits = [...original.matchAll(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi)];
  if (dayHits.length < 1) return null;

  const looksLikeSave = /\b(?:add|put|schedule|plan|organize|save)\b/.test(spoken)
    || (dayHits.length >= 2 && /\b(?:and|,)\b/.test(spoken))
    || /\b(?:make|build)\s+(?:my |a |the )?(?:grocery|shopping)\s+list\b/.test(spoken)
    || /\bsave (?:the )?recipes?\b/.test(spoken);
  if (!looksLikeSave && dayHits.length < 2) return null;
  // Ideas-only: “what could I cook this week” is not a save.
  if (/^what (?:could|should|can) i (?:cook|make|plan)\b/.test(spoken) && !/\b(?:add|put|save|organize)\b/.test(spoken)) {
    return null;
  }
  // “Plan next week. Start with Monday.” focuses a day. It does not name a dish to save.
  if (/\b(?:next week|this week)\b/.test(spoken) && /\bstart with\b/.test(spoken)) return null;

  const placements = [];
  let cursor = 0;
  for (const hit of dayHits) {
    const weekday = hit[1].toLowerCase();
    const planDay = weekdayNameToPlanDay(weekday);
    if (!planDay) continue;
    let chunk = original.slice(cursor, hit.index).trim();
    chunk = chunk.replace(/^(?:add|put|schedule|plan|,|and)\s+/i, '').replace(/[,;]+$/g, '').trim();
    // Drop leading “Add chicken tacos Monday” verb already stripped; also strip “two people except”.
    chunk = chunk.replace(/\b(?:two|2)\s+people\b.*$/i, '').replace(/\bexcept\b.*$/i, '').trim();
    const dish = tidyDish(chunk);
    if (dish && dish.length > 1 && !/^(?:people|persons|servings?|except|just)$/i.test(dish)) {
      placements.push({ dish, planDay, weekday, meal: 'dinner', cookFor: null });
    }
    cursor = hit.index + hit[0].length;
  }

  if (!placements.length) return null;

  const defaultServings = parseDefaultServings(original);
  const dayServings = parseDayServings(original);
  for (const row of placements) {
    if (dayServings[row.planDay] != null) row.cookFor = dayServings[row.planDay];
    else if (defaultServings != null) row.cookFor = defaultServings;
  }

  return {
    placements,
    defaultServings,
    saveRecipes: /\bsave (?:the )?recipes?\b/.test(spoken),
    makeGrocery: /\b(?:make|build|update)\s+(?:my |a |the )?(?:grocery|shopping)\s+list\b/.test(spoken)
      || /\bgrocery list\b/.test(spoken)
      || /\bshopping list\b/.test(spoken)
      || true, // plan writes always sync groceries via Cuisine’s planner path
  };
}

export function parseWeekPlanMove(text) {
  const spoken = String(text || '').trim();
  const match = spoken.match(/\b(?:move|switch)\s+(.+?)\s+to\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i)
    || spoken.match(/\b(?:put|schedule)\s+(.+?)\s+(?:on|for)\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s+instead\b/i)
    || spoken.match(/\bsave (?:this|it|that) for\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?:\s+instead)?\b/i);
  if (!match) return null;
  const toDay = weekdayNameToPlanDay(match[2] || match[1]);
  if (!toDay) return null;
  const dish = match[2] ? tidyDish(match[1]) : '';
  return { dish: dish || null, toPlanDay: toDay, meal: 'dinner', focus: !dish };
}

export function parseWeekPlanQuery(text) {
  const spoken = String(text || '').trim();
  const when = spoken.match(/\bwhen (?:am i|are we|is)\s+(?:making|cooking|having|eating)\s+(.+?)(?:\?|$)/i);
  if (when) return { kind: 'when', dish: tidyDish(when[1]) };
  const whatDay = spoken.match(/\bwhat(?:'s| is) (?:on|for)\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i);
  if (whatDay) return { kind: 'day', planDay: weekdayNameToPlanDay(whatDay[1]), weekday: whatDay[1].toLowerCase() };
  const buyFor = spoken.match(/\b(?:read(?: me)?|tell me|what (?:do i|should i) (?:need|buy)|shopping list).{0,48}\b(?:for|of)\s+(.+?)(?:\?|$)/i)
    || spoken.match(/\bread me what i need to buy for\s+(.+?)(?:\?|$)/i);
  if (buyFor) return { kind: 'buy_for', dish: tidyDish(buyFor[1]) };
  return null;
}

export function isWeekPlanAuthorizeAsk(text) {
  return Boolean(parseWeekPlanSave(text) || parseWeekPlanMove(text));
}

/**
 * @param {any} week
 * @param {{ dish?: string, planDay?: string | number, meal?: string }} [options]
 */
export function findPlanMeal(week, { dish, planDay, meal = 'dinner' } = {}) {
  const days = Array.isArray(week?.days) ? week.days : [];
  const wantMeal = meal || 'dinner';
  if (planDay) {
    const hit = days.find((row) => Number(row.day) === Number(planDay) && (row.meal || 'dinner') === wantMeal);
    if (hit) return hit;
  }
  if (dish) {
    const needle = fold(dish);
    return days.find((row) => fold(row.title || '').includes(needle) || needle.includes(fold(row.title || '').slice(0, 8))) || null;
  }
  return null;
}

/**
 * Place or replace meals on the in-memory week. Does not touch storage.
 * @param {object} week
 * @param {{ planDay: number, meal?: string, cookFor?: number|null, recipe: { id: string, title: string, cuisine?: string, minutes?: number, servings?: number, ingredients?: object[], prepMinutes?: number, cookMinutes?: number, waitMinutes?: number, waitNote?: string, updatedAt?: string } }[]} placements
 */
export function applyPlanPlacements(week, placements) {
  const start = week?.start || mondayIso();
  let days = [...(week?.days || [])];
  let cooked = [...(week?.cooked || [])];
  for (const place of placements || []) {
    const meal = place.meal || 'dinner';
    const planDay = Number(place.planDay);
    const recipe = place.recipe;
    if (!planDay || !recipe?.id) continue;
    days = days.filter((row) => !(Number(row.day) === planDay && (row.meal || 'dinner') === meal));
    cooked = cooked.filter((mark) => mark !== `${planDay}:${meal}` && !(typeof mark === 'number' && mark === planDay && meal === 'dinner'));
    days.push({
      day: planDay,
      meal,
      id: recipe.id,
      title: recipe.title,
      cuisine: recipe.cuisine || '',
      minutes: recipe.minutes || 0,
      prepMinutes: recipe.prepMinutes,
      cookMinutes: recipe.cookMinutes,
      waitMinutes: recipe.waitMinutes,
      waitNote: recipe.waitNote,
      recipeServings: recipe.servings,
      recipeUpdatedAt: recipe.updatedAt,
      why: '',
      experience: '',
      ingredients: (recipe.ingredients || []).map((item) => ({ ...item })),
      ...(place.cookFor ? { cookFor: place.cookFor } : {}),
    });
  }
  days.sort((a, b) => a.day - b.day || String(a.meal).localeCompare(String(b.meal)));
  return { ...week, start, days, cooked, savedAt: new Date().toISOString() };
}

export function applyPlanMove(week, { fromPlanDay, toPlanDay, meal = 'dinner' }) {
  const days = [...(week?.days || [])];
  const from = days.find((row) => Number(row.day) === Number(fromPlanDay) && (row.meal || 'dinner') === meal);
  if (!from || Number(fromPlanDay) === Number(toPlanDay)) return week;
  const to = days.find((row) => Number(row.day) === Number(toPlanDay) && (row.meal || 'dinner') === meal);
  const others = days.filter((row) => !(
    (Number(row.day) === Number(fromPlanDay) || Number(row.day) === Number(toPlanDay))
    && (row.meal || 'dinner') === meal
  ));
  const nextDays = [
    ...others,
    { ...from, day: Number(toPlanDay) },
    ...(to ? [{ ...to, day: Number(fromPlanDay) }] : []),
  ].sort((a, b) => a.day - b.day);
  const cooked = (week?.cooked || []).filter((mark) => mark !== `${fromPlanDay}:${meal}` && mark !== `${toPlanDay}:${meal}`);
  return { ...week, days: nextDays, cooked, savedAt: new Date().toISOString() };
}

function mondayIso(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function groceryLinesForMeal(shopItems, meal) {
  const id = meal?.id;
  const title = fold(meal?.title || '');
  return (shopItems || []).filter((row) => {
    if (row.done) return false;
    const refs = row.recipeRefs || [];
    if (id && refs.some((ref) => ref.id === id)) return true;
    if (title && refs.some((ref) => fold(ref.title || '').includes(title.slice(0, 8)))) return true;
    return false;
  });
}

export function formatGroceryReadout(items) {
  if (!items?.length) return 'Nothing left to buy for that meal — pantry or the list already covers it.';
  return items.map((row) => [row.amount, row.name].filter(Boolean).join(' ')).join('; ');
}

export { DAY_NAMES, PLAN_DAY_NAMES };
