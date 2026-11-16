import assert from 'assert';
import { recipes } from '../data.js';
import { planMeals } from '../planner.js';
import { stepMinutes, timingIssues, timingOf } from '../timing.js';

describe('recipe timing', () => {
  it('reads the durations steps are written with', () => {
    assert.equal(stepMinutes('Cover and cook for about 5 to 7 minutes.'), 7);
    assert.equal(stepMinutes('Steam for about 1 hour to 1 hour 15 minutes.'), 75);
    assert.equal(stepMinutes('Simmer for half an hour.'), 30);
    assert.equal(stepMinutes('Soak the beans overnight.'), 480);
    assert.equal(stepMinutes('Stir until the oil starts to rise.'), 0);
  });

  it('never gives a catalog recipe a total shorter than its steps', () => {
    recipes.forEach((recipe) => assert.deepEqual(timingIssues(recipe), [], recipe.id));
  });

  it('distinguishes prepared ingredient adjectives and remaining portions from waiting instructions', () => {
    for (const step of ['Roll the chilled crust into the tin.', 'Lay half the ginger underneath and the rest on top.']) {
      assert.deepEqual(timingIssues({minutes: 5, prepMinutes: 5, cookMinutes: 0, steps: [step]}), []);
    }
    assert.ok(timingIssues({minutes: 5, steps: ['Let the dough rest.']}).some(issue => /without saying how long/.test(issue)));
    assert.ok(timingIssues({minutes: 5, steps: ['Chill the dough.']}).some(issue => /without saying how long/.test(issue)));
  });

  it('counts the overnight soak in Corn Chaff', () => {
    const corn = timingOf(recipes.find((recipe) => recipe.id === 'cornchaff'));
    assert.ok(corn.waitMinutes >= 480);
    assert.equal(corn.minutes, corn.prepMinutes + corn.cookMinutes + corn.waitMinutes);
  });

  it('raises a generated total that is shorter than its steps, and says so', () => {
    const time = timingOf({ minutes: 30, steps: ['Soak the peas overnight.', 'Boil them for about 40 minutes.'] });
    assert.equal(time.minutes, 520);
    assert.equal(time.timeSource, 'steps');
    assert.ok(time.timeNote);
  });

  it('does not trust a written split that is shorter than the steps', () => {
    const time = timingOf({ prepMinutes: 5, cookMinutes: 10, steps: ['Simmer for about 40 minutes.'] });
    assert.equal(time.minutes, 40);
  });

  it('keeps weekday dinners inside the weekday limit and puts longer ones on the weekend', () => {
    const plan = planMeals(recipes, { days: 7, maxMinutes: 30, weekendMinutes: 0 });
    plan.days.filter((day) => day.day <= 5).forEach((day) => assert.ok(day.minutes <= 30, `${day.title} ${day.minutes}`));
    assert.ok(plan.days.filter((day) => day.day > 5).some((day) => day.minutes > 30));
  });

  it('uses the weekend days it is given when the plan does not start on Monday', () => {
    const plan = planMeals(recipes, { days: 7, maxMinutes: 30, weekendMinutes: 0, weekendDays: [3, 4] });
    plan.days.forEach((day) => {
      if (![3, 4].includes(day.day)) assert.ok(day.minutes <= 30, `${day.day} ${day.title} ${day.minutes}`);
    });
  });

  it('never puts a dinner that needs a long soak on the first day', () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const plan = planMeals(recipes, { days: 7, preferences: 'corn chaff' });
      assert.ok((plan.days[0].waitMinutes || 0) < 240, plan.days[0].title);
    }
  });
});

describe('meal slots', () => {
  it('plans breakfast, lunch, and dinner from recipes written for each meal', () => {
    const plan = planMeals(recipes, { days: 7, meals: ['breakfast', 'lunch', 'dinner'] });
    ['breakfast', 'lunch', 'dinner'].forEach((meal) => {
      const rows = plan.days.filter((day) => day.meal === meal);
      assert.equal(rows.length, 7, meal);
      rows.forEach((row) => {
        const recipe = recipes.find((item) => item.id === row.id);
        const written = recipe.meals && recipe.meals.length ? recipe.meals : ['dinner'];
        assert.ok(written.includes(meal), `${row.title} is not a ${meal}`);
      });
    });
    for (let day = 1; day <= 7; day += 1) {
      const ids = plan.days.filter((row) => row.day === day).map((row) => row.id);
      assert.equal(new Set(ids).size, ids.length, `day ${day} repeats a recipe`);
    }
    const dinners = plan.days.filter((day) => day.meal === 'dinner').map((day) => day.id);
    assert.equal(new Set(dinners).size, dinners.length);
  });

  it('keeps every new breakfast inside its written time', () => {
    planMeals(recipes, { days: 7, meals: ['breakfast'], maxMinutes: 15 }).days.forEach((day) => assert.ok(day.minutes <= 15, day.title));
  });
});
