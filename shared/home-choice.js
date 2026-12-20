// Home chooses a meal from the clock, then mixes cuisines. The household kitchens stay separate from meals to try.
import { isMealSide } from './catalog-search.js';
import { regionOf } from './food-atlas.js';
import { cuisinePlace } from './world.js';

export const DEFAULT_KITCHENS = ['American', 'Cameroon', 'Caribbean'];

const GENERIC_CUISINE = /^(?:other|global|international|world|fusion)$/;
const CARIBBEAN_LABEL = /\b(?:caribbean|jamaican|haitian|trinidad(?:ian)?|tobagonian|dominican|cuban|puerto rican|barbadian|bahamian|grenadian|antiguan|kittitian|vincentian|lucian|martinican|guadeloupean)\b/;

export function kitchensFor(saved = []) {
  const names = [];
  const seen = new Set();
  const add = (name) => {
    const clean = String(name || '').trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key) || names.length >= 5) return;
    seen.add(key);
    names.push(clean);
  };
  add('American');
  for (const name of saved || []) add(name);
  for (const name of DEFAULT_KITCHENS) add(name);
  return names;
}

export function cuisineKey(value) {
  return String(value || '').trim().toLowerCase();
}

// The calendar day where the cook is. A refresh the same day keeps the same plates. The next day moves them.
export function homeDay(now = new Date()) {
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
}

function turn(list, day) {
  if (!list || list.length < 2) return list || [];
  const index = ((Number(day) || 0) % list.length + list.length) % list.length;
  return index ? list.slice(index).concat(list.slice(0, index)) : [...list];
}

function placesOf(recipe) {
  const values = typeof recipe === 'object' && recipe
    ? [recipe.cuisine, recipe.country, ...(recipe.countries || []), ...(recipe.regions || [])]
    : [recipe];
  return values.map((value) => cuisinePlace(value)).filter(Boolean);
}

// "Cameroonian" is the Cameroon kitchen. A Louisiana dish is still the American kitchen.
export function belongsToKitchen(recipe, kitchen) {
  const label = cuisineKey(typeof recipe === 'object' ? recipe?.cuisine : recipe);
  const home = cuisineKey(kitchen);
  if (!home) return false;
  if (label === home || (label.startsWith(home) && /^(?:n|ian|ese|an|i)$/.test(label.slice(home.length)))) return true;
  const kitchenPlace = cuisinePlace(kitchen);
  const places = placesOf(recipe);
  if (kitchenPlace && places.some((place) => place.code === kitchenPlace.code)) return true;
  if (home === 'caribbean') {
    const words = [label, cuisineKey(recipe?.country), ...(recipe?.regions || []).map(cuisineKey)].join(' ');
    if (CARIBBEAN_LABEL.test(words) || places.some((place) => regionOf(place.code) === 'Caribbean')) return true;
  }
  return false;
}

// The named kitchen comes first. Other plates from the same country follow. Sides and sweets stay off this row.
export function rankKitchenDishes(recipes, kitchen) {
  const named = (recipe) => {
    const label = cuisineKey(recipe?.cuisine);
    const home = cuisineKey(kitchen);
    return label === home || (label.startsWith(home) && /^(?:n|ian|ese|an|i)$/.test(label.slice(home.length)));
  };
  return [...(recipes || [])]
    .filter((recipe) => recipe?.id && recipe.image && !isMealSide(recipe))
    .sort((a, b) => Number(named(b)) - Number(named(a)) || (Number(a.minutes) || 999) - (Number(b.minutes) || 999));
}

// One dish from each cuisine first, saved kitchens ahead of the rest, pantry-ready dishes ahead of the rest of their cuisine.
/**
 * @template {{id: string, cuisine?: string, image?: string, minutes?: number}} T
 * @param {T[]} recipes
 * @param {{preferred?: string[], readyIds?: string[], day?: number}} [options]
 * @returns {T[]}
 */
export function rankMealDishes(recipes, { preferred = [], readyIds = [], day = 0 } = {}) {
  const ready = new Set(readyIds);
  const homes = preferred || [];
  const hit = (key) => homes.some((name) => cuisineKey(name) === key || belongsToKitchen({ cuisine: key }, name));
  const groups = new Map();
  for (const recipe of recipes || []) {
    if (!recipe?.id || !recipe.image) continue;
    const key = cuisineKey(recipe.cuisine || 'other');
    const list = groups.get(key) || [];
    list.push(recipe);
    groups.set(key, list);
  }
  for (const [key, list] of groups) {
    list.sort((a, b) => Number(ready.has(b.id)) - Number(ready.has(a.id)) || Number(Boolean(b.image)) - Number(Boolean(a.image)) || (Number(a.minutes) || 999) - (Number(b.minutes) || 999));
    const pinned = list.filter((recipe) => ready.has(recipe.id));
    const rest = turn(list.filter((recipe) => !ready.has(recipe.id)), day);
    groups.set(key, [...pinned, ...rest]);
  }
  const ordered = [...groups.entries()].sort((a, b) => Number(hit(b[0])) - Number(hit(a[0])));
  const homesFirst = ordered.filter(([key]) => hit(key));
  const visiting = turn(ordered.filter(([key]) => !hit(key)), day);
  const lined = [...homesFirst, ...visiting];
  return [...lined.map(([, list]) => list[0]), ...lined.flatMap(([, list]) => list.slice(1))];
}

// Discovery stays outside the household kitchens, one pictured dish per cuisine.
export function discoverDishes(recipes, kitchens, limit = 8, day = 0) {
  const seen = new Set();
  const eligible = [];
  for (const recipe of recipes || []) {
    const key = cuisineKey(recipe.cuisine);
    if (!recipe?.id || !recipe.image || !key || GENERIC_CUISINE.test(key) || seen.has(key)) continue;
    if (isMealSide(recipe) || (kitchens || []).some((kitchen) => belongsToKitchen(recipe, kitchen))) continue;
    seen.add(key);
    eligible.push(recipe);
  }
  return turn(eligible, day).slice(0, limit);
}

// A few cookable breakfasts per country. Extra plates in that country wait for the next day.
export function breakfastCountries(recipes, { day = 0, limit = 3, preferred = DEFAULT_KITCHENS } = {}) {
  const groups = new Map();
  for (const recipe of recipes || []) {
    if (!recipe?.id || !(recipe.ingredients || []).length || !(recipe.steps || []).length) continue;
    if (isMealSide(recipe, 'breakfast') && !/^bf-/.test(recipe.id)) continue;
    const country = String(recipe.country || (recipe.countries || [])[0] || '').trim();
    const place = country ? cuisinePlace(country) : cuisinePlace(recipe.cuisine);
    const name = place?.name || String(recipe.cuisine || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const group = groups.get(key) || { name, code: place?.code || '', kind: place ? 'country' : 'tradition', recipes: [] };
    if (!group.recipes.some((item) => item.id === recipe.id)) group.recipes.push(recipe);
    groups.set(key, group);
  }
  const rank = (name) => {
    const key = name.toLowerCase();
    const index = (preferred || []).findIndex((item) => {
      const home = cuisinePlace(item);
      return key === cuisineKey(item) || key === String(home?.name || '').toLowerCase();
    });
    return index === -1 ? 99 : index;
  };
  const ready = [...groups.values()].map((group) => {
    const plates = [...group.recipes].sort((a, b) => (Number(a.minutes) || 999) - (Number(b.minutes) || 999));
    // A home row shows plates that have a picture. Recipes still waiting for one stay in See all.
    const pictured = plates.filter(recipe => recipe.image);
    if (!pictured.length || limit < 1) return null;
    const illustrated = pictured.filter(recipe => recipe.id.startsWith('bf-'));
    const lead = turn(illustrated.length ? illustrated : pictured, day)[0];
    const shown = [lead, ...turn(pictured.filter(recipe => recipe.id !== lead.id), day).slice(0, limit - 1)];
    return { ...group, total: plates.length, shown };
  }).filter(Boolean);
  const homes = ready.filter((group) => rank(group.name) < 99).sort((a, b) => rank(a.name) - rank(b.name));
  const visiting = turn(ready.filter((group) => rank(group.name) === 99), day);
  return [...homes, ...visiting];
}

export function mealRowsForHour(hour) {
  const clock = hour >= 4 && hour < 11 ? 'breakfast' : hour >= 11 && hour < 14 ? 'lunch' : 'dinner';
  const breakfast = { meal: 'breakfast', title: 'Breakfast', note: 'A few plates from each country. The rest of that country rotates tomorrow. See all opens that country’s breakfasts.' };
  if (clock === 'lunch') return [breakfast, { meal: 'lunch', title: 'Lunch', note: 'A midday plate, about 45 minutes. See all opens more lunches.' }];
  if (clock === 'dinner') return [breakfast, { meal: 'dinner', title: 'Dinner', note: 'A plate for tonight, about 45 minutes. See all opens more dinners.' }];
  return [breakfast, { meal: 'lunch', title: 'Lunch', note: 'A midday plate for later today. See all opens more lunches.' }];
}
