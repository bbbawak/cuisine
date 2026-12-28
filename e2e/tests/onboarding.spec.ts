import { expect, stored, test } from './fixtures';

test.use({ onboarded: false });

test('first run asks four short questions and allergies hide matching dishes', async ({ page }) => {
  await page.goto('/home');
  await expect(page).toHaveURL(/onboarding/);
  await page.getByText('Get started').click();
  await expect(page.getByText('Cameroon', { exact: true })).toHaveCount(0);
  // Typing the demonym offers the cuisine of the country.
  await page.getByLabel('Search or add a cuisine').fill('Cameroonian');
  await page.getByRole('button', { name: 'Choose Cameroon', exact: true }).click();
  await page.getByText('Continue').click();
  await page.getByText('Peanuts', { exact: true }).click();
  await page.getByText('Continue').click();
  await page.getByLabel('More people').click();
  await page.getByText('Start cooking').click();
  await expect(page).toHaveURL(/\/home/);
  await expect(page.getByRole('heading', { name: /Your daily kitchen/ })).toBeVisible();
  expect(await stored<{ allergies: string[]; servings: number }>(page, 'chefbuddy.planPrefs')).toMatchObject({ allergies: ['peanuts'], servings: 3 });
  await page.goto('/home/meal-plan');
  await page.getByRole('button', { name: 'Add a meal', exact: true }).first().click();
  await expect(page.getByText(/dishes are hidden by your allergies/)).toBeVisible({ timeout: 40_000 });
  for (const dish of ['Ndole', 'Groundnut Soup', 'Pad Thai', 'Beef Suya']) await expect(page.getByRole('button', { name: dish, exact: true })).toHaveCount(0);
});
