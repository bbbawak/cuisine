import { recipeNeedsGear } from './cooking-intent.js';

const fold = (value) => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function pack(recipes, notice) {
  return {
    recipes,
    total: recipes.length,
    countries: [],
    country: null,
    dishes: [],
    unrecorded: [],
    suggestions: [],
    completions: [],
    related: [],
    relatedDishes: [],
    excluded: [],
    longer: [],
    ignored: [],
    focused: '',
    notice,
    inspiration: 'thanksgiving',
  };
}

function byId(recipes) {
  return new Map(recipes.map((recipe) => [recipe.id, recipe]));
}

// Stored Thanksgiving answers for searches that would otherwise look empty.
// A missing stored dish stays on the normal path, which can write a labeled draft.
export function thanksgivingInspiration(recipes, query) {
  const q = fold(query);
  if (!q) return null;
  const known = byId(recipes);
  const take = (ids) => ids.map((id) => known.get(id)).filter(Boolean);

  const turkeyBreast = /\bturkey\s+breast\b/.test(q);
  if (turkeyBreast) {
    const picks = take(['hol-roasted-turkey-breast', 'hol-bacon-wrapped-turkey-breast']);
    if (!picks.length) return null;
    const asked = q.match(/\b(?:for|feed|serves)\s+(one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2})\b/);
    const written = [...new Set(picks.map((recipe) => Number(recipe.servings)).filter((count) => count > 0))];
    const size = written.length ? `They are written for ${written.join(' or ')} servings.` : 'They keep the serving count written on the recipe.';
    const askedNote = asked ? ` This search asked for ${asked[1]}. Scale the amounts. The written times stay as written.` : '';
    return pack(picks, `These are the turkey breast recipes already written. ${size}${askedNote} The whole roast turkey is a different recipe and is not offered as a turkey breast.`);
  }

  const smallTurkey = /\bturkey\b/.test(q) && (/\b(small|smaller|little)\b/.test(q) || /\b(4|four)\b/.test(q));
  if (smallTurkey) {
    const picks = take(['hol-turkey-legs', 'hol-roasted-turkey-breast', 'hol-bacon-wrapped-turkey-breast']);
    if (!picks.length) return null;
    return pack(picks, 'These are the smaller turkey cuts already written. Turkey legs are written for 4. The whole roast turkey is written for about 12, so it is not offered as a turkey for four. Scale the amounts if your table is a different size. AI-assisted, not kitchen-tested.');
  }

  const noOvenSides = /\bsides?\b/.test(q) && /\boven\b/.test(q) && /\b(no|without)\b/.test(q);
  if (noOvenSides) {
    const picks = recipes.filter((recipe) => (recipe.tags || []).some((tag) => String(tag).toLowerCase() === 'occasion:thanksgiving') && !recipeNeedsGear(recipe, 'oven') && !/\b(turkey|ham|duck|goose|lamb|beef|pork|chicken|salmon|rib)\b/i.test(recipe.title)).slice(0, 8);
    if (!picks.length) return null;
    return pack(picks, 'These Thanksgiving sides do not ask for an oven in the written method. This is not every side, and these recipes are not kitchen-tested.');
  }

  const cameroonHoliday = /\bcameroon/.test(q) && /\b(holiday|thanksgiving|celebration|occasion|christmas|gathering)\b/.test(q);
  if (cameroonHoliday) {
    const preferred = take(['koki', 'eru', 'ndole']);
    const rest = recipes.filter((recipe) => /^cameroon/i.test(`${recipe.cuisine || ''} ${recipe.country || ''}`) && !preferred.some((item) => item.id === recipe.id));
    const picks = [...preferred, ...rest].slice(0, 6);
    if (!picks.length) return null;
    return pack(picks, 'These are Cameroon recipes already in Cuisine. Koki, Eru, and Ndole stay Cameroon dishes. A holiday table is not one menu, and this is not a claim about what every Cameroonian family cooks for Thanksgiving.');
  }
  return null;
}
