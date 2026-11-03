import { countryOf } from '../shared/cuisine.js';
export { countryOf, spreadCuisines } from '../shared/cuisine.js';
const FOODS = [
  {
    name: 'Egusi',
    query: 'egusi',
    note: 'Melon seeds are cooked in several West and Central African kitchens. The country on a card is where that recipe is cooked. It is not a claim about where the dish began.',
    names: ['egusi', 'egwusi', 'agushi', 'agushie', 'akatewa'],
    places: ['Nigeria', 'Cameroon', 'Ghana', 'Benin', 'Togo'],
    must: 'ground egusi seeds, agushie, or melon seeds, with an amount',
    ingredient: /egusi|agushi|agushie|akatewa|melon seed/i,
    title: /egusi|agushi|agushie|akatewa|melon seed/i,
    naming: 'Ghana uses Agushie or Akatewa. Cameroon uses egusi pudding or egusi soup. Benin uses melon seed sauce. Togo uses an egusi stew. Nigeria uses egusi soup. Do not borrow the name of a different stew, such as efo riro or abenkwan.',
  },
  {
    name: 'Jollof',
    query: 'jollof',
    note: 'Jollof is tomato rice cooked in several West African kitchens. The country on a card is where that recipe is cooked. It is not a claim about where the dish began.',
    names: ['jollof', 'jollof rice', 'djolof'],
    places: ['Nigeria', 'Ghana', 'Senegal', 'Gambia', 'Cameroon'],
    must: 'rice, tomato paste, and pepper, each with an amount',
    ingredient: /rice/i,
    also: /tomato|pepper/i,
    title: /jollof|djolof/i,
  },
  {
    name: 'Fufu',
    query: 'fufu',
    note: 'Fufu is a pounded staple with different flours and names across West and Central Africa and the Caribbean. The country on a card is where that recipe is cooked.',
    names: ['fufu', 'foufou', 'foo foo'],
    places: ['Ghana', 'Nigeria', 'Cameroon', 'Côte d\'Ivoire'],
    must: 'the starch used in that country, such as cassava, plantain, yam, or cocoyam, with an amount',
    ingredient: /cassava|plantain|yam|cocoyam|flour/i,
    title: /fufu|foufou/i,
  },
  {
    name: 'Groundnut soup',
    query: 'groundnut',
    note: 'Peanut soup is cooked in several West African kitchens, under names such as groundnut soup, maafe, and domoda. The country on a card is where that recipe is cooked.',
    names: ['groundnut soup', 'groundnut', 'peanut soup', 'maafe', 'domoda'],
    places: ['Ghana', 'Mali', 'Senegal', 'Gambia', 'Nigeria'],
    must: 'peanut butter or groundnuts, with an amount',
    ingredient: /peanut|groundnut/i,
    title: /groundnut|peanut|maafe|domoda/i,
  },
];


function namePattern(name) {
  return new RegExp(`(^|[^a-z0-9])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i');
}

export function sharedFood(q) {
  const text = String(q || '').toLowerCase();
  const compact = text.replace(/[^a-z0-9]+/g, '');
  return FOODS.find((food) => food.names.some((name) => {
    const key = name.toLowerCase().replace(/[^a-z0-9]+/g, '');
    return compact === key || namePattern(name).test(text);
  })) || null;
}

export function hasSharedIngredient(recipe, food) {
  if (!food?.ingredient) return true;
  const text = (recipe.ingredients || []).map((item) => item.name).join(' ');
  const titleOk = !food.title || food.title.test(recipe.title || '');
  return titleOk && food.ingredient.test(text) && (!food.also || food.also.test(text));
}

export function countryCount(recipes) {
  return new Set(recipes.map((recipe) => countryOf(recipe.cuisine)).filter(Boolean)).size;
}
