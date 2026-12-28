import { expect, test } from './fixtures';

for (const width of [390, 768, 1280]) {
  test(`search discovery at ${width}px`, async ({ page, pageErrors }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/home/search');
    await expect(page.getByRole('heading', { name: 'A world of flavors.', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Explore by country', exact: true })).toBeVisible();
    await expect(page.getByText(/\d+ recipes? to explore/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Search Cameroon', exact: true })).toHaveCount(0);
    await page.getByLabel('Search any dish, cuisine or ingredient', { exact: true }).fill('Cameroon');
    await expect(page.getByLabel('Search any dish, cuisine or ingredient', { exact: true })).toHaveValue('Cameroon');
    await page.getByLabel('Search any dish, cuisine or ingredient', { exact: true }).press('Enter');
    await expect(page.getByRole('heading', { name: 'Recipes · Cameroon', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open Achu and Yellow Soup', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Remove Cameroon', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Explore by country', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
    expect(pageErrors).toEqual([]);
  });
}

test('search handles ingredients, misspellings and a fast query change', async ({ page }) => {
  await page.goto('/home/search');
  const input = page.getByLabel('Search any dish, cuisine or ingredient', { exact: true });
  await input.fill('jolloff');
  // A misspelling offers the right dish, and Enter opens that dish instead of an empty result.
  await expect(page.getByRole('button', { name: 'Put Jollof in the search box' }).first()).toBeVisible();
  await input.press('Enter');
  await expect(page).toHaveURL(/\/home\/dish\/jollof/);
  await expect(page.getByRole('button', { name: 'Open Jollof Rice', exact: false }).first()).toBeVisible();
  await page.goto('/home/search');
  await input.fill('tomatoes');
  await input.press('Enter');
  await expect(page.getByRole('heading', { name: /Recipes for .tomatoes./ })).toBeVisible();
  // The screen shows 12 results a page, so the ingredient match itself is checked on the API the screen uses.
  // The API pages its results (50 at most per page), so walk the pages until the dish appears or they run out.
  const names: string[] = [];
  for (let offset = 0; offset < 1000 && !names.includes('Jollof Rice'); offset += 50) {
    const found = await (await page.request.get(`http://localhost:5577/api/catalog/search?q=tomatoes&limit=50&offset=${offset}`)).json();
    names.push(...(found.recipes as { title: string }[]).map((recipe) => recipe.title));
    if (!found.hasMore) break;
  }
  expect(names).toContain('Jollof Rice');
  await input.fill('Cameroon');
  await input.fill('miso');
  await expect(page.getByText('Miso Soup', { exact: true }).first()).toBeVisible();
  await input.press('Enter');
  await expect(page.getByText('Miso Soup', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Cameroon Jollof', { exact: true })).toHaveCount(0);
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
  await expect(page.getByRole('heading', { name: 'Explore by country', exact: true })).toBeVisible();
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
  await page.getByLabel('Search any dish, cuisine or ingredient', { exact: true }).fill('test dish');
  await page.getByLabel('Search any dish, cuisine or ingredient', { exact: true }).press('Enter');
  // Each card holds the recipe plus its own save and cook buttons, so count the titles.
  const cards = page.getByTestId('recipe-results').getByText(/^Test dish \d{3}$/);
  await expect(cards).toHaveCount(12);
  await expect(page.getByText('Test dish 000', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next recipe results', exact: true }).click();
  await expect(cards).toHaveCount(12);
  await expect(page.getByText('Test dish 000', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Page 2', { exact: true })).toBeVisible();
  await page.getByLabel('Search any dish, cuisine or ingredient', { exact: true }).fill('test dish 000');
  await page.getByLabel('Search any dish, cuisine or ingredient', { exact: true }).press('Enter');
  await expect(cards).toHaveCount(1);
  await expect(page.getByText('Test dish 000', { exact: true })).toBeVisible();
});

test('discovery has no regional default shortlist', async ({ page }) => {
  await page.goto('/home/search');
  await expect(page.getByRole('heading', { name: 'Explore by country', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Search Nigeria', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Search Cameroon', exact: true })).toHaveCount(0);
  // The plate collection spans regions instead of one default shortlist.
  await expect(page.getByRole('heading', { name: 'Plates in the collection', exact: true })).toBeVisible();
});


test('combined filters remain active while the search changes', async ({ page }) => {
  await page.goto('/explore?q=beans&mode=all');
  await page.getByRole('button', { name: '30 min or less', exact: true }).click();
  await page.getByRole('button', { name: 'Vegetarian', exact: true }).click();
  await page.getByLabel('Search any dish, cuisine or ingredient').fill('beans');
  await expect(page.getByRole('button', { name: 'Remove 30 min total or less', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove Vegetarian', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open Black Bean Tacos', exact: true }).first()).toBeVisible();
});

test('cuisine directory is searchable and leads to the published catalog', async ({ page }) => {
  await page.goto('/home/cuisines');
  await page.getByLabel('Search cuisines, regions, and traditions').fill('Japanese');
  await page.getByRole('button', { name: /^Explore Japanese, Cuisines/ }).click();
  await expect(page.getByText('Miso Soup', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove Japanese', exact: true })).toBeVisible();
});

test('search suggestions lead to the full results instead of repeating the grid', async ({ page }) => {
  await page.goto('/explore');
  await page.getByLabel('Search any dish, cuisine or ingredient').fill('rice');
  await expect(page.getByRole('listbox', { name: 'Dish suggestions' })).toBeVisible();
  await expect(page.getByTestId('recipe-results')).toHaveCount(0);
  await page.getByLabel('Search any dish, cuisine or ingredient').press('Enter');
  await expect(page.getByRole('heading', { name: /^(Explore rice|Recipes for .rice.)$/i })).toBeVisible();
  // Any rice dish leads the full results; the list is not a fixed order.
  await expect(page.getByRole('button', { name: /^Open .*\bRice\b/ }).first()).toBeVisible();
});

test('an ingredient filter that matches nothing names the constraint and can be cleared', async ({ page }) => {
  await page.goto('/explore?ingredients=imaginary%20test%20ingredient');
  await expect(page.getByText('No exact match yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove imaginary test ingredient', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear all and browse recipes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Explore by country', exact: true })).toBeVisible();
});
