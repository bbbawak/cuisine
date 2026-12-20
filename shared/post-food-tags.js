import { parseSearchIntent, foldSearch } from './catalog-search.js';

const MEALS = new Set(['breakfast', 'lunch', 'dinner']);
export function postFoodTags(input = {}, recipe = null) {
  const rawMeals = recipe?.meals?.length ? recipe.meals : Array.isArray(input.meals) ? input.meals : input.meal ? [input.meal] : [];
  if (rawMeals.some(meal => !MEALS.has(meal))) throw Object.assign(new Error('Choose breakfast, lunch or dinner.'), {status:400});
  const meals = [...new Set(rawMeals)];
  const rawMinutes = recipe?.minutes || input.minutes || 0;
  const minutes = Number(rawMinutes);
  if (!Number.isFinite(minutes) || minutes < 0 || minutes > 1440) throw Object.assign(new Error('Cooking time must be between 0 and 1440 minutes.'), {status:400});
  const cuisine = String(recipe?.cuisine || input.cuisine || '').trim();
  if (cuisine.length > 100) throw Object.assign(new Error('Use a cuisine name up to 100 characters.'), {status:400});
  if (input.requireReelTags && input.video?.url && (!meals.length || !cuisine || !(minutes > 0))) {
    throw Object.assign(new Error('Choose a meal, enter the cuisine, and add the total time before posting a reel.'), { status: 400 });
  }
  return {meal: meals.includes(input.meal) ? input.meal : meals[0] || '', meals, cuisine, minutes:Math.ceil(minutes)};
}

export function postMatchesSearch(post, query) {
  if (!String(query || '').trim()) return true;
  const intent = parseSearchIntent({q:query});
  const meals = post.meals?.length ? post.meals : [post.meal];
  if (intent.meal && !meals.includes(intent.meal)) return false;
  if (Number(intent.time)>0 && !(Number(post.minutes)>0 && Number(post.minutes)<=Number(intent.time))) return false;
  const text=foldSearch([post.text,post.authorName,post.username,post.recipeTitle,post.cuisine].join(' '));
  return foldSearch(intent.q).split(' ').filter(Boolean).every(word=>text.includes(word));
}
