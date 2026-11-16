import { occasionMenuIds } from '../shared/occasion-menus.js';
import { canPlanAsDinner, mealExperience } from '../shared/recipe-quality.js';
import { cuisineName } from './matching.js';
import { withTiming } from './timing.js';
import { goalWords, namedProtein, proteinAdvice, screenRecipes } from './safety.js';

function measured(recipe) {
  return (recipe.ingredients || []).filter((item) => item && String(item.name || '').trim() && String(item.amount || '').trim());
}

export function hasIngredients(recipe) {
  return measured(recipe).length >= 2;
}

function textOf(recipe) {
  return `${recipe.title || ''} ${recipe.cuisine || ''} ${recipe.description || ''} ${(recipe.tags || []).join(' ')} ${(recipe.ingredients || []).map((item) => item.name).join(' ')}`.toLowerCase();
}

const STOP = new Set(['with', 'and', 'from', 'that', 'this', 'dinners', 'dinner', 'meals', 'meal', 'balanced', 'weeknight', 'easy', 'quick', 'vegan', 'vegetarian', 'want', 'like', 'some', 'food', 'cook', 'please', 'cuisine', 'any', 'the', 'for', 'your']);

export function askedWords(preferences) {
  return String(preferences || '').toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length >= 3 && !STOP.has(word));
}

function titleHits(recipe, words) {
  const title = String(recipe.title || '').toLowerCase();
  return words.filter((word) => title.includes(word)).length;
}

function coversTitle(recipe, words) {
  const hits = titleHits(recipe, words);
  if (!words.length || !hits) return false;
  if (words.length === 1) return hits === 1;
  return hits >= Math.min(words.length, 2);
}

function wantsEasy(goals, preferences) {
  return /weeknight|easy|quick|fast/.test(`${goals} ${preferences}`);
}

function wantsCarbs(goals, preferences) {
  return /endurance|carbohydrate|carbs/.test(`${goals} ${preferences}`);
}

function wantsFatLoss(goals) {
  return /lose-fat|lose body fat|body fat/.test(goals);
}

function wantsDiet(preferences) {
  const text = preferences.toLowerCase();
  if (/vegan/.test(text)) return 'vegan';
  if (/vegetarian/.test(text)) return 'vegetarian';
  return '';
}

function scoreRecipe(recipe, goals, preferences) {
  const blob = `${goals} ${preferences}`;
  const text = textOf(recipe);
  let score = 0;
  const words = askedWords(blob);
  words.forEach((word) => {
    if (text.includes(word)) score += 3;
  });
  score += titleHits(recipe, askedWords(preferences)) * 20;
  if (wantsEasy(goals, preferences) && ((recipe.minutes && recipe.minutes <= 45) || /easy/i.test(recipe.difficulty || '') || (recipe.tags || []).includes('quick'))) score += 4;
  const diet = wantsDiet(preferences);
  if (diet && (recipe.diet || []).map((item) => item.toLowerCase()).includes(diet)) score += 5;
  if (/muscle|protein/.test(`${goals} ${preferences}`) && namedProtein(recipe)) score += 4;
  if (wantsCarbs(goals, preferences) && /rice|plantain|potato|noodle|corn|bread|yam|pasta/.test(text)) score += 4;
  if (/budget/.test(goals)) score += 6 / Math.max(1, measured(recipe).length);
  if (/family/.test(goals) && /easy/i.test(recipe.difficulty || '')) score += 4;
  score += Math.min(measured(recipe).length, 6) / 10;
  return score;
}

function reason(recipe, goals, preferences, matched) {
  const food = namedProtein(recipe);
  if (!String(preferences || '').trim()) {
    if (food && /muscle|protein/.test(goals)) return `Includes ${food}. Protein grams are not listed on this recipe.`;
    if (/quick/.test(goals) && recipe.minutes && recipe.minutes <= 45) return 'This is a shorter dinner.';
    return 'Another cuisine, so the week is not one kitchen.';
  }
  if (coversTitle(recipe, askedWords(preferences))) return 'This is the meal you named.';
  if (!matched) return 'No recipe matched that preference, so this is another dinner that lists its ingredients.';
  if (food && /muscle|protein/.test(`${goals} ${preferences}`)) return `Includes ${food}. Protein grams are not listed on this recipe.`;
  if (wantsDiet(preferences) && (recipe.diet || []).some((item) => item.toLowerCase() === wantsDiet(preferences))) return `This is ${wantsDiet(preferences)}.`;
  if (wantsEasy(goals, preferences) && recipe.minutes && recipe.minutes <= 45) return 'This is a shorter dinner.';
  return 'This matches the words in your goals or preferences.';
}

function avoidedFoods(notes) {
  return String(notes || '')
    .toLowerCase()
    .split(/[.\n]/)
    .flatMap((sentence) => {
      const match = sentence.match(/\b(?:no|without|allergic to|allergy to)\s+([a-z][a-z\s-]{1,30})/);
      if (!match) return [];
      return match[1].split(/\s+and\s+|,\s*/).map((word) => word.trim()).filter((word) => word.length > 2);
    });
}

function conflicts(recipe, bans) {
  const text = textOf(recipe);
  return bans.some((ban) => text.includes(ban));
}

function card(recipe, day, goals, preferences, matched, check) {
  const time = withTiming(recipe);
  const plate = mealExperience(recipe);
  const why = reason(recipe, goals, preferences, matched);
  return {
    day,
    recipeServings: recipe.servings,
    recipeUpdatedAt: recipe.updatedAt,
    id: recipe.id,
    title: recipe.title,
    cuisine: cuisineName(recipe.cuisine || ''),
    minutes: time.minutes || 0,
    prepMinutes: time.prepMinutes,
    cookMinutes: time.cookMinutes,
    waitMinutes: time.waitMinutes,
    waitNote: time.waitNote || '',
    experience: plate.label,
    why: plate.label ? `${plate.label}. ${why}` : why,
    check: check || '',
    ingredients: measured(recipe).map((item) => ({
      name: String(item.name),
      amount: String(item.amount),
      unit: String(item.unit || ''),
    })),
  };
}

function pickSpread(ranked, count) {
  const picked = [];
  const used = new Set();
  const counts = {};
  const cap = Math.max(1, Math.ceil(count / 3));
  for (let index = 0; index < count; index += 1) {
    const remaining = ranked.filter((item) => !used.has(item.recipe.id));
    if (!remaining.length) break;
    const previous = picked[picked.length - 1]?.recipe?.cuisine;
    const open = remaining.filter((item) => (counts[item.recipe.cuisine || ''] || 0) < cap);
    const pool = open.length ? open : remaining;
    const fresh = pool.filter((item) => !(counts[item.recipe.cuisine || ''] > 0));
    const source = fresh.length ? fresh : pool;
    const choice = source.find((item) => item.recipe.cuisine !== previous) || source[0];
    used.add(choice.recipe.id);
    counts[choice.recipe.cuisine || ''] = (counts[choice.recipe.cuisine || ''] || 0) + 1;
    picked.push(choice);
  }
  return picked;
}

// Puts dinners that only fit the weekend limit on the plan's weekend days and refills the other days
// from dinners that fit the weekday limit. Each returned choice carries the day it belongs to.
function arrangeWeek(chosen, ranked, days, fitsWeekday, weekendDays) {
  const long = chosen.filter((item) => !fitsWeekday(item.recipe)).slice(0, weekendDays.length);
  let short = chosen.filter((item) => fitsWeekday(item.recipe));
  const need = days - long.length - short.length;
  if (need > 0) {
    const used = new Set([...short, ...long].map((item) => item.recipe.id));
    short = [...short, ...pickSpread(ranked.filter((item) => !used.has(item.recipe.id) && fitsWeekday(item.recipe)), need)];
  }
  const slots = Array(days).fill(null);
  long.forEach((item, index) => { slots[weekendDays[index] - 1] = item; });
  let next = 0;
  for (let index = 0; index < days && next < short.length; index += 1) {
    if (!slots[index]) slots[index] = short[next++];
  }
  return slots.map((item, index) => (item ? { ...item, day: index + 1 } : null)).filter(Boolean);
}

// Place the tightest days first so a flexible day cannot consume their only fitting recipe.
function arrangeLimits(choices, ranked, days, fitsDay, limitFor, repeat = false, taken = new Set()) {
  const slots = []; const used = new Set();
  const pool = [...choices, ...ranked.filter(item => !choices.some(choice => choice.recipe.id === item.recipe.id))];
  const order = Array.from({length:days}, (_,index)=>index+1).sort((a,b)=>(limitFor(a)||Infinity)-(limitFor(b)||Infinity)||a-b);
  for (const day of order) {
    const eligible = pool.filter(item => fitsDay(item.recipe,day) && !(day===1 && (withTiming(item.recipe).waitMinutes||0)>=240) && !taken.has(`${day}:${item.recipe.id}`));
    const choice = eligible.find(item=>!used.has(item.recipe.id)) || (repeat ? eligible[0] : null);
    if(choice){slots.push({...choice,day});used.add(choice.recipe.id);}
  }
  return slots.sort((a,b)=>a.day-b.day);
}

// Day 1 is the day the plan is made, so a dinner that needs hours of soaking first cannot go there.
function soakLater(choices) {
  const needsSoak = (item) => (withTiming(item.recipe).waitMinutes || 0) >= 240;
  if (!choices.length || !needsSoak(choices[0])) return choices;
  const swap = choices.findIndex((item, index) => index > 0 && !needsSoak(item));
  if (swap < 0) return choices.slice(1);
  const next = [...choices];
  [next[0], next[swap]] = [{ ...next[swap], day: next[0].day }, { ...next[0], day: next[swap].day }];
  return next;
}

// A recipe with no meals list is a dinner, which is what the catalog was written as.
export function servesMeal(recipe, meal) {
  const meals = Array.isArray(recipe?.meals) && recipe.meals.length ? recipe.meals : ['dinner'];
  return meals.includes(meal);
}

// Breakfast and lunch repeat in a cycle when there are fewer fitting recipes than days,
// since eating the same breakfast twice in a week is ordinary; dinners never repeat.
function cycle(choices, days) {
  if (!choices.length) return [];
  return Array.from({ length: days }, (_, index) => ({ ...choices[index % choices.length], day: index + 1 }));
}

// Swaps choices between days so no recipe is served twice on the same day (say, miso for breakfast and lunch).
function apartFrom(choices, taken) {
  const next = choices.map((item, index) => ({ ...item, day: item.day || index + 1 }));
  next.forEach((item, index) => {
    if (!taken.has(`${item.day}:${item.recipe.id}`)) return;
    const swap = next.findIndex((other, place) => place !== index
      && !taken.has(`${item.day}:${other.recipe.id}`)
      && !taken.has(`${other.day}:${item.recipe.id}`));
    if (swap < 0) return;
    const day = item.day;
    next[index] = { ...next[swap], day };
    next[swap] = { ...item, day: next[swap].day };
  });
  return next;
}

export function planMeals(recipes, input = {}) {
  const days = [3, 5, 7].includes(Number(input.days)) ? Number(input.days) : 5;
  const meals = (Array.isArray(input.meals) && input.meals.length ? input.meals : ['dinner']).filter((meal) => ['breakfast', 'lunch', 'dinner'].includes(meal));
  const screened = screenRecipes(recipes, input.life);
  const goals = `${String(input.goals || '').trim()} ${goalWords(input.life)}`.trim();
  const preferences = String(input.preferences || '').trim();
  const bans = avoidedFoods(input.notes);
  const maxMinutes = Number(input.maxMinutes) || Number(input.life?.maxMinutes) || 0;
  let ready = screened.kept.filter((recipe) => hasIngredients(recipe) && !conflicts(recipe, bans));
  const beforeTime = ready.length;
  // weekendMinutes left out means weekends follow the weekday limit; 0 means no limit on weekends.
  const weekendMinutes = input.weekendMinutes === undefined || input.weekendMinutes === null || input.weekendMinutes === ''
    ? maxMinutes
    : Number(input.weekendMinutes) || 0;
  const fits = (recipe, limit) => {
    if (!limit) return true;
    const total = withTiming(recipe).minutes;
    return Boolean(total) && total <= limit;
  };
  // Which plan days (1 = the first day) fall on a weekend; a plan that starts on Monday has them on 6 and 7.
  const weekendDays = (Array.isArray(input.weekendDays) ? input.weekendDays : [6, 7]).map(Number).filter((day) => day >= 1 && day <= days);
  const split = weekendDays.length > 0 && weekendMinutes !== maxMinutes;
  const fitsWeekday = (recipe) => fits(recipe, maxMinutes);
  if (maxMinutes) ready = ready.filter((recipe) => fitsWeekday(recipe) || (split && fits(recipe, weekendMinutes)));
  const scored = ready
    .map((recipe) => ({ recipe, score: scoreRecipe(recipe, goals.toLowerCase(), preferences.toLowerCase()) }))
    .sort((a, b) => b.score - a.score || String(a.recipe.title).localeCompare(String(b.recipe.title)));
  const dinnerCandidates = ready.filter((recipe) => servesMeal(recipe, 'dinner'));
  const polished = dinnerCandidates.filter((recipe) => canPlanAsDinner(recipe, preferences));
  const dinnerIds = new Set((polished.length ? polished : dinnerCandidates).map((recipe) => recipe.id));
  const ranked = meals.includes('dinner') ? scored.filter((item) => dinnerIds.has(item.recipe.id)) : [];
  const check = /unknown/i.test(screened.note)
    ? 'Ingredient names did not match the saved allergens. Cross-contact, shared equipment, and manufacturing are unknown.'
    : '';
  const words = askedWords(preferences);
  const named = words.length
    ? ranked
      .filter((item) => coversTitle(item.recipe, words))
      .sort((a, b) => titleHits(b.recipe, words) - titleHits(a.recipe, words) || String(a.recipe.title).split(/\s+/).length - String(b.recipe.title).split(/\s+/).length)[0]
    : null;
  const spread = named
    ? [named, ...pickSpread(ranked.filter((item) => item.recipe.id !== named.recipe.id), days - 1)]
    : pickSpread(ranked, days);
  const limitFor = day => split && weekendDays.includes(day) ? weekendMinutes : maxMinutes;
  const fitsDay = (recipe,day) => fits(recipe,limitFor(day));
  const chosen = split ? arrangeLimits(spread,ranked,days,fitsDay,limitFor) : soakLater(spread);
  const used = new Set(chosen.map((item) => item.recipe.id));
  const picked = chosen.map((choice, index) => {
    const row = { ...card(choice.recipe, choice.day || index + 1, goals.toLowerCase(), preferences.toLowerCase(), choice.score >= 1, check), meal: 'dinner' };
    if (named && choice.recipe.id !== named.recipe.id) return { ...row, why: 'Another dinner for the rest of the week.' };
    return row;
  });
  const sameDay = new Set(chosen.map((choice, index) => `${choice.day || index + 1}:${choice.recipe.id}`));
  const lighter = ['breakfast', 'lunch'].filter((meal) => meals.includes(meal)).flatMap((meal) => {
    const pool = scored.filter((item) => servesMeal(item.recipe, meal) && !used.has(item.recipe.id));
    const spreadMeal = cycle(pickSpread(pool, days), days);
    const placed = arrangeLimits(spreadMeal,pool,days,fitsDay,limitFor,true,sameDay);
    placed.forEach((choice, index) => sameDay.add(`${choice.day || index + 1}:${choice.recipe.id}`));
    return placed.map((choice, index) => ({ ...card(choice.recipe, choice.day || index + 1, goals.toLowerCase(), preferences.toLowerCase(), choice.score >= 1, check), meal }));
  });
  const bench = ranked
    .filter((item) => !used.has(item.recipe.id))
    .slice(0, 12)
    .map((item) => ({ ...card(item.recipe, 0, goals.toLowerCase(), preferences.toLowerCase(), item.score >= 1, check), meal: 'dinner' }));
  const asked = preferences.length > 0;
  const matched = asked && picked.some((item) => !item.why.startsWith('No recipe matched'));
  const skipped = bans.length ? ` Left out recipes that use ${bans.join(', ')}.` : '';
  const namedTitle = named ? chosen[0]?.recipe?.title : '';
  const lead = !ready.length && maxMinutes && beforeTime
    ? `Nothing listed is within ${maxMinutes} minutes total.`
    : namedTitle
      ? `${namedTitle} is the meal you named. The other dinners are different.`
      : !asked
        ? 'Each cuisine shows up before that cuisine repeats, so the week is not one kitchen.'
        : matched
          ? 'Each cuisine shows up before that cuisine repeats, so a preference leads the week without filling every day.'
          : 'Nothing in the kitchen matched that preference. These are other dinners that list their ingredients.';
  const short = meals.includes('dinner') && picked.length && picked.length < days ? ` Only ${picked.length} dinners fit these limits, so ${days - picked.length} ${days - picked.length === 1 ? 'day is' : 'days are'} open. Add your own, or loosen the time limit.` : '';
  const timeNote = (maxMinutes || (split && weekendMinutes)) ? ` Time is the full total: prep, cooking, and any soaking or resting.${split ? ' Selected day limits are applied.' : ''}` : '';
  const protein = proteinAdvice(input.life);
  const prepNotes = {
    batch: 'Batch cook: make a longer dinner when you have time, then refrigerate what is left and eat it on a later day. These recipes do not list a storage time.',
    fresh: 'Fresh daily: cook each dinner on the day you eat it.',
    hybrid: 'Hybrid: the longest dinner can be cooked ahead. The shorter dinners are written for the day you eat them. Storage time is not on the recipes.',
    freezer: 'Freeze a dinner only when you choose to. These recipes do not list a freeze time or a thaw step.',
  };
  const prep = prepNotes[String(input.prep || '')] || '';
  const deficit = wantsFatLoss(goals.toLowerCase()) ? 'Calorie and fat targets are not on these recipes, so this week does not claim a deficit.' : '';
  return {
    days: [...lighter, ...picked].sort((a, b) => a.day - b.day),
    bench,
    note: `${lead}${short}${skipped}${timeNote} ${screened.note} ${prep} ${deficit}`.trim(),
    protein: protein.grams || protein.note ? protein : null,
    excluded: screened.excluded.slice(0, 8),
    mealPlan: picked.map((item) => `Day ${item.day}: ${item.title}`).join('\n'),
  };
}

function servesOccasion(recipe, name) {
  const want = String(name || '').toLowerCase();
  const aliases = want === 'birthdays' ? ['birthdays', 'birthday'] : want === 'weddings' ? ['weddings', 'wedding'] : [want];
  return (recipe.tags || []).some((tag) => {
    const text = String(tag).toLowerCase();
    if (!text.startsWith('occasion:')) return false;
    return aliases.includes(text.slice('occasion:'.length).trim());
  });
}

export function planOccasion(recipes, input = {}) {
  const occasion = String(input.occasion || '').trim().slice(0, 80) || 'Your celebration';
  const guests = Number(input.guests);
  const screened = screenRecipes(recipes, input.life);
  const maxMinutes = Number(input.maxMinutes) || Number(input.life?.maxMinutes) || 0;
  const kept = new Map(screened.kept.map((recipe) => [recipe.id, recipe]));
  const listed = occasionMenuIds(occasion).map((id) => kept.get(id)).filter((recipe) => recipe && hasIngredients(recipe));
  const tagged = screened.kept.filter((recipe) => hasIngredients(recipe) && servesOccasion(recipe, occasion));
  let ready = listed.length ? listed : tagged.length ? tagged : screened.kept.filter((recipe) => hasIngredients(recipe) && servesMeal(recipe, 'dinner'));
  if (maxMinutes && !listed.length) ready = ready.filter((recipe) => { const total = withTiming(recipe).minutes; return total && total <= maxMinutes; });
  const ranked = ready
    .map((recipe) => ({ recipe, score: 0 }))
    .sort((a, b) => listed.length ? 0 : String(a.recipe.title).localeCompare(String(b.recipe.title)));
  const choices = listed.length || tagged.length ? ranked : pickSpread(ranked, 4);
  const picked = choices.map((choice, index) => card(choice.recipe, index + 1, '', '', false, /unknown/i.test(screened.note)
    ? 'Ingredient names did not match the saved allergens. Cross-contact, shared equipment, and manufacturing are unknown.'
    : ''));
  const longest = picked.slice().sort((a, b) => (b.minutes || 0) - (a.minutes || 0))[0];
  const guestCount = Number.isFinite(guests) && guests > 0 ? Math.min(100, Math.round(guests)) : null;
  const note = [
    listed.length || tagged.length
      ? `Suggested dishes commonly served for ${occasion}. This is not every food people cook for it, and these recipes are not kitchen-tested.`
      : 'Choose the dishes you want for your gathering. These are menu ideas, not a traditional menu inferred from the occasion name.',
    'Recipe pages show their written servings. Grocery quantities use the guest count for the dishes you select.',
    'Prices are not on these recipes, so a budget is not applied.',
    screened.note,
  ].filter(Boolean).join(' ');
  return {
    occasion,
    guests: guestCount,
    dishes: picked,
    note,
    countdown: [
      { when: 'Before the day', text: 'Shop for ingredients that are not already in My Kitchen.' },
      { when: 'On the day', text: longest ? `Start with ${longest.title}. The recipe lists ${longest.minutes} minutes total.` : 'No recipe with an ingredient list fit this celebration.' },
    ],
  };
}
