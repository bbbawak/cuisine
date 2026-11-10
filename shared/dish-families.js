import { countryOf } from './cuisine.js';
import { foldSearch } from './catalog-search.js';
import { cuisinePlace, dishRecords, matchCountry } from './world.js';

// Discovery cards come from stored dishes, their recorded kinds and countries, and the recipes
// in the current result. A shared word is not a claim that one dish is a type of another.

const FILLER = new Set(['recipe', 'recipes', 'dish', 'dishes', 'food', 'foods', 'cuisine', 'cuisines', 'meal', 'meals', 'something', 'some', 'with', 'and', 'the', 'a', 'an', 'for', 'how', 'make', 'cook', 'home']);

function wordsOf(value) {
  return foldSearch(value).split(' ').filter((word) => word && !FILLER.has(word));
}

function hasWord(text, word) {
  return new RegExp(`(?:^| )${word}(?: |$)`).test(text);
}

function covers(name, words) {
  const text = foldSearch(name);
  return words.length > 0 && words.every((word) => hasWord(text, word));
}

function storedDishes(extra = []) {
  const seen = new Map();
  for (const dish of [...dishRecords(), ...extra]) {
    if (!dish?.name) continue;
    const key = foldSearch(dish.name);
    const current = seen.get(key);
    if (!current || (!current.recipeId && dish.recipeId)) seen.set(key, dish);
  }
  return [...seen.values()];
}

function card(dish, recipes) {
  const found = (recipes || []).filter((recipe) => covers(recipe?.title, wordsOf(dish.name)) || (dish.recipeId && recipe?.id === dish.recipeId));
  return {
    id: dish.id || foldSearch(dish.name).replace(/ /g, '-'),
    name: dish.name,
    native: '',
    summary: [dish.kinds?.length ? dish.kinds.slice(0, 2).join(' · ') : '', (dish.countries || []).slice(0, 3).join(', ')].filter(Boolean).join(' · ') || 'Stored dish',
    also: '',
    query: dish.name,
    country: (dish.countries || [])[0] || '',
    recipeId: dish.recipeId || found[0]?.id || '',
    recipeCount: found.length || (dish.recipeId ? 1 : 0),
  };
}

export function presentFamily(query, recipes = [], dishes = []) {
  const list = Array.isArray(recipes) ? recipes : [];
  const words = wordsOf(query);
  if (!words.length) return null;
  const phrase = words.join(' ');
  const all = storedDishes(dishes);
  const exact = all.find((dish) => foldSearch(dish.name) === phrase || (dish.aliases || []).some((alias) => foldSearch(alias) === phrase));
  const members = [];
  const seen = new Set();
  let storedNames = 0;
  const add = (item, stored = false) => {
    const key = foldSearch(item.name);
    if (!key || key === phrase || seen.has(key)) return;
    seen.add(key);
    if (stored) storedNames += 1;
    members.push(item);
  };
  if (exact && (exact.countries || []).length > 1) {
    for (const country of exact.countries) {
      const titled = list.filter((recipe) => foldSearch(countryOf(recipe?.cuisine)) === foldSearch(country) && covers(recipe?.title, wordsOf(exact.name)));
      add({ id: `${exact.id || 'dish'}-${foldSearch(country)}`, name: `${country} ${exact.name}`, summary: `${country} is recorded on this dish. The country is not one recipe.`, query: `${country} ${exact.name}`, country, recipeId: titled[0]?.id || '', recipeCount: titled.length }, true);
    }
    for (const name of exact.related || []) {
      const linked = all.find((dish) => foldSearch(dish.name) === foldSearch(name));
      if (!linked) continue;
      const item = card(linked, list);
      add({ ...item, summary: 'Recorded as related. This is not a subtype.' }, true);
    }
  }
  for (const dish of all) {
    const kindHit = (dish.kinds || []).some((kind) => words.every((word) => hasWord(foldSearch(kind), word)));
    const nameHit = covers(dish.name, words) || (dish.aliases || []).some((alias) => covers(alias, words));
    if (kindHit || nameHit) {
      const item = card(dish, list);
      if (!kindHit) item.summary = 'Stored record. The name includes this word.';
      add(item, true);
    }
  }
  for (const recipe of list) {
    if (!covers(recipe?.title, words)) continue;
    add({ id: recipe.id || foldSearch(recipe.title), name: recipe.title, summary: [recipe.cuisine, recipe.difficulty].filter(Boolean).join(' · ') || 'Recipe', query: recipe.title, recipeId: recipe.id || '', recipeCount: 1 });
  }
  if (storedNames < 1 || members.length < 2) return null;
  const place = [...new Set(members.map((item) => item.country).filter(Boolean))];
  return {
    id: phrase.replace(/ /g, '-'),
    name: String(query || '').trim(),
    cuisine: place.length === 1 ? place[0] : '',
    summary: 'Stored dishes and recipes whose names include this word. A shared word does not make one dish a type of another.',
    members: members.sort((a, b) => b.recipeCount - a.recipeCount || a.name.localeCompare(b.name)).slice(0, 36),
  };
}

// A one-word food with no recorded styles still needs a proposal. A country, a multi-country dish,
// a kind that already groups dishes, or a specific recipe title does not.
export function styleGap(query, recipes = []) {
  const words = wordsOf(query);
  if (words.length !== 1) return false;
  const phrase = words[0];
  if (matchCountry(query) || cuisinePlace(phrase)) return false;
  const records = dishRecords();
  const exact = records.find((dish) => foldSearch(dish.name) === phrase || (dish.aliases || []).some((alias) => foldSearch(alias) === phrase));
  // A broad food such as sushi has a record, and it still has styles that nobody has listed.
  if (exact && !exact.broad) return false;
  const grouped = records.filter((dish) => foldSearch(dish.name) !== phrase && (dish.kinds || []).some((kind) => hasWord(foldSearch(kind), phrase)));
  if (grouped.length >= 3) return false;
  if ((recipes || []).some((recipe) => foldSearch(recipe?.title) === phrase)) return false;
  const mentioned = (recipes || []).some((recipe) => foldSearch(`${recipe?.title || ''} ${(recipe?.aliases || []).join(' ')}`).split(' ').includes(phrase));
  const recorded = records.some((dish) => foldSearch(dish.name).split(' ').includes(phrase) || (dish.aliases || []).some((alias) => foldSearch(alias).split(' ').includes(phrase)) || (dish.kinds || []).some((kind) => hasWord(foldSearch(kind), phrase)));
  return mentioned || recorded;
}

export function withProposedStyles(family, query, proposals = [], recipes = []) {
  const phrase = wordsOf(query).join(' ');
  const styles = [];
  const seen = new Set((family?.members || []).map((member) => foldSearch(member.name)));
  for (const style of proposals || []) {
    const name = String(style?.name || '').replace(/\s+/g, ' ').trim();
    const key = foldSearch(name);
    if (!name || !key || key === phrase || seen.has(key) || name.length > 40) continue;
    seen.add(key);
    const found = (recipes || []).filter((recipe) => covers(recipe?.title, wordsOf(name)));
    styles.push({
      id: `proposed-${key.replace(/ /g, '-')}`,
      name,
      summary: `${String(style.summary || 'A form of this food.').replace(/\s+/g, ' ').trim()} AI-proposed. Not a verified catalog record.`,
      also: '',
      query: name,
      country: String(style.cuisine || '').trim(),
      recipeId: found[0]?.id || '',
      recipeCount: found.length,
      proposed: true,
    });
  }
  if (!styles.length) return family || null;
  const base = family || { id: phrase.replace(/ /g, '-'), name: String(query || '').trim(), cuisine: '', members: [] };
  return {
    ...base,
    summary: 'The assistant proposed these styles. Each one is labeled AI-proposed and is not a verified catalog record. A stored name that includes the word is listed after them.',
    members: [...styles, ...(base.members || [])].slice(0, 36),
  };
}

export function matchFamily(query) {
  return presentFamily(query) ? { id: foldSearch(query) } : null;
}

export function familySuggestions(query) {
  const asked = foldSearch(query);
  if (asked.length < 2) return [];
  return dishRecords().filter((dish) => foldSearch(dish.name).startsWith(asked) || (dish.aliases || []).some((alias) => foldSearch(alias).startsWith(asked))).slice(0, 8).map((dish) => ({
    kind: 'dish', id: `dish:${dish.id}`, dishId: dish.id, name: dish.name, countries: dish.countries || [], countryCodes: dish.countryCodes || [], aliases: dish.aliases || [], image: dish.image || '', imageCredit: dish.imageCredit || '',
    recipeId: dish.recipeId || '', recipeCount: dish.recipeId ? 1 : 0, minutes: null, recipeSource: dish.recipeId ? 'Cuisine kitchen' : '', ingredients: [], servings: null,
  }));
}

export function recipesForMember(member, recipes = []) {
  return (recipes || []).filter((recipe) => covers(recipe?.title, wordsOf(member?.query || member?.name)));
}
