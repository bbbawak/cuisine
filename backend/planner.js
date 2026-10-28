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

function wantsWestAfrican(goals, preferences) {
  return /west african|nigeria|ghana|cameroon|senegal|congo|african/.test(`${goals} ${preferences}`);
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
  if (wantsWestAfrican(goals, preferences) && /nigeria|ghana|cameroon|senegal|congo/.test(text)) score += 6;
  if (wantsEasy(goals, preferences) && ((recipe.minutes && recipe.minutes <= 45) || /easy/i.test(recipe.difficulty || '') || (recipe.tags || []).includes('quick'))) score += 4;
  const diet = wantsDiet(preferences);
  if (diet && (recipe.diet || []).map((item) => item.toLowerCase()).includes(diet)) score += 5;
  if (/muscle|protein/.test(`${goals} ${preferences}`) && namedProtein(recipe)) score += 4;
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
  if (wantsWestAfrican(goals, preferences) && /nigeria|ghana|cameroon|senegal|congo/i.test(`${recipe.cuisine} ${recipe.title}`)) return 'This fits the West African preference.';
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
  return {
    day,
    id: recipe.id,
    title: recipe.title,
    cuisine: recipe.cuisine || '',
    minutes: recipe.minutes || 0,
    why: reason(recipe, goals, preferences, matched),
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

export function planMeals(recipes, input = {}) {
  const days = [3, 5, 7].includes(Number(input.days)) ? Number(input.days) : 5;
  const screened = screenRecipes(recipes, input.life);
  const goals = `${String(input.goals || '').trim()} ${goalWords(input.life)}`.trim();
  const preferences = String(input.preferences || '').trim();
  const bans = avoidedFoods(input.notes);
  const maxMinutes = Number(input.maxMinutes) || Number(input.life?.maxMinutes) || 0;
  let ready = screened.kept.filter((recipe) => hasIngredients(recipe) && !conflicts(recipe, bans));
  const beforeTime = ready.length;
  if (maxMinutes) ready = ready.filter((recipe) => recipe.minutes && recipe.minutes <= maxMinutes);
  const ranked = ready
    .map((recipe) => ({ recipe, score: scoreRecipe(recipe, goals.toLowerCase(), preferences.toLowerCase()) }))
    .sort((a, b) => b.score - a.score || String(a.recipe.title).localeCompare(String(b.recipe.title)));
  const check = /unknown/i.test(screened.note)
    ? 'Ingredient names did not match the saved allergens. Cross-contact, shared equipment, and manufacturing are unknown.'
    : '';
  const words = askedWords(preferences);
  const named = words.length
    ? ranked
      .filter((item) => coversTitle(item.recipe, words))
      .sort((a, b) => titleHits(b.recipe, words) - titleHits(a.recipe, words) || String(a.recipe.title).split(/\s+/).length - String(b.recipe.title).split(/\s+/).length)[0]
    : null;
  const chosen = named
    ? [named, ...pickSpread(ranked.filter((item) => item.recipe.id !== named.recipe.id), days - 1)]
    : pickSpread(ranked, days);
  const used = new Set(chosen.map((item) => item.recipe.id));
  const picked = chosen.map((choice, index) => {
    const row = card(choice.recipe, index + 1, goals.toLowerCase(), preferences.toLowerCase(), choice.score >= 1, check);
    if (named && choice.recipe.id !== named.recipe.id) return { ...row, why: 'Another dinner for the rest of the week.' };
    return row;
  });
  const bench = ranked
    .filter((item) => !used.has(item.recipe.id))
    .slice(0, 12)
    .map((item) => card(item.recipe, 0, goals.toLowerCase(), preferences.toLowerCase(), item.score >= 1, check));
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
  const timeNote = maxMinutes ? ' Time uses the total minutes written on the recipe. Hands-on time is not stored.' : '';
  const protein = proteinAdvice(input.life);
  return {
    days: picked,
    bench,
    note: `${lead}${skipped}${timeNote} ${screened.note}`.trim(),
    protein: protein.grams || protein.note ? protein : null,
    excluded: screened.excluded.slice(0, 8),
    mealPlan: picked.map((item) => `Day ${item.day}: ${item.title}`).join('\n'),
  };
}

export function planOccasion(recipes, input = {}) {
  const occasion = String(input.occasion || '').trim().slice(0, 80) || 'Your celebration';
  const guests = Number(input.guests);
  const screened = screenRecipes(recipes, input.life);
  const maxMinutes = Number(input.maxMinutes) || Number(input.life?.maxMinutes) || 0;
  let ready = screened.kept.filter((recipe) => hasIngredients(recipe));
  if (maxMinutes) ready = ready.filter((recipe) => recipe.minutes && recipe.minutes <= maxMinutes);
  const ranked = ready
    .map((recipe) => ({ recipe, score: 0 }))
    .sort((a, b) => String(a.recipe.title).localeCompare(String(b.recipe.title)));
  const picked = pickSpread(ranked, 4).map((choice, index) => card(choice.recipe, index + 1, '', '', false, /unknown/i.test(screened.note)
    ? 'Ingredient names did not match the saved allergens. Cross-contact, shared equipment, and manufacturing are unknown.'
    : ''));
  const longest = picked.slice().sort((a, b) => (b.minutes || 0) - (a.minutes || 0))[0];
  const guestCount = Number.isFinite(guests) && guests > 0 ? Math.min(100, Math.round(guests)) : null;
  const note = [
    'The occasion name is yours. A place does not choose a tradition, and these dishes are recipes that list their ingredients.',
    'Servings stay as written. The menu is not resized.',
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
