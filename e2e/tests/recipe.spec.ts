import { expect, stored, test } from './fixtures';

test('recipe times include the overnight soak and the plan blocks a same-day soak dish', async ({ page }) => {
  await page.goto('/home/recipe/cornchaff');
  await expect(page.getByText('Prep', { exact: true })).toBeVisible();
  await expect(page.getByText('10 h 35 min').first()).toBeVisible();
  await expect(page.getByText('Plan ahead')).toBeVisible();
  await page.getByRole('button', { name: 'Add to plan' }).click();
  const today = page.getByRole('button').filter({ hasText: 'Needs soaking the night before' }).first();
  await expect(today).toBeDisabled();
});

test('servings scale amounts as kitchen fractions and whole items', async ({ page }) => {
  await page.goto('/home/recipe/cornchaff');
  await page.getByLabel('More servings').click();
  await page.getByLabel('More servings').click();
  await expect(page.getByLabel('2⅔ cup Dried corn')).toBeVisible();
  await expect(page.getByLabel('1 pcs Onion')).toHaveCount(0);
  await expect(page.getByLabel('2 pcs Onion')).toBeVisible();
});

test('cooking mode offers a timer for the time a step names and remembers the step', async ({ page }) => {
  await page.goto('/cook/koki');
  await expect(page.getByText('Start timer')).toBeVisible();
  await expect(page.getByText('2 h', { exact: true })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Step 2 of 5')).toBeVisible();
  const session = await stored<{ recipeId: string; step: number }>(page, 'chefbuddy.cook');
  expect(session).toMatchObject({ recipeId: 'koki', step: 1 });
});

test('adding a recipe to the plan also puts its ingredients on the shopping list', async ({ page }) => {
  await page.goto('/home/recipe/egusi');
  await page.getByRole('button', { name: 'Add to plan' }).click();
  await page.getByRole('button', { name: /day|Open/ }).filter({ hasText: 'Open' }).first().click();
  await expect(page.getByText(/Your shopping list was updated/)).toBeVisible();
  const shop = await stored<{ name: string }[]>(page, 'chefbuddy.shop');
  expect(shop.some((item) => /egusi/i.test(item.name))).toBeTruthy();
});


test('shopping choices are disclosed once and merge with what is already on the list', async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('chefbuddy.shop', JSON.stringify([{ id: 'had', name: 'Miso', amount: '1 tbsp', done: false }])); } });
  await page.goto('/home/recipe/miso');
  await expect(page.getByRole('button', { name: /^Add \d+ to my list$/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Add to grocery list', exact: true }).click();
  await page.getByRole('button', { name: /^Add \d+ to my list$/ }).click();
  await expect(page.getByRole('button', { name: /^Add \d+ to my list$/ })).toHaveCount(0);
  const list = await stored<{ name: string; amount: string }[]>(page, 'chefbuddy.shop');
  const miso = list.filter((item) => item.name.toLowerCase() === 'miso');
  expect(miso).toHaveLength(1);
  expect(miso[0].amount).toBe('3 tbsp');
  expect(list.some((item) => item.name === 'Tofu')).toBeTruthy();
});
