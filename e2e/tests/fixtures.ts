import { expect, Page, test as base } from '@playwright/test';

const API = 'http://localhost:5577';

// The web build calls the API on port 5555; tests send those calls to the isolated test backend,
// skip first-run onboarding unless a test asks for it, and fail on any uncaught page error.
export const test = base.extend<{ pageErrors: string[]; onboarded: boolean }>({
  onboarded: [true, { option: true }],
  pageErrors: async ({ page, onboarded }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => {
      if (/validateDOMNesting|same key/.test(message.text())) errors.push(message.text());
    });
    await page.route('http://localhost:5556/**', async (route) => {
      const response = await route.fetch({ url: route.request().url().replace('http://localhost:5556', API) });
      await route.fulfill({ response });
    });
    if (onboarded) await page.addInitScript(() => localStorage.setItem('chefbuddy.onboarded', '1'));
    await use(errors);
    expect(errors, 'uncaught page errors or React warnings').toEqual([]);
  },
});

export { expect };

let counter = 0;
export async function signUp(page: Page, name = 'Test Cook') {
  const username = `e2e${Date.now().toString(36)}${counter++}`;
  const response = await page.request.post(`${API}/api/accounts/register`, { data: { name, username, password: 'kitchen-test-123' } });
  expect(response.ok()).toBeTruthy();
  const { account } = await response.json();
  await page.addInitScript((you) => localStorage.setItem('chefbuddy.studioYou', JSON.stringify(you)), { id: account.id, name: account.name, username: account.username });
  return account as { id: string; name: string; username: string };
}

export async function stored<T>(page: Page, key: string): Promise<T> {
  return page.evaluate((name) => JSON.parse(localStorage.getItem(name) || 'null'), key);
}
