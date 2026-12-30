import { expect, stored, test } from './fixtures';

type Day = { day: number; meal?: string; id: string; title: string; minutes: number };
type Shop = { id: string; name: string; amount: string; done: boolean; source?: string; planned?: string };

async function generate(page: import('@playwright/test').Page, meals: string[] = []) {
  await page.goto('/home/meal-plan');
  await page.getByRole('button', { name: 'Generate week', exact: true }).click();
  for (let step = 0; step < 4; step += 1) await page.getByText('Continue').click();
  for (const meal of meals) await page.getByRole('dialog').getByRole('button', { name: meal, exact: true }).click();
  await page.getByText('Generate my week').last().click();
  // The first plan loads the whole recipe catalog, which is slow on a server that just started.
  await expect(page.getByText(/plan is ready/)).toBeVisible({ timeout: 60_000 });
}

test('a generated week plans breakfast, lunch, and dinner with no recipe twice in a day', async ({ page }) => {
  await generate(page, ['Breakfast', 'Lunch']);
  const plan = await stored<{ start: string; days: Day[] }>(page, 'chefbuddy.mealPlan');
  for (const meal of ['breakfast', 'lunch', 'dinner']) expect(plan.days.filter((day) => day.meal === meal)).toHaveLength(7);
  for (let day = 1; day <= 7; day += 1) {
    const ids = plan.days.filter((row) => row.day === day).map((row) => row.id);
    expect(new Set(ids).size).toBe(ids.length);
  }
  // A plan covers the current week, from Monday.
  const monday = new Date();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  expect(plan.start).toBe(`${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`);
});

test('groceries follow the plan but keep hand edits, ticks, and manual items', async ({ page }) => {
  await generate(page);
  const shop = await stored<Shop[]>(page, 'chefbuddy.shop');
  expect(shop.length).toBeGreaterThan(5);
  const first = shop.find((item) => item.source === 'plan')!;
  const second = shop.find((item) => item.source === 'plan' && item.id !== first.id)!;
  await page.evaluate(([a, b]) => {
    const rows = JSON.parse(localStorage.getItem('chefbuddy.shop')!);
    rows.forEach((row: Shop) => { if (row.id === a) row.amount = '99 pcs'; if (row.id === b) row.done = true; });
    rows.push({ id: 'mine', name: 'Coffee', amount: '1 bag', done: false });
    localStorage.setItem('chefbuddy.shop', JSON.stringify(rows));
  }, [first.id, second.id]);
  await page.reload();
  for (let removed = 0; removed < 6; removed += 1) {
    await page.getByRole('button', { name: 'Meal options', exact: true }).first().click();
    await page.getByText('Remove from this day').click();
    const next = page.getByRole('button', { name: /^\w+ \d+, (?!add meal)/ }).first();
    if (await next.count()) await next.click();
  }
  const after = await stored<Shop[]>(page, 'chefbuddy.shop');
  expect(after.find((item) => item.id === first.id)?.amount).toBe('99 pcs');
  expect(after.find((item) => item.id === second.id)?.done).toBe(true);
  expect(after.find((item) => item.id === 'mine')).toBeTruthy();
  expect(after.length).toBeLessThan(shop.length + 1);
});

test('a weekday limit keeps weekday dinners short and puts longer ones on the weekend', async ({ page }) => {
  await page.goto('/home/meal-plan');
  await page.getByRole('button', { name: 'Generate week', exact: true }).click();
  for (let step = 0; step < 3; step += 1) await page.getByText('Continue').click();
  await page.getByText('30 min or less', { exact: true }).first().click();
  // The second group is "Days with a different limit" (Saturday and Sunday by default).
  await page.getByText('Flexible', { exact: true }).last().click();
  await page.getByText('Continue').click();
  await page.getByText('Generate my week').last().click();
  // The first plan loads the whole recipe catalog, which is slow on a server that just started.
  await expect(page.getByText(/plan is ready/)).toBeVisible({ timeout: 60_000 });
  const plan = await stored<{ start: string; days: Day[] }>(page, 'chefbuddy.mealPlan');
  const start = new Date(`${plan.start}T00:00:00`);
  for (const day of plan.days) {
    const date = new Date(start);
    date.setDate(date.getDate() + day.day - 1);
    if (![0, 6].includes(date.getDay())) expect(day.minutes, day.title).toBeLessThanOrEqual(30);
  }
});
