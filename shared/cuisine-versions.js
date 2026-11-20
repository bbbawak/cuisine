import { foldSearch } from './catalog-search.js';
import { countryOf } from './cuisine.js';
import { styleGap } from './dish-families.js';
import { cuisinePlace, dishRecords, matchCountry } from './world.js';

const FILLER = new Set(['recipe', 'recipes', 'dish', 'dishes', 'food', 'foods', 'cuisine', 'cuisines', 'meal', 'meals', 'something', 'some', 'with', 'and', 'the', 'a', 'an', 'for']);
const BANNED = /authentic|traditional|original|verified|national dish/i;
// Only dish kinds that commonly vary by country open the regional path. Fusion names like "pizza fries" do not.
const KIND = new Set(['soup', 'stew', 'sauce', 'curry', 'porridge', 'salad', 'rice', 'bread', 'cake', 'broth', 'gumbo']);

function wordsOf(value) {
  return foldSearch(value).split(' ').filter((word) => word && !FILLER.has(word));
}

function placeOf(value) {
  const text = String(value || '').trim();
  if (!text) return null;
  return cuisinePlace(text) || matchCountry(text) || matchCountry(countryOf(text)) || null;
}

// A named dish with no published recipe can be cooked in more than one country.
// A phrase that already matches published recipes, such as "tomato rice", stays a recipe search.
// Fusion snacks without a country-kind word ("pizza fries") stay a write-the-dish search, not regional.
export function cuisineListGap(query, recipes = []) {
  const words = wordsOf(query);
  if (words.length < 2 || words.length > 4) return false;
  if (!words.some((word) => KIND.has(word))) return false;
  if (matchCountry(query) || (words.length === 1 && cuisinePlace(words[0]))) return false;
  if (styleGap(query, recipes)) return false;
  const phrase = words.join(' ');
  const exact = dishRecords().find((dish) => foldSearch(dish.name) === phrase || (dish.aliases || []).some((alias) => foldSearch(alias) === phrase));
  if (exact && (exact.countries || []).length > 1) return false;
  // "miso ramen" is one bowl, not a list of countries. Write that bowl.
  const styled = dishRecords().find((dish) => {
    const name = wordsOf(dish.name);
    return name.length && name.every((word) => words.includes(word)) && words.some((word) => !name.includes(word));
  });
  if (styled) return false;
  const published = (recipes || []).filter((recipe) => recipe?.source !== 'generated' && recipe?.source !== 'historical');
  if (published.length >= 1) return false;
  // "Salmon Nigiri Sushi" is already that dish. "Okro Soup" has no extra word, so country versions can still be listed.
  const savedDish = (recipes || []).some((recipe) => {
    const title = wordsOf(recipe?.title);
    return words.every((word) => title.includes(word)) && title.some((word) => !words.includes(word));
  });
  return !savedDish;
}

// Keep only real countries, one card each. One country is not a list of versions.
export function acceptCuisineVersions(raw, query) {
  const asked = String(query || '').replace(/\s+/g, ' ').trim();
  const seen = new Set();
  const versions = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const place = placeOf(item?.cuisine || item?.place || item?.country);
    if (!place || seen.has(place.code)) continue;
    const name = String(item?.name || `${place.name} ${asked}`).replace(/\s+/g, ' ').trim();
    const summary = String(item?.summary || '').replace(/\s+/g, ' ').trim();
    if (!name || name.length > 60 || BANNED.test(name) || BANNED.test(summary)) continue;
    seen.add(place.code);
    versions.push({
      name,
      place: place.name,
      cuisine: place.name,
      summary: (summary || `One way this dish is cooked in ${place.name}.`).slice(0, 160),
    });
  }
  return versions.length >= 2 ? versions.slice(0, 6) : [];
}

export function withCuisineVersions(family, query, versions = [], recipes = []) {
  const accepted = acceptCuisineVersions(versions, query);
  if (!accepted.length) return family || null;
  const phrase = wordsOf(query).join(' ');
  const dish = String(query || '').replace(/\s+/g, ' ').trim();
  const members = accepted.map((version) => {
    const found = (recipes || []).filter((recipe) => {
      const title = foldSearch(recipe?.title);
      const samePlace = foldSearch(countryOf(recipe?.cuisine)) === foldSearch(version.place);
      const sameDish = phrase && phrase.split(' ').every((word) => title.split(' ').includes(word));
      return samePlace && (sameDish || title === phrase);
    });
    return {
      id: `cuisine-${foldSearch(version.place).replace(/ /g, '-')}`,
      name: version.name,
      summary: `${version.summary} AI-proposed version for ${version.place}. Not a verified national recipe.`,
      also: '',
      query: dish,
      country: version.place,
      place: version.place,
      recipeId: found[0]?.id || '',
      recipeCount: found.length,
      proposed: true,
    };
  });
  const base = family || { id: phrase.replace(/ /g, '-'), name: dish, cuisine: '', members: [] };
  return {
    ...base,
    summary: 'Each card is a country where this dish is cooked. Open one for that country’s recipe. These versions are AI-proposed, not verified national standards.',
    members: [...members, ...(base.members || []).filter((member) => !members.some((item) => foldSearch(item.place) && foldSearch(countryOf(member.country)) === foldSearch(item.place)))].slice(0, 36),
  };
}
