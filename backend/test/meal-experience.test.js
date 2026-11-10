import assert from 'node:assert/strict';
import { assessRecipe, canFeature, canPlanAsDinner, mealExperience } from '../../shared/recipe-quality.js';
import { recipes } from '../data.js';
import { planMeals } from '../planner.js';

const steps = [
  'Warm a pan over medium heat and cook the filling for about 6 minutes, until it is hot and seasoned.',
  'Warm the tortillas for about 1 minute, until they bend without cracking.',
];

function taco(title, ingredients, description = 'Soft tacos.') {
  return { title, description, servings: 4, prepMinutes: 10, cookMinutes: 12, waitMinutes: 0, minutes: 22, ingredients, steps };
}

const mains = ['Black beans', 'Chicken', 'Beef', 'Pork', 'Fish', 'Shrimp', 'Lentils', 'Chickpeas', 'Tofu', 'Mushrooms'];
const bare = [];
const developed = [];
const soupsBare = [];
const soupsFull = [];
const labeled = [];
const simpleClassics = [];

for (let index = 0; index < 100; index += 1) {
  const main = mains[index % mains.length];
  bare.push(taco(`${main} tacos ${index}`, [{ name: main, amount: '2', unit: 'cup' }, { name: 'Tortillas', amount: '8', unit: 'pcs' }]));
  developed.push(taco(`${main} tacos seasoned ${index}`, [
    { name: main, amount: '2', unit: 'cup' },
    { name: 'Tortillas', amount: '8', unit: 'pcs' },
    { name: 'Onion', amount: '1', unit: 'pcs' },
    { name: 'Garlic', amount: '2', unit: 'cloves' },
    { name: 'Ground cumin', amount: '1', unit: 'tsp' },
    { name: 'Tomato', amount: '2', unit: 'pcs' },
    { name: 'Cilantro', amount: '0.25', unit: 'cup' },
    { name: 'Lime', amount: '1', unit: 'pcs' },
  ]));
}

for (let index = 0; index < 80; index += 1) {
  const main = mains[index % mains.length];
  soupsBare.push({
    title: `${main} soup ${index}`,
    description: 'A bowl of soup.',
    servings: 2,
    prepMinutes: 5,
    cookMinutes: 10,
    minutes: 15,
    ingredients: [{ name: main, amount: '2', unit: 'cup' }, { name: 'Water', amount: '4', unit: 'cup' }],
    steps: ['Bring the water to a boil over medium heat.', `Simmer the ${main.toLowerCase()} for about 10 minutes, until hot.`],
  });
  soupsFull.push({
    title: `${main} soup seasoned ${index}`,
    description: 'A seasoned soup.',
    servings: 4,
    prepMinutes: 10,
    cookMinutes: 20,
    minutes: 30,
    ingredients: [
      { name: main, amount: '2', unit: 'cup' },
      { name: 'Onion', amount: '1', unit: 'pcs' },
      { name: 'Garlic', amount: '2', unit: 'cloves' },
      { name: 'Ground cumin', amount: '1', unit: 'tsp' },
      { name: 'Vegetable stock', amount: '4', unit: 'cup' },
    ],
    steps: ['Cook the onion and garlic over medium heat for about 4 minutes, until soft.', 'Add the cumin, the stock, and the main ingredient and simmer for about 15 minutes, until tender.'],
  });
}

for (let index = 0; index < 70; index += 1) {
  labeled.push(taco(`Weeknight tacos ${index}`, [{ name: 'Black beans', amount: '2', unit: 'cup' }, { name: 'Tortillas', amount: '8', unit: 'pcs' }], 'Basic variation. Tortillas and beans.'));
}

for (let index = 0; index < 70; index += 1) {
  simpleClassics.push({
    title: `Spaghetti aglio e olio ${index}`,
    description: 'Garlic and olive oil tossed with spaghetti.',
    servings: 2,
    prepMinutes: 5,
    cookMinutes: 12,
    minutes: 17,
    ingredients: [{ name: 'Spaghetti', amount: '200', unit: 'g' }, { name: 'Garlic', amount: '3', unit: 'cloves' }, { name: 'Olive oil', amount: '3', unit: 'tbsp' }],
    steps: ['Boil the spaghetti for about 9 minutes, until tender with a bite.', 'Cook the garlic in the olive oil over low heat for about 3 minutes, until pale gold, then toss the spaghetti until coated.'],
  });
}

const corpus = [...bare, ...developed, ...soupsBare, ...soupsFull, ...labeled, ...simpleClassics];

describe('meal completeness', () => {
  it('classifies 500 plates and keeps a simple classic developed', () => {
    assert.equal(corpus.length, 500);
    assert.equal(bare.every((recipe) => mealExperience(recipe).experience === 'basic' && !mealExperience(recipe).labeled), true);
    assert.equal(developed.every((recipe) => mealExperience(recipe).experience === 'developed'), true);
    assert.equal(soupsBare.every((recipe) => mealExperience(recipe).experience === 'basic'), true);
    assert.equal(soupsFull.every((recipe) => mealExperience(recipe).experience === 'developed'), true);
    assert.equal(labeled.every((recipe) => mealExperience(recipe).labeled && mealExperience(recipe).label === 'Basic variation'), true);
    assert.equal(simpleClassics.every((recipe) => mealExperience(recipe).experience === 'developed'), true);
    assert.equal(bare.every((recipe) => assessRecipe(recipe).findings.some((finding) => finding.code === 'thin-meal')), true);
    assert.equal(labeled.every((recipe) => assessRecipe(recipe).findings.some((finding) => finding.code === 'thin-meal')), false);
    assert.equal(developed.every((recipe) => canFeature(recipe) === (assessRecipe(recipe).status !== 'blocked')), true);
    assert.equal(canPlanAsDinner(bare[0], ''), false);
    assert.equal(canPlanAsDinner(bare[0], 'black bean tacos'), true);
  });

  it('keeps the repaired black bean tacos developed and leaves a two-ingredient shakshuka labeled', () => {
    const tacos = recipes.find((recipe) => recipe.id === 'tacos');
    const report = assessRecipe(tacos);
    assert.equal(mealExperience(tacos).experience, 'developed');
    assert.equal(report.findings.some((finding) => finding.code === 'thin-meal'), false);
    assert.equal(report.status === 'blocked', false);
    assert.match(tacos.description, /not kitchen-tested/i);
    assert.equal(tacos.minutes, tacos.prepMinutes + tacos.cookMinutes + tacos.waitMinutes);
    const shakshuka = recipes.find((recipe) => recipe.id === 'shakshuka');
    assert.equal(mealExperience(shakshuka).experience, 'basic');
    assert.equal(mealExperience(shakshuka).labeled, true);
    const aglio = recipes.find((recipe) => recipe.id === 'aglio');
    assert.equal(mealExperience(aglio).experience, 'developed');
  });

  it('does not plan an unlabeled basic taco as a default dinner', () => {
    const thin = { ...bare[0], id: 'thin-tacos', cuisine: 'Mexican', meals: ['dinner'], minutes: 22 };
    const full = { ...developed[0], id: 'full-tacos', title: 'Seasoned black bean tacos', cuisine: 'Mexican', meals: ['dinner'], minutes: 30 };
    const rice = { id: 'rice', title: 'Jollof Rice', cuisine: 'Nigeria', meals: ['dinner'], minutes: 50, ingredients: [{ name: 'Rice', amount: '2' }, { name: 'Tomato', amount: '2' }], steps: ['Cook the rice.'] };
    const plan = planMeals([thin, full, rice], { days: '3', preferences: '' });
    assert.equal(plan.days.some((day) => day.id === 'thin-tacos'), false);
    const asked = planMeals([thin], { days: '3', preferences: 'black bean tacos' });
    assert.equal(asked.days[0].id, 'thin-tacos');
    assert.match(asked.days[0].why, /Basic variation/);
  });
});
