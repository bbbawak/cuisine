import assert from 'assert';
import { planMeals, planOccasion } from '../planner.js';
import { allergenHit, blockReason, proteinAdvice, screenRecipes } from '../safety.js';

const padthai = { id: 'padthai', title: 'Pad Thai', cuisine: 'Thai', minutes: 30, ingredients: [{ name: 'Rice noodles', amount: '200' }, { name: 'Peanut', amount: '2' }, { name: 'Egg', amount: '2' }] };
const greek = { id: 'greek', title: 'Greek Salad', cuisine: 'Greek', minutes: 15, ingredients: [{ name: 'Tomato', amount: '3' }, { name: 'Feta', amount: '100' }] };
const cray = { id: 'corn', title: 'Corn Chaff', cuisine: 'Cameroon', minutes: 75, ingredients: [{ name: 'Dried corn', amount: '2' }, { name: 'Crayfish', amount: '2' }] };
const chicken = { id: 'moambe', title: 'Poulet Moambe', cuisine: 'Congo', minutes: 80, ingredients: [{ name: 'Chicken', amount: '1' }, { name: 'Stock', amount: '1' }] };
const aglio = { id: 'aglio', title: 'Spaghetti Aglio e Olio', cuisine: 'Italian', minutes: 25, ingredients: [{ name: 'Spaghetti', amount: '400' }, { name: 'Garlic', amount: '4' }] };

function life(rules, extra = {}) {
  return { people: [{ id: 'you', name: 'You', child: false, rules }], diets: [], goals: [], modes: [], medical: [], ...extra };
}

describe('food safety', () => {
  it('keeps peanut butter out of a milk allergy and crayfish out of a fish allergy', () => {
    assert.equal(allergenHit('peanut butter', 'milk'), false);
    assert.equal(allergenHit('peanut butter', 'peanuts'), true);
    assert.equal(allergenHit('feta', 'milk'), true);
    assert.equal(allergenHit('crayfish', 'fish'), false);
    assert.equal(allergenHit('crayfish', 'shellfish'), true);
    assert.equal(allergenHit('rice noodles', 'wheat'), false);
    assert.equal(allergenHit('spaghetti', 'wheat'), true);
    assert.equal(allergenHit('eggplant', 'eggs'), false);
    assert.equal(allergenHit('eggs', 'eggs'), true);
    assert.equal(allergenHit('palm oil', 'milk'), false);
  });

  it('drops a named allergen and refuses an allergy-safe label', () => {
    const plan = planMeals([padthai, greek, aglio], {
      days: 3,
      preferences: '',
      life: life([{ id: 'peanuts', kind: 'allergy', severity: 'severe' }]),
    });
    assert.equal(plan.days.some((day) => day.id === 'padthai'), false);
    assert.match(plan.note, /not an allergy-safe label/);
    assert.match(plan.note, /severe/);
    assert.match(plan.days[0].check, /unknown/);
  });

  it('treats a dislike as a dislike', () => {
    const plan = planMeals([greek, aglio, { id: 'miso', title: 'Miso Soup', cuisine: 'Japanese', minutes: 15, ingredients: [{ name: 'Miso', amount: '2' }, { name: 'Tofu', amount: '150' }] }], {
      days: 3,
      life: life([{ id: 'milk', kind: 'dislike' }]),
    });
    assert.equal(plan.days.some((day) => day.id === 'greek'), false);
    assert.match(plan.note, /not an allergy check/);
    assert.doesNotMatch(plan.note, /allergy-safe/);
  });

  it('does not invent a protein target for a child or for kidney disease', () => {
    assert.equal(proteinAdvice(life([], { weightKg: 80, people: [{ name: 'Ada', child: true, rules: [] }] })).grams, null);
    assert.match(proteinAdvice({ medical: ['kidney'], weightKg: 80, people: [{ name: 'You', rules: [] }] }).note, /clinician/);
    const adult = proteinAdvice({ weightKg: 80, proteinFactor: 1.6, people: [{ name: 'You', child: false, rules: [] }] });
    assert.equal(adult.grams, 128);
    assert.match(adult.note, /not labeled with verified protein/);
  });

  it('leaves unlabeled stock out of a vegetarian plan and does not call it certified', () => {
    const screened = screenRecipes([chicken, greek], life([], { diets: ['vegetarian'] }));
    assert.equal(screened.kept.some((recipe) => recipe.id === 'moambe'), false);
    assert.match(screened.excluded[0].reason, /not a certification/);
    assert.equal(blockReason(cray, life([{ id: 'corn', kind: 'allergy' }])).includes('Dried corn'), true);
  });

  it('uses the same dishes for two occasion names', () => {
    const recipes = [padthai, greek, aglio, cray];
    const christmas = planOccasion(recipes, { occasion: 'Christmas', guests: 8 });
    const birthday = planOccasion(recipes, { occasion: 'Birthday', guests: 8 });
    assert.deepEqual(christmas.dishes.map((dish) => dish.id), birthday.dishes.map((dish) => dish.id));
    assert.match(christmas.note, /written servings/);
    for(const dish of christmas.dishes)assert.deepEqual(dish.ingredients,recipes.find(recipe=>recipe.id===dish.id).ingredients.map(item=>({...item,amount:String(item.amount),unit:String(item.unit||'')})));
    assert.match(christmas.note, /budget is not applied/);
    const careful = planOccasion(recipes, { occasion: 'Eid', guests: 4, life: life([{ id: 'peanuts', kind: 'allergy' }]) });
    assert.equal(careful.dishes.some((dish) => dish.id === 'padthai'), false);
    assert.match(careful.countdown[1].text, /minutes total/);
  });
});
