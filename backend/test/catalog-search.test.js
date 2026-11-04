import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { nearSpelling, searchCatalog } from '../catalog-search.js';

describe('catalog search', () => {
  it('starts populated, deduplicated, and linked to actual recipes', () => {
    const found = searchCatalog(recipes);
    assert.equal(found.total, recipes.length);
    assert.equal(new Set(found.recipes.map((recipe) => recipe.id)).size, recipes.length);
    assert.ok(found.recipes.every((recipe) => recipe.ingredients.length && recipe.steps.length));
  });
  it('matches ingredients, plurals, aliases, and accents', () => {
    assert.ok(searchCatalog(recipes, { q: 'tomatoes' }).recipes.some((recipe) => recipe.id === 'jollof'));
    const multi = searchCatalog(recipes, { q: 'tomatoes rice' });
    assert.ok(multi.total > 0);
    assert.ok(multi.recipes.every((recipe) => recipe.ingredients.some((ingredient) => ingredient.name.toLowerCase().includes('rice'))));
    assert.equal(searchCatalog(recipes, { q: 'koki' }).recipes[0].id, 'koki');
    assert.equal(searchCatalog(recipes, { q: 'Ékoki' }).recipes[0].id, 'koki');
    assert.equal(searchCatalog(recipes, { q: 'jollof' }).recipes[0].id, 'jollof');
  });
  it('understands country names, demonyms, and country-scoped queries', () => {
    assert.ok(searchCatalog(recipes, { q: 'Italian' }).recipes.some((recipe) => recipe.id === 'aglio'));
    const found = searchCatalog(recipes, { q: 'beans', country: 'CM' });
    assert.ok(found.recipes.some((recipe) => recipe.id === 'koki'));
    assert.equal(found.recipes.some((recipe) => recipe.id === 'tacos'), false);
    assert.equal(searchCatalog(recipes, { country: 'invalid' }).total, 0);
    assert.ok(searchCatalog(recipes, { q: 'Chinese' }).recipes.some((recipe) => recipe.title === 'Egg Fried Rice'));
    assert.ok(searchCatalog(recipes, { q: 'Moroccan' }).recipes.some((recipe) => recipe.id === 'tagine'));
    const thai = searchCatalog(recipes, { q: 'Thai' });
    assert.ok(thai.recipes.some((recipe) => recipe.id === 'padthai'));
    assert.ok(thai.recipes.some((recipe) => recipe.id === 'curry'));
    assert.deepEqual(searchCatalog(recipes, { q: 'pad thai' }).recipes.map((recipe) => recipe.id), ['padthai']);
    assert.ok(searchCatalog(recipes).recipes.slice(0, 12).some((recipe) => /thai/i.test(recipe.cuisine)));
    const narrow = searchCatalog(recipes, { q: 'Cameroon chicken' });
    assert.ok(narrow.recipes.every((recipe) => `${recipe.title} ${recipe.description} ${recipe.ingredients.map((item) => item.name).join(' ')}`.toLowerCase().includes('chicken')));
    assert.ok(searchCatalog(recipes, { country: 'CM' }).recipes.every((recipe) => /cameroon/i.test(recipe.cuisine)));
    const cameroonLunch = searchCatalog(recipes, { q: 'cameroon', meal: 'lunch' });
    assert.deepEqual(cameroonLunch.recipes.map((recipe) => recipe.id).sort(), ['beansplantain', 'cornchaff', 'eru', 'katikati', 'koki', 'mbongotchobi', 'ndole']);
    assert.ok(cameroonLunch.excluded.some((recipe) => recipe.id === 'puffpuff'));
    assert.equal(cameroonLunch.excluded.some((recipe) => recipe.id === 'ndole'), false);
    assert.ok(cameroonLunch.unrecorded.some((dish) => dish.name === 'Poulet DG' && !dish.recipeId));
    assert.equal(cameroonLunch.dishes.some((dish) => dish.name === 'Poulet DG'), false);
    assert.ok(cameroonLunch.dishes.every((dish) => (dish.meals || []).includes('lunch')));
    assert.ok(searchCatalog(recipes, { q: 'cameroon' }).dishes.some((dish) => dish.name === 'Poulet DG'));
    assert.equal(cameroonLunch.dishes.some((dish) => dish.name === 'Pavlova'), false);
    assert.equal(searchCatalog(recipes, { q: 'cameroon' }).excluded.length, 0);
    assert.equal(searchCatalog(recipes, { q: 'cameroon', meal: 'breakfast', time: 30 }).recipes.length, 0);
    assert.ok(searchCatalog(recipes, { q: 'cameroon', meal: 'breakfast', time: 30 }).dishes.length === 0);
    assert.equal(searchCatalog(recipes, { q: 'mbongo tchobi' }).recipes[0].id, 'mbongotchobi');
    assert.equal(searchCatalog(recipes, { q: 'mbongo' }).recipes[0].id, 'mbongotchobi');
  });
  it('keeps an unknown common dish honest and points at real published recipes', () => {
    const found = searchCatalog(recipes, { q: 'butternut squash soup' });
    assert.equal(found.total, 0);
    assert.ok(found.related.some((recipe) => /soup/i.test(recipe.title)));
    assert.equal(found.related.some((recipe) => /butternut/i.test(recipe.title)), false);
    assert.equal(found.suggestions.some((name) => /butternut/i.test(name)), false);
    const plate = { id: 'eggplant-plate', title: 'Stewed eggplant', cuisine: 'Italian', diet: [], minutes: 20, servings: 2, difficulty: 'Easy', tags: [], ingredients: [{ name: 'Eggplant', amount: '1', unit: 'pcs' }], steps: ['Cook the eggplant until it is soft.'] };
    assert.equal(searchCatalog([plate], { q: 'aubergine' }).recipes[0].id, 'eggplant-plate');
    assert.ok(searchCatalog(recipes, { q: 'sou' }).completions.some((name) => /soup/i.test(name)));
    const hidden = searchCatalog(recipes, { q: 'jollof', time: 15 });
    assert.equal(hidden.total, 0);
    assert.ok(hidden.excluded.some((recipe) => recipe.title === 'Jollof Rice'));
    assert.equal(hidden.related.some((recipe) => recipe.title === 'Jollof Rice'), false);
  });
  it('keeps an empty country honest and offers a useful spelling correction', () => {
    assert.equal(searchCatalog(recipes, { q: 'Chad' }).recipes.length, 0);
    assert.ok(searchCatalog(recipes, { q: 'Chad' }).dishes.some((dish) => dish.name === 'Daraba'));
    assert.ok(searchCatalog(recipes, { q: 'jolloff', correct: false }).suggestions.includes('Jollof'));
    assert.equal(searchCatalog(recipes, { q: 'xxzzqq' }).total, 0);
  });
  it('keeps Congo country filters scoped and never falls back to unrelated recipes', () => {
    const scoped = searchCatalog(recipes, { country: 'CG' }).recipes;
    assert.ok(scoped.length);
    assert.ok(scoped.every(recipe => recipe.id === 'moambe'));
    assert.equal(searchCatalog(recipes, { country: 'CG', time: 30 }).total, 0);
    assert.equal(searchCatalog(recipes, { country: 'not-a-country' }).total, 0);
    assert.equal(searchCatalog(recipes, { country: 'CD' }).total, 0);
  });
  it('does not collapse a Democratic Republic of the Congo classification into its neighbour', () => {
    const example = { ...recipes[0], id: 'classification-only-test', cuisine: 'Democratic Republic of the Congo', countries: [] };
    assert.equal(searchCatalog([example], { country: 'CD' }).total, 1);
    assert.equal(searchCatalog([example], { country: 'CG' }).total, 0);
  });

  it('understands common requests without widening explicit country or time filters', () => {
    const a = searchCatalog(recipes, { q: 'What can I make with tomato and rice under 30 minutes' });
    const b = searchCatalog(recipes, { q: 'tomato rice', time: 30 });
    assert.deepEqual(a.recipes.map(r => r.id), b.recipes.map(r => r.id));
    assert.ok(searchCatalog(recipes, { q: 'Show me recipes with rice under 90 minutes', time: 20 }).recipes.every(r => r.minutes <= 20));
    assert.equal(searchCatalog(recipes, { q: 'recipes under 30 minutes', country: 'CG' }).total, 0);
  });
  it('filters the whole catalog when the search box is empty', () => {
    const breakfast = searchCatalog(recipes, { meal: 'breakfast' });
    assert.ok(breakfast.total >= 1);
    assert.ok(breakfast.recipes.every((recipe) => (recipe.meals || []).includes('breakfast')));
    assert.equal(breakfast.recipes.some((recipe) => recipe.id === 'jollof'), false);
    const quick = searchCatalog(recipes, { meal: 'breakfast', time: 30 });
    assert.ok(quick.recipes.every((recipe) => (recipe.meals || []).includes('breakfast') && recipe.minutes > 0 && recipe.minutes <= 30));
    assert.equal(quick.recipes.some((recipe) => recipe.id === 'akara'), false);
    const paste = searchCatalog(recipes, { q: 'tomato paste' });
    assert.deepEqual(paste.recipes.map((recipe) => recipe.id), ['jollof']);
    assert.equal(searchCatalog(recipes, { q: 'tomato paste', meal: 'breakfast' }).total, 0);
    const italy = searchCatalog(recipes, { country: 'IT', meal: 'breakfast', time: 30 });
    assert.ok(italy.recipes.every((recipe) => /ital/i.test(`${recipe.cuisine} ${recipe.title}`) && (recipe.meals || []).includes('breakfast') && recipe.minutes <= 30));
    const lunch = searchCatalog(recipes, { meal: 'lunch', time: 15 });
    assert.equal(lunch.total, 3);
    assert.deepEqual(lunch.recipes.map((recipe) => recipe.id).sort(), ['chickpeasalad', 'greek', 'miso']);
    assert.equal(lunch.recipes.some((recipe) => !(recipe.meals || []).includes('lunch') || recipe.minutes > 15), false);
    assert.equal(searchCatalog(recipes, { meal: 'breakfast' }).recipes.some((recipe) => recipe.id === 'greek'), false);
    const vegetarian = searchCatalog(recipes, { diet: 'vegetarian', time: 30 });
    assert.ok(vegetarian.recipes.some((recipe) => recipe.id === 'tacos'));
    assert.ok(vegetarian.recipes.some((recipe) => recipe.id === 'aglio'));
    assert.equal(vegetarian.recipes.some((recipe) => recipe.id === 'miso'), false);
    assert.equal(vegetarian.recipes.some((recipe) => recipe.minutes > 30), false);
    assert.equal(vegetarian.recipes.some((recipe) => /chicken|fish|pork|beef/i.test(recipe.ingredients.map((item) => item.name).join(' '))), false);
    assert.equal(vegetarian.longer.some((recipe) => recipe.id === 'koki'), true);
    const labeledMeat = { id: 'labeled-chicken', title: 'Chicken stew', cuisine: 'Test', diet: ['Vegetarian'], minutes: 20, ingredients: [{ name: 'Chicken', amount: '1', unit: 'kg' }], steps: ['Simmer the chicken for 15 minutes.'] };
    assert.equal(searchCatalog([labeledMeat], { diet: 'vegetarian', time: 30 }).total, 0);
    const slowStep = { id: 'slow-step', title: 'Slow beans', cuisine: 'Test', diet: ['Vegan'], minutes: 20, ingredients: [{ name: 'Beans', amount: '1', unit: 'cup' }], steps: ['Boil the beans for 45 minutes.'] };
    assert.equal(searchCatalog([slowStep], { diet: 'vegetarian', time: 30 }).total, 0);
    const cameroon = searchCatalog(recipes, { country: 'CM', meal: 'breakfast', time: 30 });
    assert.equal(cameroon.total, 0);
    assert.ok(cameroon.longer.some((recipe) => recipe.id === 'puffpuff' && recipe.minutes > 30));
  });
  it('supports fastest and alphabetical ordering without fabricated popularity', () => {
    const fastest = searchCatalog(recipes, { sort: 'fastest' }).recipes;
    assert.ok(fastest.every((r, i) => !i || r.minutes >= fastest[i - 1].minutes));
    const alphabetical = searchCatalog(recipes, { sort: 'alphabetical' }).recipes;
    assert.deepEqual(alphabetical.map(r => r.title), alphabetical.map(r => r.title).sort((a,b) => a.localeCompare(b)));
  });

});

describe('spelling correction', () => {
  it('treats a near spelling of a whole dish name as that dish, and a shared word as a different dish', () => {
    for (const [asked, name] of [['jellof', 'Jollof'], ['jellof', 'Jollof rice'], ['jolof', 'Jollof'], ['egussi', 'Egusi'], ['ndoleh', 'Ndole']]) assert.equal(nearSpelling(asked, name), true, asked);
    for (const [asked, name] of [['chicken korma', 'Chicken Tagine'], ['sushi', 'Suya'], ['pozole', 'Pozole'], ['pho', 'Pho']]) assert.equal(nearSpelling(asked, name), false, asked);
  });
  it('offers Jollof for "jellof", the name the search route then uses', () => {
    const result = searchCatalog(recipes, { q: 'jellof', correct: false });
    assert.equal(result.recipes.length, 0);
    assert.ok(result.suggestions.some((name) => nearSpelling('jellof', name) && searchCatalog(recipes, { q: name }).recipes.some((recipe) => recipe.id === 'jollof')));
  });
});

describe('searches people type', () => {
  it('corrects each misspelled word, reads "food" as filler and a region adjective as the region', () => {
    const corrected = searchCatalog(recipes, { q: 'jellof roce' });
    assert.equal(corrected.corrected, 'jollof rice');
    assert.ok(corrected.recipes.some((recipe) => recipe.id === 'jollof'));
    assert.ok(searchCatalog(recipes, { q: 'african food' }).total >= 10);
    assert.ok(searchCatalog(recipes, { q: 'european' }).total >= 1);
    assert.equal(searchCatalog(recipes, { q: 'eupropen' }).corrected, 'europe');
    assert.equal(searchCatalog(recipes, { q: 'chicken korma' }).total, 0);
  });
});
