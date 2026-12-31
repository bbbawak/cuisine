import { expect, test } from './fixtures';

for (const width of [390, 1280]) {
  test(`community gives each activity one home at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/challenges/feed');
    // Reels has one tab of its own.
    await expect(page.getByRole('button', { name: 'Reels', exact: true })).toHaveCount(1);
    await expect(page.getByText('Quick filters', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Live audio', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Filter posts', exact: true }).click();
    await page.getByRole('button', { name: 'Photos', exact: true }).click();
    await page.getByRole('button', { name: 'Groups', exact: true }).click();
    await expect(page.getByLabel('Search groups', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Photos', exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Search cooks by name or username')).toHaveCount(0);
    await page.getByRole('button', { name: 'Discover groups', exact: true }).click();
    await page.getByRole('button', { name: 'For you', exact: true }).click();
    await expect(page.getByRole('button', { name: 'All posts', exact: true })).toHaveAttribute('aria-pressed', 'true');
    // The first Live button starts a post; the last one is the tab.
    await page.getByRole('button', { name: 'Live', exact: true }).last().click();
    await expect(page.getByRole('button', { name: 'Host a room', exact: true })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Join room', exact: true })).toBeDisabled();
    await page.getByLabel('Room code').fill('abc123');
    await expect(page.getByRole('button', { name: 'Join room', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Create post', exact: true }).click();
    await expect(page.getByLabel('Post text')).toBeVisible();
    await expect(page.getByRole('button', { name: 'For you, selected', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
  });
}

test('legacy community links lead to the matching section', async ({ page }) => {
  await page.goto('/challenges/groups');
  await expect(page.getByRole('button', { name: 'Groups, selected', exact: true })).toBeVisible();
  await page.goto('/challenges/events');
  await expect(page.getByRole('button', { name: 'Live, selected', exact: true })).toBeVisible();
  await page.goto('/challenges/feed?lane=videos');
  await expect(page.getByRole('button', { name: 'Reels, selected', exact: true })).toBeVisible();
});
