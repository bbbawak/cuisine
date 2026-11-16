import fs from 'fs';
import path from 'path';
import { expect, test } from './fixtures';

// Every route in app/ is opened at phone and desktop width. Dynamic routes use real sample ids.
const SAMPLE: Record<string, string> = {
  '/challenges/[id]': '/challenges/vegan',
  '/cookbook/edit/[id]': '/cookbook/edit/missing',
  '/cookbook/folder/[id]': '/cookbook/folder/missing',
  '/explore/nutrition/[id]': '/explore/nutrition/jollof',
  '/explore/recipe/[id]': '/explore/recipe/egusi',
  '/home/recipe/[id]': '/home/recipe/ndole',
  '/profile/user/[id]': '/profile/user/1',
  '/cook/[id]': '/cook/miso',
  '/live/[id]': '/live/test',
  '/studio/[code]': '/studio/ABC123',
  '/studio/chef/[username]': '/studio/chef/nobody',
};

function routes() {
  const app = path.resolve(__dirname, '../../app');
  const found: string[] = [];
  const walk = (dir: string) => fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith('.tsx') && !entry.name.startsWith('_')) {
      const route = '/' + path.relative(app, full).replace(/\.tsx$/, '').replace(/\([^)]+\)\//g, '').replace(/(^|\/)index$/, '');
      found.push(route === '/' ? '/' : route.replace(/\/$/, ''));
    }
  });
  walk(app);
  return found.sort();
}

for (const width of [390, 1280]) {
  test.describe(`every route at ${width}px`, () => {
    test.use({ viewport: { width, height: width < 600 ? 844 : 900 } });
    for (const route of routes()) {
      test(`${route} renders`, async ({ page, pageErrors }) => {
        await page.goto(SAMPLE[route] || route);
        await page.waitForTimeout(1500);
        const body = await page.evaluate(() => ({ text: document.body.innerText.trim().length, overflow: document.documentElement.scrollWidth - window.innerWidth }));
        expect(body.text, 'page shows something').toBeGreaterThan(10);
        expect(body.overflow, 'no sideways scrolling').toBeLessThanOrEqual(2);
        expect(pageErrors).toEqual([]);
      });
    }
  });
}

test('the mobile tabs navigate to valid destinations and show selected state', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/home');
  const destinations = [
    ['Discover', '/explore'],
    ['Plan', '/home/meal-plan'],
    ['Community', '/challenges/feed'],
    ['Home', '/home'],
  ];
  for (const [label, route] of destinations) {
    await page.getByRole('button', { name: new RegExp(`^${label}(?:, selected)?$`) }).last().click();
    await expect(page).toHaveURL(new RegExp(route.replaceAll('/', '\\/')));
    await expect(page.getByRole('button', { name: `${label}, selected` })).toBeVisible();
  }
  await page.getByRole('button', { name: /^More(?:, selected)?$/ }).last().click();
  await expect(page.getByRole('button', { name: 'Studio' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Kitchen' })).toBeVisible();
  await page.getByRole('button', { name: 'AI Chef' }).click();
  await expect(page).toHaveURL(/\/home\/assistant/);
  await expect(page.getByRole('button', { name: 'More, selected' })).toBeVisible();
});
