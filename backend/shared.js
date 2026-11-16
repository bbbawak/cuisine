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
    must: 'rice, tomato paste, pepper, and stock, each with an amount. Name the stock. Water does not replace stock. Tomato does not count as tomato paste.',
    ingredient: /rice/i,
    also: /tomato paste|tomato pur[eé]e/i,
    stock: /pepper/i,
    broth: /stock|broth/i,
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
    name: 'Sushi',
    query: 'sushi',
    note: 'Sushi is vinegared rice with a topping. A missing catalog card does not turn it into another dish.',
    names: ['sushi'],
    places: ['Japan'],
    must: 'rice and rice vinegar, each with an amount. Title salmon nigiri as Salmon Nigiri Sushi. Raw fish needs a supplier confirmation, not a sushi-grade claim, and a warning that pregnant people, children, older adults, and immunocompromised people should not eat it. Do not replace sushi with suya or a stew.',
    ingredient: /rice/i,
    also: /rice vinegar|sushi vinegar|seasoned rice vinegar/i,
    title: /sushi/i,
  },
  {
    name: 'Groundnut soup',
    query: 'groundnut',
    note: 'Peanut soup is cooked in several West African kitchens, under names such as groundnut soup and maafe. Domoda is a different Gambian groundnut stew. The country on a card is where that recipe is cooked.',
    names: ['groundnut soup', 'groundnut', 'peanut soup', 'maafe'],
    places: ['Ghana', 'Nigeria', 'Cameroon', 'Senegal', 'Mali', 'Gambia', 'Guinea', 'Guinea-Bissau', 'Sierra Leone', 'Liberia', "Côte d'Ivoire", 'Burkina Faso', 'Benin', 'Togo'],
    must: 'peanut butter or groundnuts, with an amount',
    ingredient: /peanut|groundnut/i,
    title: /groundnut|peanut|maafe/i,
  },
  {
    name: 'Mbongo Tchobi',
    query: 'mbongo',
    note: 'The stored Cuisine recipe is a Cameroonian black fish stew. Its description calls it a Bassa stew. The fish can vary. This record does not add a history or a citation.',
    names: ['mbongo tchobi', 'mbongo', 'bongo tchobi'],
    places: ['Cameroon'],
    must: 'mbongo spice, with an amount, and a fish',
    ingredient: /mbongo/i,
    also: /fish|catfish/i,
    title: /mbongo|bongo tchobi/i,
  },
  {
    name: 'Eru',
    query: 'eru',
    note: 'The published Eru recipe is one Southwest Cameroon home method. It uses eru and waterleaf. This record does not call that dish Okok.',
    names: ['eru'],
    places: ['Cameroon'],
    must: 'eru leaves and waterleaf, each with an amount',
    ingredient: /eru/i,
    also: /waterleaf/i,
    title: /eru/i,
  },
  {
    name: 'Ndole',
    query: 'ndole',
    note: 'The stored Cuisine recipe cooks bitterleaf with groundnuts. Spinach is a different green.',
    names: ['ndole', 'ndolé'],
    places: ['Cameroon'],
    must: 'bitterleaf and peanut butter or groundnuts, each with an amount. Spinach does not replace bitterleaf.',
    ingredient: /bitterleaf|bitter leaf|ndol[eé]/i,
    also: /peanut|groundnut/i,
    title: /ndol[eé]/i,
  },
  {
    name: 'Koki',
    query: 'koki',
    note: 'The stored Cuisine recipe is steamed black-eyed pea batter with palm oil.',
    names: ['koki'],
    places: ['Cameroon'],
    must: 'black-eyed peas and palm oil, each with an amount',
    ingredient: /black-eyed|black eyed/i,
    also: /palm oil/i,
    title: /koki/i,
  },
  {
    name: 'Waakye',
    query: 'waakye',
    note: 'The stored Cuisine recipe cooks rice and beans together.',
    names: ['waakye'],
    places: ['Ghana'],
    must: 'rice and beans, each with an amount',
    ingredient: /rice/i,
    also: /bean/i,
    title: /waakye/i,
  },
  {
    name: 'Poulet Moambe',
    query: 'moambe',
    note: 'The stored Cuisine recipe is chicken in palm-nut sauce.',
    names: ['poulet moambe', 'moambe'],
    places: ['Congo'],
    must: 'palm nut sauce, with an amount',
    ingredient: /palm nut/i,
    title: /moambe/i,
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
  return titleOk && food.ingredient.test(text) && (!food.also || food.also.test(text)) && (!food.stock || food.stock.test(text)) && (!food.broth || food.broth.test(text));
}

export function countryCount(recipes) {
  return new Set(recipes.map((recipe) => countryOf(recipe.cuisine)).filter(Boolean)).size;
}
