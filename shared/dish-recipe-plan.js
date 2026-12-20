import { nearSpelling } from './catalog-search.js';
import { requestedVersionMiss } from './dish-version.js';
import { sameDish } from './recipe-pipeline.js';
import { cuisinePlace, matchCountry } from './world.js';

const FILLER = new Set(['the', 'and', 'with', 'for', 'from', 'style', 'recipe', 'recipes', 'food', 'dish']);

const fold = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Words the cook added on top of the dish name. "miso ramen" asks for miso. "ramen" does not.
export function askedWords(query, dishName) {
  const dishWords = fold(dishName).split(' ').filter(Boolean);
  const dish = new Set(dishWords);
  return fold(query).split(' ').filter((word) => word.length >= 3 && !dish.has(word) && !dishWords.some((part) => nearSpelling(word, part)) && !FILLER.has(word) && !matchCountry(word) && !cuisinePlace(word));
}

function titleOf(recipe) {
  return fold(recipe?.title || recipe?.name || '');
}

function cooksThisDish(recipe, dishName) {
  return sameDish(recipe?.title || recipe?.name || '', dishName) || titleOf(recipe).includes(fold(dishName));
}

// Show a stored recipe only when its title keeps every word the cook added.
// A shoyu bowl is not a miso bowl. Other versions stay visible and are labeled as other versions.
export function dishRecipePlan({ dishName, recipes = [], query = '' } = {}) {
  const name = String(dishName || '').trim();
  const asked = String(query || '').trim();
  const extra = asked ? askedWords(asked, name) : [];
  const related = (recipes || []).filter((recipe) => recipe?.id && cooksThisDish(recipe, name));
  const askedName = asked || name;
  const matches = related.filter((recipe) => extra.every((word) => titleOf(recipe).includes(word)) && !requestedVersionMiss(askedName, recipe));
  const others = related.filter((recipe) => !matches.includes(recipe));
  if (matches.length) return { action: 'show', matches, others, prepare: '' };
  const prepare = extra.length ? asked : name;
  if (!prepare) return { action: 'show', matches: [], others, prepare: '' };
  return { action: 'prepare', matches: [], others, prepare };
}
