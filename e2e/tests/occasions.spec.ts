import { expect, test } from './fixtures';

for (const width of [390, 768, 1440]) {
  test(`find an occasion, save a collection and open its menu at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/home/search');
    await page.getByRole('button', { name: 'Occasions', exact: true }).click();
    await page.getByLabel('Search occasions').fill('brunch');
    await page.getByRole('link', { name: 'Brunch', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Brunch', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Save collection', exact: true }).click();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Remove saved collection' })).toBeVisible();
    await page.getByRole('link', { name: /Quiche/ }).click();
    await expect(page).toHaveURL(/\/home\/recipe\/quiche/);
    await page.goBack();
    await page.getByRole('button', { name: 'Build a menu' }).click();
    await expect(page.getByLabel('Occasion', { exact: true })).toHaveValue('Brunch');
  });
}
