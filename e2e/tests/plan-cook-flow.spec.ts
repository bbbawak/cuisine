import { expect, stored, test } from './fixtures';

test('Plan hands a meal to Cook and completion updates only that slot', async ({ page }) => {
  await page.goto('/home/meal-plan');
  await expect(page.getByRole('tab', { name: /^Groceries/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Build it myself', exact: true }).click();
  await page.getByPlaceholder('Search dishes or cuisines').fill('Miso');
  await page.getByRole('button', { name: 'Miso Soup', exact: true }).click();
  await page.getByRole('button', { name: 'Miso Soup, options', exact: true }).click();
  await page.getByRole('button', { name: 'Open in Cook', exact: true }).click();
  await expect(page).toHaveURL(/home\/cook-with.*planDay=1/);
  await expect(page.getByRole('button', { name: 'Regenerate', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cook Miso Soup', exact: true }).click();
  for (let step = 0; step < 4; step += 1) await page.getByRole('button', { name: 'Next step', exact: true }).click();
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await expect(page.getByText('Marked as cooked in your plan.', { exact: true })).toBeVisible();
  const plan = await stored<{ cooked: string[] }>(page, 'chefbuddy.mealPlan');
  expect(plan.cooked).toEqual(['1:dinner']);
  expect(await stored(page, 'chefbuddy.cook')).toBeNull();
  await page.getByRole('button', { name: 'Back to Cook', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cook Miso Soup', exact: true })).toHaveCount(0);
  await page.goto('/home/meal-plan');
  await expect(page.getByText(/cooked ✓/)).toBeVisible();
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
  await expect(page.getByText('Also today', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Stop cooking Shakshuka', exact: true }).click();
  await page.getByRole('button', { name: 'Stop cooking', exact: true }).click();
  await expect(page.getByText('Up next · Dinner', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cook Miso Soup', exact: true })).toBeVisible();
  expect(await stored(page, 'chefbuddy.cook')).toBeNull();
  expect(await stored(page, 'chefbuddy.mealPlan')).toEqual(plan);
});

test('shopping has one checklist and does not contain a second recipe finder', async ({ page }) => {
  await page.goto('/cookbook/shopping');
  await expect(page.getByText('Shopping list', { exact: true })).toBeVisible();
  await expect(page.getByText('From a meal', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open the recipe', exact: true })).toHaveCount(0);
});
