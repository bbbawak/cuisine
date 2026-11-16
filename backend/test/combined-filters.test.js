import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { shippedRecipes } from '../../shared/shipped-recipes.js';
import { parseSearchIntent, searchCatalog } from '../../shared/catalog-search.js';
import { AVOID_CHOICES, DIET_CHOICES, HIGH_PROTEIN_GRAMS, LOW_CARB_GRAMS, filtersActive, fitsAvoid, fitsDiet, fitsFilters, recipeFilters } from '../../shared/recipe-filters.js';
import { proteinFloor } from '../../shared/recipe-nutrition.js';

const dish = (title, ingredients, extra = {}) => ({
  id: title.toLowerCase().replace(/\W+/g, '-'), title, servings: 4, source: 'catalog', diet: [], steps: ['Heat the oil over medium heat and cook until the main ingredient is done.'], minutes: 30,
  ingredients: ingredients.map(([name, amount, unit]) => ({ name, amount: String(amount), unit })), ...extra,
});
const lentilStew = dish('Lentil stew', [['Red lentils', 600, 'g'], ['Onion', 1, 'pcs'], ['Olive oil', 2, 'tbsp'], ['Cumin', 1, 'tsp']]);
const grilledChicken = dish('Grilled chicken', [['Chicken breast', 800, 'g'], ['Olive oil', 2, 'tbsp'], ['Lemon', 1, 'pcs']]);
const chickenRice = dish('Chicken and rice', [['Chicken breast', 800, 'g'], ['Rice', 300, 'g'], ['Onion', 1, 'pcs']]);
const peanutStew = dish('Peanut stew', [['Peanut butter', 4, 'tbsp'], ['Chicken thigh', 800, 'g'], ['Tomato', 3, 'pcs']]);
const macaroni = dish('Macaroni and cheese', [['Macaroni', 300, 'g'], ['Cheddar', 200, 'g'], ['Milk', 400, 'ml'], ['Butter', 40, 'g']]);
const shrimpSalad = dish('Shrimp salad', [['Shrimp', 600, 'g'], ['Lettuce', 1, 'pcs'], ['Olive oil', 2, 'tbsp']]);

describe('dietary preferences combine', () => {
  it('lists every option the filter sheet promises', () => {
    assert.deepEqual(DIET_CHOICES.map((item) => item.key), ['vegetarian', 'vegan', 'pescatarian', 'gluten-free', 'dairy-free', 'low-carb', 'high-protein', 'halal', 'kosher']);
    assert.deepEqual(AVOID_CHOICES.map((item) => item.key), ['peanuts', 'tree-nuts', 'milk', 'eggs', 'soy', 'wheat', 'fish', 'shellfish', 'sesame']);
  });

  it('needs every chosen diet to be met', () => {
    const filters = recipeFilters({ diet: 'vegetarian,gluten-free,dairy-free' });
    assert.deepEqual(filters.diets, ['vegetarian', 'gluten-free', 'dairy-free']);
    assert.equal(fitsFilters(lentilStew, filters), true);
    assert.equal(fitsFilters(macaroni, filters), false);
    assert.equal(fitsFilters(grilledChicken, filters), false);
  });

  it('treats Any diet as no filter', () => {
    assert.equal(filtersActive(recipeFilters({})), false);
    assert.equal(fitsFilters(macaroni, recipeFilters({ diet: '' })), true);
  });

  it('keeps pescatarian to fish and rejects land meat', () => {
    assert.equal(fitsDiet(shrimpSalad, 'pescatarian'), true);
    assert.equal(fitsDiet(grilledChicken, 'pescatarian'), false);
  });
});

describe('high-protein and low-carb use defined thresholds', () => {
  it('counts high protein only above the stated gram line', () => {
    assert.equal(HIGH_PROTEIN_GRAMS, 25);
    // 800 g chicken over 4 servings: at least 32 g each at 16 g per 100 g.
    assert.ok(proteinFloor(grilledChicken).protein >= 25);
    assert.equal(fitsDiet(grilledChicken, 'high-protein'), true);
    assert.equal(fitsDiet(lentilStew, 'high-protein'), true);
    assert.equal(fitsDiet(dish('Light chicken soup', [['Chicken breast', 200, 'g'], ['Water', 1, 'l']]), 'high-protein'), false);
  });

  it('does not guess a weight for foods listed by piece or cup', () => {
    assert.equal(proteinFloor(dish('Egg dish', [['Egg', 12, 'pcs'], ['Chicken breast', 4, 'pcs']])).protein, 0);
  });

  it('counts bone-in cuts for less than boneless ones', () => {
    const boneless = proteinFloor(dish('A', [['Chicken thigh', 500, 'g']])).protein;
    const boneIn = proteinFloor(dish('B', [['Chicken wings', 500, 'g']])).protein;
    assert.ok(boneIn < boneless);
  });

  it('uses a recorded nutrition panel before any ingredient count', () => {
    const recorded = dish('Recorded', [['Rice', 300, 'g']], { nutrition: { perServing: { protein: 31, carbs: 12 } } });
    assert.equal(fitsDiet(recorded, 'high-protein'), true);
    assert.equal(fitsDiet(recorded, 'low-carb'), true);
    const heavy = dish('Heavy', [['Chicken breast', 800, 'g']], { nutrition: { perServing: { protein: 9, carbs: LOW_CARB_GRAMS + 5 } } });
    assert.equal(fitsDiet(heavy, 'high-protein'), false);
    assert.equal(fitsDiet(heavy, 'low-carb'), false);
  });

  it('rules a recipe out of low-carb when it lists a starchy or sugary staple', () => {
    assert.equal(fitsDiet(grilledChicken, 'low-carb'), true);
    assert.equal(fitsDiet(chickenRice, 'low-carb'), false);
    assert.equal(fitsDiet(macaroni, 'low-carb'), false);
    assert.equal(fitsDiet(dish('Potato bake', [['Potato', 800, 'g'], ['Butter', 40, 'g']]), 'low-carb'), false);
    assert.equal(fitsDiet(dish('Linguine', [['Linguine', 400, 'g'], ['Olive oil', 2, 'tbsp']]), 'low-carb'), false);
    assert.equal(fitsDiet(lentilStew, 'low-carb'), false);
  });

  it('lets a pinch of sugar season a savory dish but not sweeten it', () => {
    assert.equal(fitsDiet(dish('Stir fry', [['Chicken breast', 500, 'g'], ['Sugar', 1, 'tsp']]), 'low-carb'), true);
    assert.equal(fitsDiet(dish('Candied', [['Chicken breast', 500, 'g'], ['Sugar', 4, 'tbsp']]), 'low-carb'), false);
  });

  it('keeps green beans out of the starch screen', () => {
    assert.equal(fitsDiet(dish('Green beans', [['Green beans', 500, 'g'], ['Butter', 30, 'g']]), 'low-carb'), true);
  });
});

describe('halal and kosher need more than ingredient names', () => {
  it('rejects pork and alcohol for halal and accepts meat only when it is labelled halal', () => {
    assert.equal(fitsDiet(dish('Coq au vin', [['Chicken thigh', 800, 'g'], ['Red wine', 300, 'ml']], { diet: ['Halal'] }), 'halal'), false);
    assert.equal(fitsDiet(dish('Bacon pasta', [['Bacon', 100, 'g'], ['Spaghetti', 300, 'g']]), 'halal'), false);
    assert.equal(fitsDiet(grilledChicken, 'halal'), false);
    assert.equal(fitsDiet({ ...grilledChicken, diet: ['Halal'] }, 'halal'), true);
    assert.equal(fitsDiet(lentilStew, 'halal'), true);
    assert.equal(fitsDiet(shrimpSalad, 'halal'), true);
  });

  it('rejects shellfish, pork and meat with dairy for kosher, and wants meat labelled kosher', () => {
    assert.equal(fitsDiet(shrimpSalad, 'kosher'), false);
    assert.equal(fitsDiet(dish('Cheeseburger', [['Ground beef', 500, 'g'], ['Cheddar', 100, 'g']], { diet: ['Kosher'] }), 'kosher'), false);
    assert.equal(fitsDiet(grilledChicken, 'kosher'), false);
    assert.equal(fitsDiet({ ...grilledChicken, diet: ['Kosher'] }, 'kosher'), true);
    assert.equal(fitsDiet(dish('Catfish', [['Catfish', 600, 'g']]), 'kosher'), false);
    assert.equal(fitsDiet(dish('Salmon', [['Salmon', 600, 'g']]), 'kosher'), true);
  });
});

describe('ingredients to avoid', () => {
  it('has a working check for every option', () => {
    const carriers = {
      peanuts: ['Peanut butter', 'Peanuts'], 'tree-nuts': ['Almonds', 'Walnut'], milk: ['Milk', 'Butter'], eggs: ['Egg', 'Mayonnaise'],
      soy: ['Soy sauce', 'Tofu'], wheat: ['Flour', 'Spaghetti'], fish: ['Salmon', 'Fish sauce'], shellfish: ['Shrimp', 'Crab'], sesame: ['Sesame oil', 'Tahini'],
    };
    for (const { key } of AVOID_CHOICES) {
      for (const name of carriers[key]) assert.equal(fitsAvoid(dish('Dish', [[name, 100, 'g']]), key), false, `${key} should reject ${name}`);
      assert.equal(fitsAvoid(dish('Plain', [['Zucchini', 300, 'g'], ['Olive oil', 1, 'tbsp']]), key), true, `${key} should keep a plain dish`);
    }
  });

  it('combines with diets and every other filter', () => {
    const filters = recipeFilters({ diet: 'high-protein', avoid: 'peanuts,shellfish', ai: 'exclude' });
    assert.equal(fitsFilters(grilledChicken, filters), true);
    assert.equal(fitsFilters(peanutStew, filters), false);
    assert.equal(fitsFilters({ ...grilledChicken, aiAssisted: true }, filters), false);
  });

  it('cross-checks recipe creator, AI and kitchen test together', () => {
    const community = { ...grilledChicken, source: 'community' };
    assert.equal(fitsFilters(community, recipeFilters({ creator: 'community' })), true);
    assert.equal(fitsFilters(grilledChicken, recipeFilters({ creator: 'community' })), false);
    assert.equal(fitsFilters(grilledChicken, recipeFilters({ tested: '1' })), false);
  });
});

describe('search food with several filters at once', () => {
  const searchable = [lentilStew, grilledChicken, chickenRice, peanutStew, macaroni, shrimpSalad].map((recipe) => ({ ...recipe, country: 'US', cuisine: 'American', meals: ['dinner'], tags: [], aliases: [], description: `${recipe.title}.`, image: '' }));

  it('parses comma lists from the URL into several diets and avoids', () => {
    const intent = parseSearchIntent({ q: '', diet: 'vegetarian,gluten-free', avoid: 'peanuts,soy' });
    assert.deepEqual(intent.diets, ['vegetarian', 'gluten-free']);
    assert.deepEqual(intent.avoid, ['peanuts', 'soy']);
  });

  it('returns only dishes that meet every chosen filter', () => {
    const titles = (params) => searchCatalog(searchable, { q: 'chicken', ...params }).recipes.map((recipe) => recipe.title).sort();
    assert.deepEqual(titles({}), ['Chicken and rice', 'Grilled chicken', 'Peanut stew']);
    assert.deepEqual(titles({ avoid: 'peanuts' }), ['Chicken and rice', 'Grilled chicken']);
    assert.deepEqual(titles({ diet: 'high-protein,low-carb' }), ['Grilled chicken', 'Peanut stew']);
    assert.deepEqual(titles({ diet: 'high-protein,low-carb', avoid: 'peanuts' }), ['Grilled chicken']);
    assert.deepEqual(titles({ diet: 'high-protein', avoid: 'wheat' }), ['Chicken and rice', 'Grilled chicken', 'Peanut stew']);
    assert.deepEqual(titles({ diet: 'high-protein', avoid: 'wheat,peanuts' }), ['Chicken and rice', 'Grilled chicken']);
    assert.deepEqual(titles({ diet: 'low-carb', avoid: 'peanuts', ai: 'exclude' }), ['Grilled chicken']);
    assert.deepEqual(titles({ diet: 'vegetarian' }), []);
  });

  it('keeps a search by name working while a filter is on', () => {
    const page = searchCatalog(searchable, { q: 'shrimp salad', diet: 'pescatarian,gluten-free,dairy-free', avoid: 'peanuts' });
    assert.deepEqual(page.recipes.map((recipe) => recipe.title), ['Shrimp salad']);
    const none = searchCatalog(searchable, { q: 'shrimp salad', avoid: 'shellfish' });
    assert.equal(none.recipes.some((recipe) => recipe.title === 'Shrimp salad'), false);
  });

  it('browses the filtered catalog with no search words', () => {
    const page = searchCatalog(searchable, { q: '', diet: 'vegetarian,dairy-free,gluten-free' });
    assert.deepEqual(page.recipes.map((recipe) => recipe.title), ['Lentil stew']);
  });

  it('still combines on the real catalog', () => {
    const all = [...recipes, ...shippedRecipes()];
    const filters = recipeFilters({ diet: 'vegetarian,gluten-free,dairy-free', avoid: 'peanuts,tree-nuts,soy,sesame', ai: 'exclude' });
    const hits = all.filter((recipe) => fitsFilters(recipe, filters));
    for (const recipe of hits) {
      const text = (recipe.ingredients || []).map((row) => row.name).join(' ').toLowerCase();
      assert.doesNotMatch(text, /\b(chicken|beef|pork|butter|cheese|peanut|almond|walnut|cashew|soy sauce|sesame)\b/, recipe.title);
    }
    const broader = all.filter((recipe) => fitsFilters(recipe, recipeFilters({ diet: 'vegetarian' })));
    assert.ok(hits.length < broader.length);
  });
});
