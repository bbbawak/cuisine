import { expect, test } from '@playwright/test';

for (const width of [390, 768, 1440]) {
  test.describe(`live audit regressions at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });
    test.beforeEach(async ({ page }) => {
      await page.goto('/home');
      const skip = page.getByRole('button', { name: 'Skip', exact: true });
      await Promise.race([
        skip.waitFor({ state: 'visible' }),
        page.getByRole('searchbox').waitFor({ state: 'visible' }),
      ]);
      if (await skip.isVisible()) await skip.click();
    });

    test('country-qualified typo retains Cameroon', async ({ page }) => {
      await page.goto('/home');
      const search = page.getByRole('searchbox');
      await search.fill('cameroon jellof');
      await expect(page.getByRole('listbox', { name: 'Dish suggestions' })).toBeVisible();
      // The Search button only shows on wide screens; Enter works at every width.
      await search.press('Enter');
      await expect(page).toHaveURL(/country=CM/);
      await expect(page.getByRole('button', { name: 'Open Jollof Rice', exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Open Cameroon Jollof|Open Jollof$/, exact: false }).first()).toBeVisible();
      await page.screenshot({ path: `/tmp/cuisine-country-${width}.png`, fullPage: true });
    });

    test('recipe Back restores breakfast and time filters', async ({ page }) => {
      await page.goto('/explore?mode=all&meal=breakfast&time=30');
      await page.getByRole('button', { name: 'Open Miso Soup', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Miso Soup', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Back', exact: true }).click();
      await expect(page).toHaveURL(/\/explore\?/);
      await expect(page).toHaveURL(/meal=breakfast/);
      await expect(page).toHaveURL(/time=30/);
      await expect(page.getByRole('button', { name: 'Open Miso Soup', exact: true })).toBeVisible();
    });

    test('Ramen opens a complete saved preparation', async ({ page }) => {
      await page.goto('/home/dish/ramen');
      await page.getByRole('button', { name: 'Open Chicken Shoyu Ramen', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Chicken Shoyu Ramen', exact: true })).toBeVisible();
      await expect(page.getByText('Ingredients', { exact: true })).toBeVisible();
      await expect(page.getByText('Method', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Start cooking', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Add to shopping list', exact: true })).toBeVisible();
      await page.screenshot({ path: `/tmp/cuisine-ramen-${width}.png`, fullPage: true });
    });

    test('Diwali has recipes and preserves occasion in menu planner', async ({ page }) => {
      await page.goto('/home/occasions?collection=diwali');
      await expect(page.getByText('This collection is awaiting curated recipes.', { exact: true })).toHaveCount(0);
      await page.getByRole('link', { name: /Gulab Jamun/ }).click();
      await expect(page.getByRole('heading', { name: 'Gulab Jamun', exact: true })).toBeVisible();
      await page.goBack();
      await page.getByRole('button', { name: 'Build a menu', exact: true }).click();
      await expect(page.getByLabel('Occasion', { exact: true })).toHaveValue('Diwali');
    });

    test('Jollof count equals visible recipes and country survives refresh', async ({ page }) => {
      await page.goto('/home/dish/jollof');
      const buttons = page.getByRole('button', { name: /^Open (?:Jollof|Cameroon Jollof)/ });
      await expect(buttons.first()).toBeVisible();
      const count = await buttons.count();
      await expect(page.getByRole('button', { name: `✓ Everywhere · ${count}`, exact: true })).toBeVisible();
      await page.getByRole('button', { name: /^Cameroon ·/ }).click();
      await expect(page).toHaveURL(/country=CM/);
      await page.reload();
      await expect(page.getByRole('button', { name: 'Open Jollof Rice', exact: true })).toHaveCount(0);
    });
  });
}
