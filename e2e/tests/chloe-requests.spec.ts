import { expect, test, type Page } from './fixtures';

async function ask(page: Page, words: string) {
  const input = page.getByRole('textbox', { name: 'Type to Chloe' });
  await input.fill(words);
  await input.press('Enter');
}

test.beforeEach(async ({ page }) => {
  await page.goto('/home');
  await page.getByRole('button', { name: 'Ask Chloe', exact: true }).first().click();
  await page.getByRole('button', { name: 'Keyboard', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Type to Chloe' })).toBeVisible();
});

test('a fire or an injury gets fixed safety words at once', async ({ page }) => {
  await ask(page, 'There is a grease fire in my pan');
  await expect(page.getByText(/slide a lid over it.*do not move the pan or use water/).first()).toBeVisible({ timeout: 3000 });
  await ask(page, 'I burned my hand');
  await expect(page.getByText(/cool running water/).first()).toBeVisible({ timeout: 3000 });
});

test('an order question is answered honestly when nothing was ordered', async ({ page }) => {
  await ask(page, 'My dinner is late. Where is my order?');
  await expect(page.getByText(/hasn’t placed any orders for you.*hasn’t charged you/).first()).toBeVisible();
});

test('a party for 20 means 20 guests, with menu ideas', async ({ page }) => {
  await ask(page, 'Plan a birthday party for 20 people');
  await expect(page.getByText(/^For 20 people, here are some ideas: .*Nothing is saved, bought or booked/).first()).toBeVisible();
});

test('an empty kitchen and low stock get useful answers', async ({ page }) => {
  await ask(page, 'What am I running low on?');
  await expect(page.getByText(/My Kitchen is empty/).first()).toBeVisible();
  await ask(page, 'My fridge is empty. What do I need for dinner tonight?');
  await expect(page.getByText(/How many people are eating, and what can you spend/).first()).toBeVisible();
  await ask(page, 'four people, $40');
  await expect(page.getByText(/What ZIP code should I check/).first()).toBeVisible();
});

test('unexpected guests without an open dish asks which dish', async ({ page }) => {
  await ask(page, 'Three unexpected guests are coming. Stretch this dinner.');
  await expect(page.getByText(/stretch dinner for 3 more. Which dish/).first()).toBeVisible();
});

test('Monday through Friday asks how many people, not for dishes named “my dinners”', async ({ page }) => {
  await ask(page, 'Plan my dinners Monday through Friday');
  await expect(page.getByText(/How many people should each dinner serve\? Nothing has been saved/).first()).toBeVisible();
});

test('a table request opens restaurant search and claims no booking', async ({ page }) => {
  await ask(page, 'Reserve a table for two at an Italian restaurant');
  await expect(page).toHaveURL(/\/home\/dining\?/);
  const asked = new URL(page.url()).searchParams;
  expect([asked.get('q'), asked.get('mode')]).toEqual(['Italian', 'reserve']);
  await expect(page.getByText(/check availability and reserve a table/).first()).toBeVisible();
});
