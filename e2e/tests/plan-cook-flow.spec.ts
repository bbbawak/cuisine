import { expect, stored, test } from './fixtures';

// Plans start on Monday, so today's place in the plan depends on the day the test runs.
const todayInPlan = () => ((new Date().getDay() + 6) % 7) + 1;

test('Plan hands a meal to Cook and completion updates only that slot', async ({ page }) => {
  await page.goto('/home/meal-plan');
  await expect(page.getByRole('tab', { name: /^Groceries/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Add a meal', exact: true }).click();
  await page.getByPlaceholder('Search dishes or cuisines').fill('Miso');
  await page.getByRole('button', { name: 'Miso Soup', exact: true }).click();
  // The planner shows what changes on the grocery list before it saves the meal.
  await page.getByRole('button', { name: 'Apply meal change', exact: true }).click();
  await page.getByRole('button', { name: 'Start cooking', exact: true }).click();
  const today = todayInPlan();
  await expect(page).toHaveURL(new RegExp(`cook/miso\\?.*planDay=${today}(?:&|$)`));
  for (let step = 1; step <= 5; step += 1) {
    await expect(page.getByText(new RegExp(`Step ${step} of 5`)).first()).toBeVisible();
    await page.getByRole('button', { name: 'Mark step done', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Finish cooking', exact: true }).click();
  await expect(page.getByText('Marked as cooked in your plan.', { exact: true })).toBeVisible();
  const plan = await stored<{ cooked: string[] }>(page, 'chefbuddy.mealPlan');
  expect(plan.cooked).toEqual([`${today}:dinner`]);
  expect(await stored(page, 'chefbuddy.cook')).toBeNull();
  await page.getByRole('button', { name: 'Return home', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cook Miso Soup', exact: true })).toHaveCount(0);
  await page.goto('/home/meal-plan');
  await page.getByRole('button', { name: 'Meal options', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Mark as not cooked' })).toBeVisible();
});

test('Cook leads with the recipe in progress and can stop it without touching the plan', async ({ page }) => {
  const start = await page.evaluate(() => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; });
  const plan = { start, days: [{ day: 1, meal: 'dinner', id: 'miso', title: 'Miso Soup', cuisine: '', minutes: 20, why: '' }], cooked: [] };
  await page.addInitScript(([week, session]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('chefbuddy.mealPlan', JSON.stringify(week));
    localStorage.setItem('chefbuddy.cook', JSON.stringify(session));
  }, [plan, { recipeId: 'shakshuka', title: 'Shakshuka', step: 2 }]);
  await page.goto('/home/cook-with');
  await expect(page.getByText('In progress · Step 3', { exact: true })).toBeVisible();
  // Home's compact card shows one meal at a time; the rest of today stays in Plan.
  await page.getByRole('button', { name: 'Stop cooking Shakshuka', exact: true }).click();
  await page.getByRole('button', { name: 'Stop cooking', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cook Miso Soup', exact: true }).getByText('Tonight’s plan', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cook Miso Soup', exact: true })).toBeVisible();
  expect(await stored(page, 'chefbuddy.cook')).toBeNull();
  expect(await stored(page, 'chefbuddy.mealPlan')).toEqual(plan);
});

test('shopping has one checklist and does not contain a second recipe finder', async ({ page }) => {
  await page.goto('/cookbook/shopping');
  await expect(page.getByRole('heading', { name: 'Groceries', exact: true })).toBeVisible();
  await expect(page.getByText('From a meal', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open the recipe', exact: true })).toHaveCount(0);
});
