// Regional versions of one dish. Pure functions, shared by the API and the tests.
// A version is a country where a retrieved page describes this dish. A stored recipe is linked to it only when its
// cuisine is that country. Nothing here invents a country, a source or a recipe.

import { foldSearch, sameFoodGroup } from './catalog-search.js';
import { cuisinePlace, cuisineNamesFor } from './world.js';

const FILLER = new Set(['recipe', 'recipes', 'dish', 'dishes', 'food', 'foods', 'cuisine', 'cuisines', 'meal', 'meals', 'something', 'some', 'with', 'and', 'the', 'a', 'an', 'for', 'from', 'in', 'of', 'style', 'version', 'versions', 'how', 'to', 'make', 'cook', 'best', 'easy']);
// Words that name the kind of dish, not the dish. "okro soup" is distinguished by okro.
const KIND = new Set(['soup', 'stew', 'sauce', 'curry', 'dish', 'porridge', 'salad', 'rice', 'bread', 'cake']);
const BANNED = /authentic|traditional|original|verified|national dish|the real|best/i;

const stem = (word) => (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word);
const title = (value) => String(value || '').replace(/(^|[\s/-])\S/g, (letter) => letter.toUpperCase());

export function adjectiveFor(place) {
  const named = cuisineNamesFor(place?.code || '')[0];
  return named ? title(named) : '';
}

// "Cameroonian okro soup" → { place: Cameroon, words: [okro, soup], key: okra-soup, name: "Okro / Okra Soup" }
// Every word has to be part of the country's own name or demonym ("south african", "congolese").
function namesPlace(words, place) {
  const known = placeNames(place).flatMap((name) => name.split(' '));
  return words.every((word) => known.some((name) => name === word || (word.length >= 5 && name.length >= 5 && word.slice(0, 5) === name.slice(0, 5))));
}

export function regionalQuery(query) {
  const tokens = foldSearch(query).split(' ').filter(Boolean);
  let place = null;
  const words = [];
  for (let index = 0; index < tokens.length; index += 1) {
    // Two-word places ("south africa", "ivory coast") count only when the pair is a whole country name. The lookup
    // alone is lenient and would take "cameroonian okro" or "soup cameroon" as a place.
    const joined = index + 1 < tokens.length ? `${tokens[index]} ${tokens[index + 1]}` : '';
    const found = joined ? cuisinePlace(joined) : null;
    const pair = found && namesPlace(joined.split(' '), found) ? found : null;
    if (pair) { place = place || pair; index += 1; continue; }
    const lone = tokens.length > 1 ? cuisinePlace(tokens[index]) : null;
    const single = lone && namesPlace([tokens[index]], lone) ? lone : null;
    if (single) { place = place || single; continue; }
    if (FILLER.has(tokens[index])) continue;
    words.push(stem(tokens[index]));
  }
  if (!words.length) return null;
  const groups = words.map((word) => sameFoodGroup(word));
  const key = groups.map((group) => group[0]).join('-');
  const name = words.map((word, index) => {
    const group = groups[index];
    return group.length > 1 ? [word, ...group.filter((item) => item !== word)].map(title).join(' / ') : title(word);
  }).join(' ');
  const core = words.filter((word) => !KIND.has(word));
  return { key, name, words, place, base: words.map(title).join(' '), core: (core.length ? core : words).map((word) => sameFoodGroup(word)) };
}

const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function placeNames(place) {
  const names = [place?.name, ...cuisineNamesFor(place?.code || '')].filter(Boolean).map((name) => foldSearch(name)).filter(Boolean);
  return [...new Set(names)];
}

// Positions where the page names the dish: every core word (or its other spelling) within 80 characters.
export function dishMentions(text, rq) {
  const folded = foldSearch(text);
  if (!folded || !rq?.core?.length) return { folded, spots: [] };
  const first = new RegExp(`\\b(?:${rq.core[0].map(escape).join('|')})s?\\b`, 'g');
  const spots = [];
  let hit;
  while ((hit = first.exec(folded)) && spots.length < 400) {
    const near = folded.slice(Math.max(0, hit.index - 80), hit.index + 80);
    const rest = rq.core.slice(1).every((group) => new RegExp(`\\b(?:${group.map(escape).join('|')})s?\\b`).test(near));
    // "okro" alone is an ingredient. A mention counts when the kind of dish is near it too: soup, stew or sauce.
    const kind = rq.words.some((word) => KIND.has(word)) ? /\b(soup|stew|sauce|soups|stews|sauces|broth|gumbo|soupe|sopa)\b/.test(near) : true;
    if (rest && kind) spots.push(hit.index);
  }
  return { folded, spots };
}

// The page ties the dish to this place when the country or its adjective stands within 500 characters of a mention.
export function placeNearDish(text, rq, place) {
  const { folded, spots } = dishMentions(text, rq);
  if (!spots.length) return { dish: false, place: false };
  const names = placeNames(place);
  const found = spots.some((spot) => {
    const near = folded.slice(Math.max(0, spot - 500), spot + 500);
    return names.some((name) => new RegExp(`\\b${escape(name)}\\b`).test(near));
  });
  return { dish: true, place: found };
}

export function versionTitle(base, place, localName = '') {
  const adjective = adjectiveFor(place) || `${place?.name || ''}`;
  const plain = `${adjective}-style ${base}`.trim();
  return localName && foldSearch(localName) !== foldSearch(base) ? `${plain}` : plain;
}

export function cleanSummary(value, fallback) {
  const text = String(value || '').replace(/https?:\/\/\S+/g, '').replace(/[`*_#>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!text || text.length < 20 || BANNED.test(text)) return fallback;
  return text;
}

export function cleanName(value) {
  const text = String(value || '').replace(/https?:\/\/\S+/g, '').replace(/[`*_#>]/g, '').replace(/\s+/g, ' ').trim();
  return text.length >= 3 && text.length <= 60 && !BANNED.test(text) ? text : '';
}

// How many of a recipe's main ingredients the retrieved page also names. Salt, water and oil do not count.
const PANTRY = /\b(salt|water|oil|pepper|sugar)\b/;
export function preparationMatch(recipe, foods = []) {
  const known = new Set((foods || []).map((food) => foldSearch(food)));
  const main = [...new Set((recipe?.ingredients || []).filter((row) => !row?.optional).map((row) => foldSearch(row?.name)).filter((name) => name && !PANTRY.test(name)))];
  if (!main.length || !known.size) return { checked: false, matched: 0, total: main.length };
  const wordsOf = (name) => name.split(' ').map(stem).filter((word) => word.length >= 4);
  const matched = main.filter((name) => wordsOf(name).some((word) => known.has(word) || [...known].some((food) => food === word || food.endsWith(` ${word}`)))).length;
  return { checked: true, matched, total: main.length, close: matched / main.length >= 0.5 };
}

const dishMatchesRecipe = (rq, recipe) => {
  const titleWords = foldSearch(`${recipe?.dish || ''} ${recipe?.title || ''}`).split(' ').map(stem);
  return rq.core.every((group) => group.some((word) => titleWords.includes(word)));
};

export function recipePlace(recipe) {
  return cuisinePlace(recipe?.cuisine) || null;
}

// The card list for one search. Stored recipes come first and are always shown.
// `doc` holds the sourced versions found by web search. `recipes` are stored recipes for this dish, already filtered.
export function regionalView({ query, doc, recipes = [], allRecipes = recipes, place = null, filtered = false, discovery = { state: 'idle' } }) {
  const rq = regionalQuery(query);
  if (!rq) return null;
  const sourced = doc?.versions || {};
  const cards = new Map();
  const add = (code, card) => { if (!cards.has(code)) cards.set(code, card); };
  for (const recipe of recipes) {
    if (!dishMatchesRecipe(rq, recipe)) continue;
    const where = recipePlace(recipe);
    const key = where?.code || `recipe:${recipe.id}`;
    const version = where ? sourced[where.code] : null;
    add(key, {
      id: `${rq.key}-${(where?.code || recipe.id).toLowerCase()}`,
      state: version ? 'recipe-sourced' : 'recipe-unchecked',
      title: version ? versionTitle(rq.base, where) : (where ? `${recipe.title} (filed under ${where.name})` : recipe.title),
      place: where?.name || '',
      code: where?.code || '',
      summary: version ? cleanSummary(version.summary, `One way ${rq.base.toLowerCase()} is cooked in ${where.name}.`) : (where ? `A stored recipe filed under ${where.name}. Its regional label has not been checked against a source.` : 'A stored recipe for this dish.'),
      recipeId: recipe.id,
      minutes: Number(recipe.minutes) > 0 && recipe.timeSource !== 'unwritten' ? Number(recipe.minutes) : 0,
      image: recipe.image || '',
      imageLabel: recipe.imageLabel || '',
      imageSource: recipe.imageSource || '',
      sources: version ? slimSources(version.sources) : [],
      localNames: version?.localNames || [],
      aiAssisted: recipe.aiAssisted !== false && recipe.source === 'generated',
    });
  }
  const unwritten = [];
  let heldBack = 0;
  for (const [code, version] of Object.entries(sourced)) {
    if (cards.has(code)) continue;
    const where = cuisinePlace(version.place) || { name: version.place, code };
    if (place && place.code !== code) continue;
    const base = {
      id: `${rq.key}-${code.toLowerCase()}`,
      state: 'sourced',
      title: versionTitle(rq.base, where),
      place: where.name,
      code,
      summary: cleanSummary(version.summary, `One way ${rq.base.toLowerCase()} is cooked in ${where.name}.`),
      recipeId: '',
      minutes: 0,
      image: '',
      imageLabel: '',
      imageSource: '',
      sources: slimSources(version.sources),
      localNames: version.localNames || [],
      aiAssisted: false,
    };
    // A card with no stored recipe has nothing to check against a filter, so it is held back and counted when any is on.
    if (filtered) heldBack += 1; else unwritten.push(base);
  }
  const all = [...cards.values(), ...unwritten];
  const visible = place ? all.filter((card) => !card.code || card.code === place.code) : all;
  return {
    family: { key: rq.key, name: doc?.name || rq.name, base: rq.base },
    versions: visible,
    heldBack,
    discovery,
    place: place ? { code: place.code, name: place.name } : null,
    storedCount: allRecipes.filter((recipe) => dishMatchesRecipe(rq, recipe)).length,
  };
}

export function slimSources(sources = []) {
  return (sources || []).slice(0, 3).map((source) => ({ url: source.url, title: String(source.title || '').slice(0, 120), publisher: source.publisher || '', retrievedAt: source.retrievedAt || '' }));
}

// A recipe written from a version has a longer title ("Gabon-Style Cassava Leaf Stew with Smoked Fish"). It belongs to the
// stored family whose words all appear in its dish name, and the longest family wins.
export function familyDoc(rq, docs) {
  const exact = docs?.get?.(rq.key);
  if (exact || !docs?.entries) return exact || null;
  const have = new Set(rq.key.split('-'));
  let best = null;
  for (const [key, doc] of docs.entries()) {
    const parts = String(key).split('-');
    if (parts.length >= 2 && parts.every((part) => have.has(part)) && (!best || parts.length > best.length)) best = { length: parts.length, doc };
  }
  return best?.doc || null;
}

// Serve-time label for one stored recipe: supported when a retrieved page ties this dish to this place.
export function regionalLabel(recipe, docs) {
  if (!recipe || typeof recipe !== 'object') return recipe;
  const where = recipePlace(recipe);
  if (!where || (recipe.source !== 'generated' && !recipe.aiAssisted)) return recipe;
  const rq = regionalQuery(recipe.dish || recipe.title);
  if (!rq || !dishMatchesRecipe(rq, recipe)) return recipe;
  const version = familyDoc(rq, docs)?.versions?.[where.code];
  if (!version) {
    if (recipe.validation?.scores?.culture === 'unchecked' || recipe.validation?.evidence === 'none' || !recipe.originSources?.length) {
      return { ...recipe, regional: { state: 'unsupported', place: where.name, note: `This recipe is filed under ${where.name}, but no retrieved source supports that attribution yet. It is flagged for review and is not evidence that the dish is cooked there.` } };
    }
    return recipe;
  }
  const preparation = preparationMatch(recipe, version.sources.flatMap((source) => source.foods || []));
  const sources = slimSources(version.sources);
  const storedTitle = recipe.title;
  const named = foldSearch(storedTitle).includes(foldSearch(adjectiveFor(where))) || foldSearch(storedTitle).includes(foldSearch(where.name));
  return {
    ...recipe,
    title: named ? storedTitle : versionTitle(recipe.title, where),
    storedTitle,
    originSources: [...new Set([...(recipe.originSources || []), ...sources.map((source) => source.url)])],
    regional: {
      state: preparation.checked && preparation.close === false ? 'attribution-supported-adapted' : 'attribution-supported',
      place: where.name,
      sources,
      preparation,
      note: preparation.checked && preparation.close === false
        ? `A retrieved page describes this dish in ${where.name}. This recipe names only ${preparation.matched} of its ${preparation.total} main ingredients that page mentions, so treat it as an adaptation.`
        : `A retrieved page describes this dish in ${where.name}.${preparation.checked ? ` The page also names ${preparation.matched} of this recipe's ${preparation.total} main ingredients.` : ''} This recipe is AI-assisted and was not kitchen-tested or chef-verified.`,
    },
    validation: recipe.validation ? { ...recipe.validation, scores: { ...recipe.validation.scores, culture: 'source-supported', evidence: 'web-source' } } : recipe.validation,
  };
}
