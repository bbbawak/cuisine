import { expect, test } from '@playwright/test';
import axe from 'axe-core';

// Regression tests for defects found on the live site on 13 November 2026 with axe-core:
// checkbox rows with no aria-checked, tabs with no tablist, a progress bar with no name, and the default
// "Unmatched Route" page.
const RULES = ['aria-required-attr', 'aria-required-parent', 'aria-progressbar-name', 'aria-allowed-attr', 'aria-valid-attr-value', 'button-name', 'image-alt', 'label'];

async function violations(page: import('@playwright/test').Page) {
  await page.addScriptTag({ content: axe.source });
  return page.evaluate(async (rules) => {
    const result = await (window as unknown as { axe: typeof axe }).axe.run(document, { runOnly: { type: 'rule', values: rules } });
    return result.violations.map((item) => ({ id: item.id, nodes: item.nodes.slice(0, 3).map((node) => node.html.slice(0, 200)) }));
  }, RULES);
}

for (const [name, route, ready] of [
  ['recipe page', '/home/recipe/jollof', /Ready to cook\?/],
  ['meal plan', '/home/meal-plan', /Plan Week/],
  ['cooking mode', '/cook/jollof', /Step 1 of/],
] as [string, string, RegExp][]) {
  test(`${name} has no ARIA or naming violations`, async ({ page }) => {
    await page.goto(route);
    await expect(page.getByText(ready).first()).toBeVisible({ timeout: 30_000 });
    expect(await violations(page)).toEqual([]);
  });
}

test('an unknown address shows Cuisine\'s own page, not the developer route page', async ({ page }, testInfo) => {
  // Someone who has already set up Cuisine; a new visitor is sent to the welcome page instead.
  await page.addInitScript(() => localStorage.setItem('chefbuddy.onboarded', '1'));
  await page.goto('/this-page-does-not-exist');
  await expect(page.getByRole('heading', { name: /This page isn't here/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Unmatched Route|Sitemap/)).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('not-found-page.png') });
  await page.getByRole('button', { name: 'Go to Home' }).click();
  await expect(page).toHaveURL(/\/(home)?\/?$/);
});

test('a recipe row says whether it is on the shopping list through aria-checked', async ({ page }) => {
  await page.goto('/home/recipe/jollof');
  await expect(page.getByText(/Ready to cook\?/).first()).toBeVisible({ timeout: 30_000 });
  const rows = page.locator('[role="checkbox"][aria-label*="grocery list"]');
  expect(await rows.count()).toBeGreaterThan(0);
  for (const value of await rows.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-checked')))) expect(['true', 'false']).toContain(value);
});
