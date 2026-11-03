import { expect, test } from './fixtures';

for (const width of [390, 1280]) {
  test(`search discovery at ${width}px`, async ({ page, pageErrors }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/home/search');
    await expect(page.getByText('What would you like to cook?', { exact: true })).toBeVisible();
    await expect(page.getByText('Find your next meal', { exact: true })).toBeVisible();
    await expect(page.getByTestId('recipe-results').getByRole('button')).toHaveCount(4);
    await expect(page.getByText(/\d+ recipes? to explore/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Search Cameroon', exact: true })).toHaveCount(0);
    await page.getByLabel('Search dishes, ingredients, cuisines, or cooks', { exact: true }).fill('Cameroon');
    await expect(page.getByLabel('Search dishes, ingredients, cuisines, or cooks', { exact: true })).toHaveValue('Cameroon');
    await page.getByRole('button', { name: 'See all results →', exact: true }).click();
    await expect(page.getByText('Explore recipes', { exact: true })).toBeVisible();
    await expect(page.getByText('Koki', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Clear search and filters', exact: true }).click();
    await expect(page.getByText('Find your next meal', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
    expect(pageErrors).toEqual([]);
  });
}

test('search handles ingredients, misspellings and a fast query change', async ({ page }) => {
  await page.goto('/home/search');
  const input = page.getByLabel('Search dishes, ingredients, cuisines, or cooks', { exact: true });
  await input.fill('jolloff');
  await page.getByRole('button', { name: 'Try Jollof', exact: true }).click();
  await input.press('Enter');
  await expect(page.getByTestId('recipe-results').getByRole('button')).toHaveCount(1);
  await input.fill('tomatoes');
  await input.press('Enter');
  await expect(page.getByText('Jollof Rice', { exact: true })).toBeVisible();
  await input.fill('Cameroon');
  await input.fill('miso');
  await expect(page.getByText('Miso Soup', { exact: true })).toBeVisible();
  await input.press('Enter');
  await expect(page.getByTestId('recipe-results').getByRole('button')).toHaveCount(1);
});

test('a search failure offers retry instead of an empty catalog', async ({ page }) => {
  let fail = true;
  await page.route(/\/api\/(recipes|catalog\/search)(\?.*)?$/, async (route) => {
    if (fail) await route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"Temporarily unavailable"}' });
    else await route.fallback();
  });
  await page.goto('/home/search');
  await expect(page.getByText(/Couldn't load recipes/)).toBeVisible();
  fail = false;
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.getByTestId('recipe-results').getByRole('button')).toHaveCount(4);
});

test('large result sets stay bounded and changing the query resets the page', async ({ page }) => {
  await page.route('**/api/catalog/search?*', async (route) => {
    const recipes = Array.from({ length: 101 }, (_, index) => ({ id: `test-${index}`, title: `Test dish ${String(index).padStart(3, '0')}`, cuisine: 'Test kitchen', description: 'A written test fixture', ingredients: [{ name: 'Rice', amount: '1', unit: 'cup' }, { name: 'Water', amount: '2', unit: 'cup' }], steps: ['Cook the rice.'], diet: [], tags: [], image: '', minutes: 20, servings: 2 }));
    const params = new URL(route.request().url()).searchParams;
    const q = (params.get('q') || '').toLowerCase();
    const pool = recipes.filter((recipe) => !q || recipe.title.toLowerCase().includes(q));
    const offset = Number(params.get('offset')) || 0; const limit = Number(params.get('limit')) || 12;
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ version: 2, recipes: pool.slice(offset, offset + limit), suggestions: [], hasMore: offset + limit < pool.length }) });
  });
  await page.goto('/home/search');
  await page.getByLabel('Search dishes, ingredients, cuisines, or cooks', { exact: true }).fill('test dish');
  await page.getByLabel('Search dishes, ingredients, cuisines, or cooks', { exact: true }).press('Enter');
  const cards = page.getByTestId('recipe-results').getByRole('button');
  await expect(cards).toHaveCount(12);
  await expect(page.getByText('Test dish 000', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next recipe results', exact: true }).click();
  await expect(cards).toHaveCount(12);
  await expect(page.getByText('Test dish 000', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Page 2', { exact: true })).toBeVisible();
  await page.getByLabel('Search dishes, ingredients, cuisines, or cooks', { exact: true }).fill('test dish 000');
  await page.getByLabel('Search dishes, ingredients, cuisines, or cooks', { exact: true }).press('Enter');
  await expect(cards).toHaveCount(1);
  await expect(page.getByText('Test dish 000', { exact: true })).toBeVisible();
});

test('discovery has no regional default shortlist', async ({ page }) => {
  await page.goto('/home/search');
  await expect(page.getByText('Find your next meal', { exact: true })).toBeVisible();
  await expect(page.getByText('Browse all cuisines →', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Search Nigeria', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Search Cameroon', exact: true })).toHaveCount(0);
  await expect(page.getByTestId('recipe-results').getByRole('button')).toHaveCount(4);
});


test('combined filters remain active while the search changes', async ({ page }) => {
  await page.goto('/explore');
  await page.getByRole('button', { name: /Under 30 minutes/ }).click();
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByRole('button', { name: 'vegetarian', exact: true }).click();
  await page.getByLabel('Search dishes, ingredients, cuisines, or cooks').fill('beans');
  await expect(page.getByRole('button', { name: 'Under 30 minutes ×, selected', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'vegetarian ×, selected', exact: true })).toBeVisible();
  await expect(page.getByText('Black Bean Tacos', { exact: true })).toBeVisible();
});

test('cuisine directory is searchable and leads to the published catalog', async ({ page }) => {
  await page.goto('/explore');
  await page.getByRole('button', { name: 'Browse all cuisines →', exact: true }).click();
  await page.getByLabel('Search cuisines, regions, and traditions').fill('Japanese');
  await page.getByRole('button', { name: 'Explore Japanese, Cuisines', exact: true }).click();
  await expect(page.getByText('Miso Soup', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Japanese ×, selected', exact: true })).toBeVisible();
});


test('search suggestions lead to the full results instead of repeating the grid', async ({ page }) => {
  await page.goto('/explore');
  await page.getByLabel('Search dishes, ingredients, cuisines, or cooks').fill('rice');
  await expect(page.getByText('Matching recipes', { exact: true })).toBeVisible();
  await expect(page.getByTestId('recipe-results')).toHaveCount(0);
  await page.getByRole('button', { name: 'See all results →', exact: true }).click();
  await expect(page.getByTestId('recipe-results')).toBeVisible();
});

test('filter entry uses the same catalog and empty results name the constraints', async ({ page }) => {
  await page.goto('/home/filters');
  await expect(page.getByLabel('Ingredients to include')).toBeVisible();
  await page.getByLabel('Ingredients to include').fill('imaginary test ingredient');
  await expect(page.getByText(/No published recipes match ingredients: imaginary test ingredient/)).toBeVisible();
  await page.getByRole('button', { name: 'Remove filters, keep my search', exact: true }).click();
  await expect(page.getByTestId('recipe-results')).toBeVisible();
});
