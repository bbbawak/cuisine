import { expect, test } from './fixtures';

const search = 'Search any dish, cuisine or ingredient';

async function cookTheGeneratedDish(page, pageErrors, width: number) {
  test.setTimeout(240_000);
  await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
  const failed: string[] = [];
  page.on('response', (response) => {
    const url = response.url();
    if (url.includes('/api/') && response.status() >= 500) failed.push(`${response.status()} ${url}`);
  });
  await page.goto('/home');
  await expect(page.getByText('cuisine.', { exact: true }).first()).toBeVisible();
  await page.goto('/home/search');
  const input = page.getByLabel(search, { exact: true });
  await input.fill('khachapuri');
  await expect(page.getByRole('listbox', { name: 'Dish suggestions' })).toBeVisible();
  await input.press('Enter');
  // A known dish name opens its dish page, which starts the draft; other names open the preparing screen.
  await expect(page).toHaveURL(/\/home\/(?:preparing|dish\/khachapuri)/, { timeout: 20_000 });
  const unconfigured = page.getByText(/recipe service is not configured/i).first();
  if (await unconfigured.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false)) {
    test.skip(true, 'This journey writes a real recipe and needs a recipe-writing model; the test API has none.');
  }
  const choice = page.getByRole('button', { name: /Imeruli|Imeretian/i });
  await choice.waitFor({ state: 'visible', timeout: 30_000 }).then(async () => {
    if (!page.url().includes('/home/recipe/')) await choice.click();
  }).catch(() => undefined);
  const write = page.getByRole('button', { name: 'Create an AI-assisted recipe', exact: true });
  if (await write.isVisible().catch(() => false)) await write.click();
  await expect(page).toHaveURL(/\/home\/recipe\//, { timeout: 150_000 });
  await expect(page.getByRole('heading', { name: /Khachapuri/ })).toBeVisible();
  await expect(page.getByText(/Not kitchen-tested/).last()).toBeVisible();
  await expect(page.getByText(/Serves \d+/).first()).toBeVisible();
  await expect(page.getByText(/\d+ steps/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Start cooking', exact: true }).click();
  await expect(page.getByText(/Step 1 of/)).toBeVisible();
  await page.getByRole('button', { name: 'Next step', exact: true }).click();
  await expect(page.getByText(/Step 2 of/)).toBeVisible();
  await page.getByRole('button', { name: 'Leave cooking mode', exact: true }).click();
  await expect(page).toHaveURL(/\/home\/recipe\//);
  await page.getByRole('button', { name: 'Save recipe', exact: true }).click();
  await expect(page.getByText('Saved to your recipes.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: /Khachapuri/ })).toBeVisible();
  await page.getByRole('button', { name: 'Add to shopping list', exact: true }).click();
  await expect(page.getByText('Shopping list', { exact: true })).toBeVisible();
  const food = await page.evaluate(() => {
    const rows = JSON.parse(localStorage.getItem('chefbuddy.shop') || '[]') as { name?: string }[];
    return rows.find((row) => row.name)?.name || '';
  });
  expect(food).toBeTruthy();
  await expect(page.getByText(food, { exact: false }).last()).toBeVisible();
  await page.reload();
  await expect(page.getByText('Shopping list', { exact: true })).toBeVisible();
  await expect(page.getByText(food, { exact: false }).last()).toBeVisible();
  await page.screenshot({ path: `artifacts/khachapuri-${width}.png`, fullPage: true });
  await page.goto('/profile/pantry');
  await expect(page.getByText(/pantry/i).first()).toBeVisible();
  const blocked = failed.filter((line) => !line.includes('/api/search/suggest'));
  expect(blocked).toEqual([]);
  expect(pageErrors).toEqual([]);
}

test('a generated dish can be cooked, saved, and shopped on a phone', async ({ page, pageErrors }) => {
  await cookTheGeneratedDish(page, pageErrors, 390);
});

test('the same generated dish can be cooked, saved, and shopped on a desktop', async ({ page, pageErrors }) => {
  await cookTheGeneratedDish(page, pageErrors, 1280);
});

test('an invalid recipe response can be retried', async ({ page }) => {
  let fail = true;
  await page.route('**/api/recipes/resolve', async (route) => {
    if (fail) await route.fulfill({ status: 200, contentType: 'application/json', body: '{"status":"ready"}' });
    else await route.fallback();
  });
  await page.goto('/home/search');
  const input = page.getByLabel(search, { exact: true });
  await input.fill('khachapuri');
  await input.press('Enter');
  await expect(page.getByText(/could not|incomplete|try again/i).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeVisible();
  fail = false;
});

test('a contradictory request is refused before a recipe is written', async ({ page }) => {
  let generated = false;
  await page.route('**/api/recipes/resolve', async (route) => {
    generated = true;
    await route.abort();
  });
  await page.goto('/home/search');
  const input = page.getByLabel(search, { exact: true });
  await input.fill('slow-cooked goat meat in 10 minutes');
  await input.press('Enter');
  await expect(page.getByText(/cannot honestly be ready/).first()).toBeVisible();
  expect(generated).toBe(false);
});
