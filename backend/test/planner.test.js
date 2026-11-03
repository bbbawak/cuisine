import assert from 'assert';
import { hasIngredients, planMeals, planOccasion } from '../planner.js';

const kitchen = [
  { id: 'empty', title: 'Mystery', cuisine: 'Nigeria', minutes: 20, difficulty: 'Easy', ingredients: [] },
  { id: 'jollof', title: 'Jollof Rice', cuisine: 'Nigeria', minutes: 50, difficulty: 'Medium', tags: ['rice'], ingredients: [{ name: 'Rice', amount: '2' }, { name: 'Tomato', amount: '3' }] },
  { id: 'waakye', title: 'Waakye', cuisine: 'Ghana', minutes: 40, difficulty: 'Easy', tags: ['quick'], ingredients: [{ name: 'Rice', amount: '2' }, { name: 'Beans', amount: '1' }] },
  { id: 'tacos', title: 'Black Bean Tacos', cuisine: 'Mexican', minutes: 25, difficulty: 'Easy', tags: ['quick'], ingredients: [{ name: 'Beans', amount: '2' }, { name: 'Onion', amount: '1' }] },
  { id: 'aglio', title: 'Spaghetti Aglio e Olio', cuisine: 'Italian', minutes: 25, difficulty: 'Easy', tags: ['quick'], ingredients: [{ name: 'Spaghetti', amount: '400' }, { name: 'Garlic', amount: '4' }] },
  { id: 'miso', title: 'Miso Soup', cuisine: 'Japanese', minutes: 15, difficulty: 'Easy', tags: ['quick'], ingredients: [{ name: 'Miso', amount: '2' }, { name: 'Tofu', amount: '150' }] },
];

describe('meal plan', () => {
  it('uses the same preference rules for cuisines from any kitchen', () => {
    assert.equal(hasIngredients(kitchen[0]), false);
    for (const [preference, expected] of [['Japanese', 'miso'], ['Italian', 'aglio'], ['Mexican', 'tacos'], ['Nigeria', 'jollof'], ['Ghana', 'waakye']]) {
      const plan = planMeals(kitchen, { goals: 'Balanced dinners', days: '3', preferences: preference });
      assert.equal(plan.days[0].id, expected, preference);
      assert.equal(plan.days.some((item) => item.id === 'empty'), false);
      assert.equal(new Set(plan.days.map((item) => item.cuisine)).size, 3);
    }
  });

  it('leaves out a food the cook said not to use', () => {
    const plan = planMeals(kitchen, { goals: 'Balanced dinners', days: '3', preferences: '', notes: 'No beans.' });
    assert.equal(plan.days.some((item) => item.id === 'waakye' || item.id === 'tacos'), false);
    assert.match(plan.note, /beans/);
  });

  it('treats an open week as a spread of cuisines', () => {
    const plan = planMeals(kitchen, { goals: 'Balanced dinners', days: '3', preferences: '' });
    assert.equal(plan.days.length, 3);
    assert.equal(new Set(plan.days.map((item) => item.cuisine)).size, 3);
    assert.match(plan.note, /not one kitchen/);
    assert.doesNotMatch(plan.note, /Nothing in the kitchen matched/);
  });

  it('keeps the meal that was named as the first dinner', () => {
    const plan = planMeals([
      { id: 'curry', title: 'Green Curry', cuisine: 'Thai', minutes: 35, difficulty: 'Medium', ingredients: [{ name: 'Coconut milk', amount: '400' }, { name: 'Spinach', amount: '100' }] },
      { id: 'padthai', title: 'Pad Thai', cuisine: 'Thai', minutes: 30, difficulty: 'Medium', ingredients: [{ name: 'Rice noodles', amount: '200' }, { name: 'Egg', amount: '2' }] },
      { id: 'eru', title: 'Eru', cuisine: 'Cameroon', minutes: 50, difficulty: 'Medium', ingredients: [{ name: 'Eru leaves', amount: '400' }, { name: 'Palm oil', amount: '5' }] },
      { id: 'tacos', title: 'Black Bean Tacos', cuisine: 'Mexican', minutes: 25, difficulty: 'Easy', ingredients: [{ name: 'Beans', amount: '2' }, { name: 'Onion', amount: '1' }] },
    ], { days: '3', preferences: 'eru' });
    assert.equal(plan.days[0].id, 'eru');
    assert.match(plan.days[0].why, /meal you named/);
    assert.match(plan.note, /Eru is the meal you named/);
    const thai = planMeals([
      { id: 'curry', title: 'Green Curry', cuisine: 'Thai', minutes: 35, difficulty: 'Medium', ingredients: [{ name: 'Coconut milk', amount: '400' }, { name: 'Spinach', amount: '100' }] },
      { id: 'padthai', title: 'Pad Thai', cuisine: 'Thai', minutes: 30, difficulty: 'Medium', ingredients: [{ name: 'Rice noodles', amount: '200' }, { name: 'Egg', amount: '2' }] },
      { id: 'tacos', title: 'Black Bean Tacos', cuisine: 'Mexican', minutes: 25, difficulty: 'Easy', ingredients: [{ name: 'Beans', amount: '2' }, { name: 'Onion', amount: '1' }] },
    ], { days: '3', preferences: 'pad thai' });
    assert.equal(thai.days[0].id, 'padthai');
  });

  it('says what the prep style means and does not invent a calorie deficit', () => {
    const plan = planMeals(kitchen, { goals: 'lose-fat', days: '3', preferences: '', prep: 'batch' });
    assert.match(plan.note, /Batch cook/);
    assert.match(plan.note, /does not claim a deficit/);
    assert.doesNotMatch(plan.note, /120 g/);
  });

  it('still fills the days when the preference matches nothing', () => {
    const plan = planMeals(kitchen, { goals: 'Balanced dinners', days: '3', preferences: 'Icelandic fermented shark' });
    assert.equal(plan.days.length, 3);
    assert.match(plan.note, /did not match|Nothing in the kitchen matched/);
  });
});


describe('plan workflow integrity', () => {
  it('carries written servings into grocery snapshots', () => {
    const plan = planMeals(kitchen.map(r => ({...r,servings:4})), {days:3});
    assert(plan.days.length); assert(plan.days.every(r => r.recipeServings === 4));
  });
  it('keeps total-time constraints across every selected meal', () => {
    const recipes = kitchen.map(r => ({...r, meals:['breakfast','lunch','dinner']}));
    const plan = planMeals(recipes,{days:3,meals:['breakfast','lunch','dinner'],maxMinutes:30});
    assert(plan.days.length); assert(plan.days.every(r => r.minutes <= 30));
    assert.equal(new Set(plan.days.map(r => `${r.day}:${r.meal}`)).size,plan.days.length);
  });
});


describe('individual day time limits',()=>{
 it('honors shorter selected days even when other days are flexible',()=>{
  const result=planMeals(kitchen,{days:3,maxMinutes:0,weekendMinutes:15,weekendDays:[2]});
  const day=result.days.find(row=>row.day===2); assert(day);assert(day.minutes<=15);
 });
 it('does not repeat a recipe in two meals on the same day',()=>{
  const recipes=kitchen.map(r=>({...r,meals:['breakfast','lunch','dinner']}));
  const result=planMeals(recipes,{days:3,meals:['breakfast','lunch','dinner'],maxMinutes:0,weekendMinutes:15,weekendDays:[2]});
  assert.equal(new Set(result.days.map(r=>`${r.day}:${r.id}`)).size,result.days.length);
  assert(result.days.filter(r=>r.day===2).every(r=>r.minutes<=15));
 });
});


describe('gathering menu choices',()=>{it('keeps breakfast-only dishes out and retains base portions',()=>{const source=kitchen.filter(r=>r.id!=='empty').map((r,index)=>({...r,servings:4,meals:[index===0?'breakfast':'dinner']}));const menu=planOccasion(source,{guests:8});assert(menu.dishes.length);assert(menu.dishes.every(r=>r.recipeServings===4));assert(!menu.dishes.some(r=>r.id===source[0].id));assert.equal(menu.guests,8);});});
